// Pure validation logic for the complete-document-upload Edge Function.
//
// No Deno/Supabase imports (WebCrypto only, available in both Deno and
// Node), so it can be unit-tested with Vitest — same pattern as
// inbound-email/capture-logic.ts. index.ts owns all I/O; everything that
// decides *whether* an upload may proceed lives here.

/** documents bucket file_size_limit (20 MiB). */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Mime types the documents bucket accepts (allowed_mime_types). */
export const ALLOWED_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/heic',
  'image/heif',
]);

/**
 * Marker appended to a document description while its file is not yet in
 * storage. The five Momentum invoice records created before this endpoint
 * existed carry the same wording ("NOTE: PDF file upload to storage is
 * pending — … upload it to this record's storage_path to complete
 * filing."), so hasPendingNote/stripPendingNote match on the shared core
 * phrase rather than the exact sentence.
 */
export const PENDING_NOTE =
  "NOTE: file upload to storage is pending — upload it to this record's storage_path to complete filing.";

const PENDING_PHRASE = 'file upload to storage is pending';

export function hasPendingNote(description: string | null | undefined): boolean {
  return typeof description === 'string' && description.includes(PENDING_PHRASE);
}

/**
 * Remove the pending-upload note (and everything after it — the note is
 * always appended last) from a description. Returns null when nothing
 * else remains, so a description that was only the note clears cleanly.
 */
export function stripPendingNote(description: string | null | undefined): string | null {
  if (!description) return null;
  const phraseAt = description.indexOf(PENDING_PHRASE);
  if (phraseAt === -1) return description;
  // Back up to the "NOTE:" that introduces the pending sentence, if any.
  const noteAt = description.lastIndexOf('NOTE:', phraseAt);
  const cutAt = noteAt === -1 ? phraseAt : noteAt;
  const kept = description.slice(0, cutAt).trim();
  return kept.length ? kept : null;
}

/** Append the pending note to a description (create flow, pre-upload). */
export function withPendingNote(description: string | null | undefined): string {
  const base = (description ?? '').trim();
  return base ? `${base} ${PENDING_NOTE}` : PENDING_NOTE;
}

export function normalizeContentType(contentType: string | null | undefined): string {
  return String(contentType ?? '')
    .toLowerCase()
    .split(';')[0]
    .trim();
}

function startsWith(bytes: Uint8Array, prefix: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + prefix.length) return false;
  return prefix.every((b, i) => bytes[offset + i] === b);
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return '';
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

/** HEIF-family ftyp major brands the bucket's heic/heif types cover. */
const HEIF_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'mif2',
  'msf1',
  'heif',
]);

/**
 * Sniff the real content type from magic bytes. Returns null when the
 * bytes match none of the bucket's allowed types — a renamed zip/exe
 * must never pass on the strength of its declared content type.
 */
export function sniffContentType(bytes: Uint8Array): string | null {
  if (asciiAt(bytes, 0, 5) === '%PDF-') return 'application/pdf';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  const gif = asciiAt(bytes, 0, 6);
  if (gif === 'GIF87a' || gif === 'GIF89a') return 'image/gif';
  if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') return 'image/webp';
  if (asciiAt(bytes, 4, 4) === 'ftyp' && HEIF_BRANDS.has(asciiAt(bytes, 8, 4))) {
    return asciiAt(bytes, 8, 4).startsWith('hei') || asciiAt(bytes, 8, 4).startsWith('hev')
      ? 'image/heic'
      : 'image/heif';
  }
  return null;
}

export interface UploadValidationError {
  status: number;
  message: string;
}

/**
 * Validate an uploaded file before anything is written: non-empty,
 * within the bucket limit, declared type on the allowlist, and magic
 * bytes matching the declared type (heic/heif are interchangeable —
 * cameras and browsers disagree on which label a HEIF file carries).
 */
export function validateUpload(input: {
  sizeBytes: number;
  declaredContentType: string | null | undefined;
  bytes: Uint8Array;
}): UploadValidationError | null {
  if (!input.sizeBytes || input.bytes.length === 0) {
    return { status: 400, message: 'Uploaded file is empty' };
  }
  if (input.sizeBytes > MAX_UPLOAD_BYTES || input.bytes.length > MAX_UPLOAD_BYTES) {
    return {
      status: 413,
      message: `File is larger than the ${MAX_UPLOAD_BYTES / (1024 * 1024)} MiB documents limit`,
    };
  }
  const declared = normalizeContentType(input.declaredContentType);
  if (!ALLOWED_CONTENT_TYPES.has(declared)) {
    return {
      status: 415,
      message: `Unsupported content type: ${declared || '(none)'}. Allowed: ${[...ALLOWED_CONTENT_TYPES].join(', ')}`,
    };
  }
  const sniffed = sniffContentType(input.bytes);
  if (!sniffed) {
    return {
      status: 415,
      message: 'File contents do not match any allowed document type (PDF or image)',
    };
  }
  const heifFamily = (t: string) => t === 'image/heic' || t === 'image/heif';
  if (sniffed !== declared && !(heifFamily(sniffed) && heifFamily(declared))) {
    return {
      status: 415,
      message: `File contents look like ${sniffed}, not the declared ${declared}`,
    };
  }
  return null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

const EXTENSION_BY_TYPE: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

/**
 * Make a caller-supplied filename safe as the last segment of a storage
 * path: basename only, conservative charset, bounded length, and an
 * extension that matches the (already validated) content type.
 */
export function sanitizeFilename(filename: string | null | undefined, contentType: string): string {
  const base = String(filename ?? '')
    .split(/[\\/]/)
    .pop()!
    .replace(/[^\w.\-]+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120);
  const ext = EXTENSION_BY_TYPE[normalizeContentType(contentType)] ?? 'bin';
  const stem = base.replace(/\.[^.]*$/, '').replace(/\.+$/, '') || 'document';
  return `${stem}.${ext}`;
}

/**
 * A recorded storage_path is trusted (it comes from the documents row,
 * never the caller), but refuse anything that could escape the bucket
 * layout if a row was ever hand-edited into a bad state.
 */
export function isSafeStoragePath(path: string | null | undefined): boolean {
  if (!path || path.length > 512) return false;
  if (path.startsWith('/') || path.includes('\\') || path.includes('//')) return false;
  const segments = path.split('/');
  return segments.length >= 2 && segments.every((s) => s.length > 0 && s !== '.' && s !== '..');
}

/** SHA-256 hex digest of file bytes (dedupe / integrity key). */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}
