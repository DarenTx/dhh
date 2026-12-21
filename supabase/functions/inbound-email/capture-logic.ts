// Pure decision logic for the inbound-email capture pipeline.
//
// No Deno/Supabase imports (WebCrypto only, available in both Deno and
// Node), so it can be unit-tested with Vitest — same pattern as
// telegram-bot/tenant-match.ts. index.ts owns all I/O; everything that
// decides *whether* to file, queue, or drop lives here.

export type DocumentKind =
  | 'lease'
  | 'statement'
  | 'invoice'
  | 'inspection'
  | 'notice'
  | 'insurance'
  | 'tax'
  | 'legal'
  | 'other'
  | 'junk';

export type Scope = 'house' | 'llc' | null;

/** Confidence at/above which a document may file without human review. */
export const AUTO_FILE_CONFIDENCE = 0.85;
/** A hash seen this many times (sender logo, boilerplate) is auto-skipped. */
export const REPEAT_HASH_SKIP_SIGHTINGS = 3;
/** Largest attachment sent to Gemini / auto-filed; bigger goes to Inbox. */
export const MAX_CLASSIFY_BYTES = 15 * 1024 * 1024;
/** documents bucket file_size_limit. */
export const MAX_STORAGE_BYTES = 20 * 1024 * 1024;

/** Mime types the documents bucket accepts. */
export const SUPPORTED_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/heic',
  'image/heif',
]);

// ---------------------------------------------------------------------------
// Sender trust tiers
// ---------------------------------------------------------------------------

/** Extract the bare address from a From header ("Name <a@b.c>" or "a@b.c"). */
export function parseSenderEmail(from: string | null | undefined): string {
  const raw = String(from ?? '')
    .trim()
    .toLowerCase();
  const angled = raw.match(/<([^>]+)>/);
  return (angled ? angled[1] : raw).trim();
}

export type SenderTier = 'trusted' | 'unknown';

/**
 * Trusted senders (Momentum Real Estate) keep the full pipeline: confident
 * leases/statements run their structured paths and documents may auto-file.
 * Every other sender is accepted too — lawyer, accountant, anyone — but
 * their attachments always queue in the Inbox for human approval and never
 * auto-file or auto-create anything (Daren, 2026-12-20). Junk filtering
 * and hash dedupe apply to both tiers.
 */
export function senderTier(from: string | null | undefined): SenderTier {
  return parseSenderEmail(from).endsWith('@okcmomentum.com') ? 'trusted' : 'unknown';
}

export function isTrustedSender(from: string | null | undefined): boolean {
  return senderTier(from) === 'trusted';
}

// ---------------------------------------------------------------------------
// Attachment junk / support checks
// ---------------------------------------------------------------------------

export interface AttachmentMeta {
  filename: string;
  contentType: string;
  contentDisposition?: string | null;
  contentId?: string | null;
  sizeBytes?: number | null;
}

/**
 * Inline images are email furniture (logos, signature art), never documents.
 * A PDF marked inline is still a document, so this only applies to images.
 */
export function isInlineImage(meta: AttachmentMeta): boolean {
  if (!meta.contentType.toLowerCase().startsWith('image/')) return false;
  const disposition = String(meta.contentDisposition ?? '').toLowerCase();
  return disposition.includes('inline') || Boolean(meta.contentId);
}

export function isSupportedType(contentType: string): boolean {
  return SUPPORTED_CONTENT_TYPES.has(contentType.toLowerCase().split(';')[0].trim());
}

// ---------------------------------------------------------------------------
// Hash sightings / dedupe
// ---------------------------------------------------------------------------

export type HashDecision = 'process' | 'skip-blocklisted' | 'skip-repeat' | 'skip-duplicate';

/**
 * Decide from the attachment's SHA-256 history. `sightings` is the count
 * *including* this sighting. The first two sightings of a real document
 * still process, but the duplicate check (hash already in documents or in
 * an inbox payload) keeps them from filing twice; from the third sighting
 * on, the file is treated as recurring boilerplate and skipped outright.
 */
export function hashDecision(input: {
  sightings: number;
  blocklisted: boolean;
  alreadyFiledOrQueued: boolean;
}): HashDecision {
  if (input.blocklisted) return 'skip-blocklisted';
  if (input.alreadyFiledOrQueued) return 'skip-duplicate';
  if (input.sightings >= REPEAT_HASH_SKIP_SIGHTINGS) return 'skip-repeat';
  return 'process';
}

// ---------------------------------------------------------------------------
// Filing decision
// ---------------------------------------------------------------------------

export interface Classification {
  kind: DocumentKind;
  isDocument: boolean;
  confidence: number;
  scope: Scope;
  propertyId: string | null;
  /** Lease extraction carried the fields needed to create a lease row. */
  leaseReady?: boolean;
}

export type FilingAction =
  | 'drop-junk'
  | 'create-lease'
  | 'parse-statement'
  | 'file-house-document'
  | 'file-llc-document'
  | 'queue-inbox';

export interface FilingDecision {
  action: FilingAction;
  /** True when this queued only because the rollout flag is still off. */
  wouldAutoFile: boolean;
  reason: string;
}

