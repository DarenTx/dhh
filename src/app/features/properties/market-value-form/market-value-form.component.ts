import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  PropertyMarketValue,
  PropertyMarketValueService,
  CreateMarketValueData,
  UpdateMarketValueData,
} from '../../../core/services/property-market-value.service';
import { todayIso } from '../../../shared/format';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { FieldComponent } from '../../../shared/ui/field.component';

const VALUE_SOURCES: { value: PropertyMarketValue['source']; label: string; hint: string }[] = [
  { value: 'zillow', label: 'Zillow estimate', hint: 'Default for quick estimate entry' },
  { value: 'appraisal', label: 'Appraisal', hint: 'Formal valuation from an appraisal' },
  { value: 'county_assessor', label: 'County assessor', hint: 'Tax assessor market value' },
  { value: 'other', label: 'Other source', hint: 'Any other estimate source' },
];

@Component({
  selector: 'app-market-value-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, FieldComponent, ReactiveFormsModule],
  styles: `
    @media (max-width: 600px) {
      .form-grid {
        grid-template-columns: 1fr;
      }
    }

    .full-width {
      grid-column: 1 / -1;
    }

    textarea {
      resize: vertical;
      min-height: 80px;
    }

    .source-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 0.75rem;
    }

    /* Selectable option card: chip variant for state, layout stays local. */
    button.source-option {
      display: block;
      height: 100%;
      border-radius: 0.5rem;
      padding: 0.875rem;
      text-align: left;
      white-space: normal;
    }

    button.source-option.ui-btn--active {
      border-color: var(--brand-700);
      background: var(--brand-soft);
      color: var(--ink);
      box-shadow: 0 0 0 1px var(--focus-ring-soft);
    }

    .source-option-title {
      display: block;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--slate-800);
      margin-bottom: 0.25rem;
    }

    .source-option-hint {
      display: block;
      font-size: 0.75rem;
      color: var(--slate-500);
      line-height: 1.4;
    }
  `,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <div class="form-grid">
        <app-field
          label="Date"
          forId="value_date"
          [error]="
            form.controls.value_date.invalid && form.controls.value_date.touched
              ? 'Date is required.'
              : null
          "
        >
          <input id="value_date" type="date" formControlName="value_date" />
        </app-field>

        <app-field
          label="Market value ($)"
          forId="market_value"
          [error]="
            form.controls.market_value.invalid && form.controls.market_value.touched
              ? 'A valid market value is required.'
              : null
          "
        >
          <input
            id="market_value"
            type="number"
            min="0"
            step="0.01"
            formControlName="market_value"
            placeholder="Enter estimate"
          />
        </app-field>

        <app-field class="full-width" label="Value source">
          <div class="source-grid">
            @for (source of valueSources; track source.value) {
              <button
                app-button
                variant="chip"
                type="button"
                class="source-option"
                [active]="form.controls.source.value === source.value"
                (click)="form.controls.source.setValue(source.value)"
              >
                <span class="source-option-title">{{ source.label }}</span>
                <span class="source-option-hint">{{ source.hint }}</span>
              </button>
            }
          </div>
        </app-field>

        <app-field class="full-width" label="Notes (optional)" forId="notes">
          <textarea
            id="notes"
            formControlName="notes"
            placeholder="Add context like Zestimate link, appraisal date, or valuation notes"
          ></textarea>
        </app-field>
      </div>

      @if (errorMsg()) {
        <p style="margin-top:0.75rem;font-size:0.875rem;color:var(--danger)">{{ errorMsg() }}</p>
      }

      <div class="actions">
        <button app-button variant="secondary" type="button" (click)="cancelled.emit()">
          Cancel
        </button>
        <button
          app-button
          variant="primary"
          type="submit"
          [disabled]="saving()"
          [loading]="saving()"
        >
          {{ saving() ? 'Saving…' : marketValue() ? 'Save changes' : 'Add value' }}
        </button>
      </div>
    </form>
  `,
})
export class MarketValueFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly svc = inject(PropertyMarketValueService);

  readonly valueSources = VALUE_SOURCES;

  readonly propertyId = input.required<string>();
  readonly marketValue = input<PropertyMarketValue | null>(null);

  readonly saved = output<PropertyMarketValue>();
  readonly cancelled = output<void>();

  readonly saving = signal(false);
  readonly errorMsg = signal<string | null>(null);

  readonly form = this.fb.group({
    value_date: ['', Validators.required],
    market_value: [null as number | null, [Validators.required, Validators.min(0)]],
    source: ['zillow' as PropertyMarketValue['source'], Validators.required],
    notes: [''],
  });

  ngOnInit(): void {
    const mv = this.marketValue();
    if (mv) {
      this.form.setValue({
        value_date: mv.value_date,
        market_value: mv.market_value,
        source: mv.source,
        notes: mv.notes ?? '',
      });
    } else {
      this.form.patchValue({
        value_date: todayIso(),
        market_value: null,
        source: 'zillow',
      });
    }
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.errorMsg.set(null);

    const { value_date, market_value, source, notes } = this.form.getRawValue();
    const mv = this.marketValue();

    if (market_value === null) {
      this.form.controls.market_value.markAsTouched();
      this.saving.set(false);
      return;
    }

    const obs$ = mv
      ? this.svc.update(mv.id, {
          value_date,
          market_value,
          source,
          notes: notes || null,
        } as UpdateMarketValueData)
      : this.svc.create({
          property_id: this.propertyId(),
          value_date,
          market_value,
          source,
          notes: notes || null,
        } as CreateMarketValueData);

    obs$.subscribe({
      next: (result) => {
        this.saving.set(false);
        this.saved.emit(result);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.errorMsg.set(
          err instanceof Error ? err.message : 'An error occurred. Please try again.',
        );
      },
    });
  }
}
