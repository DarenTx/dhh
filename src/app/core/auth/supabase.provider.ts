import { InjectionToken, makeEnvironmentProviders } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';
import { Database } from '../database.types';

/**
 * Typed Supabase client. Regenerate ../database.types.ts after schema
 * changes: GET /v1/projects/{ref}/types/typescript?included_schemas=public
 * via the Supabase Management API (see custom.supabase connector).
 */
export type TypedSupabaseClient = SupabaseClient<Database>;

export const SUPABASE_CLIENT = new InjectionToken<TypedSupabaseClient>('SUPABASE_CLIENT');

export function provideSupabase() {
  return makeEnvironmentProviders([
    {
      provide: SUPABASE_CLIENT,
      useFactory: () =>
        createClient<Database>(environment.supabase.url, environment.supabase.anonKey, {
          auth: {
            flowType: 'pkce',
            storage: localStorage,
            detectSessionInUrl: false,
          },
        }),
    },
  ]);
}
