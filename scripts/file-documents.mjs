#!/usr/bin/env node
// File local PDFs into DahlHeritageHomes.com through the authenticated
// complete-document-upload Edge Function — never by writing storage or
// the documents table directly.
//
// Usage:
//   DHH_ACCESS_TOKEN=<your signed-in access token> \
//     node scripts/file-documents.mjs <manifest.json> [--dry-run]
//
// The access token is a normal signed-in admin/manager session token
// (the same one the app uses). It is read from the environment, sent
// only to the Supabase function URL, and never printed or stored.
// Easiest no-token alternative for a handful of files: use the
// "Attach file" button on pending documents in the app instead.
//
// Manifest: a JSON array of entries, each either completing an existing
// pending record:
//   { "document_id": "<uuid>", "file": "/path/to/invoice.pdf",
//     "sha256": "<expected hex, optional but recommended>" }
// or creating a new document:
//   { "title": "Momentum statement — May 2026", "description": "…",
//     "property_id": "<uuid or null for LLC-wide>",
//     "file": "/path/to/statement.pdf", "sha256": "<expected hex>" }
//
// Entries run sequentially. A 409 "already filed" on create is reported
// as a skip (dedupe by sha256), not a failure. Exit code is non-zero if
// any entry failed, so the run can be repeated safely — completion is
// idempotent and creates dedupe by hash.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const FUNCTION_URL =
  process.env.DHH_FUNCTION_URL ??
  'https://vmzmwdqnnnojzrjpdlnj.supabase.co/functions/v1/complete-document-upload';

const CONTENT_TYPES = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
};

const manifestPath = process.argv[2];
const dryRun = process.argv.includes('--dry-run');
if (!manifestPath) {
  console.error('usage: node scripts/file-documents.mjs <manifest.json> [--dry-run]');
  process.exit(2);
}
const token = process.env.DHH_ACCESS_TOKEN;
if (!token && !dryRun) {
  console.error('DHH_ACCESS_TOKEN is not set (signed-in admin/manager access token).');
  process.exit(2);
}

const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
if (!Array.isArray(manifest)) {
  console.error('manifest must be a JSON array');
  process.exit(2);
}

let filed = 0;
let skipped = 0;
let failed = 0;

for (const [index, entry] of manifest.entries()) {
  const label = entry.title ?? entry.document_id ?? entry.file ?? `#${index}`;
  try {
    if (!entry.file) throw new Error('entry has no "file"');
    const bytes = await readFile(entry.file);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (entry.sha256 && entry.sha256.toLowerCase() !== sha256) {
      throw new Error(`local sha256 ${sha256} does not match manifest ${entry.sha256}`);
    }
    const contentType = CONTENT_TYPES[path.extname(entry.file).toLowerCase()];
    if (!contentType) throw new Error(`unsupported file extension: ${entry.file}`);

    if (dryRun) {
      console.log(`dry-run ok: ${label} (${bytes.length} bytes, sha256 ${sha256.slice(0, 12)}…)`);
      filed++;
      continue;
    }

    const form = new FormData();
    if (entry.document_id) {
      form.append('document_id', entry.document_id);
    } else {
      if (!entry.title) throw new Error('create entries need a "title"');
      form.append('title', entry.title);
      if (entry.description) form.append('description', entry.description);
      if (entry.property_id) form.append('property_id', entry.property_id);
    }
    form.append('file', new Blob([bytes], { type: contentType }), path.basename(entry.file));

    const res = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      filed++;
      console.log(
        `filed: ${label} -> document ${body.document_id}` +
          (body.already_present ? ' (already present, idempotent)' : ''),
      );
    } else if (res.status === 409 && body.existing_document_id) {
      skipped++;
      console.log(`skip (already filed as ${body.existing_document_id}): ${label}`);
    } else {
      failed++;
      console.error(`FAILED (${res.status}): ${label} — ${body.error ?? 'unknown error'}`);
    }
  } catch (err) {
    failed++;
    console.error(`FAILED: ${label} — ${err.message}`);
  }
}

console.log(`\n${filed} filed, ${skipped} skipped as duplicates, ${failed} failed`);
process.exit(failed ? 1 : 0);
