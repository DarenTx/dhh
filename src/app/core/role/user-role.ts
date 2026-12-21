/** The one definition of a user role (was defined twice, with different nullability). */
export type UserRole = 'admin' | 'manager' | 'view_only';
export type UserRoleOrNull = UserRole | null;

const ROLES: readonly string[] = ['admin', 'manager', 'view_only'];

/** Decode a JWT payload without verifying (client-side UX only; RLS enforces). */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Role from a Supabase session's access token, or null. */
export function roleFromSession(session: unknown): UserRoleOrNull {
  const token = (session as { access_token?: string } | null)?.access_token;
  if (!token) return null;
  const payload = decodeJwtPayload(token);
  const metadata = payload?.['app_metadata'] as { role?: unknown } | undefined;
  const role = metadata?.role;
  return typeof role === 'string' && ROLES.includes(role) ? (role as UserRole) : null;
}
