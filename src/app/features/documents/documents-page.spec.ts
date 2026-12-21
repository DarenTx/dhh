import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentsPage } from './documents-page';
import { DocumentService } from '../../core/services/document.service';
import { DocumentStorageService } from '../../core/services/document-storage.service';
import { RoleService } from '../../core/role/role.service';

describe('DocumentsPage', () => {
  let component: DocumentsPage;
  let storageService: { getSignedUrl: ReturnType<typeof vi.fn> };
  let documentService: { getAll: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    storageService = {
      getSignedUrl: vi.fn().mockReturnValue(of('https://example.com/view')),
    };
    documentService = {
      getAll: vi.fn().mockReturnValue(of([])),
      delete: vi.fn().mockReturnValue(of(void 0)),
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
});
