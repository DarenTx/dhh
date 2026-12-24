import { inject, Injectable } from '@angular/core';
import { from, Observable, switchMap } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { DocumentStorageService } from './document-storage.service';
import { fetchAllRows } from './fetch-all';
import { extractFunctionErrorMessage } from './function-error';
import { unwrap, unwrapVoid } from './unwrap';

export interface HouseDocument {
  id: string;
  title: string;
  description: string | null;
  property_id: string | null;
  storage_path: string;
  sha256?: string | null;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  is_active: boolean;
}

export interface HouseDocumentWithProperty extends HouseDocument {
  property?: { id: string; address_line1: string } | null;
}

export type CreateDocumentPayload = Pick<
  HouseDocument,
  'title' | 'description' | 'property_id' | 'storage_path'
>;

export type UpdateDocumentPayload = Partial<
  Pick<HouseDocument, 'title' | 'description' | 'property_id'>
>;

/**
 * True when the record exists but its file never reached storage (the
 * description carries the pending-upload note the complete-document-upload
 * function strips once the file is attached).
 */
export function isDocumentFilePending(doc: Pick<HouseDocument, 'description'>): boolean {
  return (doc.description ?? '').includes('file upload to storage is pending');
}

export interface HouseDocumentFile {
  id: string;
  document_id: string;
  storage_path: string;
  original_name: string;
  content_type: string;
  sort_order: number;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class DocumentService {
  private readonly supabase = inject(SUPABASE_CLIENT);
  private readonly storage = inject(DocumentStorageService);

  getAll(): Observable<HouseDocumentWithProperty[]> {
    return from(
      fetchAllRows<HouseDocumentWithProperty>((fromRow, toRow) =>
        this.supabase
          .from('documents')
          .select('*, property:properties(id, address_line1)')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .range(fromRow, toRow),
      ),
    );
  }

  getByProperty(propertyId: string): Observable<HouseDocumentWithProperty[]> {
    return from(
      fetchAllRows<HouseDocumentWithProperty>((fromRow, toRow) =>
        this.supabase
          .from('documents')
          .select('*, property:properties(id, address_line1)')
          .eq('is_active', true)
          .eq('property_id', propertyId)
          .order('created_at', { ascending: false })
          .range(fromRow, toRow),
      ),
    );
  }

  create(payload: CreateDocumentPayload): Observable<HouseDocument> {
    return from(
      this.supabase.auth.getUser().then(({ data: { user } }) => {
        if (!user) throw new Error('Not authenticated');
        return this.supabase
          .from('documents')
          .insert({ ...payload, uploaded_by: user.id })
          .select()
          .single()
          .then((result) => unwrap<HouseDocument>(result));
      }),
    );
  }

  updateMetadata(id: string, patch: UpdateDocumentPayload): Observable<void> {
    return from(this.supabase.from('documents').update(patch).eq('id', id).then(unwrapVoid));
  }

  finalizeDocumentPath(id: string, storagePath: string): Observable<void> {
    return from(
      this.supabase
        .from('documents')
        .update({ storage_path: storagePath })
        .eq('id', id)
        .then(unwrapVoid),
    );
  }

  /**
   * Attach the missing file to an existing document record through the
   * complete-document-upload Edge Function, which validates the bytes
   * (type, size, sha256 against the record) and writes under the
   * caller's JWT so RLS re-enforces manager/admin access.
   */
  completeUpload(documentId: string, file: File): Observable<void> {
    const body = new FormData();
    body.append('document_id', documentId);
    body.append('file', file);
    return from(
      this.supabase.functions
        .invoke('complete-document-upload', { body })
        .then(async ({ error }) => {
          if (error) throw new Error(await extractFunctionErrorMessage(error));
        }),
    );
  }

  addFiles(documentId: string, storagePaths: string[], files: File[]): Observable<void> {
    const rows = storagePaths.map((path, i) => ({
      document_id: documentId,
      storage_path: path,
      original_name: files[i].name,
      content_type: files[i].type,
      sort_order: i,
    }));
    return from(this.supabase.from('document_files').insert(rows).then(unwrapVoid));
  }

  delete(id: string, storagePath: string): Observable<void> {
    return this._hardDelete(id, storagePath);
  }

  private _hardDelete(id: string, storagePath: string): Observable<void> {
    return this.storage
      .deleteStorageObject(storagePath)
      .pipe(
        switchMap(() =>
          from(this.supabase.from('documents').delete().eq('id', id).then(unwrapVoid)),
        ),
      );
  }
}
