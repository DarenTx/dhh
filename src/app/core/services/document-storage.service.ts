import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import {
  BUCKETS,
  SIGNED_URL_EXPIRY,
  fileExtension,
  mimeFromExt,
  moveObject,
  removeObjects,
  signedUrl,
  uploadObject,
} from './storage-primitives';

@Injectable({ providedIn: 'root' })
export class DocumentStorageService {
  private readonly supabase = inject(SUPABASE_CLIENT);
  private readonly bucket = BUCKETS.documents;

  uploadDraft(file: File): Observable<string> {
    const ext = fileExtension(file.name);
    const storagePath = `drafts/${crypto.randomUUID()}.${ext}`;
    return from(
      uploadObject(this.supabase, this.bucket, storagePath, file, {
        contentType: file.type || mimeFromExt(ext),
      }),
    );
  }

  finalizeUpload(draftPath: string, documentId: string, originalName: string): Observable<string> {
    const ext = fileExtension(originalName, draftPath.split('.').pop() ?? 'bin');
    const permanentPath = `documents/${documentId}/${crypto.randomUUID()}.${ext}`;
    return from(moveObject(this.supabase, this.bucket, draftPath, permanentPath));
  }

  deleteStorageObject(storagePath: string): Observable<void> {
    return from(removeObjects(this.supabase, this.bucket, [storagePath]));
  }

  getSignedUrl(storagePath: string): Observable<string> {
    return from(signedUrl(this.supabase, this.bucket, storagePath, SIGNED_URL_EXPIRY.document));
  }
}
