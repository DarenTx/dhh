import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { NgIconComponent } from '@ng-icons/core';
import { InspectionService } from '../../../core/services/inspection.service';
import { InspectionPhotoService } from '../../../core/services/inspection-photo.service';
import { InspectionStorageService } from '../../../core/services/inspection-storage.service';
import {
  Inspection,
  InspectionPhoto,
  InspectionRoom,
  INSPECTION_TYPE_LABELS,
  isWithin48h,
} from '../inspection.types';
import { LoadErrorComponent } from '../../../shared/components/load-error/load-error.component';

@Component({
  selector: 'app-inspection-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadErrorComponent, DatePipe, NgIconComponent],
  styles: `
    :host {
      display: block;
    }
    .top-bar {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--line);
      background: var(--card);
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .back-btn {
      min-height: 2.75rem;
    }
    .top-bar h1 {
      flex: 1;
      min-width: 0;
      margin: 0;
      font-family: inherit;
      font-size: 1.0625rem;
      font-weight: 750;
      color: var(--ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .body {
      padding: 1.25rem 1rem 3rem;
      max-width: 880px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .hero {
      padding: 0;
      overflow: hidden;
    }
    .cover-hero {
      width: 100%;
      max-height: 320px;
      object-fit: cover;
      display: block;
      background: var(--brand-soft);
      cursor: zoom-in;
    }
    .hero-text {
      padding: 1.125rem;
    }
    .hero-text h2 {
      font-family: inherit;
      font-size: 1.625rem;
      font-weight: 750;
      letter-spacing: -0.02em;
      margin: 0 0 0.375rem;
      color: var(--ink);
    }
    .hero-sub {
      color: var(--muted);
      margin: 0 0 0.875rem;
    }
    .pills {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
    }
    .summary {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.75rem;
    }
    @media (max-width: 560px) {
      .summary {
        grid-template-columns: 1fr;
      }
    }
    .stat {
      text-align: center;
      padding: 1rem 0.75rem;
    }
    .stat b {
      display: block;
      font-size: 1.625rem;
      line-height: 1.1;
      color: var(--ink);
    }
    .stat span {
      color: var(--muted);
      font-size: 0.9375rem;
    }
    .stat--concern b {
      color: var(--red);
    }
    .stat--clear b {
      color: var(--brand-700);
    }
    .concerns-card {
      border-color: var(--red-soft);
    }
    .concerns-card h3,
    .room-card h3 {
      font-family: inherit;
      font-size: 1.25rem;
      font-weight: 750;
      margin: 0;
      color: var(--ink);
    }
    .concern-row {
      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
      padding: 0.75rem 0;
      border-top: 1px solid var(--line);
    }
    .concern-row:first-of-type {
      border-top: none;
    }
    .concern-thumb {
      width: 4.5rem;
      height: 4.5rem;
      object-fit: cover;
      border-radius: var(--radius-sm);
      cursor: zoom-in;
      flex-shrink: 0;
      background: var(--red-soft);
    }
    .concern-text {
      min-width: 0;
    }
    .concern-room {
      font-weight: 700;
      color: var(--ink);
    }
    .concern-desc {
      color: var(--muted);
      margin: 0.125rem 0 0;
    }
    .room-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      width: 100%;
      background: none;
      border: none;
      padding: 0;
      cursor: pointer;
      text-align: left;
      min-height: 2.75rem;
      color: inherit;
      font: inherit;
    }
    .room-meta {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .photo-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
      gap: 0.875rem;
      margin-top: 0.875rem;
    }
    .photo-cell {
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      overflow: hidden;
      background: #fff;
    }
    .photo-cell.flagged {
      border-color: var(--red);
      box-shadow: 0 0 0 1px var(--red);
    }
    .photo-wrap {
      position: relative;
    }
    .photo-thumb {
      width: 100%;
      aspect-ratio: 4/3;
      object-fit: cover;
      display: block;
      background: var(--brand-soft);
      cursor: zoom-in;
    }
    .flag-badge {
      position: absolute;
      top: 0.5rem;
      left: 0.5rem;
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      background: var(--red);
      color: #fff;
      font-size: 0.8125rem;
      font-weight: 700;
      padding: 0.25rem 0.625rem;
      border-radius: 999px;
    }
    .photo-meta {
      padding: 0.625rem 0.75rem 0.75rem;
    }
    .photo-meta p {
      margin: 0;
      color: var(--ink);
      font-size: 0.9375rem;
    }
    .photo-meta .no-caption {
      color: var(--muted);
      font-style: italic;
    }
    .empty {
      text-align: center;
      padding: 2.5rem 1.5rem;
    }
    .empty ng-icon {
      color: var(--brand-700);
    }
    .empty h3 {
      font-family: inherit;
      font-size: 1.25rem;
      margin: 0.625rem 0 0.375rem;
    }
    .empty p {
      color: var(--muted);
      max-width: 32rem;
      margin: 0 auto;
    }
    .skipped {
      color: var(--muted);
      margin: 0;
    }
    .lightbox-overlay {
      position: fixed;
      inset: 0;
      background: rgba(20, 28, 23, 0.94);
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: zoom-out;
      padding: 1rem;
    }
    .lightbox-img {
      max-width: 95vw;
      max-height: 92dvh;
      object-fit: contain;
      border-radius: var(--radius-sm);
      cursor: default;
    }
    .lightbox-close {
      position: fixed;
      top: 1rem;
      right: 1rem;
      min-height: 2.75rem;
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="this inspection" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="top-bar">
      <button class="dhh-btn back-btn" (click)="back.emit()">
        <ng-icon name="heroChevronLeft" size="18" />
        Back to house
      </button>
      <h1>{{ inspection().title }}</h1>
      @if (canManage() && canReopen()) {
        <button
          class="dhh-btn dhh-btn--primary"
          [disabled]="reopening()"
          (click)="reopenInspection()"
        >
          <ng-icon name="heroPencilSquare" size="16" />
          {{ reopening() ? 'Reopening…' : 'Continue inspection' }}
        </button>
      }
    </div>

    <div class="body">
      <div class="dhh-card hero">
        @if (coverUrl()) {
          <img
            class="cover-hero"
            [src]="coverUrl()!"
            alt="Cover photo"
            (click)="openLightbox(coverUrl()!)"
          />
        }
        <div class="hero-text">
          <p class="dhh-kicker">{{ typeLabel() }}</p>
          <h2>{{ propertyAddress() || inspection().title }}</h2>
          <p class="hero-sub">
            Inspected {{ inspection().created_at | date: 'EEEE, MMMM d, y' }}. Here's what we saw,
            room by room.
          </p>
          <div class="pills">
            <span class="dhh-pill dhh-pill--info">
              <ng-icon name="heroCalendarDays" size="14" />
              {{ inspection().created_at | date: 'mediumDate' }}
            </span>
            @if (!loadingPhotos() && flaggedPhotos().length > 0) {
              <span class="dhh-pill dhh-pill--warn">
                <ng-icon name="heroFlag" size="14" />
                {{ flaggedPhotos().length }} concern{{ flaggedPhotos().length === 1 ? '' : 's' }}
                flagged
              </span>
            } @else if (!loadingPhotos() && allPhotos().length > 0) {
              <span class="dhh-pill dhh-pill--rented">
                <ng-icon name="heroCheckCircle" size="14" />
                No concerns flagged
              </span>
            }
          </div>
        </div>
      </div>

      @if (loadingPhotos()) {
        <div class="dhh-card empty"><p>Loading photos…</p></div>
      } @else if (allPhotos().length === 0) {
        <div class="dhh-card empty">
          <ng-icon name="heroCamera" size="44" />
          <h3>No photos yet</h3>
          <p>
            This inspection hasn't captured any rooms yet.
            @if (canManage() && canReopen()) {
              Tap "Continue inspection" above to walk the house and add photos.
            }
          </p>
        </div>
      } @else {
        <div class="summary">
          <div class="dhh-card stat">
            <b>{{ roomsWithPhotos().length }}</b>
            <span>room{{ roomsWithPhotos().length === 1 ? '' : 's' }} photographed</span>
          </div>
          <div class="dhh-card stat">
            <b>{{ allPhotos().length }}</b>
            <span>photo{{ allPhotos().length === 1 ? '' : 's' }} in the report</span>
          </div>
          <div
            class="dhh-card stat"
            [class.stat--concern]="flaggedPhotos().length > 0"
            [class.stat--clear]="flaggedPhotos().length === 0"
          >
            <b>{{ flaggedPhotos().length }}</b>
            <span>concern{{ flaggedPhotos().length === 1 ? '' : 's' }} to look at</span>
          </div>
        </div>

        @if (flaggedPhotos().length > 0) {
          <div class="dhh-card concerns-card">
            <p class="dhh-kicker">Needs attention</p>
            <h3>Flagged concerns</h3>
            @for (photo of flaggedPhotos(); track photo.id) {
              <div class="concern-row">
                @if (photo.signedUrl) {
                  <img
                    class="concern-thumb"
                    [src]="photo.signedUrl"
                    [alt]="photo.description || 'Flagged photo'"
                    loading="lazy"
                    (click)="openLightbox(photo.signedUrl)"
                  />
                }
                <div class="concern-text">
                  <span class="concern-room">{{ roomNameForPhoto(photo) }}</span>
                  <p class="concern-desc">
                    {{ photo.description || 'Flagged during the walkthrough — no note added.' }}
                  </p>
                </div>
              </div>
            }
          </div>
        }

        @for (room of roomsWithPhotos(); track room.id) {
          <div class="dhh-card room-card">
            <button
              class="room-head"
              (click)="toggleRoom(room.id)"
              [attr.aria-expanded]="expandedRoom() === room.id"
            >
              <h3>{{ room.display_name }}</h3>
              <span class="room-meta">
                @if (flaggedInRoom(room.id) > 0) {
                  <span class="dhh-pill dhh-pill--warn">
                    <ng-icon name="heroFlag" size="14" />
                    {{ flaggedInRoom(room.id) }} flagged
                  </span>
                }
                <span class="dhh-pill dhh-pill--rented">
                  {{ (photosByRoom()[room.id] ?? []).length }} photo{{
                    (photosByRoom()[room.id] ?? []).length === 1 ? '' : 's'
                  }}
                </span>
                <ng-icon
                  [name]="expandedRoom() === room.id ? 'heroChevronUp' : 'heroChevronDown'"
                  size="18"
                />
              </span>
            </button>
            @if (expandedRoom() === room.id) {
              <div class="photo-grid">
                @for (photo of photosByRoom()[room.id]; track photo.id) {
                  <div class="photo-cell" [class.flagged]="photo.is_flagged">
                    <div class="photo-wrap">
                      <img
                        class="photo-thumb"
                        [src]="photo.signedUrl ?? ''"
                        [alt]="photo.description || photo.file_name"
                        loading="lazy"
                        (click)="openLightbox(photo.signedUrl ?? '')"
                      />
                      @if (photo.is_flagged) {
                        <span class="flag-badge">
                          <ng-icon name="heroFlag" size="13" />
                          Concern
                        </span>
                      }
                    </div>
                    <div class="photo-meta">
                      @if (photo.description) {
                        <p>{{ photo.description }}</p>
                      } @else {
                        <p class="no-caption">No note for this photo.</p>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        }

        @if (roomsWithoutPhotos().length > 0) {
          <div class="dhh-card">
            <p class="dhh-kicker">Not photographed</p>
            <p class="skipped">
              {{ skippedRoomNames() }} — no photos were taken in
              {{ roomsWithoutPhotos().length === 1 ? 'this room' : 'these rooms' }}.
            </p>
          </div>
        }
      }
    </div>

    @if (lightboxUrl()) {
      <div class="lightbox-overlay" (click)="closeLightbox()">
        <button class="dhh-btn lightbox-close" (click)="closeLightbox()">
          <ng-icon name="heroXMark" size="18" />
          Close photo
        </button>
        <img
          class="lightbox-img"
          [src]="lightboxUrl()!"
          alt="Enlarged photo"
          (click)="$event.stopPropagation()"
        />
      </div>
    }
  `,
})
export class InspectionDetailComponent implements OnInit {
  readonly inspection = input.required<Inspection>();
  readonly rooms = input.required<InspectionRoom[]>();
  readonly propertyId = input.required<string>();
  readonly canManage = input.required<boolean>();
  readonly propertyAddress = input<string>('');

