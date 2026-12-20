import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { extractFunctionErrorMessage } from './function-error';
import { map } from 'rxjs/operators';

export type UserRole = 'admin' | 'manager' | 'view_only';

export interface UserRecord {
  user_id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly supabase = inject<SupabaseClient>(SUPABASE_CLIENT);

  getUsers(): Observable<UserRecord[]> {
    return from(
      this.supabase
        .from('user_roles')
        .select('user_id, email, first_name, last_name, avatar_url, role, is_active, created_at')
        .order('created_at')
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []) as UserRecord[];
        }),
    );
  }

  /** user_id -> display name (full name, falling back to email). */
  getUserNameMap(): Observable<Map<string, string>> {
    return this.getUsers().pipe(
      map((users) => {
        const nameMap = new Map<string, string>();
        for (const u of users) {
          const name = [u.first_name, u.last_name].filter(Boolean).join(' ');
          nameMap.set(u.user_id, name || u.email);
        }
        return nameMap;
      }),
    );
  }

  getUserName(userId: string): Observable<string | null> {
    return this.getUserNameMap().pipe(map((nameMap) => nameMap.get(userId) ?? null));
  }

  inviteUser(
    email: string,
    role: UserRole,
    firstName?: string,
    lastName?: string,
  ): Observable<void> {
    return from(
      this.supabase.functions
        .invoke('invite-user', {
          body: { email, role, first_name: firstName, last_name: lastName },
        })
        .then(async ({ error }) => {
          if (error) throw new Error(await extractFunctionErrorMessage(error));
        }),
    );
  }

  deactivateUser(userId: string): Observable<void> {
    return from(
      this.supabase
        .from('user_roles')
        .update({ is_active: false })
        .eq('user_id', userId)
        .then(({ error }) => {
          if (error) throw error;
        }),
    );
  }

  reactivateUser(userId: string): Observable<void> {
    return from(
      this.supabase
        .from('user_roles')
        .update({ is_active: true })
        .eq('user_id', userId)
        .then(({ error }) => {
          if (error) throw error;
        }),
    );
  }
}
