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
import { CurrencyPipe } from '@angular/common';
import { NgIconComponent } from '@ng-icons/core';
import {
  ExpenseService,
  CreateExpensePayload,
  Expense,
  UpdateExpensePayload,
} from '../../../core/services/expense.service';
import { ExpenseEvidenceService } from '../../../core/services/expense-evidence.service';
import {
  ExpenseCategoryService,
  IrsCategory,
  ExpenseSubcategory,
} from '../../../core/services/expense-category.service';
import { PropertyService, Property } from '../../../core/services/property.service';
import {
  AiExtractionService,
  ExpenseExtractionResult,
} from '../../../core/services/ai-extraction.service';
import { todayIso } from '../../../shared/format';

type WizardStep = 1 | 2 | 3;

@Component({
  selector: 'app-expense-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, NgIconComponent, CurrencyPipe],
  styles: `
    .wizard-steps {
      display: flex;
      gap: 0;
      margin-bottom: 1.5rem;
    }

    .step-indicator {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.875rem;
      color: var(--slate-600);

      &.active {
        color: var(--blue-700);
        font-weight: 600;
      }
      &.done {
        color: var(--green-600);
      }
    }

    .step-num {
      width: 1.5rem;
      height: 1.5rem;
      border-radius: 50%;
      background: var(--slate-200);
      color: var(--slate-500);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.75rem;
      font-weight: 700;

      .active & {
        background: var(--blue-700);
        color: var(--white);
      }
      .done & {
        background: var(--green-600);
        color: var(--white);
      }
    }

    .step-sep {
      flex: 1;
      height: 1px;
      background: var(--slate-200);
      margin: 0 0.375rem;
      align-self: center;
    }

    .drop-zone {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border: 2px dashed var(--slate-300);
      border-radius: 0.5rem;
      padding: 2rem;
      text-align: center;
      cursor: pointer;
      transition:
        border-color 0.15s,
        background 0.15s;
      margin-bottom: 1rem;

      &:hover,
      &.dragover {
        border-color: var(--blue-400);
        background: var(--blue-100);
      }
    }

    .drop-zone input[type='file'] {
      display: none;
    }

    .drop-icon {
      color: var(--slate-600);
      margin-bottom: 0.5rem;
      display: flex;
    }

    .drop-label {
      font-size: 0.9375rem;
      color: var(--slate-700);
      margin: 0;
    }

    .drop-hint {
      font-size: 0.8125rem;
      color: var(--slate-600);
      margin: 0.375rem 0 0;
    }

    .evidence-list {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      margin-bottom: 0.75rem;
    }

    .evidence-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.375rem;
      padding: 0.375rem 0.625rem;
      font-size: 0.875rem;
    }

    .evidence-remove {
      background: none;
      border: none;
      cursor: pointer;
      color: var(--danger);
      padding: 0;
      display: flex;
      align-items: center;
    }

    .loading-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      padding: 2rem 0;
      color: var(--slate-500);
    }

    .loading-spinner {
      width: 2rem;
      height: 2rem;
      border: 3px solid var(--slate-200);
      border-top-color: var(--blue-700);
      border-radius: 50%;
      animation: spin 0.75s linear infinite;
    }

    .btn-small {
      padding: 0.35rem 0.75rem;
      border: 1px solid var(--slate-300);
      background: var(--white);
      color: var(--slate-800);
      border-radius: 0.375rem;
      font-size: 0.8125rem;
      cursor: pointer;

      &:hover {
        background: var(--slate-100);
      }
      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    }

    .hint {
      font-size: 0.8125rem;
      color: var(--slate-700);
      margin: 0.375rem 0 0;
    }

    .warn-msg {
      font-size: 0.8125rem;
      color: var(--amber-700);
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
        outline: 2px solid var(--blue-600);
        outline-offset: -1px;
      }

      &.invalid {
        border-color: var(--danger);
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

    @media (max-width: 480px) {
      .row {
        grid-template-columns: 1fr;
      }
    }

    .confirm-summary {
      background: var(--slate-50);
      border: 1px solid var(--slate-200);
      border-radius: 0.5rem;
      padding: 1rem;
      margin-bottom: 1rem;
    }

    .confirm-summary h4 {
      margin: 0 0 0.5rem;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--slate-800);
    }

    .confirm-summary p {
      margin: 0.25rem 0;
      font-size: 0.875rem;
      color: var(--slate-500);
    }

    .server-error {
      padding: 0.625rem;
      background: var(--danger-soft);
      border: 1px solid var(--danger-border);
      border-radius: 0.375rem;
      color: var(--danger-dark);
      font-size: 0.875rem;
    }

    .btn-row {
      display: flex;
      gap: 0.75rem;
      justify-content: flex-end;
      margin-top: 1.25rem;
    }

    .btn-secondary {
      padding: 0.5rem 1rem;
      background: var(--slate-100);
      color: var(--slate-700);
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      cursor: pointer;

      &:hover {
        background: var(--slate-200);
      }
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

      &:hover {
        background: var(--blue-800);
      }
      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    }

    .spinner {
      display: inline-block;
      width: 0.875rem;
      height: 0.875rem;
      border: 2px solid rgba(255, 255, 255, 0.4);
      border-top-color: var(--white);
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
      vertical-align: text-bottom;
      margin-right: 0.25rem;
    }

    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
  `,
  template: `
    @if (!expense()) {
      <div class="wizard-steps">
        <div class="step-indicator" [class.active]="step() === 1" [class.done]="step() > 1">
          <span class="step-num">{{ step() > 1 ? '✓' : '1' }}</span>
          <span>Upload</span>
        </div>
        <div class="step-sep"></div>
        <div class="step-indicator" [class.active]="step() === 2" [class.done]="step() > 2">
          <span class="step-num">{{ step() > 2 ? '✓' : '2' }}</span>
          <span>Expense</span>
        </div>
        <div class="step-sep"></div>
        <div class="step-indicator" [class.active]="step() === 3">
          <span class="step-num">3</span>
          <span>Confirm</span>
        </div>
      </div>
    }

    @if (step() === 1) {
      @if (extractingAi()) {
        <div class="loading-state">
          <div class="loading-spinner"></div>
          <span>Analyzing receipt with AI…</span>
        </div>
      } @else {
        @if (pendingFiles().length > 0) {
          <div class="evidence-list">
            @for (f of pendingFiles(); track $index) {
              <div class="evidence-item">
                <span>{{ f.name }}</span>
                <button
                  type="button"
                  class="evidence-remove"
                  (click)="removeFile($index)"
                  aria-label="Remove"
                >
                  <ng-icon name="heroXMark" size="16" />
                </button>
              </div>
            }
          </div>
        }

        <label
          class="drop-zone"
          [class.dragover]="dragover()"
          (dragover)="onDragOver($event)"
          (dragleave)="dragover.set(false)"
          (drop)="onDrop($event)"
        >
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
            multiple
            (change)="onFileSelected($event)"
          />
          <div class="drop-icon">
            <ng-icon name="heroDocumentArrowUp" size="32" />
          </div>
          <p class="drop-label">Drop receipts here or click to attach</p>
          <p class="drop-hint">Images or PDF · multiple allowed</p>
        </label>

        @if (extractionError()) {
          <p class="error-msg">{{ extractionError() }}</p>
        }
        @for (w of extractionWarnings(); track w) {
          <p class="warn-msg">{{ w }}</p>
        }
        @if (uploadStepError()) {
          <p class="error-msg">{{ uploadStepError() }}</p>
        }

        <div class="btn-row">
          <button type="button" class="btn-secondary" (click)="cancelled.emit()">Cancel</button>
          <button
            type="button"
            class="btn-primary"
            [disabled]="pendingFiles().length === 0"
            (click)="proceedFromUpload()"
          >
            Next: Review Expense Details
          </button>
        </div>
      }
    }

    @if (step() === 2) {
      <form class="form" [formGroup]="form" (ngSubmit)="submitExpenseForm()">
        <div class="row">
          <div class="field">
            <label for="date">Date *</label>
            <input
              id="date"
              type="date"
              formControlName="date"
              [class.invalid]="form.get('date')?.touched && form.get('date')?.invalid"
            />
            @if (form.get('date')?.touched && form.get('date')?.hasError('required')) {
              <span class="error-msg">Date is required.</span>
            }
          </div>
          <div class="field">
            <label for="amount">Amount ($) *</label>
            <input
              id="amount"
              type="number"
              step="0.01"
              min="0.01"
              formControlName="amount"
              placeholder="0.00"
              [class.invalid]="form.get('amount')?.touched && form.get('amount')?.invalid"
            />
            @if (form.get('amount')?.touched && form.get('amount')?.hasError('required')) {
              <span class="error-msg">Amount is required.</span>
            }
            @if (form.get('amount')?.touched && form.get('amount')?.hasError('min')) {
              <span class="error-msg">Amount must be greater than 0.</span>
            }
          </div>
        </div>

        <div class="field">
          <label for="description">Description *</label>
          <textarea
            id="description"
            formControlName="description"
            rows="2"
            [class.invalid]="form.get('description')?.touched && form.get('description')?.invalid"
          ></textarea>
          @if (form.get('description')?.touched && form.get('description')?.hasError('required')) {
            <span class="error-msg">Description is required.</span>
          }
        </div>

        <div class="row">
          <div class="field">
            <label for="irs_category_id">IRS Category *</label>
            <select
              id="irs_category_id"
              formControlName="irs_category_id"
              [class.invalid]="
                form.get('irs_category_id')?.touched && form.get('irs_category_id')?.invalid
              "
              (change)="onCategoryChange()"
            >
              <option value="">Select category…</option>
              @for (cat of categories(); track cat.id) {
                <option [value]="cat.id">{{ cat.name }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="subcategory_id">Sub-category *</label>
            <select
              id="subcategory_id"
              formControlName="subcategory_id"
              [class.invalid]="
                form.get('subcategory_id')?.touched && form.get('subcategory_id')?.invalid
              "
            >
              <option value="">Select sub-category…</option>
              @for (sub of subcategories(); track sub.id) {
                <option [value]="sub.id">{{ sub.name }}</option>
              }
            </select>
            @if (
              form.get('subcategory_id')?.touched &&
              form.get('subcategory_id')?.hasError('required')
            ) {
              <span class="error-msg">Sub-category is required.</span>
            }
          </div>
        </div>

        <div class="field">
          <label for="property_id">Property *</label>
          <select
            id="property_id"
            formControlName="property_id"
            [class.invalid]="form.get('property_id')?.touched && form.get('property_id')?.invalid"
          >
            <option value="">Select property or LLC…</option>
            <option [value]="llcPropertyValue">LLC-wide</option>
            @for (prop of properties(); track prop.id) {
              <option [value]="prop.id">{{ prop.address_line1 }}</option>
            }
          </select>
          @if (form.get('property_id')?.touched && form.get('property_id')?.hasError('required')) {
            <span class="error-msg">Property or LLC is required.</span>
          }
        </div>

        @if (expenseFormError()) {
          <p class="error-msg">{{ expenseFormError() }}</p>
        }

        @if (serverError()) {
          <p class="server-error">{{ serverError() }}</p>
        }
        <div class="btn-row">
          @if (expense()) {
            <button type="button" class="btn-secondary" (click)="cancelled.emit()">Cancel</button>
            <button type="submit" class="btn-primary" [disabled]="saving()">
              {{ saving() ? 'Saving…' : 'Save Changes' }}
            </button>
          } @else {
            <button type="button" class="btn-secondary" (click)="step.set(1)">
              ← Back to Upload
            </button>
            <button type="submit" class="btn-primary">Next: Confirm & Save</button>
          }
        </div>
      </form>
    }

    @if (step() === 3) {
      <div>
        <div class="confirm-summary">
          <h4>Expense Details</h4>
          <p>Date: {{ form.getRawValue().date }}</p>
          <p>Amount: {{ form.getRawValue().amount | currency }}</p>
          <p>Description: {{ form.getRawValue().description }}</p>
          <p>Category: {{ selectedCategoryName() }}</p>
          @if (selectedSubcategoryName()) {
            <p>Sub-category: {{ selectedSubcategoryName() }}</p>
          }
          @if (selectedPropertyName()) {
            <p>Property: {{ selectedPropertyName() }}</p>
          }
        </div>

        <div class="confirm-summary">
          <h4>Documents ({{ pendingFiles().length }})</h4>
          @for (f of pendingFiles(); track $index) {
            <p>{{ f.name }}</p>
          }
        </div>

        @if (serverError()) {
          <p class="server-error">{{ serverError() }}</p>
        }

        <div class="btn-row">
          <button type="button" class="btn-secondary" (click)="step.set(2)">
            ← Back to Expense
          </button>
          <button class="btn-primary" [disabled]="saving()" (click)="save()">
            {{ saving() ? 'Saving…' : 'Log Expense' }}
          </button>
        </div>
      </div>
    }
  `,
})
export class ExpenseFormComponent implements OnInit {
  /** When set, the form edits this expense (no upload/confirm steps). */
  readonly expense = input<Expense | null>(null);
  readonly saved = output<Expense>();
  readonly cancelled = output<void>();
  readonly llcPropertyValue = '__LLC__';

