import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { unwrapList, unwrapVoid } from './unwrap';

export interface InboxItem {
  id: string;
  kind: string;
  title: string;
  detail: string | null;
  property_id: string | null;
  status: string;
  created_at: string;
  resolved_at: string | null;
}

@Injectable({ providedIn: 'root' })
export class InboxService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  /** Open review-queue items. Explicit columns: `payload` jsonb stays server-side. */
  getOpenItems(): Observable<InboxItem[]> {
    return from(
      this.supabase
        .from('inbox_items')
        .select('id, kind, title, detail, property_id, status, created_at, resolved_at')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .then((result) => unwrapList<InboxItem>(result)),
    );
  }

  dismissItem(id: string): Observable<void> {
    return from(
      this.supabase
        .from('inbox_items')
        .update({ status: 'dismissed', resolved_at: new Date().toISOString() })
        .eq('id', id)
        .then(unwrapVoid),
    );
  }
}
