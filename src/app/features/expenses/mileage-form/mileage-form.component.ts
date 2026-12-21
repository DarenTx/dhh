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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIconComponent } from '@ng-icons/core';
import {
  ExpenseService,
  CreateExpensePayload,
  Expense,
  UpdateExpensePayload,
} from '../../../core/services/expense.service';
import { ExpenseCategoryService } from '../../../core/services/expense-category.service';
import { PropertyService, Property } from '../../../core/services/property.service';
import { todayIso } from '../../../shared/format';
import { mileageAmount, mileageRateForDate, mileageRateLabel } from '../../../core/config';

/** IRS category "Auto and travel"; subcategory looked up by name. */
const AUTO_AND_TRAVEL_CATEGORY_ID = 2;
const MILEAGE_SUBCATEGORY_NAME = 'Mileage reimbursement';

@Component({
  selector: 'app-mileage-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, NgIconComponent],
  styles: `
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
    label {
      font-size: 0.875rem;
      font-weight: 500;
      color: var(--slate-700);
    }
    input,
    select,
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
        outline: 2px solid var(--brand-700);
        outline-offset: -1px;
      }
    }
    textarea {
      resize: vertical;
      min-height: 3.5rem;
    }
    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }
    .amount-preview {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 0.625rem 0.75rem;
      background: var(--brand-soft);
      border: 1px solid var(--brand-border);
      border-radius: 0.375rem;
      font-size: 0.875rem;
      color: var(--brand-900);
    }
    .amount-preview strong {
      font-size: 1.0625rem;
    }
    .hint {
      font-size: 0.8125rem;
      color: var(--muted);
      margin: 0;
    }
    .error-msg {
      font-size: 0.8125rem;
      color: var(--danger-dark);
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
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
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
          <label for="mileage_date">Trip Date *</label>
          <input
            id="mileage_date"
            type="date"
            formControlName="date"
            (input)="updatePreview()"
            (change)="updatePreview()"
          />
          @if (form.get('date')?.touched && form.get('date')?.hasError('required')) {
            <span class="error-msg">Date is required.</span>
          }
        </div>
        <div class="field">
          <label for="miles">Miles *</label>
          <input
            id="miles"
            type="number"
            step="0.1"
            min="0.1"
            formControlName="miles"
            placeholder="0.0"
            (input)="updatePreview()"
          />
          @if (form.get('miles')?.touched && form.get('miles')?.invalid) {
            <span class="error-msg">Enter the miles driven.</span>
          }
        </div>
      </div>

      <div class="amount-preview">
        <span>IRS rate: {{ rateLabel() }}</span>
        <span>
          Amount: <strong>\${{ amountPreview().toFixed(2) }}</strong>
        </span>
      </div>
      <p class="hint">
        Standard mileage covers fuel/charging, wear, and insurance — don't also log charging or gas
        for the same trip. No receipt needed; this log entry is the record.
      </p>

      <div class="field">
        <label for="mileage_description">Purpose *</label>
        <textarea
          id="mileage_description"
          formControlName="description"
          rows="2"
          placeholder="e.g. Fort Worth to Yukon — 512 S 3rd inspection, round trip"
        ></textarea>
        @if (form.get('description')?.touched && form.get('description')?.hasError('required')) {
          <span class="error-msg">Purpose is required (the IRS wants it in the log).</span>
        }
      </div>

      <div class="field">
        <label for="mileage_property_id">Property</label>
        <select id="mileage_property_id" formControlName="property_id">
          <option value="">LLC-wide</option>
          @for (property of properties(); track property.id) {
            <option [value]="property.id">{{ property.address_line1 }}</option>
          }
        </select>
      </div>

      <div class="actions">
        <button type="button" class="btn-cancel" (click)="cancelled.emit()">Cancel</button>
        <button type="submit" class="btn-submit" [disabled]="saving()">
          <ng-icon name="heroCheck" size="15" />
          {{ saving() ? 'Saving…' : expense() ? 'Save Changes' : 'Log Mileage' }}
        </button>
      </div>
    </form>
  `,
})
export class MileageFormComponent implements OnInit {
  /** When set, the form edits this mileage entry instead of creating one. */
  readonly expense = input<Expense | null>(null);
  readonly saved = output<Expense>();
  readonly cancelled = output<void>();

