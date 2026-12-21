import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgIconComponent } from '@ng-icons/core';
import { InspectionPhotoService } from '../../../core/services/inspection-photo.service';
import { InspectionService } from '../../../core/services/inspection.service';
import { Inspection, InspectionRoom, INSPECTION_TYPE_LABELS } from '../inspection.types';
import { PhotoCaptureComponent } from './photo-capture/photo-capture.component';

@Component({
  selector: 'app-inspection-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NgIconComponent, PhotoCaptureComponent],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100dvh;
      overflow: hidden;
      background: var(--bg);
    }
    .top-bar {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      padding: 0.75rem 1rem;
      background: var(--card);
      border-bottom: 1px solid var(--line);
      flex-shrink: 0;
    }
    .top-bar-cover {
      width: 3rem;
      height: 3rem;
      border-radius: var(--radius-sm);
      object-fit: cover;
      background: var(--brand-soft);
      border: 1px solid var(--line);
      flex-shrink: 0;
    }
    .top-bar-title {
      flex: 1;
      min-width: 0;
    }
    .top-bar-title h1 {
      margin: 0;
      font-family: inherit;
      font-size: 1.0625rem;
      font-weight: 750;
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .top-bar-title p {
      margin: 0;
      font-size: 0.875rem;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .rename-link {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.25rem 0.5rem;
      background: none;
      border: none;
      color: var(--brand-700);
      font-size: 0.875rem;
      font-weight: 650;
      cursor: pointer;
      min-height: 2rem;
    }
    .rename-form {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      flex-wrap: wrap;
    }
    .rename-input {
      flex: 1;
      min-width: 8rem;
      padding: 0.5rem 0.625rem;
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      font-size: 1rem;
      min-height: 2.75rem;
    }
    .progress {
      padding: 0.75rem 1rem 0.625rem;
      background: var(--card);
      border-bottom: 1px solid var(--line);
      flex-shrink: 0;
    }
    .progress-text {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      font-size: 0.9375rem;
      color: var(--muted);
      margin-bottom: 0.5rem;
    }
    .progress-text b {
      color: var(--ink);
    }
    .progress-track {
      height: 0.625rem;
      border-radius: 999px;
      background: var(--brand-soft);
      overflow: hidden;
    }
    .progress-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--brand-700);
      transition: width 0.25s ease;
    }
    .room-nav {
      display: flex;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      overflow-x: auto;
      background: var(--bg);
      border-bottom: 1px solid var(--line);
      flex-shrink: 0;
      scrollbar-width: none;
      -webkit-overflow-scrolling: touch;
    }
    .room-nav::-webkit-scrollbar {
      display: none;
    }
    .room-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.625rem 0.9375rem;
      min-height: 2.875rem;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--white);
      font-size: 0.9375rem;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      color: var(--ink);
      flex-shrink: 0;
    }
    .room-chip.done {
      background: var(--brand-soft);
      border-color: var(--brand-700);
      color: var(--brand-700);
    }
    .room-chip.active {
      background: var(--brand-700);
      border-color: var(--brand-700);
      color: var(--white);
    }
    .chip-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 1.375rem;
      height: 1.375rem;
      padding: 0 0.3125rem;
      background: rgba(0, 0, 0, 0.12);
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 750;
    }
    .active .chip-badge {
      background: rgba(255, 255, 255, 0.28);
    }
    .add-room-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.625rem 0.9375rem;
      min-height: 2.875rem;
      border: 1px dashed var(--muted);
      border-radius: 999px;
      background: transparent;
      font-size: 0.9375rem;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      color: var(--muted);
      flex-shrink: 0;
    }
    .add-room-form {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      flex-shrink: 0;
    }
    .add-room-input {
      padding: 0.625rem 0.875rem;
      min-height: 2.875rem;
      border: 1px solid var(--brand-700);
      border-radius: 999px;
      font-size: 1rem;
      outline: none;
      width: 11rem;
      background: var(--white);
    }
    .content {
      flex: 1;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      max-width: 880px;
      width: 100%;
      margin: 0 auto;
    }
    .room-header {
      padding: 1.125rem 1rem 0;
    }
    .room-header h2 {
      margin: 0 0 0.25rem;
      font-family: inherit;
      font-size: 1.625rem;
      font-weight: 750;
      letter-spacing: -0.02em;
      color: var(--ink);
    }
    .room-header p {
      margin: 0;
      color: var(--muted);
    }
    .footer {
      flex-shrink: 0;
      display: flex;
      gap: 0.625rem;
      padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom));
      background: var(--card);
      border-top: 1px solid var(--line);
    }
    .footer .dhh-btn {
      min-height: 3.25rem;
      font-size: 1rem;
      justify-content: center;
    }
    .footer .next {
      flex: 1;
    }
    .footer .dhh-btn:disabled {
      opacity: 0.45;
    }
  `,
  template: `
    <div class="top-bar">
      <button class="dhh-btn" (click)="back.emit()">
        <ng-icon name="heroChevronLeft" size="18" />
        Back
      </button>
      @if (coverUrl()) {
        <img class="top-bar-cover" [src]="coverUrl()!" alt="Inspection cover photo" />
      }
      <div class="top-bar-title">
        <h1>{{ propertyAddress() || title() }}</h1>
        @if (renaming()) {
          <div class="rename-form">
            <input
              class="rename-input"
              [(ngModel)]="newTitle"
              maxlength="100"
              aria-label="Inspection name"
              (keydown.enter)="saveTitle()"
              (keydown.escape)="cancelRename()"
            />
            <button
              class="dhh-btn dhh-btn--primary"
              [disabled]="savingTitle() || !newTitle().trim()"
              (click)="saveTitle()"
            >
              <ng-icon name="heroCheck" size="16" />
              {{ savingTitle() ? 'Saving…' : 'Save name' }}
            </button>
            <button class="dhh-btn" (click)="cancelRename()">Cancel</button>
          </div>
        } @else {
          <p>
            {{ title() }} · {{ typeLabel() }}
            <button class="rename-link" (click)="startRename()">
              <ng-icon name="heroPencilSquare" size="14" />
              Rename
            </button>
          </p>
        }
      </div>
      <button class="dhh-btn" (click)="back.emit()">
        <ng-icon name="heroCheckCircle" size="18" />
        Done
      </button>
    </div>

    <div class="progress">
      <div class="progress-text">
        <span
          ><b>Room {{ activeRoomIndex() + 1 }} of {{ localRooms().length }}</b> —
          {{ activeRoom()!.display_name }}</span
        >
        <span>{{ roomsWithPhotos() }} of {{ localRooms().length }} rooms photographed</span>
      </div>
      <div
        class="progress-track"
        role="progressbar"
        [attr.aria-valuenow]="progressPercent()"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div class="progress-fill" [style.width.%]="progressPercent()"></div>
      </div>
    </div>

    <div class="room-nav">
      @for (room of localRooms(); track room.id; let i = $index) {
        <button
          class="room-chip"
          [class.active]="activeRoomIndex() === i"
          [class.done]="activeRoomIndex() !== i && (roomPhotoCounts()[room.id] ?? 0) > 0"
          (click)="activeRoomIndex.set(i)"
        >
          @if ((roomPhotoCounts()[room.id] ?? 0) > 0) {
            <ng-icon name="heroCheckCircle" size="16" />
          }
          {{ room.display_name }}
          @if ((roomPhotoCounts()[room.id] ?? 0) > 0) {
            <span class="chip-badge">{{ roomPhotoCounts()[room.id] }}</span>
          }
        </button>
      }
      @if (showAddRoom()) {
        <div class="add-room-form">
          <input
            class="add-room-input"
            [(ngModel)]="newRoomName"
            placeholder="Room name, e.g. Basement"
            maxlength="50"
            (keydown.enter)="saveNewRoom()"
            (keydown.escape)="cancelAddRoom()"
            autofocus
          />
          <button
            class="dhh-btn dhh-btn--primary"
            [disabled]="addingRoom() || !newRoomName().trim()"
            (click)="saveNewRoom()"
          >
            <ng-icon name="heroPlus" size="16" />
            {{ addingRoom() ? 'Adding…' : 'Add room' }}
          </button>
          <button class="dhh-btn" (click)="cancelAddRoom()">Cancel</button>
        </div>
      } @else {
        <button class="add-room-chip" (click)="showAddRoom.set(true)">
          <ng-icon name="heroPlus" size="18" />
          Add a room
        </button>
      }
    </div>

    <div class="content">
      @if (activeRoom(); as room) {
        <div class="room-header">
          <p class="dhh-kicker">Now inspecting</p>
          <h2>{{ room.display_name }}</h2>
          <p>
            @if ((roomPhotoCounts()[room.id] ?? 0) > 0) {
              {{ roomPhotoCounts()[room.id] }} photo{{
                (roomPhotoCounts()[room.id] ?? 0) === 1 ? '' : 's'
              }}
              so far. Add more, flag anything that concerns you, then head to the next room.
            } @else {
              Take a wide photo of the room first, then close-ups of anything worn, damaged, or
              worth remembering.
            }
          </p>
        </div>

        <app-photo-capture
          [propertyId]="propertyId()"
          [inspectionId]="inspection().id"
          [roomId]="room.id"
          [roomType]="room.room_type"
          [coverPhotoId]="coverPhotoId()"
          (photoAdded)="onPhotoAdded(room.id)"
          (coverChanged)="coverPhotoId.set($event)"
        />
      }
    </div>

    <div class="footer">
      <button
        class="dhh-btn"
        [disabled]="activeRoomIndex() === 0"
        (click)="goToRoom(activeRoomIndex() - 1)"
      >
        <ng-icon name="heroChevronLeft" size="18" />
        Previous room
      </button>
      @if (activeRoomIndex() < localRooms().length - 1) {
        <button class="dhh-btn dhh-btn--primary next" (click)="goToRoom(activeRoomIndex() + 1)">
          Next room: {{ localRooms()[activeRoomIndex() + 1].display_name }}
          <ng-icon name="heroChevronRight" size="18" />
        </button>
      } @else {
        <button class="dhh-btn dhh-btn--primary next" (click)="back.emit()">
          <ng-icon name="heroCheckCircle" size="18" />
          Finish inspection
        </button>
      }
    </div>
  `,
})
export class InspectionWizardComponent {
  readonly inspection = input.required<Inspection>();
  readonly initialRooms = input.required<InspectionRoom[]>();
  readonly propertyId = input.required<string>();
  readonly propertyAddress = input<string>('');

  readonly back = output<void>();

  private readonly photoService = inject(InspectionPhotoService);
  private readonly inspectionService = inject(InspectionService);

  readonly activeRoomIndex = signal(0);
  readonly coverPhotoId = signal<string | null>(null);
  readonly coverUrl = signal<string | null>(null);
  readonly roomPhotoCounts = signal<Partial<Record<string, number>>>({});
  readonly localRooms = signal<InspectionRoom[]>([]);
  readonly showAddRoom = signal(false);
  readonly newRoomName = signal('');
  readonly addingRoom = signal(false);
  readonly renaming = signal(false);
  readonly newTitle = signal('');
  readonly savingTitle = signal(false);
  private readonly savedTitle = signal<string | null>(null);
  readonly title = computed(() => this.savedTitle() ?? this.inspection().title);

  private readonly _syncRoomsEffect = effect(() => {
    this.localRooms.set(this.initialRooms());
  });

  private readonly _loadPhotoCountsEffect = effect(() => {
    const rooms = this.localRooms();
    const activeCoverId = this.coverPhotoId() ?? this.inspection().cover_photo_id;
    if (rooms.length === 0) {
      this.roomPhotoCounts.set({});
      this.coverUrl.set(null);
      return;
    }
    this.loadRoomPhotoData(rooms, activeCoverId);
  });

  readonly activeRoom = computed(() => this.localRooms()[this.activeRoomIndex()] ?? null);

  readonly roomsWithPhotos = computed(
    () => this.localRooms().filter((r) => (this.roomPhotoCounts()[r.id] ?? 0) > 0).length,
  );

  readonly progressPercent = computed(() => {
    const total = this.localRooms().length;
    return total === 0 ? 0 : Math.round((this.roomsWithPhotos() / total) * 100);
  });

  goToRoom(index: number): void {
    if (index < 0 || index >= this.localRooms().length) return;
    this.activeRoomIndex.set(index);
  }
  readonly typeLabel = computed(
    () =>
      INSPECTION_TYPE_LABELS[this.inspection().inspection_type] ??
      this.inspection().inspection_type,
  );

  startRename(): void {
    this.newTitle.set(this.title());
    this.renaming.set(true);
  }

  cancelRename(): void {
    this.renaming.set(false);
  }

  saveTitle(): void {
    const title = this.newTitle().trim();
    if (!title || this.savingTitle()) return;
    if (title === this.title()) {
      this.renaming.set(false);
      return;
    }
    this.savingTitle.set(true);
    this.inspectionService.updateInspection(this.inspection().id, { title }).subscribe({
      next: (updated) => {
        this.savedTitle.set(updated.title);
        this.renaming.set(false);
        this.savingTitle.set(false);
      },
      error: () => this.savingTitle.set(false),
    });
  }

  saveNewRoom(): void {
    const name = this.newRoomName().trim();
    if (!name || this.addingRoom()) return;
    const nextSortOrder = (this.localRooms().at(-1)?.sort_order ?? 0) + 1;
    this.addingRoom.set(true);
    this.inspectionService
      .addRoomToInspection(this.inspection().id, this.propertyId(), name, nextSortOrder)
      .subscribe({
        next: (room) => {
          this.localRooms.update((prev) => [...prev, room]);
          this.activeRoomIndex.set(this.localRooms().length - 1);
          this.cancelAddRoom();
          this.addingRoom.set(false);
        },
        error: () => this.addingRoom.set(false),
      });
  }

  cancelAddRoom(): void {
    this.showAddRoom.set(false);
    this.newRoomName.set('');
  }

  onPhotoAdded(roomId: string): void {
    this.roomPhotoCounts.update((prev) => ({
      ...prev,
      [roomId]: (prev[roomId] ?? 0) + 1,
    }));
  }

  private loadRoomPhotoData(rooms: InspectionRoom[], activeCoverId: string | null): void {
    this.photoService.getPhotosForRooms(rooms.map((r) => r.id)).subscribe({
      next: (photos) => {
        const counts: Record<string, number> = {};
        for (const room of rooms) counts[room.id] = 0;
        for (const photo of photos) counts[photo.room_id] = (counts[photo.room_id] ?? 0) + 1;
        this.roomPhotoCounts.set(counts);

        const coverPhoto = activeCoverId ? photos.find((p) => p.id === activeCoverId) : undefined;
        if (!coverPhoto?.storage_path) {
          this.coverUrl.set(null);
          return;
        }
        this.photoService.getSignedUrl(coverPhoto.storage_path).subscribe({
          next: (url) => this.coverUrl.set(url),
          error: () => this.coverUrl.set(null),
        });
      },
      error: () => {
        this.coverUrl.set(null);
      },
    });
  }
}
