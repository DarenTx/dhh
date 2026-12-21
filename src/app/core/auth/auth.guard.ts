import { inject } from '@angular/core';
import { Router, UrlTree } from '@angular/router';
import { from, map, Observable, of, switchMap } from 'rxjs';
import { first } from 'rxjs/operators';
import { decodeJwtPayload } from '../role/user-role';
import { AuthenticationService } from './authentication.service';

export function authGuard(): Observable<boolean | UrlTree> {
  const auth = inject(AuthenticationService);
  const router = inject(Router);

  return auth.getSession().pipe(
    first(),
    switchMap((session) => {
      if (!session) {
        return of(router.createUrlTree(['/login']));
      }
      const payload = decodeJwtPayload(session.access_token);
      const metadata = payload?.['app_metadata'] as { is_active?: unknown } | undefined;
      const isActive = metadata?.is_active !== false;
      if (!isActive) {
        return from(auth.signOutSilent()).pipe(
          map(() =>
            router.createUrlTree(['/login'], {
              queryParams: { error: 'Login not allowed' },
            }),
          ),
        );
      }
      return of(true as const);
    }),
  );
}
