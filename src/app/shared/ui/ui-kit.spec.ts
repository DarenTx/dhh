import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ButtonComponent } from './button.component';
import { BadgeComponent } from './badge.component';
import { EmptyStateComponent } from './empty-state.component';
import { PageHeaderComponent } from './page-header.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, BadgeComponent, EmptyStateComponent, PageHeaderComponent],
  template: `
    <app-page-header title="Houses" subtitle="All of them">
      <button app-button variant="primary" type="submit">Save</button>
    </app-page-header>
    <button app-button variant="danger" [loading]="true">Delete</button>
    <a app-button variant="chip" [active]="true">All</a>
    <app-badge variant="rented">Rented</app-badge>
    <app-empty-state title="Nothing here" message="Add one to get started." />
  `,
})
class HostComponent {}

describe('shared UI kit', () => {
  it('renders button variants, loading spinner, badge, header and empty state', async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    const primary = el.querySelector('button[data-variant="primary"]')!;
    expect(primary.textContent).toContain('Save');
    expect(primary.getAttribute('type')).toBe('submit');

    const danger = el.querySelector('button[data-variant="danger"]')!;
    expect(danger.querySelector('.ui-btn__spinner')).toBeTruthy();
    expect(danger.getAttribute('aria-busy')).toBe('true');

    const chip = el.querySelector('a[data-variant="chip"]')!;
    expect(chip.classList.contains('ui-btn--active')).toBe(true);

    expect(el.querySelector('app-badge')!.textContent).toContain('Rented');
    expect(el.querySelector('h1')!.textContent).toContain('Houses');
    expect(el.querySelector('app-empty-state')!.textContent).toContain('Nothing here');
  });
});
