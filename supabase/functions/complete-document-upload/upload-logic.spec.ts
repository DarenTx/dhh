import { describe, expect, it } from 'vitest';
import {
  ALLOWED_CONTENT_TYPES,
  hasPendingNote,
  isSafeStoragePath,
  isUuid,
  MAX_UPLOAD_BYTES,
  normalizeContentType,
  PENDING_NOTE,
  sanitizeFilename,
  sha256Hex,
  sniffContentType,
  stripPendingNote,
  validateUpload,
  withPendingNote,
} from './upload-logic';

const pdfBytes = new TextEncoder().encode('%PDF-1.7\n%fake body');
const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const gifBytes = new TextEncoder().encode('GIF89a....');
const webpBytes = new Uint8Array([
  ...new TextEncoder().encode('RIFF'),
  0x24,
  0,
  0,
  0,
  ...new TextEncoder().encode('WEBP'),
]);
function heifBytes(brand: string): Uint8Array {
  return new Uint8Array([
    0,
    0,
    0,
    0x18,
    ...new TextEncoder().encode('ftyp'),
    ...new TextEncoder().encode(brand),
  ]);
}
const zipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);

describe('allowed types mirror the documents bucket', () => {
  it('matches the bucket allowed_mime_types exactly', () => {
    expect([...ALLOWED_CONTENT_TYPES].sort()).toEqual(
      [
        'application/pdf',
        'image/gif',
        'image/heic',
        'image/heif',
        'image/jpeg',
        'image/png',
        'image/webp',
      ].sort(),
    );
    expect(MAX_UPLOAD_BYTES).toBe(20 * 1024 * 1024);
  });
});

