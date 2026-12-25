// Authenticated document upload completion for Dahl Heritage Homes.
//
// Why this exists: some documents rows were created (by an agent working
// through SQL) before their file reached storage, leaving records whose
// storage_path points at a missing object and whose description carries
// a "file upload to storage is pending" note. The app had no way to
// attach the missing file to an existing record. This function is that
// path, plus a safe create-new-document path using the same machinery.
//
// Security model (mirrors extract-*):
//  - verify_jwt=true at the gateway; Authorization header required (401).
//  - auth.getUser() validates the caller token (401).
//  - user_roles is read with the service role and the caller must be an
//    ACTIVE admin or manager (403 otherwise — view_only included).
//    Fail closed: a user_roles read error is a 403, not a pass.
//  - Everything after the role check runs under the CALLER's JWT, so
//    documents/storage RLS re-enforces admin/manager on every read and
//    write. The service role is never used to write files or rows.
//  - The caller never supplies a storage path. Completion mode takes a
//    document_id and uses the row's recorded storage_path; create mode
//    derives the path server-side from a fresh document id.
//
// Integrity: size/type/magic-byte validation and SHA-256 run before any
// write. When the row already records a sha256, the uploaded bytes must
// match it exactly (422, nothing written). Uploads use upsert:false; an
// object already present is hash-verified and treated as idempotent
// success only when it matches, otherwise 409. After upload the object
// is downloaded and re-hashed before the row is finalized (pending note
// stripped, sha256 recorded, activated) — finalize is always last, so
// any failure leaves the record visibly pending and safe to retry.
//
// Request: POST multipart/form-data with a `file` part, plus either
//  - completion: `document_id` (uuid), or
//  - create: `title`, optional `description`, optional `property_id`
//    (omit/empty for LLC-wide).
// See docs/document-upload.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  hasPendingNote,
  isSafeStoragePath,
  isUuid,
  MAX_UPLOAD_BYTES,
  normalizeContentType,
  sanitizeFilename,
  sha256Hex,
  stripPendingNote,
  validateUpload,
  withPendingNote,
} from './upload-logic.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BUCKET = 'documents';
// Multipart framing adds a little overhead on top of the file itself;
// reject clearly-oversize bodies before parsing them into memory.
const MAX_BODY_BYTES = MAX_UPLOAD_BYTES + 1024 * 1024;

interface DocumentRow {
  id: string;
  title: string;
  description: string | null;
  property_id: string | null;
  storage_path: string;
  sha256: string | null;
  is_active: boolean;
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function errorResponse(status: number, message: string, extra?: Record<string, unknown>): Response {
  return jsonResponse(status, { error: message, ...extra });
}

type CallerClient = ReturnType<typeof createClient>;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return errorResponse(405, 'Method not allowed');
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    return errorResponse(500, 'Missing Supabase configuration');
  }

  try {
    // --- Authentication (fail closed, extract-* pattern) -----------------
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return errorResponse(401, 'Missing Authorization header');
    }

    const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user: callerUser },
      error: callerError,
    } = await callerClient.auth.getUser();
    if (callerError || !callerUser) {
      return errorResponse(401, 'Invalid caller token');
    }

    // Service role is used ONLY for this role lookup; all document and
    // storage work below runs under the caller's JWT so RLS re-enforces.
    const adminClientForAuth = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: userRole, error: roleError } = await adminClientForAuth
      .from('user_roles')
      .select('role, is_active')
      .eq('user_id', callerUser.id)
      .maybeSingle();
    if (roleError || !userRole?.is_active || !['admin', 'manager'].includes(userRole?.role ?? '')) {
      return errorResponse(403, 'Only active admins or managers can upload documents');
    }

    // --- Parse and validate the upload before writing anything -----------
    const contentLength = Number(req.headers.get('content-length') ?? '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return errorResponse(413, 'Upload body is larger than the documents limit');
    }

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return errorResponse(400, 'Expected multipart/form-data with a file part');
    }

    const file = form.get('file');
    if (!(file instanceof File)) {
      return errorResponse(400, 'A file part named "file" is required');
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const contentType = normalizeContentType(file.type);
    const validationError = validateUpload({
      sizeBytes: file.size,
      declaredContentType: file.type,
      bytes,
    });
    if (validationError) {
      return errorResponse(validationError.status, validationError.message);
    }
    const sha256 = await sha256Hex(bytes);

    const documentIdField = form.get('document_id');
    const documentId =
      typeof documentIdField === 'string' && documentIdField.trim() ? documentIdField.trim() : null;

    if (documentId) {
      if (!isUuid(documentId)) {
        return errorResponse(400, 'document_id must be a uuid');
      }
      return await completeExistingDocument(callerClient, {
        documentId,
        bytes,
        contentType,
        sha256,
      });
    }

    return await createDocument(callerClient, form, {
      callerUserId: callerUser.id,
      filename: file.name,
      bytes,
      contentType,
      sha256,
    });
  } catch (err) {
    console.error('complete-document-upload unexpected error:', err);
    return errorResponse(500, 'Internal server error');
  }
});

