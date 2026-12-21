import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { moveObject, removeObjects, signedUrl, SIGNED_URL_EXPIRY } from './storage-primitives';
import { unwrapList, unwrapVoid } from './unwrap';

/**
 * Email → documents review queue.
 *
 * The capture backend (Edge Function) stores each emailed attachment in
 * the `documents` bucket under `unfiled/` and queues an `inbox_items`
 * row whose `payload` jsonb carries Gemini's guess. Filing inserts a
 * `documents` row, best-effort moves the object out of `unfiled/`, and
 * resolves the inbox item. Dismissing deletes the stored file and can
 * blocklist its sha256 so the same attachment is never queued again.
 *
 * `capture_settings`, `attachment_hashes` and `documents.sha256` land
 * with the backend half of this pipeline; until then (and until
 * database.types.ts is regenerated) those calls go through an untyped
 * view of the client and degrade gracefully when the schema is absent.
 */

export interface InboxPayload {
  kind: string | null;
  title: string | null;
  summary: string | null;
  /** 0–1 or 0–100, whichever the backend sent; normalize for display. */
  confidence: number | null;
  property_id: string | null;
  property_address: string | null;
  scope: 'house' | 'llc' | null;
  storage_path: string | null;
  bucket: string | null;
  content_type: string | null;
  original_name: string | null;
  sha256: string | null;
  error: string | null;
  from: string | null;
  subject: string | null;
  /** False = unknown sender, queued for approval; null = older payload. */
  sender_trusted: boolean | null;
}

export interface InboxItem {
  id: string;
  kind: string;
  title: string;
  detail: string | null;
  property_id: string | null;
  payload: InboxPayload;
  status: string;
  created_at: string;
  resolved_at: string | null;
}

export interface PropertyOption {
  id: string;
  address_line1: string;
}

const EMPTY_PAYLOAD: InboxPayload = {
  kind: null,
  title: null,
  summary: null,
  confidence: null,
  property_id: null,
  property_address: null,
  scope: null,
  storage_path: null,
  bucket: null,
  content_type: null,
  original_name: null,
  sha256: null,
  error: null,
  from: null,
  subject: null,
  sender_trusted: null,
};

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/** Defensive parse of the payload jsonb: any missing/mistyped field → null. */
export function parseInboxPayload(raw: unknown): InboxPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...EMPTY_PAYLOAD };
  const p = raw as Record<string, unknown>;
  const confidence =
    typeof p['confidence'] === 'number' && Number.isFinite(p['confidence'])
      ? p['confidence']
      : null;
  return {
    kind: str(p['kind']),
    title: str(p['title']),
    summary: str(p['summary']),
    confidence,
    property_id: str(p['property_id']),
    property_address: str(p['property_address']),
    scope: p['scope'] === 'house' || p['scope'] === 'llc' ? p['scope'] : null,
    storage_path: str(p['storage_path']),
    bucket: str(p['bucket']),
    content_type: str(p['content_type']),
    original_name: str(p['original_name']),
    sha256: str(p['sha256']),
    error: str(p['error']),
    from: str(p['from']),
    subject: str(p['subject']),
    sender_trusted: typeof p['sender_trusted'] === 'boolean' ? p['sender_trusted'] : null,
  };
}

/** Best human title for an item: Gemini title, then row title, then file name. */
export function inboxDisplayTitle(item: Pick<InboxItem, 'title' | 'payload'>): string {
  return item.payload.title ?? item.title ?? item.payload.original_name ?? 'Untitled document';
}

/** Guessed house id: payload first, then the row's own property_id. */
export function guessedPropertyId(item: Pick<InboxItem, 'property_id' | 'payload'>): string | null {
  return item.payload.property_id ?? item.property_id ?? null;
}

export function isImagePayload(
  payload: Pick<InboxPayload, 'content_type' | 'original_name'>,
): boolean {
  if (payload.content_type) return payload.content_type.startsWith('image/');
  return /\.(png|jpe?g|gif|webp|heic|avif)$/i.test(payload.original_name ?? '');
}

/** Confidence as a whole percent, accepting either 0–1 or 0–100 input. */
export function confidencePercent(confidence: number | null): number | null {
  if (confidence === null) return null;
  const pct = confidence <= 1 ? confidence * 100 : confidence;
  return Math.round(Math.min(100, Math.max(0, pct)));
}

