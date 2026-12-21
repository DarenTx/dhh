import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonComponent } from '../../ui/button.component';
import { NgIconComponent } from '@ng-icons/core';

/**
 * Consistent "this failed to load" banner, distinct from an empty state.
 * Pages set a `loadError` signal in their subscribe error handler and
 * render this instead of (or above) their content, so a failed load
 * never looks like "no data".
 */
@Component({
  selector: 'app-load-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, NgIconComponent],
  styles: `
    .load-error {
      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
      background: var(--red-soft);
      border: 1px solid var(--red);
      border-radius: var(--radius);
      padding: 1rem 1.125rem;
      margin: 1rem 0;
      color: var(--ink);
    }
    .load-error ng-icon {
      color: var(--red);
      flex-shrink: 0;
      margin-top: 0.125rem;
    }
    .load-error p {
      margin: 0;
    }
    .load-error .detail {
      color: var(--muted);
      font-size: 0.875rem;
      margin-top: 0.25rem;
    }
    .load-error button {
      margin-left: auto;
      flex-shrink: 0;
    }
  `,
  template: `
    <div class="load-error" role="alert">
      <ng-icon name="heroExclamationTriangle" size="20" />
      <div>
        <p>
          <strong>Couldn't load {{ what() }}.</strong> This isn't empty data — the load failed.
        </p>
        @if (detail()) {
          <p class="detail">{{ detail() }}</p>
        }
      </div>
      <button type="button" app-button variant="secondary" (click)="retry.emit()">
        <ng-icon name="heroArrowPath" size="15" />
        Try again
      </button>
    </div>
  `,
})
export class LoadErrorComponent {
  /** What failed to load, e.g. "expenses" or "this house". */
  readonly what = input('this page');
  readonly detail = input<string | null>(null);
  readonly retry = output<void>();
}