  private readonly expenseService = inject(ExpenseService);
  private readonly evidenceService = inject(ExpenseEvidenceService);
  private readonly expenseCategoryService = inject(ExpenseCategoryService);
  private readonly propertyService = inject(PropertyService);
  private readonly aiExtractionService = inject(AiExtractionService);

  readonly step = signal<WizardStep>(1);
  readonly categories = signal<IrsCategory[]>([]);
  readonly subcategories = signal<ExpenseSubcategory[]>([]);
  readonly properties = signal<Property[]>([]);
  readonly pendingFiles = signal<File[]>([]);
  readonly saving = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly uploadStepError = signal<string | null>(null);
  readonly expenseFormError = signal<string | null>(null);
  readonly extractingAi = signal(false);
  readonly extractionError = signal<string | null>(null);
  readonly extractionWarnings = signal<string[]>([]);
  readonly dragover = signal(false);

  readonly selectedCategoryName = computed(
    () =>
      this.categories().find((c) => String(c.id) === this.form.get('irs_category_id')?.value)
        ?.name ?? '',
  );

  readonly selectedSubcategoryName = computed(
    () =>
      this.subcategories().find((s) => s.id === this.form.get('subcategory_id')?.value)?.name ?? '',
  );

  readonly selectedPropertyName = computed(() => {
    const selected = this.form.get('property_id')?.value;
    if (selected === this.llcPropertyValue) {
      return 'LLC-wide';
    }
    return this.properties().find((p) => p.id === selected)?.address_line1 ?? '';
  });