/**
 * Where a filed object should live: `unfiled/<name>` →
 * `houses/<propertyId>/<name>` (or `llc/<name>`). Null when the object
 * is not under `unfiled/` — then filing leaves it where it is.
 */
export function filedStoragePath(
  storagePath: string | null,
  propertyId: string | null,
): string | null {
  if (!storagePath || !storagePath.startsWith('unfiled/')) return null;
  const rest = storagePath.slice('unfiled/'.length);
  if (!rest) return null;
  return propertyId ? `houses/${propertyId}/${rest}` : `llc/${rest}`;
}

/** The `documents` insert for filing an item. sha256 only when known. */
export function buildDocumentRow(args: {
  title: string;
  summary: string | null;
  propertyId: string | null;
  storagePath: string;
  sha256: string | null;
  uploadedBy: string;
}): Record<string, unknown> {
  const row: Record<string, unknown> = {
    title: args.title.trim(),
    description: args.summary,
    property_id: args.propertyId,
    storage_path: args.storagePath,
    uploaded_by: args.uploadedBy,
  };
  if (args.sha256) row['sha256'] = args.sha256;
  return row;
}

/** capture_settings value → boolean, tolerating `{enabled: …}` wrappers. */
export function parseAutoFileValue(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (typeof v['enabled'] === 'boolean') return v['enabled'];
    if (typeof v['value'] === 'boolean') return v['value'];
  }
  return null;
}

function errorText(error: unknown): string {
  if (error && typeof error === 'object') {
    const e = error as { message?: unknown; code?: unknown };
    return `${typeof e.code === 'string' ? e.code : ''} ${typeof e.message === 'string' ? e.message : ''}`;
  }
  return String(error ?? '');
}

/** True when the error just means the backend schema has not landed yet. */
export function isMissingSchemaError(error: unknown, needle: string): boolean {
  const text = errorText(error).toLowerCase();
  return (
    text.includes(needle.toLowerCase()) ||
    text.includes('pgrst204') || // column not in schema cache
    text.includes('pgrst205') || // table not in schema cache
    text.includes('42p01') || // undefined_table
    text.includes('42703') // undefined_column
  );
}

