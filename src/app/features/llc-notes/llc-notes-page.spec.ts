import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthenticationService } from '../../core/auth/authentication.service';
import { Note, NotesService } from '../../core/services/notes.service';
import { filterLlcNotes, LlcNotesPage } from './llc-notes-page';

const LLC_NOTE: Note = {
  id: 'n1',
  property_id: null,
  tenant_id: null,
  lease_id: null,
  content: 'Property taxes are paid (via Telegram, Kindra Nelson)',
  is_active: true,
  created_by: 'u-kindra',
  created_by_email: null,
  created_at: '2026-12-22T16:51:00Z',
  updated_at: '2026-12-22T16:51:00Z',
};

describe('filterLlcNotes', () => {
  it('returns all notes for a blank query', () => {
    expect(filterLlcNotes([LLC_NOTE], '  ')).toEqual([LLC_NOTE]);
  });

  it('requires every word to match, case-insensitively', () => {
    expect(filterLlcNotes([LLC_NOTE], 'TAXES paid')).toEqual([LLC_NOTE]);
    expect(filterLlcNotes([LLC_NOTE], 'taxes insurance')).toEqual([]);
  });
});

describe('LlcNotesPage', () => {
  let component: LlcNotesPage;
  let notesService: {
    getLlcNotes: ReturnType<typeof vi.fn>;
    createLlcNote: ReturnType<typeof vi.fn>;
    updateNoteContent: ReturnType<typeof vi.fn>;
    deactivateNote: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    notesService = {
      getLlcNotes: vi.fn().mockReturnValue(of([LLC_NOTE])),
      createLlcNote: vi
        .fn()
        .mockReturnValue(of({ ...LLC_NOTE, id: 'n2', content: 'Bank account opened' })),
      updateNoteContent: vi
        .fn()
        .mockReturnValue(of({ ...LLC_NOTE, content: 'Property taxes are paid for 2026' })),
      deactivateNote: vi.fn().mockReturnValue(of(void 0)),
    };

    await TestBed.configureTestingModule({
      imports: [LlcNotesPage],
      providers: [
        { provide: NotesService, useValue: notesService },
        {
          provide: AuthenticationService,
          useValue: { getSession: () => of({ user: { email: 'daren@example.com' } }) },
        },
        { provide: Title, useValue: { setTitle: vi.fn() } },
      ],
    }).compileComponents();

    component = TestBed.createComponent(LlcNotesPage).componentInstance;
    component.ngOnInit();
  });

  it('loads LLC notes on init', () => {
    expect(notesService.getLlcNotes).toHaveBeenCalled();
    expect(component.notes()).toEqual([LLC_NOTE]);
    expect(component.loading()).toBe(false);
  });

  it('adds an LLC note and prepends it', () => {
    component.newContent = '  Bank account opened  ';
    component.addNote();
    expect(notesService.createLlcNote).toHaveBeenCalledWith(
      'Bank account opened',
      'daren@example.com',
    );
    expect(component.notes()[0].id).toBe('n2');
    expect(component.newContent).toBe('');
  });

  it('does not add a blank note', () => {
    component.newContent = '   ';
    component.addNote();
    expect(notesService.createLlcNote).not.toHaveBeenCalled();
  });

  it('edits a note in place', () => {
    component.startEdit(LLC_NOTE);
    component.editContent = 'Property taxes are paid for 2026';
    component.saveEdit(LLC_NOTE);
    expect(notesService.updateNoteContent).toHaveBeenCalledWith(
      'n1',
      'Property taxes are paid for 2026',
    );
    expect(component.notes()[0].content).toContain('for 2026');
    expect(component.editingId()).toBeNull();
  });

  it('removes a note', () => {
    component.remove(LLC_NOTE);
    expect(notesService.deactivateNote).toHaveBeenCalledWith('n1');
    expect(component.notes()).toEqual([]);
  });

  it('search filters visible notes', () => {
    component.querySignal.set('insurance');
    expect(component.visibleNotes()).toEqual([]);
    component.querySignal.set('taxes');
    expect(component.visibleNotes()).toEqual([LLC_NOTE]);
  });
});