  readonly form = new FormGroup({
    date: new FormControl(todayIso(), Validators.required),
    amount: new FormControl<number | null>(null, [Validators.required, Validators.min(0.01)]),
    description: new FormControl('', Validators.required),
    irs_category_id: new FormControl('', Validators.required),
    subcategory_id: new FormControl('', Validators.required),
    property_id: new FormControl('', Validators.required),
  });

  ngOnInit(): void {
    this.expenseCategoryService.getCategories().subscribe((cats) => this.categories.set(cats));
    this.propertyService.getProperties().subscribe((props) => this.properties.set(props));
    const existing = this.expense();
    if (existing) {
      this.step.set(2);
      this.form.setValue({
        date: existing.date,
        amount: existing.amount,
        description: existing.description,
        irs_category_id: String(existing.irs_category_id),
        subcategory_id: existing.subcategory_id,
        property_id: existing.property_id ?? this.llcPropertyValue,
      });
      if (existing.irs_category_id) {
        this.expenseCategoryService
          .getSubcategories(existing.irs_category_id)
          .subscribe((subs) => this.subcategories.set(subs));
      }
    }
  }

  proceedFromUpload(): void {
    if (this.pendingFiles().length === 0) {
      this.uploadStepError.set('At least one document is required.');
      return;
    }
    this.uploadStepError.set(null);
    this.extractionError.set(null);
    this.extractionWarnings.set([]);

    const file = this.pendingFiles()[0];
    const selectedPropertyId = this.form.get('property_id')?.value ?? '';
    const extractionPropertyId =
      selectedPropertyId && selectedPropertyId !== this.llcPropertyValue
        ? selectedPropertyId
        : undefined;
    this.extractingAi.set(true);

    this.evidenceService.uploadDraftEvidence(file).subscribe({
      next: (draftPath) => {
        this.aiExtractionService
          .extractExpense({
            storage_bucket: 'expense-evidence',
            storage_path: draftPath,
            property_id: extractionPropertyId,
          })
          .subscribe({
            next: (result) => {
              this.extractionWarnings.set(result.warnings ?? []);
              this.applyExpenseExtraction(result);
              this.extractingAi.set(false);
              this.evidenceService.deleteStorageObject(draftPath).subscribe({
                next: () => undefined,
                error: () => undefined,
              });
              this.step.set(2);
            },
            error: (err) => {
              this.extractionError.set(err?.message ?? 'AI extraction failed.');
              this.extractingAi.set(false);
              this.evidenceService.deleteStorageObject(draftPath).subscribe({
                next: () => undefined,
                error: () => undefined,
              });
              this.step.set(2);
            },
          });
      },
      error: (err) => {
        this.extractionError.set(
          err?.message ?? 'Failed to upload draft evidence for AI extraction.',
        );
        this.extractingAi.set(false);
        this.step.set(2);
      },
    });
  }

