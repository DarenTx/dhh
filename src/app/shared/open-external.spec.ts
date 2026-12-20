import { describe, it, expect, vi, afterEach } from 'vitest';
import { of, throwError } from 'rxjs';
import { openAsyncUrl } from './open-external';

describe('openAsyncUrl', () => {
  afterEach(() => vi.restoreAllMocks());

  function fakeTab() {
    return {
      opener: {} as unknown,
      closed: false,
      document: { write: vi.fn() },
      location: { href: '' },
      close: vi.fn(),
    };
  }

  it('opens a blank tab synchronously, then navigates it to the resolved URL', () => {
    const tab = fakeTab();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => tab as unknown as Window);

    openAsyncUrl(of('https://example.com/doc'), vi.fn());

    expect(openSpy).toHaveBeenCalledWith('', '_blank');
    expect(tab.opener).toBeNull();
    expect(tab.location.href).toBe('https://example.com/doc');
  });

  it('closes the tab and calls onError when the URL fetch fails', () => {
    const tab = fakeTab();
    vi.spyOn(window, 'open').mockImplementation(() => tab as unknown as Window);
    const onError = vi.fn();

    openAsyncUrl(
      throwError(() => new Error('nope')),
      onError,
    );

    expect(tab.close).toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });
});
