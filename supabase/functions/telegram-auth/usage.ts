// Pure Mini App usage-row builder (unit-tested). One row per successful
// telegram-auth so opens can be reported per person. start_param is
// truncated: it is a short deep-link token by design, never free text
// worth storing whole.
export interface MiniAppOpenRow {
  telegram_user_id: number;
  user_id: string;
  display_name: string;
  start_param: string | null;
}

export function miniAppOpenRow(
  telegramUserId: number,
  userId: string,
  displayName: string,
  startParam: string | null,
): MiniAppOpenRow {
  const trimmed = startParam?.trim() ? startParam.trim().slice(0, 64) : null;
  return {
    telegram_user_id: telegramUserId,
    user_id: userId,
    display_name: displayName,
    start_param: trimmed,
  };
}