  private readonly expenseService = inject(ExpenseService);
  private readonly expenseCategoryService = inject(ExpenseCategoryService);
  private readonly propertyService = inject(PropertyService);

  readonly saving = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly properties = signal<Property[]>([]);
  private readonly milesInput = signal(0);
  private readonly dateInput = signal(todayIso());

  /** Editing keeps the snapshotted rate; new entries use the date's IRS rate. */
  readonly rate = computed(() => {
    const existing = this.expense();
    if (existing?.mileage_rate != null) return Number(existing.mileage_rate);
    return mileageRateForDate(this.dateInput() || todayIso());
  });
  readonly rateLabel = computed(() => mileageRateLabel(this.rate()));
  readonly amountPreview = computed(() => mileageAmount(this.milesInput(), this.rate()));

  readonly form = new FormGroup({
    date: new FormControl(todayIso(), Validators.required),
    miles: new FormControl<number | null>(null, [Validators.required, Validators.min(0.1)]),
    description: new FormControl('', Validators.required),
    property_id: new FormControl(''),
  });

  ngOnInit(): void {
    this.propertyService.getProperties().subscribe((props) => this.properties.set(props));
    const existing = this.expense();
    if (existing) {
      this.form.setValue({
        date: existing.date,
        miles: existing.miles != null ? Number(existing.miles) : null,
        description: existing.description,
        property_id: existing.property_id ?? '',
      });
      this.updatePreview();
    }
  }

  updatePreview(): void {
    this.milesInput.set(Number(this.form.get('miles')?.value ?? 0));
    this.dateInput.set(this.form.get('date')?.value ?? todayIso());
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const value = this.form.getRawValue();
    const miles = Number(value.miles);
    const rate = this.rate();
    const base = {
      date: value.date!,
      amount: mileageAmount(miles, rate),
      description: value.description!,
      miles,
      mileage_rate: rate,
    };

    this.saving.set(true);
    this.serverError.set(null);

    const existing = this.expense();
    if (existing) {
      const update: UpdateExpensePayload = {
        ...base,
        property_id: value.property_id ? value.property_id : null,
      };
      this.expenseService.updateExpense(existing.id, update).subscribe({
        next: (expense) => {
          this.saving.set(false);
          this.saved.emit(expense);
        },
        error: (err) => {
          this.saving.set(false);
          this.serverError.set(err?.message ?? 'Failed to save changes.');
        },
      });
      return;
    }

    this.expenseCategoryService.getSubcategories(AUTO_AND_TRAVEL_CATEGORY_ID).subscribe({
      next: (subs) => {
        const subcategory = subs.find(
          (s) => s.name.trim().toLowerCase() === MILEAGE_SUBCATEGORY_NAME.toLowerCase(),
        );
        if (!subcategory) {
          this.saving.set(false);
          this.serverError.set(
            `Subcategory "${MILEAGE_SUBCATEGORY_NAME}" not found under Auto and travel.`,
          );
          return;
        }
        const payload: CreateExpensePayload = {
          ...base,
          irs_category_id: AUTO_AND_TRAVEL_CATEGORY_ID,
          subcategory_id: subcategory.id,
          ...(value.property_id ? { property_id: value.property_id } : {}),
        };
        this.expenseService.createExpense(payload).subscribe({
          next: (expense) => {
            this.saving.set(false);
            this.saved.emit(expense);
          },
          error: (err) => {
            this.saving.set(false);
            this.serverError.set(err?.message ?? 'Failed to save mileage entry.');
          },
        });
      },
      error: (err) => {
        this.saving.set(false);
        this.serverError.set(err?.message ?? 'Failed to load categories.');
      },
    });
  }
}
