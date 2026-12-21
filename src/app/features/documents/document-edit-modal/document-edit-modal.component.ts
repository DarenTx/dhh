import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIconComponent } from '@ng-icons/core';
import {
  DocumentService,
  HouseDocumentWithProperty,
  UpdateDocumentPayload,
} from '../../../core/services/document.service';
import { PropertyService, Property } from '../../../core/services/property.service';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { FieldComponent } from '../../../shared/ui/field.component';

@Component({
  selector: 'app-document-edit-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, NgIconComponent, ButtonComponent, FieldComponent],
  styles: `
    app-field {
      margin-bottom: 1rem;
    }
    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 1.25rem;
    }
    h2 {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--slate-800);
    }
    textarea {
      resize: vertical;
      min-height: 80px;
    }
    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-top: 1.5rem;
    }
    .error-msg {
      color: var(--danger);
      font-size: 0.875rem;
      margin-top: 0.5rem;
    }
  `,
  template: `
    <div class="modal-header">
      <h2>Edit HouseDocument</h2>
      <button app-button variant="icon" type="button" aria-label="Close" (click)="cancelled.emit()">
        <ng-icon name="heroXMark" size="20" />
      </button>
    </div>

    <form [formGroup]="form" (ngSubmit)="onSave()">
      <app-field
        label="Title"
        forId="doc-title"
        [error]="
          form.controls.title.invalid && form.controls.title.touched ? 'Title is required.' : null
        "
      >
        <input
          id="doc-title"
          type="text"
          formControlName="title"
          placeholder="HouseDocument title"
        />
      </app-field>

      <app-field label="Description" forId="doc-desc">
        <textarea
          id="doc-desc"
          formControlName="description"
          placeholder="Brief description of this document"
        ></textarea>
      </app-field>

      <app-field label="Property" forId="doc-property">
        <select id="doc-property" formControlName="property_id">
          <option [value]="null">LLC</option>
          @for (prop of properties(); track prop.id) {
            <option [value]="prop.id">{{ prop.address_line1 }}</option>
          }
        </select>
      </app-field>

      @if (saveError()) {
        <p class="error-msg">{{ saveError() }}</p>
      }

      <div class="form-actions">
        <button app-button variant="secondary" type="button" (click)="cancelled.emit()">
          Cancel
        </button>
        <button app-button variant="primary" type="submit" [disabled]="form.invalid || saving()">
          {{ saving() ? 'Saving…' : 'Save' }}
        </button>
      </div>
    </form>
  `,
})
export class DocumentEditModalComponent implements OnInit {
  readonly document = input.required<HouseDocumentWithProperty>();

  readonly saved = output<void>();
  readonly cancelled = output<void>();

  private readonly documentService = inject(DocumentService);
  private readonly propertyService = inject(PropertyService);

  readonly properties = signal<Property[]>([]);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl<string | null>(null),
    property_id: new FormControl<string | null>(null),
  });

  ngOnInit(): void {
    const doc = this.document();
    this.form.setValue({
      title: doc.title,
      description: doc.description ?? null,
      property_id: doc.property_id ?? null,
    });

    this.propertyService.getProperties().subscribe((props) => this.properties.set(props));
  }

  onSave(): void {
    if (this.form.invalid) return;

    this.saving.set(true);
    this.saveError.set(null);

    const patch: UpdateDocumentPayload = {
      title: this.form.controls.title.value,
      description: this.form.controls.description.value,
      property_id: this.form.controls.property_id.value,
    };

    this.documentService.updateMetadata(this.document().id, patch).subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit();
      },
      error: (err: Error) => {
        this.saving.set(false);
        this.saveError.set(err.message ?? 'Failed to save changes.');
      },
    });
  }
}
