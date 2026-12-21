import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { unwrap, unwrapList, unwrapVoid } from './unwrap';
import {
  BUCKETS,
  fileExtension,
  mimeFromExt,
  removeObjects,
  signedUrl,
  signedUrls,
  uploadObject,
} from './storage-primitives';

export interface ExpenseEvidence {
  id: string;
  expense_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  uploaded_by: string | null;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class ExpenseEvidenceService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  private readonly bucket = BUCKETS.expenseEvidence;

  getEvidenceForExpense(expenseId: string): Observable<ExpenseEvidence[]> {
    return from(
      this.supabase
        .from('expense_evidence')
        .select('*')
        .eq('expense_id', expenseId)
        .order('created_at', { ascending: true })
        .then((result) => unwrapList<ExpenseEvidence>(result)),
    );
  }

  uploadEvidence(expenseId: string, file: File): Observable<ExpenseEvidence> {
    const storagePath = `${expenseId}/${crypto.randomUUID()}.${file.name.split('.').pop()}`;
    return from(
      (async () => {
        const path = await uploadObject(this.supabase, this.bucket, storagePath, file);
        return unwrap<ExpenseEvidence>(
          await this.supabase
            .from('expense_evidence')
            .insert({
              expense_id: expenseId,
              storage_path: path,
              file_name: file.name,
              mime_type: file.type,
            })
            .select()
            .single(),
        );
      })(),
    );
  }

  uploadDraftEvidence(file: File): Observable<string> {
    const ext = fileExtension(file.name);
    const storagePath = `draft/${crypto.randomUUID()}.${ext}`;
    return from(
      uploadObject(this.supabase, this.bucket, storagePath, file, {
        contentType: file.type || mimeFromExt(ext),
      }),
    );
  }

  deleteEvidence(id: string, storagePath: string): Observable<void> {
    return from(
      (async () => {
        await removeObjects(this.supabase, this.bucket, [storagePath]);
        unwrapVoid(await this.supabase.from('expense_evidence').delete().eq('id', id));
      })(),
    );
  }

  deleteStorageObject(storagePath: string): Observable<void> {
    return from(removeObjects(this.supabase, this.bucket, [storagePath]));
  }

  getSignedUrl(storagePath: string, expirySeconds = 3600): Observable<string> {
    return from(signedUrl(this.supabase, this.bucket, storagePath, expirySeconds));
  }

  getSignedUrls(storagePaths: string[], expirySeconds = 3600): Observable<string[]> {
    return from(signedUrls(this.supabase, this.bucket, storagePaths, expirySeconds));
  }
}
