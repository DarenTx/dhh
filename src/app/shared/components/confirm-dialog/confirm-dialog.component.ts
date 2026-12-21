import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ModalComponent } from '../modal/modal.component';

/** Delete/destructive confirmation (was copy-pasted + native confirm()). */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalComponent],
  template: `
    <app-modal [label]="title()" maxWidth="480px" (closed)="cancelled.emit()">
      <h2>{{ title() }}</h2>
      <div class="message"><ng-content /></div>
      <div class="actions">
        <button type="button" class="btn-cancel" (click)="cancelled.emit()">Cancel</button>
        <button type="button" class="btn-danger" [disabled]="busy()" (click)="confirmed.emit()">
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
    .btn-cancel {
      background: var(--white);
      border: 1px solid var(--slate-300);
      color: var(--slate-700);
      padding: 0.5rem 1rem;
      border-radius: 0.375rem;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-danger {
      background: var(--danger);
      border: 1px solid var(--danger);
      color: var(--white);
      padding: 0.5rem 1rem;
      border-radius: 0.375rem;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-danger:disabled {
      opacity: 0.6;
      cursor: default;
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