async function completeExistingDocument(
  callerClient: CallerClient,
  input: { documentId: string; bytes: Uint8Array; contentType: string; sha256: string },
): Promise<Response> {
  const { data: row, error } = await callerClient
    .from('documents')
    .select('id, title, description, property_id, storage_path, sha256, is_active')
    .eq('id', input.documentId)
    .maybeSingle<DocumentRow>();
  if (error) {
    console.error('documents lookup failed:', error.message);
    return errorResponse(502, 'Could not read the document record');
  }
  if (!row) {
    return errorResponse(404, 'Document record not found');
  }
  if (!row.is_active && !hasPendingNote(row.description)) {
    // Inactive without a pending marker is a deleted/retired record;
    // completing it would silently resurrect it.
    return errorResponse(409, 'Document record is inactive and not awaiting an upload');
  }
  if (!isSafeStoragePath(row.storage_path)) {
    return errorResponse(409, 'Document record has an unsafe storage_path; fix the record first');
  }
  if (row.sha256 && row.sha256.toLowerCase() !== input.sha256) {
    return errorResponse(
      422,
      'Uploaded file does not match the sha256 recorded on this document; nothing was written',
      { document_id: row.id, recorded_sha256: row.sha256, uploaded_sha256: input.sha256 },
    );
  }

  return await storeAndFinalize(callerClient, row, input, false);
}

async function createDocument(
  callerClient: CallerClient,
  form: FormData,
  input: {
    callerUserId: string;
    filename: string;
    bytes: Uint8Array;
    contentType: string;
    sha256: string;
  },
): Promise<Response> {
  const titleField = form.get('title');
  const title = typeof titleField === 'string' ? titleField.trim() : '';
  if (!title || title.length > 200) {
    return errorResponse(400, 'title is required (max 200 characters) when creating a document');
  }
  const descriptionField = form.get('description');
  const description =
    typeof descriptionField === 'string' && descriptionField.trim()
      ? descriptionField.trim()
      : null;
  if (description && description.length > 4000) {
    return errorResponse(400, 'description is too long (max 4000 characters)');
  }
  const propertyField = form.get('property_id');
  const propertyId =
    typeof propertyField === 'string' && propertyField.trim() ? propertyField.trim() : null;
  if (propertyId) {
    if (!isUuid(propertyId)) {
      return errorResponse(400, 'property_id must be a uuid');
    }
    const { data: property, error: propertyError } = await callerClient
      .from('properties')
      .select('id')
      .eq('id', propertyId)
      .maybeSingle();
    if (propertyError) {
      console.error('properties lookup failed:', propertyError.message);
      return errorResponse(502, 'Could not verify the property');
    }
    if (!property) {
      return errorResponse(400, 'property_id does not match a known house');
    }
  }

  // Same bytes already filed (or pending) elsewhere: point the caller at
  // that record instead of filing a duplicate. Completion mode can
  // attach the file there if it is the pending one.
  const { data: duplicate, error: duplicateError } = await callerClient
    .from('documents')
    .select('id, title, property_id, is_active')
    .eq('sha256', input.sha256)
    .limit(1)
    .maybeSingle();
  if (duplicateError) {
    console.error('duplicate lookup failed:', duplicateError.message);
    return errorResponse(502, 'Could not check for an existing copy of this file');
  }
  if (duplicate) {
    return errorResponse(409, 'This exact file is already filed as another document', {
      existing_document_id: duplicate.id,
      existing_title: duplicate.title,
      existing_property_id: duplicate.property_id,
    });
  }

  // Inactive + pending note first; activated only after the object is
  // stored and hash-verified. A failure leaves a retryable record whose
  // id is returned to the caller for completion mode.
  const documentId = crypto.randomUUID();
  const storagePath = `documents/${documentId}/${sanitizeFilename(input.filename, input.contentType)}`;
  const { data: row, error: insertError } = await callerClient
    .from('documents')
    .insert({
      id: documentId,
      title,
      description: withPendingNote(description),
      property_id: propertyId,
      storage_path: storagePath,
      uploaded_by: input.callerUserId,
      sha256: input.sha256,
      is_active: false,
    })
    .select('id, title, description, property_id, storage_path, sha256, is_active')
    .single<DocumentRow>();
  if (insertError || !row) {
    console.error('documents insert failed:', insertError?.message);
    return errorResponse(502, 'Could not create the document record');
  }

  return await storeAndFinalize(callerClient, row, input, true);
}