describe('sniffContentType', () => {
  it('recognizes every allowed type by magic bytes', () => {
    expect(sniffContentType(pdfBytes)).toBe('application/pdf');
    expect(sniffContentType(jpegBytes)).toBe('image/jpeg');
    expect(sniffContentType(pngBytes)).toBe('image/png');
    expect(sniffContentType(gifBytes)).toBe('image/gif');
    expect(sniffContentType(webpBytes)).toBe('image/webp');
    expect(sniffContentType(heifBytes('heic'))).toBe('image/heic');
    expect(sniffContentType(heifBytes('mif1'))).toBe('image/heif');
  });

  it('rejects other formats and truncated files', () => {
    expect(sniffContentType(zipBytes)).toBeNull();
    expect(sniffContentType(new TextEncoder().encode('plain text'))).toBeNull();
    expect(sniffContentType(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(sniffContentType(new Uint8Array())).toBeNull();
  });
});

describe('validateUpload', () => {
  it('accepts a well-formed PDF', () => {
    expect(
      validateUpload({
        sizeBytes: pdfBytes.length,
        declaredContentType: 'application/pdf',
        bytes: pdfBytes,
      }),
    ).toBeNull();
  });

  it('normalizes declared type parameters and case', () => {
    expect(normalizeContentType('Application/PDF; charset=binary')).toBe('application/pdf');
    expect(
      validateUpload({
        sizeBytes: pdfBytes.length,
        declaredContentType: 'Application/PDF; charset=binary',
        bytes: pdfBytes,
      }),
    ).toBeNull();
  });

  it('rejects empty and oversize files', () => {
    expect(
      validateUpload({ sizeBytes: 0, declaredContentType: 'application/pdf', bytes: pdfBytes })
        ?.status,
    ).toBe(400);
    expect(
      validateUpload({
        sizeBytes: MAX_UPLOAD_BYTES + 1,
        declaredContentType: 'application/pdf',
        bytes: pdfBytes,
      })?.status,
    ).toBe(413);
  });

  it('rejects declared types outside the allowlist', () => {
    expect(
      validateUpload({
        sizeBytes: zipBytes.length,
        declaredContentType: 'application/zip',
        bytes: zipBytes,
      })?.status,
    ).toBe(415);
    expect(
      validateUpload({ sizeBytes: pdfBytes.length, declaredContentType: '', bytes: pdfBytes })
        ?.status,
    ).toBe(415);
  });

  it('rejects magic-byte mismatches (renamed files)', () => {
    expect(
      validateUpload({
        sizeBytes: zipBytes.length,
        declaredContentType: 'application/pdf',
        bytes: zipBytes,
      })?.status,
    ).toBe(415);
    expect(
      validateUpload({
        sizeBytes: pngBytes.length,
        declaredContentType: 'application/pdf',
        bytes: pngBytes,
      })?.status,
    ).toBe(415);
  });

  it('treats heic/heif labels as interchangeable', () => {
    expect(
      validateUpload({
        sizeBytes: heifBytes('heic').length,
        declaredContentType: 'image/heif',
        bytes: heifBytes('heic'),
      }),
    ).toBeNull();
  });
});

describe('pending note', () => {
  const legacy =
    'Invoice dated 2026-10-19 for $24,542.00 make-ready rehab. NOTE: PDF file upload to ' +
    'storage is pending — this record references the invoice (source file DHH_Invoice.pdf, ' +
    "sha256 abc); upload it to this record's storage_path to complete filing.";

  it('detects both the legacy and current note wording', () => {
    expect(hasPendingNote(legacy)).toBe(true);
    expect(hasPendingNote(withPendingNote('A lease.'))).toBe(true);
    expect(hasPendingNote('A lease.')).toBe(false);
    expect(hasPendingNote(null)).toBe(false);
  });

  it('strips the legacy note and everything after it', () => {
    expect(stripPendingNote(legacy)).toBe(
      'Invoice dated 2026-10-19 for $24,542.00 make-ready rehab.',
    );
  });

  it('round-trips the current note', () => {
    expect(stripPendingNote(withPendingNote('A lease.'))).toBe('A lease.');
    expect(stripPendingNote(withPendingNote(null))).toBeNull();
    expect(withPendingNote(null)).toBe(PENDING_NOTE);
  });

  it('leaves ordinary descriptions untouched', () => {
    expect(stripPendingNote('NOTE: tenant pays late.')).toBe('NOTE: tenant pays late.');
    expect(stripPendingNote(null)).toBeNull();
  });
});

describe('sanitizeFilename', () => {
  it('keeps a clean name and forces the extension to match the type', () => {
    expect(sanitizeFilename('DHH Invoice 52226.pdf', 'application/pdf')).toBe(
      'DHH_Invoice_52226.pdf',
    );
    expect(sanitizeFilename('photo.png', 'image/jpeg')).toBe('photo.jpg');
    expect(sanitizeFilename('scan', 'application/pdf')).toBe('scan.pdf');
  });

  it('strips directories and traversal', () => {
    expect(sanitizeFilename('../../etc/passwd.pdf', 'application/pdf')).toBe('passwd.pdf');
    expect(sanitizeFilename('C:\\Users\\daren\\lease.pdf', 'application/pdf')).toBe('lease.pdf');
    expect(sanitizeFilename('...', 'application/pdf')).toBe('document.pdf');
    expect(sanitizeFilename(null, 'image/png')).toBe('document.png');
  });
});

describe('isSafeStoragePath', () => {
  it('accepts the path shapes already in the documents table', () => {
    expect(
      isSafeStoragePath('documents/d4ea9379-a43d-4203-a943-be60fe569c7f/DHH_Invoice.pdf'),
    ).toBe(true);
    expect(isSafeStoragePath('b2baf7ac-9bbc-4c5f-a625-695497cd33fc/abc123-lease.pdf')).toBe(true);
    expect(isSafeStoragePath('llc/abc123-statement.pdf')).toBe(true);
  });

  it('rejects traversal and malformed paths', () => {
    expect(isSafeStoragePath('../secret.pdf')).toBe(false);
    expect(isSafeStoragePath('documents/../secret.pdf')).toBe(false);
    expect(isSafeStoragePath('/documents/x.pdf')).toBe(false);
    expect(isSafeStoragePath('documents\\x.pdf')).toBe(false);
    expect(isSafeStoragePath('just-a-file.pdf')).toBe(false);
    expect(isSafeStoragePath('')).toBe(false);
    expect(isSafeStoragePath(null)).toBe(false);
  });
});

describe('isUuid', () => {
  it('accepts uuids and rejects everything else', () => {
    expect(isUuid('d4ea9379-a43d-4203-a943-be60fe569c7f')).toBe(true);
    expect(isUuid('documents/d4ea9379/x.pdf')).toBe(false);
    expect(isUuid('')).toBe(false);
    expect(isUuid(null)).toBe(false);
  });
});

describe('sha256Hex', () => {
  it('matches the known digest for "abc"', async () => {
    await expect(sha256Hex(new TextEncoder().encode('abc'))).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
