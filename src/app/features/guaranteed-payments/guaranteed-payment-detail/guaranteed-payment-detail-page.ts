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
import { ButtonComponent } from '../../../shared/ui/button.component';
import { CardComponent } from '../../../shared/ui/card.component';

@Component({
  selector: 'app-guaranteed-payment-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GuaranteedPaymentFormComponent,
    ConfirmDialogComponent,
    ModalComponent,
    LoadErrorComponent,
    NgIconComponent,
    ButtonComponent,
    CardComponent,
  ],
  styles: `
    .page > button[app-button] {
      margin-bottom: 1.25rem;
    }
    app-card {
      margin-bottom: 1rem;
    }
    .page {
      padding: 1.5rem;
      max-width: 40rem;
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
      <app-load-error what="this entry" [detail]="loadError()" (retry)="retryLoad()" />
    }
    <div class="page">
      <button app-button variant="link" (click)="back()">
        <ng-icon name="heroChevronLeft" size="16" />
        Back to Guaranteed Payments
      </button>

      @if (loading()) {
        <p style="color:var(--slate-500)">Loading…</p>
      } @else if (!payment()) {
        <p style="color:var(--slate-500)">Entry not found.</p>
      } @else {
        <app-card>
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