/**
 * Rules (approved 2026-12-20):
 * - junk / not-a-document is dropped (and logged by the caller), both tiers;
 * - unknown senders: everything else queues in the Inbox for approval —
 *   no auto-file, no lease creation, no statement parsing, ever;
 * - leases and statements always run their structured path when confident
 *   (statement) / complete (lease) — they are exempt from the rollout flag;
 * - other documents auto-file at confidence >= 0.85: to their house when
 *   scope=house with a matched property, LLC-wide (property_id null) when
 *   scope=llc;
 * - while capture_settings.document_auto_file is false, those confident
 *   documents queue in the Inbox instead, flagged wouldAutoFile;
 * - everything else queues in the Inbox with the classifier's guess.
 */
export function filingDecision(
  info: Classification,
  documentAutoFileEnabled: boolean,
  tier: SenderTier,
): FilingDecision {
  if (!info.isDocument || info.kind === 'junk') {
    return { action: 'drop-junk', wouldAutoFile: false, reason: 'classified as junk' };
  }
  if (tier === 'unknown') {
    return {
      action: 'queue-inbox',
      wouldAutoFile: false,
      reason: 'unknown sender — needs approval before filing',
    };
  }
  const confident = info.confidence >= AUTO_FILE_CONFIDENCE;

  if (info.kind === 'statement') {
    return { action: 'parse-statement', wouldAutoFile: false, reason: 'monthly statement' };
  }
  if (info.kind === 'lease') {
    if (confident && info.propertyId && info.leaseReady) {
      return { action: 'create-lease', wouldAutoFile: false, reason: 'confident lease' };
    }
    return {
      action: 'queue-inbox',
      wouldAutoFile: false,
      reason: 'lease needs review (confidence, house, or missing fields)',
    };
  }

  const houseReady = confident && info.scope === 'house' && Boolean(info.propertyId);
  const llcReady = confident && info.scope === 'llc';
  if (houseReady || llcReady) {
    if (!documentAutoFileEnabled) {
      return {
        action: 'queue-inbox',
        wouldAutoFile: true,
        reason: 'confident, but document auto-file is off (rollout)',
      };
    }
    return {
      action: houseReady ? 'file-house-document' : 'file-llc-document',
      wouldAutoFile: false,
      reason: houseReady ? 'confident house document' : 'confident LLC-wide document',
    };
  }
  return {
    action: 'queue-inbox',
    wouldAutoFile: false,
    reason: !confident
      ? `confidence ${info.confidence.toFixed(2)} below ${AUTO_FILE_CONFIDENCE}`
      : info.scope === 'house'
        ? 'house scope but no matched property'
        : 'scope unknown',
  };
}

// ---------------------------------------------------------------------------
// Inbox payload contract (shared with the Inbox UI)
// ---------------------------------------------------------------------------

export interface InboxPayload {
  kind: string;
  title: string;
  summary: string | null;
  confidence: number | null;
  property_id: string | null;
  property_address: string | null;
  scope: Scope;
  storage_path: string | null;
  bucket: 'documents';
  content_type: string;
  original_name: string;
  sha256: string | null;
  error: string | null;
  from: string;
  subject: string;
  would_auto_file: boolean;
  sender_trusted: boolean;
}

export function buildInboxPayload(input: {
  kind: string;
  title: string;
  summary?: string | null;
  confidence?: number | null;
  propertyId?: string | null;
  propertyAddress?: string | null;
  scope?: Scope;
  storagePath?: string | null;
  contentType: string;
  originalName: string;
  sha256?: string | null;
  error?: string | null;
  from: string;
  subject: string;
  wouldAutoFile?: boolean;
  senderTrusted?: boolean;
}): InboxPayload {
  return {
    kind: input.kind,
    title: input.title,
    summary: input.summary ?? null,
    confidence: input.confidence ?? null,
    property_id: input.propertyId ?? null,
    property_address: input.propertyAddress ?? null,
    scope: input.scope ?? null,
    storage_path: input.storagePath ?? null,
    bucket: 'documents',
    content_type: input.contentType,
    original_name: input.originalName,
    sha256: input.sha256 ?? null,
    error: input.error ?? null,
    from: input.from,
    subject: input.subject,
    would_auto_file: input.wouldAutoFile ?? false,
    sender_trusted: input.senderTrusted ?? false,
  };
}

// ---------------------------------------------------------------------------
// Svix webhook signature verification (Resend)
// ---------------------------------------------------------------------------

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Verify a Svix-signed webhook (Resend uses Svix). `secret` is the
 * `whsec_…` signing secret from the Resend dashboard; the signed content is
 * `${svix-id}.${svix-timestamp}.${raw body}`, HMAC-SHA256, and the
 * svix-signature header carries space-separated `v1,<base64>` entries.
 * Timestamps more than 5 minutes off are rejected (replay guard).
 */
export async function verifySvixSignature(input: {
  secret: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  rawBody: string;
  nowSeconds?: number;
}): Promise<boolean> {
  const { secret, svixId, svixTimestamp, svixSignature, rawBody } = input;
  if (!secret || !svixId || !svixTimestamp || !svixSignature) return false;
  const timestamp = Number(svixTimestamp);
  if (!Number.isFinite(timestamp)) return false;
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > 5 * 60) return false;

  const keyBytes = base64ToBytes(secret.replace(/^whsec_/, ''));
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signed = new TextEncoder().encode(`${svixId}.${svixTimestamp}.${rawBody}`);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, signed as BufferSource));
  const expected = bytesToBase64(mac);
  return svixSignature
    .split(' ')
    .map((part) => part.split(',')[1] ?? '')
    .some((candidate) => timingSafeEqual(candidate, expected));
}

/** SHA-256 hex digest of attachment bytes (dedupe / sightings key). */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}
