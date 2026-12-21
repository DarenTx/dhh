import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('global design tokens', () => {
  it('has no self-referential CSS variables', () => {
    const css = readFileSync(resolve('src/styles.scss'), 'utf-8');
    const selfReferential = [...css.matchAll(/(--[\w-]+):\s*var\(\1\)\s*;/g)].map((m) => m[1]);
    expect(selfReferential).toEqual([]);
  });

  it('defines brand and surface tokens with real values', () => {
    const css = readFileSync(resolve('src/styles.scss'), 'utf-8');
    for (const token of ['--brand-700', '--bg', '--card', '--ink', '--white']) {
      expect(css).toMatch(new RegExp(`${token}:\\s*#[0-9a-fA-F]{3,8};`));
    }
  });
});
