import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
let sha = process.env.VERCEL_GIT_COMMIT_SHA || '';
let ref = process.env.VERCEL_GIT_COMMIT_REF || '';
if (!sha) { try { sha = execSync('git rev-parse HEAD').toString().trim(); ref = execSync('git rev-parse --abbrev-ref HEAD').toString().trim(); } catch {} }
writeFileSync('src/environments/build-info.ts',
`// Generated at build time by scripts/write-build-info.mjs. Do not edit by hand.\nexport const BUILD_INFO: { sha: string; ref: string } = { sha: '${sha}', ref: '${ref}' };\n`);
console.log('build-info', sha.slice(0,7), ref);
