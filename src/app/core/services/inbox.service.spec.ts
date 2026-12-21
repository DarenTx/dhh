import { TestBed } from '@angular/core/testing';
import { describe, it, expect, vi } from 'vitest';
import { firstValueFrom } from 'rxjs';
import {
  buildDocumentRow,
  confidencePercent,
  filedStoragePath,
  InboxItem,
  InboxService,
  isImagePayload,
  isMissingSchemaError,
  parseAutoFileValue,
  parseInboxPayload,
} from './inbox.service';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';

interface Call {
  table: string;
  op: string;
  payload?: unknown;
  eq: unknown[][];
}

/**
 * Fake Supabase client: each `table:op` resolves queued results in
 * order; storage move/remove/sign are stubbed per test.
 */
function makeSupabase(queued: Record<string, { data: unknown; error: unknown }[]>) {
  const calls: Call[] = [];
  const storageCalls: { bucket: string; op: string; args: unknown[] }[] = [];
  const storageResults: Record<string, { data: unknown; error: unknown }> = {
    move: { data: {}, error: null },
    remove: { data: [], error: null },
    createSignedUrl: { data: { signedUrl: 'https://example.test/signed' }, error: null },
  };

  const nextResult = (table: string, op: string) =>
    queued[`${table}:${op}`]?.shift() ?? { data: null, error: null };

  const client = {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } } })),
    },
    from: vi.fn((table: string) => {
      const call: Call = { table, op: 'select', eq: [] };
      calls.push(call);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder: any = {};
      for (const method of ['select', 'order']) {
        builder[method] = vi.fn(() => builder);
      }
      builder.eq = vi.fn((...args: unknown[]) => {
        call.eq.push(args);
        return builder;
      });
      builder.insert = vi.fn((payload: unknown) => {
        call.op = 'insert';
        call.payload = payload;
        return builder;
      });
      builder.update = vi.fn((payload: unknown) => {
        call.op = 'update';
        call.payload = payload;
        return builder;
      });
      builder.single = vi.fn(() => Promise.resolve(nextResult(table, call.op)));
      builder.maybeSingle = vi.fn(() => Promise.resolve(nextResult(table, call.op)));
      builder.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(nextResult(table, call.op)).then(resolve, reject);
      return builder;
    }),
    storage: {
      from: vi.fn((bucket: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api: any = {};
        for (const op of ['move', 'remove', 'createSignedUrl']) {
          api[op] = vi.fn((...args: unknown[]) => {
            storageCalls.push({ bucket, op, args });
            return Promise.resolve(storageResults[op]);
          });
        }
        return api;
      }),
    },
  };
  return { client, calls, storageCalls, storageResults };
}

function makeService(queued: Record<string, { data: unknown; error: unknown }[]>) {
  const fake = makeSupabase(queued);
  TestBed.configureTestingModule({
    providers: [{ provide: SUPABASE_CLIENT, useValue: fake.client }],
  });
  return { service: TestBed.inject(InboxService), ...fake };
}

const item: InboxItem = {
  id: 'item-1',
  kind: 'document',
  title: 'Water bill',
  detail: null,
  property_id: 'prop-1',
  payload: parseInboxPayload({
    kind: 'utility_bill',
    title: 'Water bill — 410 N Mustang Rd',
    summary: 'March water bill, $84.12.',
    confidence: 0.92,
    property_id: 'prop-1',
    property_address: '410 N Mustang Rd',
    scope: 'house',
    storage_path: 'unfiled/abc-water.pdf',
    bucket: 'documents',
    content_type: 'application/pdf',
    original_name: 'water.pdf',
    sha256: 'deadbeef',
    from: 'mgmt@okcmomentum.com',
    subject: 'March bills',
  }),
  status: 'open',
  created_at: '2026-12-20T12:00:00Z',
  resolved_at: null,
};

