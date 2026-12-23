import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { unwrap, unwrapList, unwrapVoid } from './unwrap';

export type NoteEntityType = 'property' | 'tenant' | 'lease';

export interface Note {
  id: string;
  property_id: string | null;
  tenant_id: string | null;
  lease_id: string | null;
  content: string;
  is_active: boolean;
  created_by: string | null;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
}

@Injectable({ providedIn: 'root' })
export class NotesService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  getNotes(entityType: NoteEntityType, entityId: string): Observable<Note[]> {
    const column = `${entityType}_id` as 'property_id' | 'tenant_id' | 'lease_id';
    return from(
      this.supabase
        .from('notes')
        .select('*')
        .eq(column, entityId)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .then((result) => unwrapList<Note>(result)),
    );
  }

  createNote(
    entityType: NoteEntityType,
    entityId: string,
    content: string,
    authorEmail: string,
  ): Observable<Note> {
    return from(
      this.supabase
        .from('notes')
        .insert({
          property_id: entityType === 'property' ? entityId : null,
          tenant_id: entityType === 'tenant' ? entityId : null,
          lease_id: entityType === 'lease' ? entityId : null,
          content,
          created_by_email: authorEmail,
        })
        .select()
        .single()
        .then((result) => unwrap<Note>(result)),
    );
  }

  /** LLC-wide notes: no house/tenant/lease parent. Admin/manager only (RLS). */
  getLlcNotes(limit?: number): Observable<Note[]> {
    let query = this.supabase
      .from('notes')
      .select('*')
      .is('property_id', null)
      .is('tenant_id', null)
      .is('lease_id', null)
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (limit) query = query.limit(limit);
    return from(query.then((result) => unwrapList<Note>(result)));
  }

  createLlcNote(content: string, authorEmail: string): Observable<Note> {
    return from(
      this.supabase
        .from('notes')
        .insert({
          property_id: null,
          tenant_id: null,
          lease_id: null,
          content,
          created_by_email: authorEmail,
        })
        .select()
        .single()
        .then((result) => unwrap<Note>(result)),
    );
  }

  updateNoteContent(id: string, content: string): Observable<Note> {
    return from(
      this.supabase
        .from('notes')
        .update({ content })
        .eq('id', id)
        .select()
        .single()
        .then((result) => unwrap<Note>(result)),
    );
  }

  /** Notes are never hard-deleted — only deactivated. */
  deactivateNote(id: string): Observable<void> {
    return from(
      this.supabase.from('notes').update({ is_active: false }).eq('id', id).then(unwrapVoid),
    );
  }
}
