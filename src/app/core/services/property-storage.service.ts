import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import {
  BUCKETS,
  BucketName,
  fileExtension,
  isPdfFile,
  signedUrl,
  signedUrls,
  uploadObject,
} from './storage-primitives';

/** Lease PDFs + property cover photos (was the generically-named StorageService). */
@Injectable({ providedIn: 'root' })
export class PropertyStorageService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  uploadLeaseDocument(
    propertyId: string,
    file: File,
    leaseId?: string,
    existingPath?: string | null,
  ): Observable<string> {
    if (!isPdfFile(file)) {
      return from(Promise.reject(new Error('Only PDF files are supported for lease documents.')));
    }
    if (existingPath && !/^https?:\/\//i.test(existingPath)) {
      return from(
        uploadObject(this.supabase, BUCKETS.leaseDocuments, existingPath, file, {
          upsert: true,
          contentType: 'application/pdf',
        }),
      );
    }
    const extension = fileExtension(file.name, 'pdf');
    const path = leaseId
      ? `${propertyId}/${leaseId}/lease.${extension}`
      : `${propertyId}/draft-${crypto.randomUUID()}.${extension}`;
    return from(
      uploadObject(this.supabase, BUCKETS.leaseDocuments, path, file, {
        upsert: !!leaseId,
        contentType: 'application/pdf',
      }),
    );
  }

  uploadPropertyCoverPhoto(propertyId: string, file: File): Observable<string> {
    const path = `${propertyId}/cover.${file.name.split('.').pop()}`;
    return from(uploadObject(this.supabase, BUCKETS.propertyPhotos, path, file, { upsert: true }));
  }

  getSignedUrl(bucket: BucketName, path: string, expirySeconds = 3600): Observable<string> {
    return from(signedUrl(this.supabase, bucket, path, expirySeconds));
  }

  /** Batch signed URLs in one request (was one request per path). */
  getSignedUrls(bucket: BucketName, paths: string[], expirySeconds = 3600): Observable<string[]> {
    return from(signedUrls(this.supabase, bucket, paths, expirySeconds));
  }
}