  submitExpenseForm(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.expenseFormError.set(null);
      return;
    }
    this.expenseFormError.set(null);
    if (this.expense()) {
      this.save();
    } else {
      this.step.set(3);
    }
  }

  save(): void {
    const value = this.form.getRawValue();
    const selectedPropertyId =
      value.property_id && value.property_id !== this.llcPropertyValue ? value.property_id : null;
    const payload: CreateExpensePayload = {
      date: value.date!,
      amount: Number(value.amount),
      description: value.description!,
      irs_category_id: Number(value.irs_category_id),
      subcategory_id: value.subcategory_id!,
      ...(selectedPropertyId ? { property_id: selectedPropertyId } : {}),
    };

    this.saving.set(true);
    this.serverError.set(null);

    const existing = this.expense();
    if (existing) {
      const update: UpdateExpensePayload = { ...payload, property_id: selectedPropertyId };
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

    this.expenseService.createExpense(payload).subscribe({
      next: (expense) => {
        const files = this.pendingFiles();
        if (files.length === 0) {
          this.saving.set(false);
          this.saved.emit(expense);
          return;
        }
        let remaining = files.length;
        files.forEach((f) => {
          this.evidenceService.uploadEvidence(expense.id, f).subscribe({
            next: () => {
              remaining--;
              if (remaining === 0) {
                this.saving.set(false);
                this.saved.emit(expense);
              }
            },
            error: (err) => {
              this.saving.set(false);
              this.serverError.set(err?.message ?? 'Failed to upload evidence.');
            },
          });
        });
      },
      error: (err) => {
        this.saving.set(false);
        this.serverError.set(err?.message ?? 'Failed to save expense.');
      },
    });
  }

  onCategoryChange(): void {
    const catId = Number(this.form.get('irs_category_id')?.value);
    this.form.get('subcategory_id')?.setValue('');
    this.subcategories.set([]);
    if (catId) {
      this.expenseCategoryService
        .getSubcategories(catId)
        .subscribe((subs) => this.subcategories.set(subs));
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;
    const files = Array.from(input.files);
    const empty = files.find((f) => f.size === 0);
    if (empty) {
      this.uploadStepError.set(
        `"${empty.name}" has no content. On iPhone, open the file in the Files app to download it from iCloud first, then try again.`,
      );
      input.value = '';
      return;
    }
    this.pendingFiles.update((prev) => [...prev, ...files]);
    this.extractionError.set(null);
    this.extractionWarnings.set([]);
    input.value = '';
  }

  removeFile(index: number): void {
    this.pendingFiles.update((prev) => prev.filter((_, i) => i !== index));
    this.extractionError.set(null);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragover.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragover.set(false);
    const files = event.dataTransfer?.files;
    if (files?.length) {
      const arr = Array.from(files);
      const empty = arr.find((f) => f.size === 0);
      if (empty) {
        this.uploadStepError.set(
          `"${empty.name}" has no content. On iPhone, open the file in the Files app to download it from iCloud first, then try again.`,
        );
        return;
      }
      this.pendingFiles.update((prev) => [...prev, ...arr]);
      this.extractionError.set(null);
      this.extractionWarnings.set([]);
    }
  }

  runAiExtraction(): void {
    // AI extraction is now triggered automatically from proceedFromUpload()
  }

  private applyExpenseExtraction(result: ExpenseExtractionResult): void {
    const requiredThreshold = 0.85;
    const categoryThreshold = 0.75;
    const suggestionThreshold = 0.6;
    const confidence = result.confidence_by_field ?? {};
    const fields = result.extracted_fields;

    if (fields.date && (confidence['date'] ?? 0) >= requiredThreshold) {
      this.form.patchValue({ date: fields.date });
    }

    if (fields.amount !== null && (confidence['amount'] ?? 0) >= requiredThreshold) {
      this.form.patchValue({ amount: fields.amount });
    }

    if (fields.description && (confidence['description'] ?? 0) >= suggestionThreshold) {
      this.form.patchValue({ description: fields.description });
    }

    const categoryName = normalizeName(fields.category_name);
    const subcategoryName = normalizeName(fields.subcategory_name);
    if (!categoryName || (confidence['category_name'] ?? 0) < categoryThreshold) {
      return;
    }

    const category = this.categories().find((cat) => normalizeName(cat.name) === categoryName);
    if (!category) {
      return;
    }

    this.form.patchValue({ irs_category_id: String(category.id) });
    this.expenseCategoryService.getSubcategories(category.id).subscribe((subs) => {
      this.subcategories.set(subs);
      if (!subcategoryName || (confidence['subcategory_name'] ?? 0) < categoryThreshold) {
        return;
      }
      const subcategory = subs.find((sub) => normalizeName(sub.name) === subcategoryName);
      if (subcategory) {
        this.form.patchValue({ subcategory_id: subcategory.id });
      }
    });
  }
}

function normalizeName(value: string | null): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}
