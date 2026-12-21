import { SupabaseClient } from '@supabase/supabase-js';
import { unwrap } from './unwrap';

/**
 * One implementation of the storage primitives that were copy-pasted
 * across five services (signed URLs ×6, mimeFromExt ×2, isPdfFile ×3,
 * extension extraction ×8). Domain services keep their own path
 * conventions and delegate the mechanics here.
 */

export const BUCKETS = {
  leaseDocuments: 'lease-documents',
  propertyPhotos: 'property-photos',
  documents: 'documents',
  expenseEvidence: 'expense-evidence',
  inspectionPhotos: 'inspection-photos',
} as const;

export type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

/** Signed-URL lifetimes: documents are short-lived, photos/evidence 1h. */
export const SIGNED_URL_EXPIRY = { document: 300, standard: 3600 } as const;

export async function signedUrl(
  supabase: SupabaseClient,
  bucket: BucketName,
  path: string,
  expirySeconds: number = SIGNED_URL_EXPIRY.standard,
): Promise<string> {
  const data = unwrap<{ signedUrl: string } | null>(
    await supabase.storage.from(bucket).createSignedUrl(path, expirySeconds),
  );
  return data!.signedUrl;
}

export async function signedUrls(
  supabase: SupabaseClient,
  bucket: BucketName,
  paths: string[],
  expirySeconds: number = SIGNED_URL_EXPIRY.standard,
): Promise<string[]> {
  if (paths.length === 0) return [];
  const data = unwrap<{ signedUrl: string | null }[] | null>(
    await supabase.storage.from(bucket).createSignedUrls(paths, expirySeconds),
  );
  return (data ?? []).map((item) => item.signedUrl ?? '');
}

export async function uploadObject(
  supabase: SupabaseClient,
  bucket: BucketName,
  path: string,
  body: File | Blob,
  options?: { upsert?: boolean; contentType?: string },
): Promise<string> {
  const data = unwrap<{ path: string } | null>(
    await supabase.storage.from(bucket).upload(path, body, options),
  );
  return data!.path;
}

export async function removeObjects(
  supabase: SupabaseClient,
  bucket: BucketName,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return;
  unwrap(await supabase.storage.from(bucket).remove(paths));
}

export async function moveObject(
  supabase: SupabaseClient,
  bucket: BucketName,
  fromPath: string,
  toPath: string,
): Promise<string> {
  unwrap(await supabase.storage.from(bucket).move(fromPath, toPath));
  return toPath;
}

/** Extension after the last dot, or the fallback when there is none. */
export function fileExtension(name: string, fallback = 'bin'): string {
  return name.includes('.') ? name.split('.').pop()! : fallback;
}

export function mimeFromExt(ext: string): string {
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    heic: 'image/heic',
  };
  return map[ext.toLowerCase()] ?? 'application/octet-stream';
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