describe('inbox payload parsing', () => {
  it('parses a full contract payload', () => {
    expect(item.payload).toMatchObject({
      kind: 'utility_bill',
      confidence: 0.92,
      scope: 'house',
      storage_path: 'unfiled/abc-water.pdf',
      sha256: 'deadbeef',
    });
  });

  it('defaults missing and mistyped fields to null', () => {
    const payload = parseInboxPayload({
      title: 42,
      confidence: 'high',
      scope: 'garage',
      storage_path: '   ',
    });
    expect(payload.title).toBeNull();
    expect(payload.confidence).toBeNull();
    expect(payload.scope).toBeNull();
    expect(payload.storage_path).toBeNull();
    expect(payload.sender_trusted).toBeNull();
    expect(parseInboxPayload({ sender_trusted: false }).sender_trusted).toBe(false);
    expect(parseInboxPayload({ sender_trusted: true }).sender_trusted).toBe(true);
    expect(parseInboxPayload({ sender_trusted: 'yes' }).sender_trusted).toBeNull();
    expect(parseInboxPayload(null).kind).toBeNull();
    expect(parseInboxPayload('nope').error).toBeNull();
  });

  it('normalizes confidence from either scale', () => {
    expect(confidencePercent(0.92)).toBe(92);
    expect(confidencePercent(92)).toBe(92);
    expect(confidencePercent(1)).toBe(100);
    expect(confidencePercent(null)).toBeNull();
  });

  it('detects images by content type, then extension', () => {
    expect(isImagePayload({ content_type: 'image/png', original_name: 'x.pdf' })).toBe(true);
    expect(isImagePayload({ content_type: null, original_name: 'photo.JPG' })).toBe(true);
    expect(isImagePayload({ content_type: 'application/pdf', original_name: 'x.pdf' })).toBe(false);
  });

  it('computes filed storage paths only out of unfiled/', () => {
    expect(filedStoragePath('unfiled/abc.pdf', 'prop-1')).toBe('houses/prop-1/abc.pdf');
    expect(filedStoragePath('unfiled/abc.pdf', null)).toBe('llc/abc.pdf');
    expect(filedStoragePath('documents/doc-1/abc.pdf', 'prop-1')).toBeNull();
    expect(filedStoragePath(null, 'prop-1')).toBeNull();
  });

  it('builds the documents row, sha256 only when known', () => {
    const base = {
      title: ' Water bill ',
      summary: 'March.',
      propertyId: 'prop-1',
      storagePath: 'unfiled/abc.pdf',
      uploadedBy: 'user-1',
    };
    expect(buildDocumentRow({ ...base, sha256: 'deadbeef' })).toMatchObject({
      title: 'Water bill',
      description: 'March.',
      property_id: 'prop-1',
      sha256: 'deadbeef',
    });
    expect(buildDocumentRow({ ...base, sha256: null })).not.toHaveProperty('sha256');
  });

  it('parses auto-file values and missing-schema errors', () => {
    expect(parseAutoFileValue(false)).toBe(false);
    expect(parseAutoFileValue({ enabled: true })).toBe(true);
    expect(parseAutoFileValue('yes')).toBeNull();
    expect(
      isMissingSchemaError({ code: 'PGRST204', message: "Could not find 'sha256'" }, 'sha256'),
    ).toBe(true);
    expect(isMissingSchemaError({ code: '23505', message: 'duplicate key' }, 'sha256')).toBe(false);
  });
});

