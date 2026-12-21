import { describe, expect, it } from 'vitest';
import {
  buildInboxPayload,
  filingDecision,
  hashDecision,
  isTrustedSender,
  senderTier,
  isInlineImage,
  isSupportedType,
  parseSenderEmail,
  sha256Hex,
  verifySvixSignature,
  type Classification,
} from './capture-logic';

describe('sender trust tiers', () => {
  it('trusts Momentum addresses, with or without a display name', () => {
    expect(isTrustedSender('mgmt@okcmomentum.com')).toBe(true);
    expect(isTrustedSender('Momentum Real Estate <mgmt@okcmomentum.com>')).toBe(true);
    expect(isTrustedSender('Becca <becca@OKCMomentum.com>')).toBe(true);
  });

  it('treats other domains, subdomains, and lookalikes as unknown', () => {
    expect(isTrustedSender('mgmt@okcmomentum.com.evil.example')).toBe(false);
    expect(isTrustedSender('mgmt@mail.okcmomentum.com')).toBe(false);
    expect(isTrustedSender('someone@gmail.com')).toBe(false);
    expect(isTrustedSender('')).toBe(false);
    expect(isTrustedSender(null)).toBe(false);
  });

  it('parses the bare address', () => {
    expect(parseSenderEmail('Momentum <MGMT@okcmomentum.com>')).toBe('mgmt@okcmomentum.com');
  });

  it('assigns tiers: Momentum trusted, everyone else unknown (accepted, queued)', () => {
    expect(senderTier('mgmt@okcmomentum.com')).toBe('trusted');
    expect(senderTier('Lawyer <counsel@example-law.com>')).toBe('unknown');
    expect(senderTier('accountant@example.com')).toBe('unknown');
    expect(senderTier('')).toBe('unknown');
    expect(senderTier(null)).toBe('unknown');
  });
});

describe('inline image junk', () => {
  it('skips inline / content-id images (logos, signature art)', () => {
    expect(
      isInlineImage({
        filename: 'logo.png',
        contentType: 'image/png',
        contentDisposition: 'inline',
      }),
    ).toBe(true);
    expect(
      isInlineImage({ filename: 'logo.png', contentType: 'image/png', contentId: '<logo@x>' }),
    ).toBe(true);
  });

  it('keeps attached images and inline PDFs', () => {
    expect(
      isInlineImage({
        filename: 'photo.jpg',
        contentType: 'image/jpeg',
        contentDisposition: 'attachment',
      }),
    ).toBe(false);
    expect(
      isInlineImage({
        filename: 'lease.pdf',
        contentType: 'application/pdf',
        contentDisposition: 'inline',
        contentId: '<lease@x>',
      }),
    ).toBe(false);
  });

  it('knows bucket-supported types', () => {
    expect(isSupportedType('application/pdf')).toBe(true);
    expect(isSupportedType('image/jpeg; charset=binary')).toBe(true);
    expect(isSupportedType('application/zip')).toBe(false);
  });
});

describe('hash sightings / dedupe', () => {
  it('processes the first two sightings of a new file', () => {
    expect(hashDecision({ sightings: 1, blocklisted: false, alreadyFiledOrQueued: false })).toBe(
      'process',
    );
    expect(hashDecision({ sightings: 2, blocklisted: false, alreadyFiledOrQueued: false })).toBe(
      'process',
    );
  });

  it('auto-skips from the third sighting on', () => {
    expect(hashDecision({ sightings: 3, blocklisted: false, alreadyFiledOrQueued: false })).toBe(
      'skip-repeat',
    );
    expect(hashDecision({ sightings: 9, blocklisted: false, alreadyFiledOrQueued: false })).toBe(
      'skip-repeat',
    );
  });

  it('never duplicate-files: already filed/queued hash skips even on sighting 2', () => {
    expect(hashDecision({ sightings: 2, blocklisted: false, alreadyFiledOrQueued: true })).toBe(
      'skip-duplicate',
    );
  });

  it('blocklist wins over everything', () => {
    expect(hashDecision({ sightings: 1, blocklisted: true, alreadyFiledOrQueued: false })).toBe(
      'skip-blocklisted',
    );
  });
});

const base: Classification = {
  kind: 'invoice',
  isDocument: true,
  confidence: 0.95,
  scope: 'house',
  propertyId: 'prop-1',
};

