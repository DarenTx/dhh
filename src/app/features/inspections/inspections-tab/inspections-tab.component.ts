import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIconComponent } from '@ng-icons/core';
import { InspectionService } from '../../../core/services/inspection.service';
import { InspectionStorageService } from '../../../core/services/inspection-storage.service';
import { RoleService } from '../../../core/role/role.service';
import { Lease } from '../../../core/services/lease.service';
import {
  INSPECTION_TYPE_HINTS,
  INSPECTION_TYPE_LABELS,
  InspectionType,
  InspectionWithRollup,
} from '../inspection.types';
import { LoadErrorComponent } from '../../../shared/components/load-error/load-error.component';

@Component({
  selector: 'app-inspections-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadErrorComponent, DatePipe, TitleCasePipe, FormsModule, NgIconComponent],
  styles: `
    :host {
      display: block;
    }
    .wrap {
      padding: 1rem 1.5rem 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    @media (max-width: 767px) {
      .wrap {
        padding: 1rem;
      }
    }
    .head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .head h2 {
      font-family: inherit;
      font-size: 1.375rem;
      font-weight: 750;
      margin: 0 0 0.25rem;
      color: var(--ink);
    }
    .head p {
      margin: 0;
      color: var(--muted);
      max-width: 36rem;
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
    }
    .card {
      display: flex;
      gap: 1rem;
      align-items: flex-start;
    }
    .cover {
      width: 6.5rem;
      height: 6.5rem;
      object-fit: cover;
      border-radius: var(--radius-sm);
      border: 1px solid var(--line);
      background: var(--brand-soft);
      flex-shrink: 0;
    }
    .cover-empty {
      width: 6.5rem;
      height: 6.5rem;
      border-radius: var(--radius-sm);
      border: 1px dashed var(--line);
      background: var(--brand-soft);
      color: var(--brand-700);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.25rem;
      font-size: 0.75rem;
      font-weight: 650;
      flex-shrink: 0;
      text-align: center;
      padding: 0.5rem;
    }
    @media (max-width: 560px) {
      .cover,
      .cover-empty {
        width: 4.5rem;
        height: 4.5rem;
      }
    }
    .body {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .title {
      font-size: 1.125rem;
      font-weight: 750;
      color: var(--ink);
      margin: 0;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      align-items: center;
    }
    .stats {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem 1rem;
      color: var(--muted);
      font-size: 0.9375rem;
    }
    .stats span {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
    }
    .concerns {
      color: var(--red);
      font-weight: 700;
    }
    .all-clear {
      color: var(--brand-700);
      font-weight: 650;
    }
    .actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-top: 0.25rem;
    }
    .actions .dhh-btn {
      min-height: 2.75rem;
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
      color: var(--ink);
    }
    .empty p {
      color: var(--muted);
      max-width: 32rem;
      margin: 0 auto 1rem;
    }
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(34, 57, 45, 0.45);
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 300;
      padding: 1rem;
    }
    @media (min-width: 640px) {
      .modal-backdrop {
        align-items: center;
      }
    }
    .modal {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      padding: 1.5rem;
      width: 100%;
      max-width: 30rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-height: 90dvh;
      overflow-y: auto;
    }
    .modal h2 {
      font-family: inherit;
      margin: 0;
      font-size: 1.375rem;
      font-weight: 750;
      color: var(--ink);
    }
    .modal .sub {
      margin: -0.5rem 0 0;
      color: var(--muted);
    }
    .form-group {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    label {
      font-size: 0.9375rem;
      font-weight: 650;
      color: var(--ink);
    }
    select,
    input[type='text'] {
      padding: 0.6875rem 0.875rem;
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      font-size: 1rem;
      color: var(--ink);
      background: #fff;
      outline: none;
      min-height: 2.875rem;
    }
    select:focus,
    input[type='text']:focus {
      border-color: var(--brand-700);
      box-shadow: 0 0 0 3px var(--brand-soft);
    }
    .type-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.625rem;
    }
    @media (max-width: 480px) {
      .type-grid {
        grid-template-columns: 1fr;
      }
    }
    .type-option {
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      padding: 0.875rem 0.625rem;
      background: #fff;
      cursor: pointer;
      text-align: center;
      min-height: 3.5rem;
    }
    .type-option.active {
      border-color: var(--brand-700);
      background: var(--brand-soft);
      box-shadow: 0 0 0 1px var(--brand-700);
    }
    .type-option-label {
      display: block;
      font-size: 0.9375rem;
      font-weight: 700;
      color: var(--ink);
    }
    .type-option-hint {
      display: block;
      font-size: 0.8125rem;
      color: var(--muted);
      margin-top: 0.125rem;
    }
    .modal-actions {
      display: flex;
      gap: 0.625rem;
      justify-content: flex-end;
      flex-wrap: wrap;
    }
    .modal-actions .dhh-btn {
      min-height: 2.875rem;
    }
    .error-msg {
      color: var(--red);
      background: var(--red-soft);
      border-radius: var(--radius-sm);
      padding: 0.625rem 0.875rem;
      margin: 0;
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="inspections" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="wrap">
      <div class="head">
        <div>
          <h2>Inspections</h2>
          <p>
            Room-by-room photo records of this house — handy at move-in, move-out, and once a year.
          </p>
        </div>
        @if (canManage()) {
          <button class="dhh-btn dhh-btn--primary" (click)="openStartModal()">
            <ng-icon name="heroPlus" size="18" />
            Start inspection
          </button>
        }
      </div>

      @if (loading()) {
        <div class="dhh-card empty"><p>Loading inspections…</p></div>
      } @else if (inspections().length === 0) {
        <div class="dhh-card empty">
          <ng-icon name="heroClipboardDocumentList" size="44" />
          <h3>No inspections yet</h3>
          <p>
            An inspection is a walk through the house, room by room, taking photos and flagging
            anything that needs attention. It takes a few minutes and settles questions later.
          </p>
          @if (canManage()) {
            <button class="dhh-btn dhh-btn--primary" (click)="openStartModal()">
              <ng-icon name="heroCamera" size="18" />
              Start the first inspection
            </button>
          }
        </div>
      } @else {
        <div class="list">
          @for (insp of inspections(); track insp.id) {
            <div class="dhh-card card">
              @if (insp.coverPhotoUrl) {
                <img
                  class="cover"
                  [src]="insp.coverPhotoUrl"
                  [alt]="insp.title + ' cover photo'"
                  loading="lazy"
                />
              } @else {
                <div class="cover-empty">
                  <ng-icon name="heroPhoto" size="24" />
                  No cover photo
                </div>
              }
              <div class="body">
                <p class="title">{{ insp.title }}</p>
                <div class="meta">
                  <span class="dhh-pill dhh-pill--info">{{ typeLabel(insp.inspection_type) }}</span>
                  <span class="dhh-pill dhh-pill--rented">
                    <ng-icon name="heroCalendarDays" size="14" />
                    {{ insp.created_at | date: 'mediumDate' }}
                  </span>
                  @if (insp.flaggedCount > 0) {
                    <span class="dhh-pill dhh-pill--warn">
                      <ng-icon name="heroFlag" size="14" />
                      {{ insp.flaggedCount }} concern{{ insp.flaggedCount === 1 ? '' : 's' }}
                      flagged
                    </span>
                  }
                </div>
                <div class="stats">
                  <span>
                    <ng-icon name="heroPhoto" size="16" />
                    {{ insp.photoCount }} photo{{ insp.photoCount === 1 ? '' : 's' }}
                  </span>
                  @if (insp.flaggedCount === 0 && insp.photoCount > 0) {
                    <span class="all-clear">
                      <ng-icon name="heroCheckCircle" size="16" />
                      No concerns flagged
                    </span>
                  }
                </div>
                <div class="actions">
                  <button class="dhh-btn dhh-btn--primary" (click)="viewInspection(insp)">
                    <ng-icon name="heroEye" size="16" />
                    View report
                  </button>
                  @if (canManage()) {
                    <button class="dhh-btn" (click)="editInspection(insp)">
                      <ng-icon name="heroPencilSquare" size="16" />
                      Edit
                    </button>
                    <button
                      class="dhh-btn dhh-btn--danger"
                      [disabled]="deleting() === insp.id"
                      (click)="deleteInspection(insp)"
                    >
                      <ng-icon name="heroTrash" size="16" />
                      {{ deleting() === insp.id ? 'Deleting…' : 'Delete' }}
                    </button>
                  }
                </div>
              </div>
            </div>
          }
        </div>
      }
    </div>

    @if (showStartModal()) {
      <div class="modal-backdrop" (click)="closeStartModal()">
        <div class="modal" (click)="$event.stopPropagation()">
          <h2>Start an inspection</h2>
          <p class="sub">
            You'll walk room by room taking photos. You can stop and come back within 48 hours.
          </p>

          <div class="form-group">
            <label for="insp-title">Name</label>
            <input
              id="insp-title"
              type="text"
              [(ngModel)]="newTitle"
              placeholder="We'll name it for you if blank"
            />
          </div>

          <div class="form-group">
            <label>What kind of inspection?</label>
            <div class="type-grid">
              @for (t of inspectionTypes; track t.value) {
                <button
                  type="button"
                  class="type-option"
                  [class.active]="newType === t.value"
                  (click)="newType = t.value"
                >
                  <span class="type-option-label">{{ t.label }}</span>
                  <span class="type-option-hint">{{ t.hint }}</span>
                </button>
              }
            </div>
          </div>

          @if (activeLeases().length > 0) {
            <div class="form-group">
              <label for="insp-lease">Link to lease (optional)</label>
              <select id="insp-lease" [(ngModel)]="newLeaseId">
                <option value="">Not linked</option>
                @for (lease of activeLeases(); track lease.id) {
                  <option [value]="lease.id">
                    {{ lease.status | titlecase }} — started
                    {{ lease.start_date | date: 'mediumDate' }}
                  </option>
                }
              </select>
            </div>
          }

          @if (startError()) {
            <p class="error-msg">{{ startError() }}</p>
          }

          <div class="modal-actions">
            <button class="dhh-btn" (click)="closeStartModal()">Cancel</button>
            <button
              class="dhh-btn dhh-btn--primary"
              [disabled]="starting()"
              (click)="startInspection()"
            >
              <ng-icon name="heroCamera" size="16" />
              {{ starting() ? 'Starting…' : 'Start walkthrough' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class InspectionsTabComponent implements OnInit {
  readonly propertyId = input.required<string>();
  readonly bedrooms = input<number | null>(null);
  readonly bathrooms = input<number | null>(null);
  readonly leases = input<Lease[]>([]);

  private readonly inspectionService = inject(InspectionService);
  private readonly storageService = inject(InspectionStorageService);
  private readonly roles = inject(RoleService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly inspections = signal<InspectionWithRollup[]>([]);
  readonly deleting = signal<string | null>(null);
  readonly showStartModal = signal(false);
  readonly starting = signal(false);
  readonly startError = signal<string | null>(null);

  newType: InspectionType = 'other';
  newTitle = '';
  newLeaseId = '';

  readonly inspectionTypes: { value: InspectionType; label: string; hint: string }[] = (
    ['move_in', 'move_out', 'other'] as InspectionType[]
  ).map((value) => ({
    value,
    label: INSPECTION_TYPE_LABELS[value],
    hint: INSPECTION_TYPE_HINTS[value],
  }));

  readonly activeLeases = computed(() => this.leases().filter((l) => l.status === 'active'));

  canManage(): boolean {
    return this.roles.isManagerOrAbove();
  }

  typeLabel(type: string): string {
    return INSPECTION_TYPE_LABELS[type as InspectionType] ?? type;
  }

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  ngOnInit(): void {
    this.loadInspections();
  }

  private loadInspections(): void {
    this.loading.set(true);
    this.inspectionService.getInspectionsForProperty(this.propertyId()).subscribe({
      next: (list) => {
        this.inspections.set(list);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private defaultTitle(): string {
    return new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  openStartModal(): void {
    this.newType = 'other';
    this.newTitle = this.defaultTitle();
    this.newLeaseId = '';
    this.startError.set(null);
    this.showStartModal.set(true);
  }

  closeStartModal(): void {
    this.showStartModal.set(false);
    this.startError.set(null);
    this.newType = 'other';
    this.newTitle = '';
    this.newLeaseId = '';
  }

  startInspection(): void {
    const title =
      this.newTitle.trim() ||
      `${INSPECTION_TYPE_LABELS[this.newType]} — ${new Date().toLocaleDateString()}`;
    this.starting.set(true);
    this.startError.set(null);
    this.inspectionService
      .createInspection(
        this.propertyId(),
        this.newLeaseId || null,
        title,
        this.newType,
        this.bedrooms(),
        this.bathrooms(),
      )
      .subscribe({
        next: (inspection) => {
          this.starting.set(false);
          this.closeStartModal();
          this.router.navigate(['/properties', this.propertyId(), 'inspections', inspection.id]);
        },
        error: (err) => {
          this.starting.set(false);
          this.startError.set(err?.message || 'Failed to start inspection.');
        },
      });
  }

  editInspection(insp: InspectionWithRollup): void {
    this.router.navigate(['/properties', this.propertyId(), 'inspections', insp.id], {
      queryParams: { mode: 'edit' },
    });
  }

  viewInspection(insp: InspectionWithRollup): void {
    this.router.navigate(['/properties', this.propertyId(), 'inspections', insp.id]);
  }

  deleteInspection(insp: InspectionWithRollup): void {
    if (
      !confirm(
        `Delete "${insp.title}"? This will permanently remove the inspection and all its photos. This cannot be undone.`,
      )
    )
      return;
    this.deleting.set(insp.id);
    this.inspectionService
      .hardDeleteInspection(insp.id, (paths) => this.storageService.deletePhotos(paths))
      .subscribe({
        next: () => {
          this.deleting.set(null);
          this.inspections.update((prev) => prev.filter((i) => i.id !== insp.id));
        },
        error: () => this.deleting.set(null),
      });
  }
}
