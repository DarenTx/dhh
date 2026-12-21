import { inject, Injectable } from '@angular/core';
import { from, Observable, switchMap } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { InspectionPhoto } from '../../features/inspections/inspection.types';
import { BUCKETS, signedUrl, signedUrls } from './storage-primitives';
import { unwrap, unwrapList, unwrapVoid } from './unwrap';

@Injectable({ providedIn: 'root' })
export class InspectionPhotoService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  getPhotosForRoom(roomId: string): Observable<InspectionPhoto[]> {
    return from(
      this.supabase
        .from('inspection_photos')
        .select('*')
        .eq('room_id', roomId)
        .order('created_at', { ascending: true })
        .then((result) => unwrapList<InspectionPhoto>(result)),
    );
  }

  /** One query for all rooms of an inspection (was one query per room). */
  getPhotosForRooms(roomIds: string[]): Observable<InspectionPhoto[]> {
    if (roomIds.length === 0) return from(Promise.resolve([]));
    return from(
      this.supabase
        .from('inspection_photos')
        .select('*')
        .in('room_id', roomIds)
        .order('created_at', { ascending: true })
        .then((result) => unwrapList<InspectionPhoto>(result)),
    );
  }

  addPhoto(data: {
    inspection_id: string;
    room_id: string;
    storage_path: string;
    file_name: string;
    uploaded_by: string;
  }): Observable<InspectionPhoto> {
    return from(
      this.supabase
        .from('inspection_photos')
        .insert({ ...data, mime_type: 'image/jpeg' })
        .select()
        .single()
        .then((result) => unwrap<InspectionPhoto>(result)),
    );
  }

  updatePhoto(
    id: string,
    patch: Partial<Pick<InspectionPhoto, 'description' | 'is_flagged'>>,
  ): Observable<void> {
    return from(
      this.supabase.from('inspection_photos').update(patch).eq('id', id).then(unwrapVoid),
    );
  }

  /** Deletes from storage bucket first (via provided fn), then removes DB row. */
  deletePhoto(
    id: string,
    storagePath: string,
    deleteStorageFn: (path: string) => Observable<void>,
  ): Observable<void> {
    return deleteStorageFn(storagePath).pipe(
      switchMap(() =>
        from(this.supabase.from('inspection_photos').delete().eq('id', id).then(unwrapVoid)),
      ),
    );
  }

  /** Generate a signed URL for a single inspection photo (1h expiry). */
  getSignedUrl(storagePath: string): Observable<string> {
    return from(signedUrl(this.supabase, BUCKETS.inspectionPhotos, storagePath));
  }

  /** Batch generate signed URLs for multiple inspection photos. */
  getSignedUrls(storagePaths: string[]): Observable<string[]> {
    return from(signedUrls(this.supabase, BUCKETS.inspectionPhotos, storagePaths));
  }
}
