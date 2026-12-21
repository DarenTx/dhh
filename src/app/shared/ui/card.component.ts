/* eslint-disable @angular-eslint/prefer-signals -- classic @Input: signal inputs on these kit components break JIT/TestBed rendering (NG0303/NG0950) */
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** Content card shell. Padding variants only; layout stays with the page. */
@Component({
  selector: 'app-card, a[app-card]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.ui-card]': 'true', '[attr.data-padding]': 'padding' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: block;
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
    }
    :host([data-padding='md']) {
      padding: 1.25rem;
    }
    :host([data-padding='sm']) {
      padding: 0.875rem 1rem;
    }
    :host([data-padding='none']) {
      padding: 0;
      overflow: hidden;
    }
  `,
})
export class CardComponent {
  @Input() padding: 'none' | 'sm' | 'md' = 'md';
}
