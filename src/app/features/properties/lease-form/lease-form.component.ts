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
import { Lease, LeaseService, CreateLeaseData } from '../../../core/services/lease.service';
import { PropertyStorageService } from '../../../core/services/property-storage.service';
import { BUCKETS } from '../../../core/services/storage-primitives';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { FieldComponent } from '../../../shared/ui/field.component';

@Component({
  selector: 'app-lease-form',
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

    label {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--slate-700);
    }

    input[type='file'] {
      padding: 0.45rem;
      border-style: dashed;
    }

    .status-toggle {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.9375rem;
      color: var(--slate-800);
      cursor: pointer;
      user-select: none;

      input[type='checkbox'] {
        width: 1rem;
        height: 1rem;
        flex-shrink: 0;
        cursor: pointer;
        padding: 0;
        border: none;
        background: none;
        box-shadow: none;
      }
    }

    .field-hint {
      font-size: 0.75rem;
      color: var(--slate-500);
      margin: 0;
    }
  `,
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()">
      <div class="form-grid">
        <app-field
          label="Start date *"
          forId="start"
          [error]="
            form.controls.start_date.invalid && form.controls.start_date.touched
              ? 'Start date is required'
              : null
          "
        >
          <input id="start" type="date" formControlName="start_date" />
        </app-field>

        <app-field label="End date" forId="end">
          <input id="end" type="date" formControlName="end_date" />
        </app-field>

        <app-field
          label="Monthly rent *"
          forId="rent"
          [error]="
            form.controls.monthly_rent.invalid && form.controls.monthly_rent.touched
              ? 'Monthly rent is required'
              : null
          "
        >
          <input id="rent" type="number" min="0" step="0.01" formControlName="monthly_rent" />
        </app-field>

        <app-field
          label="Security deposit *"
          forId="deposit"
          [error]="
            form.controls.security_deposit.invalid && form.controls.security_deposit.touched
              ? 'Security deposit is required'
              : null
          "
        >
          <input
            id="deposit"
            type="number"
            min="0"
            step="0.01"
            formControlName="security_deposit"
          />
        </app-field>

        <div class="form-group">
          <label>Status</label>
          <label class="status-toggle">
            <input type="checkbox" formControlName="status" />
            Active
          </label>
        </div>

        <app-field class="full-width" label="Lease document" forId="doc-upload">
          <input
            id="doc-upload"
            type="file"
            accept="application/pdf,.pdf"
            (change)="onDocumentSelected($event)"
          />
          @if (selectedDocumentName()) {
            <p class="field-hint">Selected file: {{ selectedDocumentName() }}</p>
          }
          @if (existingDocumentUrl()) {
            <a
              app-button
              variant="link"
              size="sm"
              [href]="existingDocumentUrl()"
              target="_blank"
              rel="noopener"
            >
              View current lease document
            </a>
          }
        </app-field>
      </div>

      @if (serverError()) {
        <p class="error" style="margin-top: 0.75rem">{{ serverError() }}</p>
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
          {{ saving() ? 'Saving…' : lease() ? 'Save changes' : 'Create lease' }}
        </button>
      </div>
    </form>
  `,
})
export class LeaseFormComponent implements OnInit {
  readonly lease = input<Lease | null>(null);
  readonly propertyId = input.required<string>();
  readonly saved = output<Lease>();
  readonly cancelled = output<void>();

  readonly saving = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly selectedDocumentName = signal<string | null>(null);
  readonly existingDocumentUrl = signal<string | null>(null);
  private selectedDocument: File | null = null;

  private readonly fb = inject(FormBuilder);
  private readonly leaseService = inject(LeaseService);
  private readonly storage = inject(PropertyStorageService);

  readonly form = this.fb.group({
    start_date: ['', Validators.required],
    end_date: [''],
    monthly_rent: [null as number | null, Validators.required],
    security_deposit: [null as number | null, Validators.required],
    status: [true],
    document_url: [''],
  });

  ngOnInit(): void {
    const l = this.lease();
    if (l) {
      this.form.patchValue({
        start_date: l.start_date,
        end_date: l.end_date ?? '',
        monthly_rent: l.monthly_rent,
        security_deposit: l.security_deposit,
        status: l.status === 'active',
        document_url: l.document_url ?? '',
      });

      if (l.document_url) {
        if (/^https?:\/\//i.test(l.document_url)) {
          this.existingDocumentUrl.set(l.document_url);
        } else {
          this.storage.getSignedUrl(BUCKETS.leaseDocuments, l.document_url).subscribe({
            next: (url) => this.existingDocumentUrl.set(url),
            error: () => this.existingDocumentUrl.set(null),
          });
        }
      }
    }
  }

  onDocumentSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    if (file && !isPdfFile(file)) {
      this.selectedDocument = null;
      this.selectedDocumentName.set(null);
      this.serverError.set('Only PDF files are supported for lease documents.');
      input.value = '';
      return;
    }

    if (file && file.size === 0) {
      this.selectedDocument = null;
      this.selectedDocumentName.set(null);
      this.serverError.set(
        `"${file.name}" has no content. On iPhone, open the file in the Files app to download it from iCloud first, then try again.`,
      );
      input.value = '';
      return;
    }

    this.serverError.set(null);
    this.selectedDocument = file;
    this.selectedDocumentName.set(file?.name ?? null);
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const raw = this.form.getRawValue();
    const data: CreateLeaseData = {
      property_id: this.propertyId(),
      start_date: raw.start_date!,
      end_date: raw.end_date || null,
      monthly_rent: raw.monthly_rent!,
      security_deposit: raw.security_deposit!,
      status: (raw.status ? 'active' : 'inactive') as Lease['status'],
      document_url: raw.document_url || null,
    };

    this.saving.set(true);
    this.serverError.set(null);

    const existing = this.lease();

    const persistLease = (documentPath: string | null): void => {
      const payload = { ...data, document_url: documentPath };
      const save$ = existing
        ? this.leaseService.updateLease(existing.id, payload)
        : this.leaseService.createLease(payload);

      save$.subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.saved.emit(saved);
        },
        error: (err: Error) => {
          this.saving.set(false);
          this.serverError.set(err.message ?? 'An error occurred.');
        },
      });
    };

    if (this.selectedDocument) {
      this.storage
        .uploadLeaseDocument(
          this.propertyId(),
          this.selectedDocument,
          existing?.id,
          existing?.document_url ?? null,
        )
        .subscribe({
          next: (path) => persistLease(path),
          error: (err: Error) => {
            this.saving.set(false);
            this.serverError.set(err.message ?? 'Failed to upload lease document.');
          },
        });
      return;
    }

    persistLease(raw.document_url || null);
  }
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
