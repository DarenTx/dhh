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
import {
  GuaranteedPaymentService,
  GuaranteedPayment,
} from '../../../core/services/guaranteed-payment.service';
import { RoleService } from '../../../core/role/role.service';
import { AuthenticationService } from '../../../core/auth/authentication.service';
import { ExpenseCategoryService } from '../../../core/services/expense-category.service';
import { LoadErrorComponent } from '../../../shared/components/load-error/load-error.component';
import { AdminService } from '../../../core/services/admin.service';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { GuaranteedPaymentFormComponent } from '../guaranteed-payment-form/guaranteed-payment-form.component';
import { HOURLY_RATE_USD, guaranteedPaymentAmount } from '../../../core/config';

@Component({
  selector: 'app-guaranteed-payment-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GuaranteedPaymentFormComponent,
    ConfirmDialogComponent,
    ModalComponent,
    LoadErrorComponent,
    NgIconComponent,
  ],
  styles: `
    .page {
      padding: 1.5rem;
      max-width: 40rem;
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
      font-size: 1rem;
      font-weight: 600;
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
      background: var(--brand-700);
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
      <app-load-error what="this entry" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="page">
      <button class="back-btn" (click)="back()">
        <ng-icon name="heroChevronLeft" size="16" />
        Back to Guaranteed Payments
      </button>

      @if (loading()) {
        <p style="color:var(--slate-500)">Loading…</p>
      } @else if (!payment()) {
        <p style="color:var(--slate-500)">Entry not found.</p>
      } @else {
        <div class="card">
          <div class="expense-header">
            <p class="expense-title">{{ submitterName() ?? 'Unknown Submitter' }}</p>
            <p class="expense-amount">
              {{ payment()!.hours_billed }} hrs · \${{ entryAmount().toFixed(2) }}
            </p>
          </div>
          <div class="detail-grid">
            <span class="dl">Work Date</span>
            <span class="dv">{{ payment()!.work_date }}</span>
            <span class="dl">Rate</span>
            <span class="dv">\${{ entryRate().toFixed(2) }}/hour</span>
            <span class="dl">Amount</span>
            <span class="dv">\${{ entryAmount().toFixed(2) }}</span>
            @if (payment()!.reimbursed_at) {
              <span class="dl">Paid</span>
              <span class="dv">
                {{ payment()!.reimbursed_at }}
                @if (payment()!.reimbursed_via) {
                  · {{ payment()!.reimbursed_via }}
                }
              </span>
            }
            <span class="dl">Description</span>
            <span class="dv">{{ payment()!.work_description }}</span>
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
      }
    </div>

    @if (showEditForm()) {
      <app-modal label="Edit entry" maxWidth="480px" (closed)="showEditForm.set(false)">
        <h3>Edit Entry</h3>
        <app-guaranteed-payment-form
          [payment]="payment()"
          (saved)="onEditSaved()"
          (cancelled)="showEditForm.set(false)"
        />
      </app-modal>
    }

    @if (showDeleteConfirm()) {
      <app-confirm-dialog
        title="Delete Entry?"
        (confirmed)="confirmDelete()"
        (cancelled)="showDeleteConfirm.set(false)"
      >
        This will permanently remove the entry for
        <strong>{{ payment()!.hours_billed }} hrs</strong> on {{ payment()!.work_date }}. This
        cannot be undone.
      </app-confirm-dialog>
    }
  `,
})
export class GuaranteedPaymentDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly gpService = inject(GuaranteedPaymentService);
  private readonly roles = inject(RoleService);
  private readonly authService = inject(AuthenticationService);
  private readonly adminService = inject(AdminService);
  private readonly expenseCategoryService = inject(ExpenseCategoryService);

  readonly currentUserId = toSignal(
    this.authService.getSession().pipe(map((s) => s?.user?.id ?? null)),
    { initialValue: null as string | null },
  );

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly payment = signal<GuaranteedPayment | null>(null);
  readonly submitterName = signal<string | null>(null);

  readonly canEdit = computed(() => {
    const payment = this.payment();
    if (!payment || !this.canManage()) return false;
    const uid = this.currentUserId();
    return !!uid && payment.created_by === uid;
  });

  readonly canDelete = computed(() => this.canManage());

  readonly showEditForm = signal(false);

  readonly entryRate = computed(() => Number(this.payment()?.hourly_rate ?? HOURLY_RATE_USD));
  readonly entryAmount = computed(() => {
    const gp = this.payment();
    if (!gp) return 0;
    return gp.amount != null
      ? Number(gp.amount)
      : guaranteedPaymentAmount(Number(gp.hours_billed), this.entryRate());
  });
  readonly Number = Number;

  // Delete state
  readonly showDeleteConfirm = signal(false);

  readonly canManage = this.roles.canManage;

  retryLoad(): void {
    this.loadError.set(null);
    this.ngOnInit();
  }

  ngOnInit(): void {
    this.title.setTitle('GP Entry – DHH');
    const id = this.route.snapshot.paramMap.get('id')!;
    this.load(id);
  }

  private load(id: string): void {
    this.gpService.getPayment(id).subscribe({
      next: (gp) => {
        this.payment.set(gp);
        this.loading.set(false);
        if (gp.created_by) {
          this.loadSubmitter(gp.created_by);
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message ?? 'Load failed.');
      },
    });
  }

  private loadSubmitter(userId: string): void {
    this.adminService.getUserName(userId).subscribe({
      next: (name) => this.submitterName.set(name),
      error: (err) => this.loadError.set(err?.message ?? 'Load failed.'),
    });
  }

  back(): void {
    this.router.navigate(['/guaranteed-payments']);
  }

  openEdit(): void {
    this.showEditForm.set(true);
  }

  onEditSaved(): void {
    this.showEditForm.set(false);
    this.load(this.payment()!.id);
  }

  confirmDelete(): void {
    const gp = this.payment();
    if (!gp) return;
    this.gpService.hardDeletePayment(gp.id).subscribe({
      next: () => this.router.navigate(['/guaranteed-payments']),
      error: (err) => {
        this.showDeleteConfirm.set(false);
        this.loadError.set(err?.message ?? 'Delete failed.');
      },
    });
  }
}
