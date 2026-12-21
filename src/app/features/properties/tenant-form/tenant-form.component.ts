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
import { Tenant, TenantService, CreateTenantData } from '../../../core/services/tenant.service';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { FieldComponent } from '../../../shared/ui/field.component';

@Component({
  selector: 'app-tenant-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, FieldComponent, ReactiveFormsModule],
  styles: `
    @media (max-width: 600px) {
      .form-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()">
      <div class="form-grid">
        <app-field
          label="First name *"
          forId="first"
          [error]="
            form.controls.first_name.invalid && form.controls.first_name.touched
              ? 'First name is required'
              : null
          "
        >
          <input id="first" formControlName="first_name" autocomplete="given-name" />
        </app-field>

        <app-field
          label="Last name *"
          forId="last"
          [error]="
            form.controls.last_name.invalid && form.controls.last_name.touched
              ? 'Last name is required'
              : null
          "
        >
          <input id="last" formControlName="last_name" autocomplete="family-name" />
        </app-field>

        <app-field
          label="Email"
          forId="email"
          [error]="
            form.controls.email.invalid && form.controls.email.touched
              ? 'Enter a valid email address'
              : null
          "
        >
          <input id="email" type="email" formControlName="email" autocomplete="email" />
        </app-field>

        <app-field label="Phone" forId="phone">
          <input id="phone" type="tel" formControlName="phone" autocomplete="tel" />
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
          {{ saving() ? 'Saving…' : tenant() ? 'Save changes' : 'Add tenant' }}
        </button>
      </div>
    </form>
  `,
})
export class TenantFormComponent implements OnInit {
  readonly tenant = input<Tenant | null>(null);

  readonly saved = output<Tenant>();
  readonly cancelled = output<void>();

  readonly saving = signal(false);
  readonly serverError = signal<string | null>(null);

  private readonly fb = inject(FormBuilder);
  private readonly tenantService = inject(TenantService);

  readonly form = this.fb.group({
    first_name: ['', Validators.required],
    last_name: ['', Validators.required],
    email: ['', Validators.email],
    phone: [''],
  });

  ngOnInit(): void {
    const t = this.tenant();
    if (t) {
      this.form.patchValue({
        first_name: t.first_name,
        last_name: t.last_name,
        email: t.email ?? '',
        phone: t.phone ?? '',
      });
    }
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const raw = this.form.getRawValue();
    const data: CreateTenantData = {
      first_name: raw.first_name!,
      last_name: raw.last_name!,
      email: raw.email || null,
      phone: raw.phone || null,
    };

    this.saving.set(true);
    this.serverError.set(null);

    const existing = this.tenant();
    const save$ = existing
      ? this.tenantService.updateTenant(existing.id, data)
      : this.tenantService.createTenant(data);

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
  }
}
