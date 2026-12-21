import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  AfterViewInit,
  HostListener,
  OnDestroy,
  input,
  output,
  viewChild,
} from '@angular/core';

/**
 * The one modal shell (was 19 hand-rolled copies). Backdrop click and
 * Escape close; dialog semantics + initial focus + Tab trap included.
 * Appearance matches the previous copies; per-page width/surface are
 * inputs so nothing shifts visually.
 */
@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal-backdrop" [class.bottom-sheet]="align() === 'end'" (click)="closed.emit()">
      <div
        #panel
        class="modal"
        [class.card]="surface() === 'card'"
        [class.rounded]="radius() === 'large'"
        [class.bare]="bare()"
        [style.max-width]="maxWidth()"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="label()"
        tabindex="-1"
        (click)="$event.stopPropagation()"
        (keydown)="onKeydown($event)"
      >
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: var(--backdrop);
      z-index: 200;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    }
    .modal-backdrop.bottom-sheet {
      align-items: flex-end;
      background: var(--backdrop-brand);
      z-index: 300;
    }
    @media (min-width: 640px) {
      .modal-backdrop.bottom-sheet {
        align-items: center;
      }
    }
    .modal {
      background: var(--white);
      border-radius: 0.75rem;
      padding: 1.5rem;
      width: 100%;
      max-height: 90vh;
      overflow-y: auto;
      outline: none;
    }
    .modal.card {
      background: var(--card);
      border: 1px solid var(--line);
      box-shadow: var(--shadow);
    }
    .modal.rounded {
      border-radius: var(--radius);
    }
    .modal.bare {
      background: rgb(17 24 39 / 0.94);
      border-radius: 1rem;
      padding: 1rem;
      display: grid;
      gap: 0.75rem;
    }
  `,
})
export class ModalComponent implements AfterViewInit, OnDestroy {
  readonly label = input.required<string>();
  readonly maxWidth = input('560px');
  readonly surface = input<'white' | 'card'>('white');
  readonly radius = input<'normal' | 'large'>('normal');
  readonly align = input<'center' | 'end'>('center');
  /** Dark, wide panel for image preview. */
  readonly bare = input(false);
  readonly closed = output<void>();

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private previouslyFocused: HTMLElement | null = null;

  ngAfterViewInit(): void {
    this.previouslyFocused = document.activeElement as HTMLElement | null;
    const el = this.panel()?.nativeElement;
    const first = el?.querySelector<HTMLElement>('input, select, textarea, button:not([disabled])');
    (first ?? el)?.focus();
  }

  ngOnDestroy(): void {
    this.previouslyFocused?.focus?.();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const el = this.panel()?.nativeElement;
    if (!el) return;
    const focusable = [
      ...el.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((n) => n.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
