/* eslint-disable @angular-eslint/prefer-signals -- classic @Input: signal inputs on these kit components break JIT/TestBed rendering (NG0303/NG0950) */
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'danger-ghost'
  | 'ghost'
  | 'link'
  | 'chip'
  | 'icon'
  | 'icon-primary'
  | 'icon-danger';

/**
 * The one button style for the whole site (Daren, 2026-12-20: shared
 * components so styling is consistent everywhere).
 *
 * Use it as an attribute on a native element so form submit, disabled,
 * routerLink, click handlers and ARIA keep working natively:
 *
 *   <button app-button variant="primary" type="submit" [disabled]="saving()">
 *     <ng-icon name="heroCheck" size="16" /> Save
 *   </button>
 *   <a app-button variant="secondary" routerLink="/houses">Houses</a>
 *
 * Icon + text whenever there is room (icon-only only for variant="icon*"
 * with a title/aria-label). Do not add per-component button color CSS;
 * add a variant here instead.
 */
@Component({
  // Attribute selector on native elements is deliberate (see doc comment).
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[app-button], a[app-button]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.ui-btn]': 'true',
    '[attr.data-variant]': 'variant',
    '[attr.data-size]': 'size',
    '[class.ui-btn--active]': 'active',
    '[class.ui-btn--loading]': 'loading',
    '[attr.aria-busy]': 'loading ? true : null',
  },
  template: `
    @if (loading) {
      <span class="ui-btn__spinner" aria-hidden="true"></span>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.375rem;
      border: 1px solid transparent;
      border-radius: 999px;
      padding: 0.5625rem 0.9375rem;
      font: inherit;
      font-weight: 650;
      font-size: 0.9375rem;
      line-height: 1.25;
      color: var(--ink);
      background: transparent;
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      transition:
        background 0.15s,
        border-color 0.15s,
        color 0.15s;
    }
    :host([data-size='sm']) {
      padding: 0.375rem 0.75rem;
      font-size: 0.875rem;
    }
    :host(:disabled),
    :host(.ui-btn--loading) {
      opacity: 0.55;
      cursor: default;
      pointer-events: none;
    }
    :host([data-variant='primary']) {
      background: var(--brand-700);
      border-color: var(--brand-700);
      color: var(--white);
    }
    :host([data-variant='primary']:hover:not(:disabled)) {
      background: var(--brand-600);
      border-color: var(--brand-600);
    }
    :host([data-variant='secondary']) {
      background: var(--white);
      border-color: var(--line);
    }
    :host([data-variant='secondary']:hover:not(:disabled)) {
      border-color: var(--brand-700);
    }
    :host([data-variant='danger']) {
      background: var(--danger);
      border-color: var(--danger);
      color: var(--white);
    }
    :host([data-variant='danger']:hover:not(:disabled)) {
      background: var(--danger-dark);
      border-color: var(--danger-dark);
    }
    :host([data-variant='danger-ghost']) {
      background: var(--white);
      border-color: var(--line);
      color: var(--red);
    }
    :host([data-variant='danger-ghost']:hover:not(:disabled)) {
      border-color: var(--red);
      background: var(--red-soft);
    }
    :host([data-variant='ghost']) {
      color: var(--brand-700);
      border-color: var(--brand-border);
      background: var(--white);
    }
    :host([data-variant='ghost']:hover:not(:disabled)) {
      background: var(--brand-soft);
    }
    :host([data-variant='link']) {
      color: var(--brand-700);
      padding: 0.25rem 0.125rem;
      font-weight: 600;
    }
    :host([data-variant='link']:hover:not(:disabled)) {
      text-decoration: underline;
    }
    :host([data-variant='chip']) {
      background: var(--white);
      border-color: var(--line);
      padding: 0.375rem 0.75rem;
      font-size: 0.875rem;
      font-weight: 600;
      /* Chips can carry long text (Ask example questions): wrap inside
         the container instead of overflowing it on mobile. */
      white-space: normal;
      text-align: left;
      justify-content: flex-start;
      max-width: 100%;
      overflow-wrap: break-word;
      border-radius: 1.125rem;
      line-height: 1.35;
    }
    :host([data-variant='chip']:hover:not(:disabled)) {
      border-color: var(--brand-700);
    }
    :host([data-variant='chip'].ui-btn--active) {
      background: var(--brand-700);
      border-color: var(--brand-700);
      color: var(--white);
    }
    :host([data-variant='icon']),
    :host([data-variant='icon-primary']),
    :host([data-variant='icon-danger']) {
      padding: 0.4375rem;
      background: var(--white);
      border-color: var(--line);
      color: var(--muted);
    }
    :host([data-variant='icon']:hover:not(:disabled)) {
      border-color: var(--brand-700);
      color: var(--ink);
    }
    :host([data-variant='icon-primary']) {
      color: var(--brand-700);
      border-color: var(--brand-border);
    }
    :host([data-variant='icon-primary']:hover:not(:disabled)) {
      background: var(--brand-soft);
    }
    :host([data-variant='icon-danger']) {
      color: var(--red);
    }
    :host([data-variant='icon-danger']:hover:not(:disabled)) {
      border-color: var(--red);
      background: var(--red-soft);
    }
    .ui-btn__spinner {
      width: 0.875rem;
      height: 0.875rem;
      flex-shrink: 0;
      border-radius: 50%;
      border: 2px solid currentColor;
      border-top-color: transparent;
      animation: ui-btn-spin 0.7s linear infinite;
    }
    @keyframes ui-btn-spin {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class ButtonComponent {
  @Input() variant: ButtonVariant = 'secondary';
  @Input() size: 'sm' | 'md' = 'md';
  /** Selected state, for chip/filter buttons. */
  @Input() active = false;
  /** Shows a spinner and blocks clicks (pair with [disabled] on submit). */
  @Input() loading = false;
}
