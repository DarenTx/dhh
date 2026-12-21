/* eslint-disable @angular-eslint/prefer-signals -- classic @Input: signal inputs on these kit components break JIT/TestBed rendering (NG0303/NG0950) */
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Page title block. Project action buttons as content (right-aligned).
 * Replaces per-page .page-header / .dhh-page-title copies.
 */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="text">
      <h1>{{ title }}</h1>
      @if (subtitle) {
        <p>{{ subtitle }}</p>
      }
    </div>
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1.25rem;
    }
    h1 {
      font-size: 2rem;
      font-weight: 750;
      letter-spacing: -0.02em;
      margin: 0 0 0.375rem;
      color: var(--ink);
    }
    p {
      color: var(--muted);
      margin: 0;
      font-size: 1rem;
    }
    .actions {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      flex-wrap: wrap;
    }
    @media (max-width: 767px) {
      h1 {
        font-size: 1.75rem;
      }
    }
  `,
})
export class PageHeaderComponent {
  @Input({ required: true }) title!: string;
  @Input() subtitle: string | null = null;
}
