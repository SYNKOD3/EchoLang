import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const LOCALES = ['en', 'pt_BR', 'es'];
const load = (loc: string) =>
  JSON.parse(readFileSync(join('public/_locales', loc, 'messages.json'), 'utf8')) as Record<string, { message: string }>;

function sourceFiles(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => /\.(ts|html)$/.test(f))
    .map((f) => join(dir, f));
}

const KEY_RE = /['"`]((?:common|stage|panel|toolbar|menu|chat|msg|toast|err|popup|opt)_[A-Za-z]+)['"`]/g;

describe('i18n', () => {
  it('all locales have the same keys and non-empty messages', () => {
    const en = Object.keys(load('en')).sort();
    for (const loc of LOCALES) {
      const msgs = load(loc);
      expect(Object.keys(msgs).sort(), loc).toEqual(en);
      for (const [k, v] of Object.entries(msgs)) expect(v.message.trim(), `${loc}.${k}`).not.toBe('');
    }
  });

  it('every key used in the code exists', () => {
    const en = load('en');
    const used = new Set<string>();
    for (const file of [...sourceFiles('lib'), ...sourceFiles('entrypoints'), 'wxt.config.ts']) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(KEY_RE)) used.add(m[1]);
      for (const m of src.matchAll(/__MSG_(\w+)__/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(50);
    const missing = [...used].filter((k) => !(k in en));
    expect(missing).toEqual([]);
  });
});
