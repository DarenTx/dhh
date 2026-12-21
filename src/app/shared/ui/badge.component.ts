/* eslint-disable @angular-eslint/prefer-signals -- classic @Input: signal inputs on these kit components break JIT/TestBed rendering (NG0303/NG0950) */
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export type BadgeVariant =
  'rented' | 'vacant' | 'info' | 'warn' | 'danger' | 'success' | 'neutral' | 'purple';

/** Status pill. One style site-wide; pick a variant, don't restyle locally. */
@Component({
  selector: 'app-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.ui-badge]': 'true', '[attr.data-variant]': 'variant' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      border-radius: 999px;
      padding: 0.1875rem 0.625rem;
      font-size: 0.8125rem;
      font-weight: 650;
      white-space: nowrap;
      background: var(--slate-100);
      color: var(--slate-700);
    }
    :host([data-variant='rented']),
    :host([data-variant='success']) {
      background: var(--brand-soft);
      color: var(--brand-700);
    }
    :host([data-variant='vacant']),
    :host([data-variant='warn']) {
      background: var(--amber-soft);
      color: var(--amber);
    }
    :host([data-variant='info']) {
      background: var(--blue-soft);
      color: var(--blue-900);
    }
    :host([data-variant='purple']) {
      background: var(--purple-50);
      color: var(--purple-800);
    }
    :host([data-variant='danger']) {
      background: var(--red-soft);
      color: var(--red);
    }
  `,
})
export class BadgeComponent {
  @Input() variant: BadgeVariant = 'neutral';
}
