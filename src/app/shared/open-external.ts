import { Observable } from 'rxjs';

/**
 * Open a URL that has to be fetched asynchronously (e.g. a signed storage
 * URL) in a new tab.
 *
 * iOS Safari only allows window.open during the original tap. Calling it
 * after an async request resolves is treated as a popup and silently
 * blocked — the document simply never opens. So open a blank tab
 * synchronously inside the tap handler, then point it at the URL when it
 * arrives. If even the blank tab is blocked, fall back to navigating the
 * current tab so the document still opens.
 */
export function openAsyncUrl(url$: Observable<string>, onError: () => void): void {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.opener = null;
    tab.document.write(
      '<title>Opening document…</title><p style="font-family:sans-serif;padding:1rem">Opening document…</p>',
    );
  }
  url$.subscribe({
    next: (url) => {
      if (tab && !tab.closed) {
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
    },
    error: () => {
      tab?.close();
      onError();
    },
  });
}
