// Chat-mode resolution and the filing sink for telegram-bot.
//
// Three modes, decided per chat id from Edge Function secrets:
//   production  chat id in TELEGRAM_ALLOWED_CHAT_IDS — answers and
//               filing exactly as before.
//   staging     chat id in TELEGRAM_STAGING_CHAT_IDS — shadow/dry-run:
//               classification and answers run, but every would-be write
//               lands in telegram_staging_events instead of the real
//               tables/storage, and the bot replies with a summary.
//   store-only  any other chat — message stored, nothing else (except
//               /chatid, which reveals only that chat's own id).
//
// Production wins if a chat id is somehow in both lists, so the staging
// list can never shadow the siblings' group. The staging list must never
// be merged into the allowed list: that would give the staging group
// full production filing.

export type ChatMode = 'production' | 'staging' | 'store-only';

export function parseChatIds(raw: string | null | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export function resolveChatMode(
  chatId: number | string,
  allowedChats: Set<string>,
  stagingChats: Set<string>,
): ChatMode {
  if (allowedChats.has(String(chatId))) return 'production';
  if (stagingChats.has(String(chatId))) return 'staging';
  return 'store-only';
}

export interface ExpenseFileResult {
  id: string | null;
  error: string | null;
}

/**
 * Every write the bot makes on a message's behalf goes through a sink.
 * The production sink performs today's inserts unchanged; the staging
 * sink records the would-be payload and collects a human summary.
 * `summary` is a short plain-language description used only by staging.
 */
export interface FilingSink {
  note(row: Record<string, unknown>, summary: string): Promise<boolean>;
  expense(
    row: Record<string, unknown>,
    summary: string,
    options?: { returnId?: boolean },
  ): Promise<ExpenseFileResult>;
  inbox(row: Record<string, unknown>, summary: string): Promise<void>;
  receiptEvidence(
    expenseId: string,
    bytes: Uint8Array,
    uploadedBy: string,
    summary: string,
  ): Promise<void>;
}

// deno-lint-ignore no-explicit-any
export function createProductionSink(supabase: any): FilingSink {
  return {
    async note(row) {
      const { error } = await supabase.from('notes').insert(row);
      if (error) {
        console.error('telegram note insert failed', String(error.message).slice(0, 200));
        return false;
      }
      return true;
    },
    async expense(row, _summary, options) {
      if (options?.returnId) {
        const { data, error } = await supabase.from('expenses').insert(row).select('id').single();
        if (error || !data?.id) {
          return { id: null, error: String(error?.message ?? 'no row') };
        }
        return { id: data.id, error: null };
      }
      const { error } = await supabase.from('expenses').insert(row);
      return { id: null, error: error ? String(error.message) : null };
    },
    async inbox(row) {
      await supabase.from('inbox_items').insert(row);
    },
    async receiptEvidence(expenseId, bytes, uploadedBy) {
      const path = `receipts/${expenseId}.jpg`;
      await supabase.storage
        .from('documents')
        .upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
      await supabase.from('expense_evidence').insert({
        expense_id: expenseId,
        storage_path: path,
        file_name: 'receipt.jpg',
        mime_type: 'image/jpeg',
        uploaded_by: uploadedBy,
      });
    },
  };
}

export interface StagingSink extends FilingSink {
  summaries: string[];
}

// deno-lint-ignore no-explicit-any
export function createStagingSink(supabase: any, chatId: number, messageId: number): StagingSink {
  const summaries: string[] = [];
  async function record(
    kind: string,
    payload: Record<string, unknown>,
    summary: string,
  ): Promise<boolean> {
    summaries.push(summary);
    const { error } = await supabase.from('telegram_staging_events').insert({
      chat_id: chatId,
      message_id: messageId,
      kind,
      payload,
    });
    if (error) {
      console.error('telegram staging event insert failed', String(error.message).slice(0, 200));
      return false;
    }
    return true;
  }
  return {
    summaries,
    async note(row, summary) {
      return record('note', row, summary);
    },
    async expense(row, summary) {
      const ok = await record('expense', row, summary);
      // A placeholder id lets the receipt flow continue to its evidence
      // step in shadow mode; it is never written anywhere real.
      return ok
        ? { id: 'staging-expense', error: null }
        : { id: null, error: 'staging event insert failed' };
    },
    async inbox(row, summary) {
      await record('inbox_item', row, summary);
    },
    async receiptEvidence(expenseId, _bytes, uploadedBy, summary) {
      await record(
        'receipt_evidence',
        {
          expense_id: expenseId,
          storage_path: `receipts/${expenseId}.jpg`,
          file_name: 'receipt.jpg',
          mime_type: 'image/jpeg',
          uploaded_by: uploadedBy,
        },
        summary,
      );
    },
  };
}

export function stagingSummaryReply(summaries: string[]): string {
  if (!summaries.length) {
    return '[STAGING] Nothing to file from that message. Nothing was written to real records.';
  }
  const lines = summaries.map((s) => `• Would file ${s}`);
  return `[STAGING]\n${lines.join('\n')}\nNothing was written to real records.`;
}

/**
 * Environment-aware Mini App button for /app.
 *
 * Telegram constraint: inline web_app buttons are available only in
 * private chats with the bot, so group entry must be a URL button to
 * the BotFather direct link, which always resolves to the registered
 * (production) URL. For the staging group the direct link carries
 * startapp=staging; the production page sees that start_param and
 * immediately redirects to the staging host, preserving the
 * tgWebAppData hash so signed initData survives and the open logs
 * host=staging.dahlheritagehomes.com. Private chat gets a native
 * web_app button straight to the right host.
 *
 * Live test 2026-12-24: the client dropped startapp on this path, so
 * /app in the staging group also records a short-lived server-side
 * intent (miniAppIntent below) and telegram-auth redirects from
 * production when it sees one. The startapp link stays as the fast
 * path when the client does pass it.
 */
export type MiniAppButton =
  { text: string; web_app: { url: string } } | { text: string; url: string };

export function miniAppButton(mode: ChatMode, isPrivate: boolean): MiniAppButton {
  const text = '🏠 Open Dahl Heritage Homes';
  if (isPrivate) {
    return {
      text,
      web_app: {
        url:
          mode === 'staging'
            ? 'https://staging.dahlheritagehomes.com/tg/'
            : 'https://dahlheritagehomes.com/tg/',
      },
    };
  }
  return {
    text,
    url:
      mode === 'staging'
        ? 'https://t.me/Dahl_Heritage_Homes_Bot/app?startapp=staging'
        : 'https://t.me/Dahl_Heritage_Homes_Bot/app',
  };
}

/** How long a staging /app intent stays live. Long enough to tap the
 *  button, short enough that a later intentional production open is
 *  not bounced to staging. */
export const MINI_APP_INTENT_TTL_MS = 5 * 60_000;

export type MiniAppIntentAction =
  | {
      kind: 'set-staging';
      row: { telegram_user_id: number; target: 'staging'; expires_at: string };
    }
  | { kind: 'clear' };

/**
 * Intent bookkeeping for /app: staging group sets a staging intent for
 * the sender; anywhere else clears the staging intent (latest /app
 * wins — the delete is scoped to target='staging' so a statement
 * money intent seeded by inbound-email survives). Returns null when
 * there is no sender id to key on.
 */
export function miniAppIntent(
  mode: ChatMode,
  senderId: number | null | undefined,
  now: Date = new Date(),
): MiniAppIntentAction | null {
  if (!senderId) return null;
  if (mode !== 'staging') return { kind: 'clear' };
  return {
    kind: 'set-staging',
    row: {
      telegram_user_id: senderId,
      target: 'staging',
      expires_at: new Date(now.getTime() + MINI_APP_INTENT_TTL_MS).toISOString(),
    },
  };
}
