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
import { expenseTitle, money } from '../../../shared/format';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ExpenseFormComponent } from '../expense-form/expense-form.component';
import { MileageFormComponent } from '../mileage-form/mileage-form.component';
import { mileageRateLabel } from '../../../core/config';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { CardComponent } from '../../../shared/ui/card.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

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
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
  ],
  styles: `
    .page > button[app-button] {
      margin-bottom: 1.25rem;
    }
    app-card {
      margin-bottom: 1rem;
    }
    .evidence-item > button[app-button] {
      position: absolute;
      top: 0.375rem;
      right: 0.375rem;
    }
    .page {
      padding: 1.5rem;
      max-width: 48rem;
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

    .action-row {
      display: flex;
      gap: 0.75rem;
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--slate-100);
    }
  `,
  template: `
    @if (loadError()) {
      <app-load-error what="this expense" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="page">
      <button app-button variant="link" (click)="back()">
        <ng-icon name="heroChevronLeft" size="16" />
        Back to Expenses
      </button>

      @if (loading()) {
        <p style="color:var(--slate-500)">Loading…</p>
      } @else if (!expense()) {
        <p style="color:var(--slate-500)">Expense not found.</p>
      } @else {
        <app-card>
          <div class="expense-header">
            <p class="expense-title">{{ expenseTitle(expense()!) }}</p>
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
            <span class="dl">Details</span>
            <span class="dv" style="white-space:pre-wrap">{{ expense()!.description }}</span>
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
                <button app-button variant="ghost" size="sm" (click)="openEdit()">
                  <ng-icon name="heroPencilSquare" size="14" />
                  Edit
                </button>
              }
              @if (canDelete()) {
                <button
                  app-button
                  variant="danger-ghost"
                  size="sm"
                  (click)="showDeleteConfirm.set(true)"
                >
                  <ng-icon name="heroTrash" size="14" />
                  Delete
                </button>
              }
            </div>
          }
        </app-card>

        @if (expense()!.miles === null) {
          <app-card>
            <p class="card-title">Evidence ({{ evidence().length }})</p>
            @if (evidence().length === 0) {
              <app-empty-state message="No files attached." />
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
                        app-button
                        variant="icon-danger"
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
          </app-card>
        } @else {
          <app-card>
            <p class="card-title">Mileage log</p>
            <p style="color:var(--slate-500);font-size:0.875rem;">
              No receipt required — this entry (date, miles, purpose) is the IRS record. Standard
              mileage already covers fuel/charging for this trip.
            </p>
          </app-card>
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
  readonly expenseTitle = expenseTitle;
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
