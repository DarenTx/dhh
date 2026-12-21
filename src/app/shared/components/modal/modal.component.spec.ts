import { TestBed } from '@angular/core/testing';
import { ModalComponent } from './modal.component';

describe('ModalComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [ModalComponent] }).compileComponents();
    const fixture = TestBed.createComponent(ModalComponent);
    fixture.componentRef.setInput('label', 'Edit thing');
    fixture.detectChanges();
    return fixture;
  }

  it('renders dialog semantics with label', async () => {
    const fixture = await setup();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('Edit thing');
  });

  it('emits closed on backdrop click and Escape', async () => {
    const fixture = await setup();
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.nativeElement.querySelector('.modal-backdrop').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(2);
  });
});
