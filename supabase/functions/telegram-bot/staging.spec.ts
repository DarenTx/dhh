import { describe, expect, it, vi } from 'vitest';
import {
  createProductionSink,
  createStagingSink,
  parseChatIds,
  resolveChatMode,
  miniAppButton,
  miniAppIntent,
  stagingSummaryReply,
} from './staging';

const PROD = '-5326052912';
const STAGING = '-1006051051288';

describe('parseChatIds', () => {
  it('parses comma lists with spaces and empties', () => {
    expect(parseChatIds(`${PROD}, ${STAGING},`)).toEqual(new Set([PROD, STAGING]));
    expect(parseChatIds('')).toEqual(new Set());
    expect(parseChatIds(undefined)).toEqual(new Set());
    expect(parseChatIds(null)).toEqual(new Set());
  });
});

describe('resolveChatMode', () => {
  it('allowlisted chat is production', () => {
    expect(resolveChatMode(Number(PROD), parseChatIds(PROD), parseChatIds(STAGING))).toBe(
      'production',
    );
  });

  it('staging-listed chat is staging, never production', () => {
    expect(resolveChatMode(Number(STAGING), parseChatIds(PROD), parseChatIds(STAGING))).toBe(
      'staging',
    );
  });

  it('unlisted chat is store-only', () => {
    expect(resolveChatMode(-999, parseChatIds(PROD), parseChatIds(STAGING))).toBe('store-only');
    expect(resolveChatMode(Number(STAGING), parseChatIds(PROD), parseChatIds(''))).toBe(
      'store-only',
    );
  });

  it('production wins if a chat is in both lists', () => {
    expect(resolveChatMode(Number(PROD), parseChatIds(PROD), parseChatIds(PROD))).toBe(
      'production',
    );
  });
});

function fakeSupabase() {
  const inserts: { table: string; row: unknown }[] = [];
  const uploads: { bucket: string; path: string }[] = [];
  const supabase = {
    from(table: string) {
      return {
        insert(row: unknown) {
          inserts.push({ table, row });
          return {
            select: () => ({
              single: async () => ({ data: { id: 'exp-1' }, error: null }),
            }),
            then: (resolve: (v: unknown) => void) => resolve({ error: null }),
          };
        },
      };
    },
    storage: {
      from(bucket: string) {
        return {
          upload: async (path: string) => {
            uploads.push({ bucket, path });
            return { error: null };
          },
        };
      },
    },
  };
  return { supabase, inserts, uploads };
}

describe('production sink', () => {
  it('writes notes, expenses, inbox cards, and receipt evidence to real tables', async () => {
    const { supabase, inserts, uploads } = fakeSupabase();
    const sink = createProductionSink(supabase);
    await expect(sink.note({ content: 'x' }, 'a note')).resolves.toBe(true);
    await expect(sink.expense({ amount: 5 }, 'an expense', { returnId: true })).resolves.toEqual({
      id: 'exp-1',
      error: null,
    });
    await sink.inbox({ kind: 'telegram_expense' }, 'an inbox card');
    await sink.receiptEvidence('exp-1', new Uint8Array([1]), 'user-1', 'evidence');
    expect(inserts.map((i) => i.table)).toEqual([
      'notes',
      'expenses',
      'inbox_items',
      'expense_evidence',
    ]);
    expect(uploads).toEqual([{ bucket: 'documents', path: 'receipts/exp-1.jpg' }]);
  });
});

describe('staging sink', () => {
  it('writes only telegram_staging_events and collects summaries', async () => {
    const { supabase, inserts, uploads } = fakeSupabase();
    const sink = createStagingSink(supabase, Number(STAGING), 42);
    await expect(sink.note({ content: 'x' }, 'a note for 512')).resolves.toBe(true);
    const expense = await sink.expense({ amount: 5 }, 'an expense', { returnId: true });
    expect(expense.error).toBeNull();
    await sink.inbox({ kind: 'telegram_expense' }, 'an inbox card');
    await sink.receiptEvidence(expense.id!, new Uint8Array([1]), 'user-1', 'receipt evidence');
    expect(inserts.map((i) => i.table)).toEqual([
      'telegram_staging_events',
      'telegram_staging_events',
      'telegram_staging_events',
      'telegram_staging_events',
    ]);
    expect(uploads).toEqual([]);
    expect(inserts[0].row).toMatchObject({
      chat_id: Number(STAGING),
      message_id: 42,
      kind: 'note',
      payload: { content: 'x' },
    });
    expect(sink.summaries).toHaveLength(4);
  });

  it('reports failure when the staging event insert fails', async () => {
    const supabase = {
      from: () => ({
        insert: () => Promise.resolve({ error: { message: 'boom' } }),
      }),
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const sink = createStagingSink(supabase, Number(STAGING), 1);
    await expect(sink.note({ content: 'x' }, 'a note')).resolves.toBe(false);
    const expense = await sink.expense({ amount: 5 }, 'an expense');
    expect(expense.id).toBeNull();
    expect(expense.error).toBeTruthy();
  });
});

describe('stagingSummaryReply', () => {
  it('lists would-file items and says nothing real was written', () => {
    const reply = stagingSummaryReply(['a note for 512 S 3rd St', 'an expense of $5']);
    expect(reply).toContain('[STAGING]');
    expect(reply).toContain('Would file a note for 512 S 3rd St');
    expect(reply).toContain('Nothing was written to real records.');
  });

  it('says nothing to file when empty', () => {
    expect(stagingSummaryReply([])).toContain('Nothing to file');
  });
});

describe('miniAppButton', () => {
  it('staging group opens staging via startapp deep link (web_app buttons are private-only)', () => {
    expect(miniAppButton('staging', false)).toEqual({
      text: '🏠 Open Dahl Heritage Homes',
      url: 'https://t.me/Dahl_Heritage_Homes_Bot/app?startapp=staging',
    });
  });
  it('family group opens production via direct link', () => {
    expect(miniAppButton('production', false)).toEqual({
      text: '🏠 Open Dahl Heritage Homes',
      url: 'https://t.me/Dahl_Heritage_Homes_Bot/app',
    });
  });
  it('private chat gets a native web_app button to production', () => {
    expect(miniAppButton('production', true)).toEqual({
      text: '🏠 Open Dahl Heritage Homes',
      web_app: { url: 'https://dahlheritagehomes.com/tg/' },
    });
  });
  it('private staging context gets a native web_app button to staging', () => {
    expect(miniAppButton('staging', true)).toEqual({
      text: '🏠 Open Dahl Heritage Homes',
      web_app: { url: 'https://staging.dahlheritagehomes.com/tg/' },
    });
  });
});

describe('miniAppIntent', () => {
  const now = new Date('2026-12-24T22:02:00Z');

  it('staging /app sets a 5-minute staging intent for the sender', () => {
    expect(miniAppIntent('staging', 7379766709, now)).toEqual({
      kind: 'set-staging',
      row: {
        telegram_user_id: 7379766709,
        target: 'staging',
        expires_at: '2026-12-24T22:07:00.000Z',
      },
    });
  });

  it('production /app clears any intent (latest /app wins)', () => {
    expect(miniAppIntent('production', 7379766709, now)).toEqual({ kind: 'clear' });
  });

  it('no sender id means no intent bookkeeping', () => {
    expect(miniAppIntent('staging', null, now)).toBeNull();
    expect(miniAppIntent('staging', undefined, now)).toBeNull();
  });
});