/**
 * Store the object at the row's recorded path (upsert:false), verify the
 * stored bytes by re-downloading and re-hashing, then finalize the row
 * last. An already-present object with a matching hash is idempotent
 * success; a mismatched one is a 409 and is never overwritten.
 */
async function storeAndFinalize(
  callerClient: CallerClient,
  row: DocumentRow,
  input: { bytes: Uint8Array; contentType: string; sha256: string },
  created: boolean,
): Promise<Response> {
  const storage = callerClient.storage.from(BUCKET);
  let alreadyPresent = false;

  const existing = await downloadAndHash(callerClient, row.storage_path);
  if (existing.kind === 'present') {
    if (existing.sha256 !== input.sha256) {
      return errorResponse(
        409,
        "A different file already exists at this document's storage_path; refusing to overwrite it",
        { document_id: row.id, storage_path: row.storage_path },
      );
    }
    alreadyPresent = true;
  } else if (existing.kind === 'error') {
    return errorResponse(502, 'Could not check storage for an existing file', {
      document_id: row.id,
    });
  } else {
    const { error: uploadError } = await storage.upload(row.storage_path, input.bytes, {
      contentType: input.contentType,
      upsert: false,
    });
    if (uploadError) {
      // A concurrent completion may have won the race; accept only if
      // the object that landed is byte-identical.
      const raced = await downloadAndHash(callerClient, row.storage_path);
      if (raced.kind === 'present' && raced.sha256 === input.sha256) {
        alreadyPresent = true;
      } else {
        console.error('storage upload failed:', uploadError.message);
        return errorResponse(502, `Storage upload failed: ${uploadError.message}`, {
          document_id: row.id,
          retry_with_document_id: row.id,
        });
      }
    }
  }

  if (!alreadyPresent) {
    const stored = await downloadAndHash(callerClient, row.storage_path);
    if (stored.kind !== 'present' || stored.sha256 !== input.sha256) {
      // Do not finalize a record whose stored bytes cannot be verified.
      // Best-effort removal so a retry starts clean; if removal fails
      // the mismatched object blocks completion with a clear 409 above.
      await storage.remove([row.storage_path]).catch(() => undefined);
      return errorResponse(502, 'Stored file failed hash verification; record left pending', {
        document_id: row.id,
        retry_with_document_id: row.id,
      });
    }
  }

  const { data: finalized, error: finalizeError } = await callerClient
    .from('documents')
    .update({
      description: stripPendingNote(row.description),
      sha256: input.sha256,
      is_active: true,
    })
    .eq('id', row.id)
    .select('id')
    .maybeSingle();
  if (finalizeError || !finalized) {
    console.error('documents finalize failed:', finalizeError?.message);
    return errorResponse(
      502,
      'File is stored but the record could not be finalized; retry with the same document_id',
      { document_id: row.id, retry_with_document_id: row.id },
    );
  }

  return jsonResponse(created ? 201 : 200, {
    ok: true,
    document_id: row.id,
    storage_path: row.storage_path,
    sha256: input.sha256,
    size_bytes: input.bytes.length,
    content_type: input.contentType,
    already_present: alreadyPresent,
    created,
  });
}

type DownloadResult = { kind: 'present'; sha256: string } | { kind: 'missing' } | { kind: 'error' };

async function downloadAndHash(
  callerClient: CallerClient,
  storagePath: string,
): Promise<DownloadResult> {
  const { data, error } = await callerClient.storage.from(BUCKET).download(storagePath);
  if (error || !data) {
    const message = error?.message ?? '';
    const status = (error as { status?: number } | null)?.status;
    if (status === 404 || /not found/i.test(message)) {
      return { kind: 'missing' };
    }
    console.error('storage download check failed:', message);
    return { kind: 'error' };
  }
  const bytes = new Uint8Array(await data.arrayBuffer());
  return { kind: 'present', sha256: await sha256Hex(bytes) };
}
