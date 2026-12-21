import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ButtonComponent } from '../../../../shared/ui/button.component';
import { FormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { NgIconComponent } from '@ng-icons/core';
import { InspectionPhotoService } from '../../../../core/services/inspection-photo.service';
import { InspectionStorageService } from '../../../../core/services/inspection-storage.service';
import { InspectionService } from '../../../../core/services/inspection.service';
import { RoleService } from '../../../../core/role/role.service';
import { AuthenticationService } from '../../../../core/auth/authentication.service';
import { InspectionPhoto } from '../../inspection.types';

@Component({
  selector: 'app-photo-capture',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, FormsModule, NgIconComponent],
  styles: `
    :host {
      display: block;
      padding: 1rem;
    }
    .capture-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.625rem;
      width: 100%;
      min-height: 4rem;
      padding: 1rem;
      background: var(--brand-700);
      color: var(--white);
      border: none;
      border-radius: var(--radius);
      font-size: 1.125rem;
      font-weight: 750;
      cursor: pointer;
      box-shadow: var(--shadow);
    }
    .capture-btn:active {
      background: var(--brand-600);
    }
    .capture-btn:disabled {
      opacity: 0.55;
      cursor: default;
    }
    .capture-hint {
      text-align: center;
      color: var(--muted);
      margin: 0.625rem 0 1.25rem;
      font-size: 0.9375rem;
    }
    .uploading-bar {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      background: var(--amber-soft);
      color: var(--amber);
      font-weight: 650;
      border-radius: var(--radius-sm);
      padding: 0.75rem 1rem;
      margin: 0 0 1rem;
    }
    .photo-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
      gap: 1rem;
    }
    .photo-card {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: var(--shadow);
    }
    .photo-card.flagged {
      border-color: var(--red);
      box-shadow: 0 0 0 1px var(--red);
    }
    .photo-wrap {
      position: relative;
    }
    .photo-img {
      width: 100%;
      aspect-ratio: 4/3;
      object-fit: cover;
      display: block;
      background: var(--brand-soft);
    }
    .photo-img-placeholder {
      width: 100%;
      aspect-ratio: 4/3;
      background: var(--brand-soft);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--muted);
    }
    .flag-badge {
      position: absolute;
      top: 0.625rem;
      left: 0.625rem;
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      background: var(--red);
      color: var(--white);
      font-size: 0.875rem;
      font-weight: 700;
      padding: 0.3125rem 0.75rem;
      border-radius: 999px;
    }
    .cover-badge {
      position: absolute;
      top: 0.625rem;
      right: 0.625rem;
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      background: var(--brand-900);
      color: var(--white);
      font-size: 0.875rem;
      font-weight: 700;
      padding: 0.3125rem 0.75rem;
      border-radius: 999px;
    }
    .photo-body {
      padding: 0.875rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .photo-actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .photo-actions .dhh-btn {
      min-height: 2.875rem;
      flex: 1 1 auto;
      justify-content: center;
    }
    .photo-actions .is-on {
      background: var(--brand-soft);
      border-color: var(--brand-700);
      color: var(--brand-700);
    }
    .photo-actions .flag-on {
      background: var(--red-soft);
      border-color: var(--red);
      color: var(--red);
    }
    label.note-label {
      font-size: 0.9375rem;
      font-weight: 650;
      color: var(--ink);
    }
    textarea {
      resize: vertical;
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      padding: 0.625rem 0.75rem;
      font-size: 1rem;
      font-family: inherit;
      color: var(--ink);
      width: 100%;
      box-sizing: border-box;
      outline: none;
      background: var(--white);
    }
    textarea:focus {
      border-color: var(--brand-700);
      box-shadow: 0 0 0 3px var(--brand-soft);
    }
    .empty {
      text-align: center;
      padding: 2rem 1.5rem;
    }
    .empty ng-icon {
      color: var(--brand-700);
    }
    .empty h3 {
      font-family: inherit;
      font-size: 1.1875rem;
      margin: 0.5rem 0 0.375rem;
      color: var(--ink);
    }
    .empty p {
      color: var(--muted);
      margin: 0 auto;
      max-width: 30rem;
    }
  `,
  template: `
    <input
      #fileInput
      type="file"
      accept="image/*"
      capture="environment"
      style="display:none"
      (change)="onFileSelected($event)"
    />

    <button
      app-button
      variant="primary"
      class="capture-btn"
      [disabled]="uploading()"
      (click)="fileInput.click()"
    >
      <ng-icon name="heroCamera" size="24" />
      {{ uploading() ? 'Uploading photo…' : 'Add a photo' }}
    </button>
    <p class="capture-hint">
      Opens your camera. One wide shot, then close-ups of anything that concerns you.
    </p>

    @if (uploading()) {
      <p class="uploading-bar">
        <ng-icon name="heroArrowPath" size="18" />
        Processing and uploading — hang tight…
      </p>
    }

    @if (loading()) {
      <div class="dhh-card empty"><p>Loading this room's photos…</p></div>
    } @else if (photos().length === 0) {
      <div class="dhh-card empty">
        <ng-icon name="heroPhoto" size="40" />
        <h3>No photos in this room yet</h3>
        <p>Tap "Add a photo" above. Flag any damage or wear so it stands out in the report.</p>
      </div>
    } @else {
      <div class="photo-grid">
        @for (photo of photos(); track photo.id) {
          <div class="photo-card" [class.flagged]="photo.is_flagged">
            <div class="photo-wrap">
              @if (photo.signedUrl) {
                <img
                  class="photo-img"
                  [src]="photo.signedUrl"
                  [alt]="photo.description || photo.file_name"
                  loading="lazy"
                />
              } @else {
                <div class="photo-img-placeholder">Loading photo…</div>
              }
              @if (photo.is_flagged) {
                <span class="flag-badge">
                  <ng-icon name="heroFlag" size="14" />
                  Concern
                </span>
              }
              @if (isCover(photo)) {
                <span class="cover-badge">
                  <ng-icon name="heroStar" size="14" />
                  Cover photo
                </span>
              }
            </div>

            <div class="photo-body">
              <div class="photo-actions">
                <button
                  app-button
                  variant="secondary"
                  [class.flag-on]="photo.is_flagged"
                  (click)="toggleFlag(photo)"
                >
                  <ng-icon name="heroFlag" size="16" />
                  {{ photo.is_flagged ? 'Concern flagged' : 'Flag concern' }}
                </button>
                <button
                  app-button
                  variant="secondary"
                  [active]="isCover(photo)"
                  (click)="setCover(photo)"
                >
                  <ng-icon name="heroStar" size="16" />
                  {{ isCover(photo) ? 'Cover photo' : 'Make cover' }}
                </button>
                @if (canDelete(photo)) {
                  <button app-button variant="danger-ghost" (click)="deletePhoto(photo)">
                    <ng-icon name="heroTrash" size="16" />
                    Delete
                  </button>
                }
              </div>

              <label class="note-label" [attr.for]="'note-' + photo.id"
                >Note about this photo</label
              >
              <textarea
                [id]="'note-' + photo.id"
                rows="2"
                placeholder="e.g. Water stain above the tub, about a foot wide…"
                [value]="photo.description ?? ''"
                (input)="onDescriptionInput(photo, $event)"
                (blur)="flushDescription(photo)"
              ></textarea>
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class PhotoCaptureComponent {
  readonly propertyId = input.required<string>();
  readonly inspectionId = input.required<string>();
  readonly roomId = input.required<string>();
  readonly roomType = input.required<string>();
  readonly coverPhotoId = input<string | null>(null);

  readonly photoAdded = output<void>();
  readonly coverChanged = output<string>();

  private readonly photoService = inject(InspectionPhotoService);
  private readonly storageService = inject(InspectionStorageService);
  private readonly inspectionService = inject(InspectionService);
  private readonly roles = inject(RoleService);
  private readonly authService = inject(AuthenticationService);

  readonly currentUserId = toSignal(
    this.authService.getSession().pipe(map((s) => s?.user?.id ?? null)),
    { initialValue: null as string | null },
  );

  readonly loading = signal(true);
  readonly uploading = signal(false);
  readonly photos = signal<InspectionPhoto[]>([]);

  private readonly descriptionTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private readonly _roomEffect = effect(() => {
    this.roomId(); // track
    this.roomType(); // track
    this.photos.set([]);
    untracked(() => {
      this.loadPhotos();
    });
  });

  private loadPhotos(): void {
    this.loading.set(true);
    this.photoService.getPhotosForRoom(this.roomId()).subscribe({
      next: (photos) => {
        this.loading.set(false);
        if (photos.length === 0) {
          this.photos.set([]);
          return;
        }
        const sorted = [...photos].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
        const paths = sorted.map((p) => p.storage_path);
        this.photoService.getSignedUrls(paths).subscribe({
          next: (urls) => {
            this.photos.set(sorted.map((p, i) => ({ ...p, signedUrl: urls[i] })));
          },
          error: () => this.photos.set(sorted),
        });
      },
      error: () => this.loading.set(false),
    });
  }

  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    // Reset input so the same file can be re-selected if needed
    (event.target as HTMLInputElement).value = '';

    const userId = this.currentUserId();
    if (!userId) return;

    this.uploading.set(true);
    this.storageService
      .uploadPhoto(this.propertyId(), this.inspectionId(), this.roomType(), file)
      .subscribe({
        next: ({ storagePath, fileName }) => {
          this.photoService
            .addPhoto({
              inspection_id: this.inspectionId(),
              room_id: this.roomId(),
              storage_path: storagePath,
              file_name: fileName,
              uploaded_by: userId,
            })
            .subscribe({
              next: (photo) => {
                this.uploading.set(false);
                this.photoService.getSignedUrl(storagePath).subscribe({
                  next: (url) => {
                    this.photos.update((prev) => [{ ...photo, signedUrl: url }, ...prev]);
                    this.photoAdded.emit();
                  },
                  error: () => {
                    this.photos.update((prev) => [photo, ...prev]);
                    this.photoAdded.emit();
                  },
                });
              },
              error: () => this.uploading.set(false),
            });
        },
        error: () => this.uploading.set(false),
      });
  }

  isCover(photo: InspectionPhoto): boolean {
    return photo.id === this.coverPhotoId();
  }

  setCover(photo: InspectionPhoto): void {
    this.inspectionService.setCoverPhoto(this.inspectionId(), photo.id).subscribe({
      next: () => this.coverChanged.emit(photo.id),
    });
  }

  toggleFlag(photo: InspectionPhoto): void {
    const is_flagged = !photo.is_flagged;
    this.photoService.updatePhoto(photo.id, { is_flagged }).subscribe({
      next: () => this.updatePhotoInList(photo.id, { is_flagged }),
    });
  }

  onDescriptionInput(photo: InspectionPhoto, event: Event): void {
    const description = (event.target as HTMLTextAreaElement).value;
    // Debounce 800ms
    clearTimeout(this.descriptionTimers.get(photo.id));
    const timer = setTimeout(() => {
      this.photoService.updatePhoto(photo.id, { description }).subscribe({
        next: () => this.updatePhotoInList(photo.id, { description }),
      });
    }, 800);
    this.descriptionTimers.set(photo.id, timer);
  }

  flushDescription(photo: InspectionPhoto): void {
    const timer = this.descriptionTimers.get(photo.id);
    if (!timer) return;
    clearTimeout(timer);
    this.descriptionTimers.delete(photo.id);
    // Just let the debounce fire — blur ensures it was already dispatched
  }

  canDelete(_photo: InspectionPhoto): boolean {
    return this.roles.isManagerOrAbove();
  }

  deletePhoto(photo: InspectionPhoto): void {
    this.photoService
      .deletePhoto(photo.id, photo.storage_path, (path) => this.storageService.deletePhoto(path))
      .subscribe({
        next: () => {
          this.photos.update((prev) => prev.filter((p) => p.id !== photo.id));
          this.photoAdded.emit();
        },
      });
  }

  private updatePhotoInList(id: string, patch: Partial<InspectionPhoto>): void {
    this.photos.update((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }
}