  readonly back = output<void>();
  readonly reopened = output<void>();

  private readonly inspectionService = inject(InspectionService);
  private readonly photoService = inject(InspectionPhotoService);
  private readonly storageService = inject(InspectionStorageService);

  readonly loadingPhotos = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly allPhotos = signal<InspectionPhoto[]>([]);
  readonly expandedRoom = signal<string | null>(null);
  readonly photosByRoom = signal<Partial<Record<string, InspectionPhoto[]>>>({});
  readonly coverUrl = signal<string | null>(null);
  readonly reopening = signal(false);
  readonly lightboxUrl = signal<string | null>(null);

  readonly typeLabel = computed(
    () =>
      INSPECTION_TYPE_LABELS[this.inspection().inspection_type] ??
      this.inspection().inspection_type,
  );

  readonly roomsWithPhotos = computed(() =>
    this.rooms().filter((r) => (this.photosByRoom()[r.id] ?? []).length > 0),
  );

  readonly roomsWithoutPhotos = computed(() =>
    this.rooms().filter((r) => (this.photosByRoom()[r.id] ?? []).length === 0),
  );

  readonly skippedRoomNames = computed(() =>
    this.roomsWithoutPhotos()
      .map((r) => r.display_name)
      .join(', '),
  );

  readonly flaggedPhotos = computed(() => this.allPhotos().filter((p) => p.is_flagged));

