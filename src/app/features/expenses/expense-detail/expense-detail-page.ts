import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { NgIconComponent } from '@ng-icons/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ExpenseService, ExpenseWithCategory } from '../../../core/services/expense.service';
import {
  ExpenseEvidenceService,
  ExpenseEvidence,
} from '../../../core/services/expense-evidence.service';
import { RoleService } from '../../../core/role/role.service';
import { AuthenticationService } from '../../../core/auth/authentication.service';
import { LoadErrorComponent } from '../../../shared/components/load-error/load-error.component';
import { money } from '../../../shared/format';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ExpenseFormComponent } from '../expense-form/expense-form.component';
import { MileageFormComponent } from '../mileage-form/mileage-form.component';
import { mileageRateLabel } from '../../../core/config';

@Component({
  selector: 'app-expense-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ExpenseFormComponent,
    MileageFormComponent,
    ConfirmDialogComponent,
    ModalComponent,
    LoadErrorComponent,
    NgIconComponent,
  ],
  styles: `
    .page {
      padding: 1.5rem;
      max-width: 48rem;
    }
    .back-btn {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      background: none;
      border: none;
      cursor: pointer;
      color: var(--slate-700);
      font-size: 0.875rem;
      padding: 0;
      margin-bottom: 1.25rem;
    }
    h1 {
      margin: 0 0 0.25rem;
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--slate-800);
    }
    .meta {
      color: var(--slate-500);
      font-size: 0.9375rem;
      margin-bottom: 1.5rem;
    }

    .card {
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.75rem;
      padding: 1.25rem;
      margin-bottom: 1rem;
    }
    .card-title {
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--slate-800);
      margin: 0 0 1rem;
    }

    .expense-header {
      margin-bottom: 1.25rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--slate-100);
    }
    .expense-title {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--slate-900);
      margin: 0 0 0.3rem;
    }
    .expense-amount {
      font-size: 1.125rem;
      font-weight: 600;
      color: var(--slate-800);
      margin: 0;
    }

    .section-label {
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--slate-600);
      margin: 0 0 0.75rem;
    }

    .detail-grid {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.5rem 1.5rem;
      font-size: 0.9375rem;
    }
    .dl {
      color: var(--slate-500);
      font-weight: 500;
    }
    .dv {
      color: var(--slate-800);
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.25rem 0.625rem;
      border-radius: 9999px;
      font-size: 0.8125rem;
      font-weight: 600;
    }

    .evidence-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: 0.75rem;
    }
    .evidence-item {
      border: 1px solid var(--slate-200);
      border-radius: 0.5rem;
      overflow: hidden;
      position: relative;
    }
    .evidence-item img {
      width: 100%;
      aspect-ratio: 4/3;
      object-fit: cover;
      display: block;
    }
    .evidence-pdf {
      width: 100%;
      aspect-ratio: 4/3;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--slate-50);
      color: var(--slate-500);
      font-size: 0.8125rem;
    }
    .evidence-label {
      padding: 0.375rem 0.5rem;
      font-size: 0.75rem;
      color: var(--slate-700);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .evidence-delete {
      position: absolute;
      top: 0.375rem;
      right: 0.375rem;
      background: var(--backdrop-strong);
      border: none;
      border-radius: 9999px;
      color: var(--white);
      cursor: pointer;
      padding: 0.25rem;
      display: flex;
      align-items: center;
    }

    .action-row {
      display: flex;
      gap: 0.75rem;
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--slate-100);
    }
    .btn-edit {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: var(--white);
      color: var(--blue-700);
      border: 1px solid var(--blue-200);
      border-radius: 0.375rem;
      font-size: 0.875rem;
      cursor: pointer;
      &:hover {
        background: var(--blue-50);
      }
    }
    .btn-delete {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: var(--white);
      color: var(--danger-dark);
      border: 1px solid var(--danger-border);
      border-radius: 0.375rem;
      font-size: 0.875rem;
      cursor: pointer;
      &:hover {
        background: var(--danger-soft);
      }
    }
    .modal h3 {
      margin: 0 0 1.25rem;
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--slate-800);
    }

    .field label {
      font-size: 0.875rem;
      font-weight: 500;
      color: var(--slate-700);
    }
    .field input,
    .field select,
    .field textarea {
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--slate-200);
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      color: var(--slate-800);
      background: var(--white);
      width: 100%;
      box-sizing: border-box;
      &:focus {
        outline: 2px solid var(--blue-600);
        outline-offset: -1px;
      }
      &.invalid {
        border-color: var(--danger);
      }
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }
    .btn-row {
      display: flex;
      gap: 0.75rem;
      justify-content: flex-end;
      margin-top: 0.5rem;
    }
    .btn-secondary {
      padding: 0.5rem 1rem;
      background: var(--slate-100);
      color: var(--slate-700);
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      cursor: pointer;
    }
    .btn-primary {
      padding: 0.5rem 1.25rem;
      background: var(--blue-700);
      color: var(--white);
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;
      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    }
    .btn-danger {
      padding: 0.5rem 1.25rem;
      background: var(--danger);
      color: var(--white);
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;
      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    }
    .confirm-body {
      font-size: 0.9375rem;
      color: var(--slate-700);
      margin-bottom: 1.5rem;
      line-height: 1.5;
    }
    .server-error {
      padding: 0.625rem;
      background: var(--danger-soft);
      border: 1px solid var(--danger-border);
      border-radius: 0.375rem;
      color: var(--danger-dark);
      font-size: 0.875rem;
      margin-bottom: 0.75rem;
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="this expense" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="page">
      <button class="back-btn" (click)="back()">
        <ng-icon name="heroChevronLeft" size="16" />
        Back to Expenses
      </button>

      @if (loading()) {
        <p style="color:var(--slate-500)">Loading…</p>
      } @else if (!expense()) {
        <p style="color:var(--slate-500)">Expense not found.</p>
      } @else {
        <div class="card">
          <div class="expense-header">
            <p class="expense-title">{{ expense()!.description }}</p>
            <p class="expense-amount">{{ money(expense()!.amount) }}</p>
          </div>
          <div class="detail-grid">
            <span class="dl">Date</span>
            <span class="dv">{{ expense()!.date }}</span>
            <span class="dl">Category</span>
            <span class="dv">{{ expense()!.irs_expense_categories?.name ?? '—' }}</span>
            <span class="dl">Sub-category</span>
            <span class="dv">{{ expense()!.expense_subcategories?.name ?? '—' }}</span>
            <span class="dl">Property</span>
            <span class="dv">{{ expense()!.properties?.address_line1 ?? 'LLC-wide' }}</span>
            @if (expense()!.miles !== null) {
              <span class="dl">Miles</span>
              <span class="dv">{{ expense()!.miles }} mi</span>
              <span class="dl">IRS rate</span>
              <span class="dv">{{ mileageRateLabel(expense()!.mileage_rate!) }}</span>
            }
          </div>

          @if (canEdit() || canDelete()) {
            <div class="action-row">
              @if (canEdit()) {
                <button class="btn-edit" (click)="openEdit()">
                  <ng-icon name="heroPencilSquare" size="14" />
                  Edit
                </button>
              }
              @if (canDelete()) {
                <button class="btn-delete" (click)="showDeleteConfirm.set(true)">
                  <ng-icon name="heroTrash" size="14" />
                  Delete
                </button>
              }
            </div>
          }
        </div>

        @if (expense()!.miles === null) {
          <div class="card">
            <p class="card-title">Evidence ({{ evidence().length }})</p>
            @if (evidence().length === 0) {
              <p style="color:var(--slate-500);font-size:0.875rem;">No files attached.</p>
            } @else {
              <div class="evidence-grid">
                @for (ev of evidence(); track ev.id) {
                  <div class="evidence-item">
                    @if (ev.mime_type === 'application/pdf') {
                      <div class="evidence-pdf">
                        <ng-icon name="heroDocument" size="32" />
                      </div>
                    } @else {
                      <img [src]="getSignedUrl(ev.id)" [alt]="ev.file_name" />
                    }
                    <div class="evidence-label">{{ ev.file_name }}</div>
                    @if (canManage()) {
                      <button
                        class="evidence-delete"
                        (click)="deleteEvidence(ev)"
                        aria-label="Delete file"
                      >
                        <ng-icon name="heroXMark" size="12" />
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </div>
        } @else {
          <div class="card">
            <p class="card-title">Mileage log</p>
            <p style="color:var(--slate-500);font-size:0.875rem;">
              No receipt required — this entry (date, miles, purpose) is the IRS record. Standard
              mileage already covers fuel/charging for this trip.
            </p>
          </div>
        }
      }
    </div>

    @if (showEditForm()) {
      <app-modal label="Edit expense" maxWidth="520px" (closed)="showEditForm.set(false)">
        @if (expense()?.miles !== null) {
          <h3>Edit Mileage</h3>
          <app-mileage-form
            [expense]="expense()"
            (saved)="onEditSaved()"
            (cancelled)="showEditForm.set(false)"
          />
        } @else {
          <h3>Edit Expense</h3>
          <app-expense-form
            [expense]="expense()"
            (saved)="onEditSaved()"
            (cancelled)="showEditForm.set(false)"
          />
        }
      </app-modal>
    }

    @if (showDeleteConfirm()) {
      <app-confirm-dialog
        title="Delete Expense?"
        (confirmed)="confirmDelete()"
        (cancelled)="showDeleteConfirm.set(false)"
      >
        This will permanently remove <strong>{{ money(expense()!.amount) }}</strong> logged on
        {{ expense()!.date }}. This cannot be undone.
      </app-confirm-dialog>
    }
  `,
})
export class ExpenseDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly expenseService = inject(ExpenseService);
  private readonly evidenceService = inject(ExpenseEvidenceService);
  private readonly roles = inject(RoleService);
  private readonly authService = inject(AuthenticationService);

  readonly currentUserId = toSignal(
    this.authService.getSession().pipe(map((s) => s?.user?.id ?? null)),
    { initialValue: null as string | null },
  );

  readonly money = money;
  readonly mileageRateLabel = mileageRateLabel;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly expense = signal<ExpenseWithCategory | null>(null);
  readonly evidence = signal<ExpenseEvidence[]>([]);
  readonly signedUrls = signal<Record<string, string>>({});

  getSignedUrl(id: string): string {
    return this.signedUrls()[id] ?? '';
  }

  readonly canEdit = computed(() => {
    const expense = this.expense();
    if (!expense || !this.canManage()) return false;
    const uid = this.currentUserId();
    return !!uid && expense.created_by === uid;
  });

  readonly canDelete = computed(() => this.canManage());

  readonly showEditForm = signal(false);

  // Delete state
  readonly showDeleteConfirm = signal(false);

  readonly canManage = this.roles.canManage;

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  ngOnInit(): void {
    this.title.setTitle('Expense – DHH');
    const id = this.route.snapshot.paramMap.get('id')!;
    this.load(id);
  }

  private load(id: string): void {
    this.expenseService.getExpense(id).subscribe({
      next: (expense) => {
        this.expense.set(expense);
        this.loading.set(false);
        this.loadEvidence(id);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private loadEvidence(id: string): void {
    this.evidenceService.getEvidenceForExpense(id).subscribe({
      next: (ev) => {
        this.evidence.set(ev);
        const images = ev.filter((e) => e.mime_type !== 'application/pdf');
        if (images.length === 0) return;
        this.evidenceService.getSignedUrls(images.map((e) => e.storage_path)).subscribe({
          next: (urls) => {
            const map: Record<string, string> = {};
            images.forEach((e, i) => (map[e.id] = urls[i]));
            this.signedUrls.set(map);
          },
          error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
        });
      },
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
  }

  back(): void {
    this.router.navigate(['/expenses']);
  }

  openEdit(): void {
    this.showEditForm.set(true);
  }

  onEditSaved(): void {
    this.showEditForm.set(false);
    this.load(this.expense()!.id);
  }

  confirmDelete(): void {
    const expense = this.expense();
    if (!expense) return;
    this.expenseService.hardDeleteExpense(expense.id).subscribe({
      next: () => this.router.navigate(['/expenses']),
      error: (err) => {
        this.showDeleteConfirm.set(false);
        this.loadError.set(err?.message ?? 'Delete failed.');
      },
    });
  }

  deleteEvidence(ev: ExpenseEvidence): void {
    this.evidenceService.deleteEvidence(ev.id, ev.storage_path).subscribe(() => {
      this.evidence.update((prev) => prev.filter((e) => e.id !== ev.id));
    });
  }
}
