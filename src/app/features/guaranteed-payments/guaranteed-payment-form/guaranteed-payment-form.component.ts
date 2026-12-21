import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  computed,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  GuaranteedPaymentService,
  CreateGuaranteedPaymentPayload,
  GuaranteedPayment,
  UpdateGuaranteedPaymentPayload,
} from '../../../core/services/guaranteed-payment.service';
import { todayIso } from '../../../shared/format';
import { HOURLY_RATE_USD, guaranteedPaymentAmount } from '../../../core/config';

@Component({
  selector: 'app-guaranteed-payment-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  styles: `
    label {
      font-size: 0.875rem;
      font-weight: 500;
      color: var(--slate-700);
    }
    input,
    textarea {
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
    }
    textarea {
      resize: vertical;
      min-height: 4rem;
    }
    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }
    .hours-preview {
      padding: 0.5rem 0.75rem;
      background: var(--blue-50);
      border: 1px solid var(--blue-200);
      border-radius: 0.375rem;
      font-size: 0.875rem;
      color: var(--blue-700);
    }
    .amount-preview {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 0.625rem 0.75rem;
      background: #f0fff4;
      border: 1px solid #c6f6d5;
      border-radius: 0.375rem;
      font-size: 0.875rem;
      color: #276749;
    }
    .amount-preview strong {
      font-size: 1.0625rem;
    }
    .actions {
      display: flex;
      gap: 0.75rem;
      justify-content: flex-end;
      padding-top: 0.5rem;
      border-top: 1px solid var(--slate-200);
      margin-top: 0.5rem;
    }
    .btn-cancel {
      padding: 0.5rem 1rem;
      border: 1px solid var(--slate-200);
      border-radius: 0.375rem;
      background: var(--white);
      color: var(--slate-700);
      font-size: 0.9375rem;
      cursor: pointer;
    }
    .btn-submit {
      padding: 0.5rem 1.25rem;
      background: var(--brand-700);
      color: var(--white);
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;
      &:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    }
    .server-error {
      padding: 0.625rem;
      background: var(--danger-soft);
      border: 1px solid var(--danger-border);
      border-radius: 0.375rem;
      color: var(--danger-dark);
      font-size: 0.875rem;
    }
  `,
  template: `
    @if (serverError()) {
      <p class="server-error">{{ serverError() }}</p>
    }

    <form class="form" [formGroup]="form" (ngSubmit)="submit()">
      <div class="row">
        <div class="field">
          <label for="work_date">Work Date *</label>
          <input id="work_date" type="date" formControlName="work_date" />
          @if (form.get('work_date')?.touched && form.get('work_date')?.hasError('required')) {
            <span class="error-msg">Date is required.</span>
          }
        </div>
        <div class="field">
          <label for="hours_billed">Hours *</label>
          <input
            id="hours_billed"
            type="number"
            step="0.25"
            min="0.25"
            max="16"
            formControlName="hours_billed"
            placeholder="0.00"
            (input)="updatePreview()"
          />
          @if (
            form.get('hours_billed')?.touched && form.get('hours_billed')?.hasError('required')
          ) {
            <span class="error-msg">Hours are required.</span>
          }
          @if (form.get('hours_billed')?.touched && form.get('hours_billed')?.hasError('max')) {
            <span class="error-msg">Cannot exceed 16 hours in a single day.</span>
          }
        </div>
      </div>

      <div class="amount-preview">
        <span>Rate: \${{ hourlyRate.toFixed(2) }}/hour</span>
        <span>
          Amount: <strong>\${{ amountPreview().toFixed(2) }}</strong>
        </span>
      </div>

      @if (monthlyHoursPreview() !== null) {
        <div class="hours-preview">
          Monthly total after this entry:
          <strong>{{ monthlyHoursPreview()!.toFixed(2) }} hrs</strong>
          @if (hourCap() !== null) {
            / {{ hourCap() }} hr cap
          }
        </div>
      }

      <div class="field">
        <label for="work_description">Work Description *</label>
        <textarea id="work_description" formControlName="work_description" rows="3"></textarea>
        @if (
          form.get('work_description')?.touched &&
          form.get('work_description')?.hasError('required')
        ) {
          <span class="error-msg">Description is required.</span>
        }
      </div>

      <div class="actions">
        <button type="button" class="btn-cancel" (click)="cancelled.emit()">Cancel</button>
        <button type="submit" class="btn-submit" [disabled]="saving()">
          {{ saving() ? 'Saving…' : payment() ? 'Save Changes' : 'Log Entry' }}
        </button>
      </div>
    </form>
  `,
})
export class GuaranteedPaymentFormComponent implements OnInit {
  /** When set, the form edits this entry instead of creating one. */
  readonly payment = input<GuaranteedPayment | null>(null);
  readonly saved = output<GuaranteedPayment>();
  readonly cancelled = output<void>();

  private readonly gpService = inject(GuaranteedPaymentService);

  readonly saving = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly hourlyRate = HOURLY_RATE_USD;
  private readonly hoursInput = signal(0);
  readonly amountPreview = computed(() => guaranteedPaymentAmount(this.hoursInput()));
  readonly monthlyHoursPreview = signal<number | null>(null);
  readonly hourCap = signal<number | null>(null);
  private currentMonthlyHours = 0;

  readonly form = new FormGroup({
    work_date: new FormControl(todayIso(), Validators.required),
    hours_billed: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(0.25),
      Validators.max(16),
    ]),
    work_description: new FormControl('', Validators.required),
  });

  ngOnInit(): void {
    const existing = this.payment();
    if (existing) {
      this.form.setValue({
        work_date: existing.work_date,
        hours_billed: existing.hours_billed,
        work_description: existing.work_description,
      });
    }
    const now = new Date();
    this.gpService.getMonthlyHours(now.getFullYear(), now.getMonth() + 1).subscribe((hours) => {
      this.currentMonthlyHours = hours;
    });
  }

  updatePreview(): void {
    const hours = Number(this.form.get('hours_billed')?.value ?? 0);
    this.hoursInput.set(hours);
    if (hours > 0) {
      this.monthlyHoursPreview.set(this.currentMonthlyHours + hours);
    } else {
      this.monthlyHoursPreview.set(null);
    }
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const value = this.form.getRawValue();
    const payload: CreateGuaranteedPaymentPayload = {
      work_date: value.work_date!,
      hours_billed: Number(value.hours_billed),
      work_description: value.work_description!,
    };

    this.saving.set(true);
    this.serverError.set(null);

    const existing = this.payment();
    if (existing) {
      const update: UpdateGuaranteedPaymentPayload = payload;
      this.gpService.updatePayment(existing.id, update).subscribe({
        next: (gp) => {
          this.saving.set(false);
          this.saved.emit(gp);
        },
        error: (err) => {
          this.saving.set(false);
          this.serverError.set(err?.message ?? 'Failed to save changes.');
        },
      });
      return;
    }

    this.gpService.createPayment(payload).subscribe({
      next: (gp) => {
        this.saving.set(false);
        this.saved.emit(gp);
      },
      error: (err) => {
        this.saving.set(false);
        this.serverError.set(
          err?.message ??
            'Failed to save entry. (A duplicate entry for this date may already exist.)',
        );
      },
    });
  }
}
