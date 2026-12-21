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
import { ReactiveFormsModule, FormControl, FormGroup, Validators } from '@angular/forms';
import { NgIconComponent } from '@ng-icons/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  GuaranteedPaymentService,
  GuaranteedPayment,
  UpdateGuaranteedPaymentPayload,
} from '../../../core/services/guaranteed-payment.service';
import { RoleService } from '../../../core/role/role.service';
import { AuthenticationService } from '../../../core/auth/authentication.service';
import { SettingsService } from '../../../core/services/settings.service';
import { LoadErrorComponent } from '../../../shared/components/load-error/load-error.component';
import { AdminService } from '../../../core/services/admin.service';
import { HOURLY_RATE_USD, guaranteedPaymentAmount } from '../../../core/config';

@Component({
  selector: 'app-guaranteed-payment-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadErrorComponent, NgIconComponent, ReactiveFormsModule],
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
      color: #4a5568;
      font-size: 0.875rem;
      padding: 0;
      margin-bottom: 1.25rem;
    }
    h1 {
      margin: 0 0 0.25rem;
      font-size: 1.5rem;
      font-weight: 700;
      color: #2d3748;
    }
    .meta {
      color: #718096;
      font-size: 0.9375rem;
      margin-bottom: 1.5rem;
    }

    .card {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 0.75rem;
      padding: 1.25rem;
      margin-bottom: 1rem;
    }
    .card-title {
      font-size: 1rem;
      font-weight: 600;
      color: #2d3748;
      margin: 0 0 1rem;
    }

    .expense-header {
      margin-bottom: 1.25rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid #edf2f7;
    }
    .expense-title {
      font-size: 1.25rem;
      font-weight: 700;
      color: #1a202c;
      margin: 0 0 0.3rem;
    }
    .expense-amount {
      font-size: 1.125rem;
      font-weight: 600;
      color: #2d3748;
      margin: 0;
    }

    .section-label {
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #5a6b7a;
      margin: 0 0 0.75rem;
    }

    .detail-grid {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.5rem 1.5rem;
      font-size: 0.9375rem;
    }
    .dl {
      color: #718096;
      font-weight: 500;
    }
    .dv {
      color: #2d3748;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.25rem 0.625rem;
      border-radius: 9999px;
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .status-pending {
      background: #fef3c7;
      color: #92400e;
    }
    .status-approved {
      background: #d1fae5;
      color: #065f46;
    }
    .status-rejected {
      background: #fee2e2;
      color: #991b1b;
    }

    .action-row {
      display: flex;
      gap: 0.75rem;
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid #edf2f7;
    }
    .btn-edit {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: #fff;
      color: #2b6cb0;
      border: 1px solid #bee3f8;
      border-radius: 0.375rem;
      font-size: 0.875rem;
      cursor: pointer;
      &:hover {
        background: #ebf4ff;
      }
    }
    .btn-delete {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: #fff;
      color: #c53030;
      border: 1px solid #feb2b2;
      border-radius: 0.375rem;
      font-size: 0.875rem;
      cursor: pointer;
      &:hover {
        background: #fff5f5;
      }
    }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.4);
      z-index: 200;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    }
    .modal {
      background: #fff;
      border-radius: 0.75rem;
      padding: 1.5rem;
      width: 100%;
      max-width: 480px;
      max-height: 90vh;
      overflow-y: auto;
    }
    .modal h3 {
      margin: 0 0 1.25rem;
      font-size: 1.125rem;
      font-weight: 700;
      color: #2d3748;
    }

    .form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    .field label {
      font-size: 0.875rem;
      font-weight: 500;
      color: #4a5568;
    }
    .field input,
    .field textarea {
      padding: 0.5rem 0.75rem;
      border: 1px solid #e2e8f0;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      color: #2d3748;
      background: #fff;
      width: 100%;
      box-sizing: border-box;
      &:focus {
        outline: 2px solid #3182ce;
        outline-offset: -1px;
      }
      &.invalid {
        border-color: #e53e3e;
      }
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }
    .error-msg {
      font-size: 0.8125rem;
      color: #e53e3e;
    }
    .btn-row {
      display: flex;
      gap: 0.75rem;
      justify-content: flex-end;
      margin-top: 0.5rem;
    }
    .btn-secondary {
      padding: 0.5rem 1rem;
      background: #edf2f7;
      color: #4a5568;
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      cursor: pointer;
    }
    .btn-primary {
      padding: 0.5rem 1.25rem;
      background: #2b6cb0;
      color: #fff;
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
      background: #e53e3e;
      color: #fff;
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;
    }
    .confirm-body {
      font-size: 0.9375rem;
      color: #4a5568;
      margin-bottom: 1.5rem;
      line-height: 1.5;
    }
    .server-error {
      padding: 0.625rem;
      background: #fff5f5;
      border: 1px solid #feb2b2;
      border-radius: 0.375rem;
      color: #c53030;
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
        <p style="color:#718096">Loading…</p>
      } @else if (!payment()) {
        <p style="color:#718096">Entry not found.</p>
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
      <div class="modal-backdrop" (click)="showEditForm.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3>Edit Entry</h3>
          @if (editError()) {
            <p class="server-error">{{ editError() }}</p>
          }
          <form class="form" [formGroup]="editForm" (ngSubmit)="saveEdit()">
            <div class="form-row">
              <div class="field">
                <label for="edit-date">Work Date *</label>
                <input
                  id="edit-date"
                  type="date"
                  formControlName="work_date"
                  [class.invalid]="
                    editForm.get('work_date')?.touched && editForm.get('work_date')?.invalid
                  "
                />
                @if (
                  editForm.get('work_date')?.touched &&
                  editForm.get('work_date')?.hasError('required')
                ) {
                  <span class="error-msg">Date is required.</span>
                }
              </div>
              <div class="field">
                <label for="edit-hours">Hours *</label>
                <input
                  id="edit-hours"
                  type="number"
                  step="0.25"
                  min="0.25"
                  formControlName="hours_billed"
                  (input)="editHoursInput.set(Number(editForm.get('hours_billed')?.value ?? 0))"
                  [class.invalid]="
                    editForm.get('hours_billed')?.touched && editForm.get('hours_billed')?.invalid
                  "
                />
                @if (
                  editForm.get('hours_billed')?.touched &&
                  editForm.get('hours_billed')?.hasError('required')
                ) {
                  <span class="error-msg">Hours are required.</span>
                }
              </div>
            </div>
            <p style="margin:0;color:#276749;font-size:0.9375rem">
              Rate: \${{ entryRate().toFixed(2) }}/hour · Amount:
              <strong>\${{ editAmountPreview().toFixed(2) }}</strong>
            </p>
            <div class="field">
              <label for="edit-desc">Work Description *</label>
              <textarea
                id="edit-desc"
                formControlName="work_description"
                rows="3"
                [class.invalid]="
                  editForm.get('work_description')?.touched &&
                  editForm.get('work_description')?.invalid
                "
              ></textarea>
              @if (
                editForm.get('work_description')?.touched &&
                editForm.get('work_description')?.hasError('required')
              ) {
                <span class="error-msg">Description is required.</span>
              }
            </div>
            <div class="btn-row">
              <button type="button" class="btn-secondary" (click)="showEditForm.set(false)">
                Cancel
              </button>
              <button type="submit" class="btn-primary" [disabled]="editSaving()">
                {{ editSaving() ? 'Saving…' : 'Save Changes' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    @if (showDeleteConfirm()) {
      <div class="modal-backdrop" (click)="showDeleteConfirm.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3>Delete Entry?</h3>
          <p class="confirm-body">
            This will permanently remove the entry for
            <strong>{{ payment()!.hours_billed }} hrs</strong> on {{ payment()!.work_date }}. This
            cannot be undone.
          </p>
          <div class="btn-row">
            <button type="button" class="btn-secondary" (click)="showDeleteConfirm.set(false)">
              Cancel
            </button>
            <button type="button" class="btn-danger" (click)="confirmDelete()">Delete</button>
          </div>
        </div>
      </div>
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
  private readonly settingsService = inject(SettingsService);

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

  // Edit state
  readonly showEditForm = signal(false);
  readonly editSaving = signal(false);
  readonly editError = signal<string | null>(null);

  readonly editForm = new FormGroup({
    work_date: new FormControl('', Validators.required),
    hours_billed: new FormControl<number | null>(null, [Validators.required, Validators.min(0.25)]),
    work_description: new FormControl('', Validators.required),
  });

  readonly entryRate = computed(() => Number(this.payment()?.hourly_rate ?? HOURLY_RATE_USD));
  readonly entryAmount = computed(() => {
    const gp = this.payment();
    if (!gp) return 0;
    return gp.amount != null
      ? Number(gp.amount)
      : guaranteedPaymentAmount(Number(gp.hours_billed), this.entryRate());
  });
  readonly editHoursInput = signal(0);
  readonly editAmountPreview = computed(() =>
    guaranteedPaymentAmount(this.editHoursInput(), this.entryRate()),
  );
  readonly Number = Number;

  // Delete state
  readonly showDeleteConfirm = signal(false);

  canManage(): boolean {
    return this.roles.isManagerOrAbove();
  }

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
    const gp = this.payment()!;
    this.editForm.setValue({
      work_date: gp.work_date,
      hours_billed: gp.hours_billed,
      work_description: gp.work_description,
    });
    this.editHoursInput.set(Number(gp.hours_billed));
    this.editError.set(null);
    this.showEditForm.set(true);
  }

  saveEdit(): void {
    this.editForm.markAllAsTouched();
    if (this.editForm.invalid) return;
    const v = this.editForm.getRawValue();
    const payload: UpdateGuaranteedPaymentPayload = {
      work_date: v.work_date!,
      hours_billed: Number(v.hours_billed),
      work_description: v.work_description!,
    };
    this.editSaving.set(true);
    this.editError.set(null);
    this.gpService.updatePayment(this.payment()!.id, payload).subscribe({
      next: () => {
        this.editSaving.set(false);
        this.showEditForm.set(false);
        this.load(this.payment()!.id);
      },
      error: (err) => {
        this.editSaving.set(false);
        this.editError.set(err?.message ?? 'Failed to save changes.');
      },
    });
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
