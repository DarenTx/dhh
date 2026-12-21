import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonComponent } from '../../ui/button.component';
import { ModalComponent } from '../modal/modal.component';

/** Delete/destructive confirmation (was copy-pasted + native confirm()). */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, ModalComponent],
  template: `
    <app-modal [label]="title()" maxWidth="480px" (closed)="cancelled.emit()">
      <h2>{{ title() }}</h2>
      <div class="message"><ng-content /></div>
      <div class="actions">
        <button type="button" app-button variant="secondary" (click)="cancelled.emit()">
          Cancel
        </button>
        <button
          type="button"
          app-button
          variant="danger"
          [disabled]="busy()"
          (click)="confirmed.emit()"
        >
          {{ busy() ? busyLabel() : confirmLabel() }}
        </button>
      </div>
    </app-modal>
  `,
  styles: `
    h2 {
      margin: 0 0 0.75rem;
      font-size: 1.25rem;
      color: var(--slate-800);
    }
    .message {
      color: var(--slate-700);
      margin: 0 0 1.25rem;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }
  `,
})
export class ConfirmDialogComponent {
  readonly title = input.required<string>();
  readonly confirmLabel = input('Delete');
  readonly busyLabel = input('Deleting…');
  readonly busy = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