/** Minimal untyped view for tables/columns not yet in database.types.ts. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type UntypedClient = any;

@Injectable({ providedIn: 'root' })
export class InboxService {
  private readonly supabase = inject(SUPABASE_CLIENT);
  private readonly untyped = this.supabase as UntypedClient;

  /** Open review-queue items, payload included (it drives the filing UI). */
  getOpenItems(): Observable<InboxItem[]> {
    return from(
      this.supabase
        .from('inbox_items')
        .select('id, kind, title, detail, property_id, payload, status, created_at, resolved_at')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .then((result) =>
          unwrapList<Omit<InboxItem, 'payload'> & { payload: unknown }>(result).map((row) => ({
            ...row,
            payload: parseInboxPayload(row.payload),
          })),
        ),
    );
  }

  getPropertyOptions(): Observable<PropertyOption[]> {
    return from(
      this.supabase
        .from('properties')
        .select('id, address_line1')
        .eq('is_active', true)
        .order('address_line1')
        .then((result) => unwrapList<PropertyOption>(result)),
    );
  }

  /** Short-lived preview URL for the stored attachment. */
  getPreviewUrl(item: InboxItem): Observable<string> {
    const bucket = (item.payload.bucket ?? 'documents') as 'documents';
    return from(
      signedUrl(this.supabase, bucket, item.payload.storage_path!, SIGNED_URL_EXPIRY.document),
    );
  }

  /**
   * Auto-file setting, or null when capture_settings is unavailable
   * (backend not landed / no row / unreadable) — the UI hides the
   * toggle rather than showing a state it cannot trust.
   */
  getAutoFile(): Observable<boolean | null> {
    return from(
      (async (): Promise<boolean | null> => {
        try {
          const { data, error } = await this.untyped
            .from('capture_settings')
            .select('value')
            .eq('key', 'document_auto_file')
            .maybeSingle();
          if (error || !data) return null;
          return parseAutoFileValue(data.value);
        } catch {
          return null;
        }
      })(),
    );
  }

  setAutoFile(enabled: boolean): Observable<void> {
    return from(
      (async (): Promise<void> => {
        const { data, error } = await this.untyped
          .from('capture_settings')
          .update({ value: enabled })
          .eq('key', 'document_auto_file')
          .select('key');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Auto-file setting is not available yet.');
        }
      })(),
    );
  }

  /**
   * File an item as a document (to a house, or LLC-wide when
   * propertyId is null), then resolve the inbox item. Moving the
   * storage object out of `unfiled/` is best-effort: a failed move
   * never fails the filing, and storage_path only changes on success.
   */
  fileItem(item: InboxItem, args: { title: string; propertyId: string | null }): Observable<void> {
    return from(this.fileItemAsync(item, args));
  }

  private async fileItemAsync(
    item: InboxItem,
    args: { title: string; propertyId: string | null },
  ): Promise<void> {
    const storagePath = item.payload.storage_path;
    if (!storagePath) throw new Error('This item has no stored file to file.');
    const {
      data: { user },
    } = await this.supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const row = buildDocumentRow({
      title: args.title,
      summary: item.payload.summary ?? item.detail,
      propertyId: args.propertyId,
      storagePath,
      sha256: item.payload.sha256,
      uploadedBy: user.id,
    });
    let inserted = await this.untyped.from('documents').insert(row).select('id').single();
    if (inserted.error && 'sha256' in row && isMissingSchemaError(inserted.error, 'sha256')) {
      // documents.sha256 has not landed yet; file without it.
      const { sha256: _dropped, ...withoutHash } = row;
      void _dropped;
      inserted = await this.untyped.from('documents').insert(withoutHash).select('id').single();
    }
    if (inserted.error) throw inserted.error;
    const documentId = inserted.data.id as string;

    const destination = filedStoragePath(storagePath, args.propertyId);
    if (destination && destination !== storagePath) {
      const bucket = (item.payload.bucket ?? 'documents') as 'documents';
      try {
        await moveObject(this.supabase, bucket, storagePath, destination);
        const { error } = await this.supabase
          .from('documents')
          .update({ storage_path: destination })
          .eq('id', documentId);
        if (error) {
          // Object moved but the row still points at the old path:
          // try to put it back so the document stays openable.
          await moveObject(this.supabase, bucket, destination, storagePath).catch(() => undefined);
        }
      } catch {
        // Best-effort only; the document row already points at the
        // original unfiled/ path, which still opens fine.
      }
    }

    unwrapVoid(
      await this.supabase
        .from('inbox_items')
        .update({ status: 'resolved', resolved_at: new Date().toISOString() })
        .eq('id', item.id),
    );
  }

  /**
   * Dismiss an item: optionally blocklist its hash first (so the same
   * file is never queued again), delete the stored file, then mark
   * the item dismissed. Blocklist/storage failures abort the dismiss
   * so the user can retry instead of silently leaving things behind.
   */
  dismissItem(item: InboxItem, args: { blocklist: boolean }): Observable<void> {
    return from(this.dismissItemAsync(item, args));
  }

  private async dismissItemAsync(item: InboxItem, args: { blocklist: boolean }): Promise<void> {
    if (args.blocklist && item.payload.sha256) {
      await this.blocklistHash(item.payload.sha256);
    }
    if (item.payload.storage_path) {
      const bucket = (item.payload.bucket ?? 'documents') as 'documents';
      await removeObjects(this.supabase, bucket, [item.payload.storage_path]);
    }
    unwrapVoid(
      await this.supabase
        .from('inbox_items')
        .update({ status: 'dismissed', resolved_at: new Date().toISOString() })
        .eq('id', item.id),
    );
  }

  private async blocklistHash(sha256: string): Promise<void> {
    const updated = await this.untyped
      .from('attachment_hashes')
      .update({ blocklisted: true })
      .eq('sha256', sha256)
      .select('sha256');
    if (updated.error) throw updated.error;
    if (updated.data && updated.data.length > 0) return;
    // No sighting row yet (or it was cleaned up): create the blocklist row.
    const inserted = await this.untyped
      .from('attachment_hashes')
      .insert({ sha256, blocklisted: true, sightings: 1 });
    if (inserted.error) throw inserted.error;
  }
}
