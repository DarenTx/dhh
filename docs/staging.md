# Staging environment

Staging runs the same Supabase backend as production (same data, same
logins) from a separate URL, so UI changes can be reviewed before merging
to `main` and deploying to dahlheritagehomes.com.

## Hosting

Vercel project connected to this GitHub repo. `vercel.json` builds with
`npm run build:staging` and serves `dist/dhh/browser` with SPA rewrites.
Every branch/PR gets a preview deployment URL; the redesign branch preview
is the staging site. A custom domain `staging.dahlheritagehomes.com` can be
attached in Vercel (Project → Settings → Domains), which then needs a DNS
CNAME record `staging` → `cname.vercel-dns.com` at the DNS provider
(Google Domains / Squarespace).

## Auth

`AuthenticationService` returns users to the origin that served the app, so
each staging/preview origin must be allow-listed in Supabase:
Dashboard → Authentication → URL Configuration → Redirect URLs, add
`https://staging.dahlheritagehomes.com/login/callback` and, for Vercel
previews, `https://*-darentx.vercel.app/login/callback` (adjust to the
actual preview domain pattern).

## Build locally

```bash
npm run build:staging
```