describe('InboxService filing', () => {
  it('inserts the document, moves the file, and resolves the item', async () => {
    const { service, calls, storageCalls } = makeService({
      'documents:insert': [{ data: { id: 'doc-1' }, error: null }],
    });

    await firstValueFrom(service.fileItem(item, { title: 'Water bill', propertyId: 'prop-1' }));

    const insert = calls.find((c) => c.table === 'documents' && c.op === 'insert')!;
    expect(insert.payload).toMatchObject({
      title: 'Water bill',
      description: 'March water bill, $84.12.',
      property_id: 'prop-1',
      storage_path: 'unfiled/abc-water.pdf',
      sha256: 'deadbeef',
      uploaded_by: 'user-1',
    });
    expect(storageCalls).toContainEqual({
      bucket: 'documents',
      op: 'move',
      args: ['unfiled/abc-water.pdf', 'houses/prop-1/abc-water.pdf'],
    });
    const docUpdate = calls.find((c) => c.table === 'documents' && c.op === 'update')!;
    expect(docUpdate.payload).toEqual({ storage_path: 'houses/prop-1/abc-water.pdf' });
    const resolve = calls.find((c) => c.table === 'inbox_items' && c.op === 'update')!;
    expect(resolve.payload).toMatchObject({ status: 'resolved' });
  });

  it('files LLC-wide and survives a failed storage move', async () => {
    const { service, calls, storageResults } = makeService({
      'documents:insert': [{ data: { id: 'doc-1' }, error: null }],
    });
    storageResults['move'] = { data: null, error: new Error('move denied') };

    await firstValueFrom(service.fileItem(item, { title: 'Insurance', propertyId: null }));

    const insert = calls.find((c) => c.table === 'documents' && c.op === 'insert')!;
    expect(insert.payload).toMatchObject({ property_id: null });
    // No path update after a failed move; the item still resolves.
    expect(calls.some((c) => c.table === 'documents' && c.op === 'update')).toBe(false);
    expect(calls.some((c) => c.table === 'inbox_items' && c.op === 'update')).toBe(true);
  });

  it('retries without sha256 when that column has not landed yet', async () => {
    const { service, calls } = makeService({
      'documents:insert': [
        {
          data: null,
          error: { code: 'PGRST204', message: "Could not find the 'sha256' column" },
        },
        { data: { id: 'doc-1' }, error: null },
      ],
    });

    await firstValueFrom(service.fileItem(item, { title: 'Water bill', propertyId: 'prop-1' }));

    const inserts = calls.filter((c) => c.table === 'documents' && c.op === 'insert');
    expect(inserts).toHaveLength(2);
    expect(inserts[1].payload).not.toHaveProperty('sha256');
  });
});

describe('InboxService dismiss + auto-file', () => {
  it('blocklists, deletes the stored file, and dismisses', async () => {
    const { service, calls, storageCalls } = makeService({
      'attachment_hashes:update': [{ data: [{ sha256: 'deadbeef' }], error: null }],
    });

    await firstValueFrom(service.dismissItem(item, { blocklist: true }));

    const blocklist = calls.find((c) => c.table === 'attachment_hashes')!;
    expect(blocklist).toMatchObject({ op: 'update', payload: { blocklisted: true } });
    expect(blocklist.eq).toContainEqual(['sha256', 'deadbeef']);
    expect(storageCalls).toContainEqual({
      bucket: 'documents',
      op: 'remove',
      args: [['unfiled/abc-water.pdf']],
    });
    const dismiss = calls.find((c) => c.table === 'inbox_items')!;
    expect(dismiss.payload).toMatchObject({ status: 'dismissed' });
  });

  it('creates the blocklist row when no sighting exists yet', async () => {
    const { service, calls } = makeService({
      'attachment_hashes:update': [{ data: [], error: null }],
    });

    await firstValueFrom(service.dismissItem(item, { blocklist: true }));

    const insert = calls.find((c) => c.table === 'attachment_hashes' && c.op === 'insert')!;
    expect(insert.payload).toEqual({ sha256: 'deadbeef', blocklisted: true, sightings: 1 });
  });

  it('reads auto-file, degrading to null when the table is missing', async () => {
    const ok = makeService({
      'capture_settings:select': [{ data: { value: false }, error: null }],
    });
    await expect(firstValueFrom(ok.service.getAutoFile())).resolves.toBe(false);

    TestBed.resetTestingModule();
    const missing = makeService({
      'capture_settings:select': [
        { data: null, error: { code: 'PGRST205', message: 'capture_settings not found' } },
      ],
    });
    await expect(firstValueFrom(missing.service.getAutoFile())).resolves.toBeNull();
  });

  it('updates the auto-file row and errors when it does not exist', async () => {
    const { service, calls } = makeService({
      'capture_settings:update': [{ data: [{ key: 'document_auto_file' }], error: null }],
    });
    await firstValueFrom(service.setAutoFile(true));
    expect(calls[0]).toMatchObject({ table: 'capture_settings', payload: { value: true } });
    expect(calls[0].eq).toContainEqual(['key', 'document_auto_file']);

    TestBed.resetTestingModule();
    const empty = makeService({
      'capture_settings:update': [{ data: [], error: null }],
    });
    await expect(firstValueFrom(empty.service.setAutoFile(true))).rejects.toThrow(
      'not available yet',
    );
  });
});
