import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';

@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly supabase = inject<SupabaseClient>(SUPABASE_CLIENT);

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
        this.supabase.storage
          .from('lease-documents')
          .upload(existingPath, file, { upsert: true, contentType: 'application/pdf' })
          .then(({ data, error }) => {
            if (error) throw error;
            return data!.path;
          }),
      );
    }

    const extension = file.name.includes('.') ? file.name.split('.').pop() : 'pdf';
    const path = leaseId
      ? `${propertyId}/${leaseId}/lease.${extension}`
      : `${propertyId}/draft-${crypto.randomUUID()}.${extension}`;

    return from(
      this.supabase.storage
        .from('lease-documents')
        .upload(path, file, { upsert: !!leaseId, contentType: 'application/pdf' })
        .then(({ data, error }) => {
          if (error) throw error;
          return data!.path;
        }),
    );
  }

  uploadPropertyCoverPhoto(propertyId: string, file: File): Observable<string> {
    const ext = file.name.split('.').pop();
    const path = `${propertyId}/cover.${ext}`;
    return from(
      this.supabase.storage
        .from('property-photos')
        .upload(path, file, { upsert: true })
        .then(({ data, error }) => {
          if (error) throw error;
          return data!.path;
        }),
    );
  }

  deletePropertyCoverPhoto(path: string): Observable<void> {
    return from(
      this.supabase.storage
        .from('property-photos')
        .remove([path])
        .then(({ error }) => {
          if (error) throw error;
        }),
    );
  }

  getSignedUrl(bucket: string, path: string, expirySeconds = 3600): Observable<string> {
    return from(
      this.supabase.storage
        .from(bucket)
        .createSignedUrl(path, expirySeconds)
        .then(({ data, error }) => {
          if (error) throw error;
          return data!.signedUrl;
        }),
    );
  }

  /** Batch signed URLs in one request (was one request per path). */
  getSignedUrls(bucket: string, paths: string[], expirySeconds = 3600): Observable<string[]> {
    if (paths.length === 0) return from(Promise.resolve([]));
    return from(
      this.supabase.storage
        .from(bucket)
        .createSignedUrls(paths, expirySeconds)
        .then(({ data, error }) => {
          if (error) throw error;
          return (data ?? []).map((item: any) => item.signedUrl as string);
        }),
    );
  }
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
