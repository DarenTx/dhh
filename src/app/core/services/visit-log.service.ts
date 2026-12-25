import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { AuthenticationService } from '../auth/authentication.service';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';

/** localStorage key marking the last logged visit (user + host + day). */
export function visitLogKey(userId: string, host: string, day: string): string {
  return `dhh-visit-logged:${userId}:${host}:${day}`;
}

/** True when this user/host/day has not been logged yet on this device. */
export function shouldLogVisit(stored: string | null, key: string): boolean {
  return stored !== key;
}

/**
 * Best-effort website usage log: one app_visits row per signed-in owner
 * per day per host, so usage can be reported per person (production vs
 * staging kept apart by host). Never blocks or breaks the app: every
 * failure is swallowed, and missing providers (unit tests) disable it.
 */
@Injectable({ providedIn: 'root' })
export class VisitLogService {
  private readonly supabase = inject(SUPABASE_CLIENT, { optional: true });
  private readonly auth = inject(AuthenticationService, { optional: true });

  constructor() {
    if (!this.supabase || !this.auth || typeof window === 'undefined') return;
    this.auth.getSession().subscribe((session) => {
      const userId = session?.user?.id;
      if (userId) void this.logOnce(userId);
    });
  }

  private async logOnce(userId: string): Promise<void> {
    try {
      const host = window.location.host;
      const day = new Date().toISOString().slice(0, 10);
      const key = visitLogKey(userId, host, day);
      if (!shouldLogVisit(localStorage.getItem('dhh-visit-logged'), key)) return;
      // app_visits is newer than the generated Database types; use the
      // untyped client for this one insert until types are regenerated.
      const client = this.supabase as unknown as SupabaseClient;
      const { error } = await client.from('app_visits').insert({
        user_id: userId,
        host,
        path: window.location.pathname.slice(0, 200),
      });
      if (!error) localStorage.setItem('dhh-visit-logged', key);
    } catch {
      /* usage logging must never affect the app */
    }
  }
}
