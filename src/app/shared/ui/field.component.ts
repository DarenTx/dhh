/* eslint-disable @angular-eslint/prefer-signals -- classic @Input: signal inputs on these kit components break JIT/TestBed rendering (NG0303/NG0950) */
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Form field shell: label + projected control + hint/error.
 * The control itself (input/select/textarea) stays in the form so
 * formControlName etc. keep working; this owns the repeated styling.
 *
 *   <app-field label="Rent" [error]="rentError()">
 *     <input formControlName="rent" inputmode="decimal" />
 *   </app-field>
 */
@Component({
  selector: 'app-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (label) {
      <label [attr.for]="forId">{{ label }}</label>
    }
    <ng-content />
    @if (error) {
      <p class="error" role="alert">{{ error }}</p>
    } @else if (hint) {
      <p class="hint">{{ hint }}</p>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    label {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--slate-700);
    }
    :host ::ng-deep input,
    :host ::ng-deep select,
    :host ::ng-deep textarea {
      font: inherit;
      padding: 0.5625rem 0.75rem;
      border: 1px solid var(--input-border);
      border-radius: var(--radius-sm);
      background: var(--input-bg);
      box-shadow: var(--input-shadow);
      color: var(--ink);
      width: 100%;
      box-sizing: border-box;
    }
    :host ::ng-deep input::placeholder,
    :host ::ng-deep textarea::placeholder {
      color: var(--muted);
      font-style: italic;
      opacity: 1;
    }
    :host ::ng-deep input:focus,
    :host ::ng-deep select:focus,
    :host ::ng-deep textarea:focus {
      outline: none;
      border-color: var(--brand-700);
      box-shadow:
        var(--input-shadow),
        0 0 0 3px var(--brand-soft);
    }
    .hint {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--muted);
    }
    .error {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--danger);
    }
  `,
})
export class FieldComponent {
  @Input() label: string | null = null;
  @Input() forId: string | null = null;
  @Input() hint: string | null = null;
  @Input() error: string | null = null;
}
