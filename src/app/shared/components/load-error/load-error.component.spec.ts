import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LoadErrorComponent } from './load-error.component';

describe('LoadErrorComponent', () => {
  it('renders the failure message and emits retry', async () => {
    await TestBed.configureTestingModule({ imports: [LoadErrorComponent] }).compileComponents();
    const fixture = TestBed.createComponent(LoadErrorComponent);
    fixture.componentRef.setInput('what', 'expenses');
    fixture.componentRef.setInput('detail', 'network down');
    let retried = false;
    fixture.componentInstance.retry.subscribe(() => (retried = true));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain("Couldn't load expenses.");
    expect(el.textContent).toContain('network down');
    el.querySelector('button')?.click();
    expect(retried).toBe(true);
  });
});
