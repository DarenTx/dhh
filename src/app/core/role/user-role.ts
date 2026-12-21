/** The one definition of a user role (was defined twice, with different nullability). */
export type UserRole = 'admin' | 'manager' | 'view_only';
export type UserRoleOrNull = UserRole | null;

const ROLES: readonly string[] = ['admin', 'manager', 'view_only'];

/** User-facing role names. The database value for Owner remains `manager`. */
export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  manager: 'Owner',
  view_only: 'View only',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'Everything an Owner can do, plus invite users, change roles, and deactivate accounts.',
  manager:
    "Full day-to-day access: houses, tenants, leases, Money, hours, documents, audit, and settings. Can't manage users.",
  view_only:
    'Can look at houses, tenants (without contact details), leases, inspections, and notes, and use Ask. No Money, hours, documents, inbox, audit, or settings, and no editing.',
};

export function roleLabel(role: UserRole): string {
  return ROLE_LABELS[role];
}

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