describe('filing decision', () => {
  it('drops junk and non-documents', () => {
    expect(filingDecision({ ...base, kind: 'junk' }, true, 'trusted').action).toBe('drop-junk');
    expect(filingDecision({ ...base, isDocument: false }, true, 'trusted').action).toBe(
      'drop-junk',
    );
  });

  it('auto-files a confident house document when the flag is on', () => {
    expect(filingDecision(base, true, 'trusted').action).toBe('file-house-document');
  });

  it('auto-files a confident LLC-wide document with no house', () => {
    const decision = filingDecision(
      { ...base, kind: 'insurance', scope: 'llc', propertyId: null },
      true,
      'trusted',
    );
    expect(decision.action).toBe('file-llc-document');
  });

  it('queues confident documents while the rollout flag is off, flagged would_auto_file', () => {
    const house = filingDecision(base, false, 'trusted');
    expect(house.action).toBe('queue-inbox');
    expect(house.wouldAutoFile).toBe(true);
    const llc = filingDecision({ ...base, scope: 'llc', propertyId: null }, false, 'trusted');
    expect(llc.action).toBe('queue-inbox');
    expect(llc.wouldAutoFile).toBe(true);
  });

  it('queues below-threshold, unmatched-house, and unknown-scope documents', () => {
    expect(filingDecision({ ...base, confidence: 0.84 }, true, 'trusted').action).toBe(
      'queue-inbox',
    );
    expect(filingDecision({ ...base, confidence: 0.84 }, true, 'trusted').wouldAutoFile).toBe(
      false,
    );
    expect(filingDecision({ ...base, propertyId: null }, true, 'trusted').action).toBe(
      'queue-inbox',
    );
    expect(filingDecision({ ...base, scope: null }, true, 'trusted').action).toBe('queue-inbox');
  });

  it('leases and statements are exempt from the rollout flag', () => {
    const lease: Classification = { ...base, kind: 'lease', leaseReady: true };
    expect(filingDecision(lease, false, 'trusted').action).toBe('create-lease');
    expect(
      filingDecision(
        { ...base, kind: 'statement', scope: 'llc', propertyId: null },
        false,
        'trusted',
      ).action,
    ).toBe('parse-statement');
  });

  it('unknown senders always queue — documents, leases, and statements alike', () => {
    // Confident house document, auto-file on: still queues.
    const doc = filingDecision(base, true, 'unknown');
    expect(doc.action).toBe('queue-inbox');
    expect(doc.wouldAutoFile).toBe(false);
    expect(doc.reason).toContain('unknown sender');
    // Confident LLC document: queues.
    expect(
      filingDecision({ ...base, scope: 'llc', propertyId: null }, true, 'unknown').action,
    ).toBe('queue-inbox');
    // Complete confident lease: no auto-create.
    expect(
      filingDecision({ ...base, kind: 'lease', leaseReady: true }, true, 'unknown').action,
    ).toBe('queue-inbox');
    // Statement: no auto-parse.
    expect(
      filingDecision(
        { ...base, kind: 'statement', scope: 'llc', propertyId: null },
        true,
        'unknown',
      ).action,
    ).toBe('queue-inbox');
  });

  it('unknown-sender junk still drops (junk filter applies to both tiers)', () => {
    expect(filingDecision({ ...base, kind: 'junk' }, true, 'unknown').action).toBe('drop-junk');
    expect(filingDecision({ ...base, isDocument: false }, true, 'unknown').action).toBe(
      'drop-junk',
    );
  });

  it('incomplete or unconfident leases queue for review', () => {
    expect(
      filingDecision({ ...base, kind: 'lease', leaseReady: false }, true, 'trusted').action,
    ).toBe('queue-inbox');
    expect(
      filingDecision({ ...base, kind: 'lease', leaseReady: true, confidence: 0.5 }, true, 'trusted')
        .action,
    ).toBe('queue-inbox');
  });
});

describe('inbox payload contract', () => {
  it('carries every contract field with null defaults', () => {
    const payload = buildInboxPayload({
      kind: 'invoice',
      title: 'Plumbing invoice',
      contentType: 'application/pdf',
      originalName: 'invoice.pdf',
      from: 'mgmt@okcmomentum.com',
      subject: 'Invoice',
    });
    expect(payload).toEqual({
      kind: 'invoice',
      title: 'Plumbing invoice',
      summary: null,
      confidence: null,
      property_id: null,
      property_address: null,
      scope: null,
      storage_path: null,
      bucket: 'documents',
      content_type: 'application/pdf',
      original_name: 'invoice.pdf',
      sha256: null,
      error: null,
      from: 'mgmt@okcmomentum.com',
      subject: 'Invoice',
      would_auto_file: false,
      sender_trusted: false,
    });
  });
});

describe('svix verification', () => {
  const secretBytes = new Uint8Array(32).fill(7);
  const secret = `whsec_${btoa(String.fromCharCode(...secretBytes))}`;
  const body = '{"type":"email.received","data":{"email_id":"abc"}}';
  const timestamp = 1_800_000_000;

  async function sign(id: string, ts: number, payload: string): Promise<string> {
    const key = await crypto.subtle.importKey(
      'raw',
      secretBytes as BufferSource,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const mac = new Uint8Array(
      await crypto.subtle.sign(
        'HMAC',
        key,
        new TextEncoder().encode(`${id}.${ts}.${payload}`) as BufferSource,
      ),
    );
    return `v1,${btoa(String.fromCharCode(...mac))}`;
  }

  it('accepts a correctly signed, fresh webhook', async () => {
    const signature = await sign('msg_1', timestamp, body);
    await expect(
      verifySvixSignature({
        secret,
        svixId: 'msg_1',
        svixTimestamp: String(timestamp),
        svixSignature: signature,
        rawBody: body,
        nowSeconds: timestamp + 60,
      }),
    ).resolves.toBe(true);
  });

  it('rejects a tampered body, stale timestamp, and missing headers', async () => {
    const signature = await sign('msg_1', timestamp, body);
    const common = {
      secret,
      svixId: 'msg_1',
      svixTimestamp: String(timestamp),
      svixSignature: signature,
      nowSeconds: timestamp,
    };
    await expect(verifySvixSignature({ ...common, rawBody: `${body} ` })).resolves.toBe(false);
    await expect(
      verifySvixSignature({ ...common, rawBody: body, nowSeconds: timestamp + 3600 }),
    ).resolves.toBe(false);
    await expect(
      verifySvixSignature({ ...common, rawBody: body, svixSignature: null }),
    ).resolves.toBe(false);
  });
});

describe('sha256Hex', () => {
  it('matches the known digest of "abc"', async () => {
    await expect(sha256Hex(new TextEncoder().encode('abc'))).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
