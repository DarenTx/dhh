/* eslint-disable @angular-eslint/prefer-signals -- classic @Input: signal inputs on these kit components break JIT/TestBed rendering (NG0303/NG0950) */
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgIconComponent } from '@ng-icons/core';

/**
 * "Nothing here yet" state. Distinct from app-load-error (a failed load).
 * Project an action button as content when there is a next step.
 */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIconComponent],
  template: `
    @if (icon) {
      <ng-icon [name]="icon!" size="44" />
    }
    @if (title) {
      <h3>{{ title }}</h3>
    }
    @if (message) {
      <p>{{ message }}</p>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      text-align: center;
      padding: 2rem 1.5rem;
      color: var(--muted);
    }
    :host ng-icon {
      color: var(--brand-300);
    }
    h3 {
      margin: 0;
      color: var(--ink);
      font-size: 1.125rem;
    }
    p {
      margin: 0;
      max-width: 28rem;
    }
  `,
})
export class EmptyStateComponent {
  @Input() icon: string | null = null;
  @Input() title: string | null = null;
  @Input() message: string | null = null;
}
