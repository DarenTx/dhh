import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentsPage } from './documents-page';
import { DocumentService, HouseDocumentWithProperty } from '../../core/services/document.service';
import { DocumentStorageService } from '../../core/services/document-storage.service';
import { RoleService } from '../../core/role/role.service';

describe('DocumentsPage', () => {
  let component: DocumentsPage;
  let storageService: { getSignedUrl: ReturnType<typeof vi.fn> };
  let documentService: {
    getAll: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    completeUpload: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    storageService = {
      getSignedUrl: vi.fn().mockReturnValue(of('https://example.com/view')),
    };
    documentService = {
      getAll: vi.fn().mockReturnValue(of([])),
      delete: vi.fn().mockReturnValue(of(void 0)),
      completeUpload: vi.fn().mockReturnValue(of(void 0)),
    };

    await TestBed.configureTestingModule({
      imports: [DocumentsPage],
      providers: [
        { provide: DocumentService, useValue: documentService },
        { provide: DocumentStorageService, useValue: storageService },
        {
          provide: RoleService,
          useValue: { isManagerOrAbove: () => true, canManage: signal(true) },
        },
        { provide: Title, useValue: { setTitle: vi.fn() } },
      ],
    }).compileComponents();

    component = TestBed.createComponent(DocumentsPage).componentInstance;
  });

  it('opens a blank tab synchronously, then points it at the signed URL', () => {
    // openAsyncUrl opens the tab inside the tap handler (iOS Safari blocks
    // window.open after an async gap), then navigates it when the URL arrives.
    const fakeTab = {
      opener: {} as unknown,
      closed: false,
      document: { write: vi.fn() },
      location: { href: '' },
      close: vi.fn(),
    };
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => fakeTab as unknown as Window);
    const doc = { id: '1', title: 'Lease', storage_path: 'documents/1/lease.pdf' } as any;

    component.onView(doc);

    expect(storageService.getSignedUrl).toHaveBeenCalledWith(doc.storage_path);
    expect(openSpy).toHaveBeenCalledWith('', '_blank');
    expect(fakeTab.opener).toBeNull();
    expect(fakeTab.location.href).toBe('https://example.com/view');
  });

  describe('search', () => {
    const docs = [
      { id: '1', title: 'Operating Agreement', description: null, property: null },
      {
        id: '2',
        title: 'Residential Lease',
        description: 'Signed lease with addendums',
        property: { id: 'p1', address_line1: '512 S 3rd St' },
      },
      {
        id: '3',
        title: 'Insurance Claim Letter',
        description: 'Hail damage roof estimate',
        property: { id: 'p2', address_line1: '907 S 2nd St' },
      },
    ] as any[];

    beforeEach(() => component.documents.set(docs));

    it('returns all documents with an empty query', () => {
      expect(component.filtered().length).toBe(3);
    });

    it('matches title case-insensitively', () => {
      component.searchQuery.set('OPERATING');
      expect(component.filtered().map((d) => d.id)).toEqual(['1']);
    });

    it('matches description', () => {
      component.searchQuery.set('hail');
      expect(component.filtered().map((d) => d.id)).toEqual(['3']);
    });

    it('matches house address', () => {
      component.searchQuery.set('512');
      expect(component.filtered().map((d) => d.id)).toEqual(['2']);
    });

    it('matches LLC-wide documents with "llc"', () => {
      component.searchQuery.set('llc');
      expect(component.filtered().map((d) => d.id)).toEqual(['1']);
    });

    it('requires every term to match', () => {
      component.searchQuery.set('lease 512');
      expect(component.filtered().map((d) => d.id)).toEqual(['2']);
      component.searchQuery.set('lease 907');
      expect(component.filtered().length).toBe(0);
    });

    it('returns nothing when no document matches', () => {
      component.searchQuery.set('nonexistent');
      expect(component.filtered().length).toBe(0);
    });

    it('filters to LLC-wide documents', () => {
      component.scope.set('llc');
      expect(component.filtered().map((d) => d.id)).toEqual(['1']);
      expect(component.llcCount()).toBe(1);
    });

    it('filters by property and lists property options with counts', () => {
      component.scope.set('p2');
      expect(component.filtered().map((d) => d.id)).toEqual(['3']);
      expect(component.propertyOptions()).toEqual([
        { id: 'p1', address: '512 S 3rd St', count: 1 },
        { id: 'p2', address: '907 S 2nd St', count: 1 },
      ]);
    });

    it('composes scope filter with search text', () => {
      component.scope.set('p1');
      component.searchQuery.set('hail');
      expect(component.filtered().length).toBe(0);
      component.searchQuery.set('lease');
      expect(component.filtered().map((d) => d.id)).toEqual(['2']);
    });

    it('clearFilters resets search and scope', () => {
      component.scope.set('llc');
      component.searchQuery.set('operating');
      component.clearFilters();
      expect(component.filtered().length).toBe(3);
    });
  });

  describe('pending file attach', () => {
    const pendingDoc = {
      id: 'doc-pending',
      title: 'Momentum Invoice #52226',
      description:
        'Make-ready. NOTE: PDF file upload to storage is pending — upload it to complete filing.',
      storage_path: 'documents/doc-pending/invoice.pdf',
    } as HouseDocumentWithProperty;

    it('flags only records carrying the pending-upload note', () => {
      expect(component.isFilePending(pendingDoc)).toBe(true);
      expect(component.isFilePending({ ...pendingDoc, description: 'Make-ready invoice.' })).toBe(
        false,
      );
      expect(component.isFilePending({ ...pendingDoc, description: null })).toBe(false);
    });

    it('uploads the chosen file against the pending record and reloads', () => {
      const file = new File(['%PDF-1.7'], 'invoice.pdf', { type: 'application/pdf' });
      component.onAttachFile(pendingDoc);
      component.onAttachFileSelected({
        target: { files: [file], value: 'x' },
      } as unknown as Event);
      expect(documentService.completeUpload).toHaveBeenCalledWith('doc-pending', file);
      expect(component.attachingId()).toBeNull();
      expect(documentService.getAll).toHaveBeenCalled();
    });
  });
});
