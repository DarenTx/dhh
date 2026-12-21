import { inject, Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { SUPABASE_CLIENT } from '../auth/supabase.provider';
import { BUCKETS, removeObjects, signedUrl, signedUrls, uploadObject } from './storage-primitives';

/** Inspection photo storage: client-side compression, then upload. */
@Injectable({ providedIn: 'root' })
export class InspectionStorageService {
  private readonly supabase = inject(SUPABASE_CLIENT);
  private readonly bucket = BUCKETS.inspectionPhotos;

  /**
   * Compress an image file client-side (max 1920px, JPEG 85% quality),
   * then upload to the inspection-photos bucket.
   * Path convention: {propertyId}/{inspectionId}/{roomType}/{uuid}.jpg
   * Always stores as image/jpeg regardless of input format (handles HEIC on iOS Safari).
   */
  uploadPhoto(
    propertyId: string,
    inspectionId: string,
    roomType: string,
    file: File,
  ): Observable<{ storagePath: string; fileName: string }> {
    return from(
      this.compressImage(file).then(async (blob) => {
        const fileName = `${crypto.randomUUID()}.jpg`;
        const storagePath = `${propertyId}/${inspectionId}/${roomType}/${fileName}`;
        const path = await uploadObject(this.supabase, this.bucket, storagePath, blob, {
          contentType: 'image/jpeg',
          upsert: false,
        });
        return { storagePath: path, fileName };
      }),
    );
  }

  deletePhoto(storagePath: string): Observable<void> {
    return from(removeObjects(this.supabase, this.bucket, [storagePath]));
  }

  deletePhotos(storagePaths: string[]): Observable<void> {
    return from(removeObjects(this.supabase, this.bucket, storagePaths));
  }

  getSignedUrl(storagePath: string, expirySeconds = 3600): Observable<string> {
    return from(signedUrl(this.supabase, this.bucket, storagePath, expirySeconds));
  }

  getSignedUrls(storagePaths: string[], expirySeconds = 3600): Observable<string[]> {
    return from(signedUrls(this.supabase, this.bucket, storagePaths, expirySeconds));
  }

  /**
   * Compress an image to max 1920px on the longest side at 85% JPEG quality.
   * On iOS Safari, canvas.drawImage automatically converts HEIC → JPEG.
   */
  private compressImage(file: File): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        const MAX = 1920;
        let { width, height } = img;
        if (width > MAX || height > MAX) {
          if (width >= height) {
            height = Math.round((height * MAX) / width);
            width = MAX;
          } else {
            width = Math.round((width * MAX) / height);
            height = MAX;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Canvas toBlob returned null'));
          },
          'image/jpeg',
          0.85,
        );
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Failed to load image for compression'));
      };

      img.src = objectUrl;
    });
  }
}
