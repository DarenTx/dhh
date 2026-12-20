/**
 * Extract the server's error message from a Supabase Edge Function invoke
 * error. The FunctionsHttpError carries the response on `context`; our
 * functions return `{ error: string }` JSON. Falls back to the generic
 * client message ("Edge Function returned a non-2xx status code").
 */
export async function extractFunctionErrorMessage(error: unknown): Promise<string> {
  try {
    const body = await (error as { context?: Response }).context?.json();
    if (typeof body?.error === 'string') return body.error;
    if (typeof body?.message === 'string') return body.message;
  } catch {
    // fall through to generic message
  }
  return (error as Error)?.message ?? 'Unknown error';
}