  flaggedInRoom(roomId: string): number {
    return (this.photosByRoom()[roomId] ?? []).filter((p) => p.is_flagged).length;
  }

  canReopen(): boolean {
    return isWithin48h(this.inspection().created_at);
  }

  roomNameForPhoto(photo: InspectionPhoto): string {
    const room = this.rooms().find((r) => r.id === photo.room_id);
    return room?.display_name ?? '';
  }

  toggleRoom(roomId: string): void {
    this.expandedRoom.set(this.expandedRoom() === roomId ? null : roomId);
  }

  openLightbox(url: string): void {
    if (url) this.lightboxUrl.set(url);
  }

  closeLightbox(): void {
    this.lightboxUrl.set(null);
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  ngOnInit(): void {
    this.loadAllPhotos();
  }

  private loadAllPhotos(): void {
    const roomIds = this.rooms().map((r) => r.id);
    if (roomIds.length === 0) {
      this.loadingPhotos.set(false);
      return;
    }
    this.photoService.getPhotosForRooms(roomIds).subscribe({
      next: (photos) => {
        const finish = (withUrls: InspectionPhoto[]) => {
          const byRoom: Record<string, InspectionPhoto[]> = {};
          for (const room of this.rooms()) byRoom[room.id] = [];
          for (const photo of withUrls) (byRoom[photo.room_id] ??= []).push(photo);
          const coverId = this.inspection().cover_photo_id;
          const coverPhoto = withUrls.find((p) => p.id === coverId);
          if (coverPhoto?.storage_path) {
            this.storageService.getSignedUrl(coverPhoto.storage_path).subscribe({
              next: (url) => this.coverUrl.set(url),
            });
          }
          this.allPhotos.set(withUrls);
          this.photosByRoom.set(byRoom);
          this.loadingPhotos.set(false);
          const firstWithPhotos = this.rooms().find((r) => (byRoom[r.id] ?? []).length > 0);
          if (firstWithPhotos) this.expandedRoom.set(firstWithPhotos.id);
        };
        if (photos.length === 0) {
          finish([]);
          return;
        }
        this.photoService.getSignedUrls(photos.map((p) => p.storage_path)).subscribe({
          next: (urls) => finish(photos.map((p, i) => ({ ...p, signedUrl: urls[i] }))),
          error: (err) => {
            this.loadError.set(err?.message ?? 'Load failed.');
            finish(photos);
          },
        });
      },
      error: (err) => {
        this.loadingPhotos.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }
  reopenInspection(): void {
    this.reopened.emit();
  }
}
