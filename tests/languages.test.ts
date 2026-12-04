import { describe, expect, it } from 'vitest';
import { LANGUAGES, findLanguage, normalizeLang, sameLanguage } from '../lib/languages';

describe('normalizeLang', () => {
  it.each([
    ['pt', 'pt'],
    ['pt-BR', 'pt'],
    ['pt_BR', 'pt'],
    ['por', 'pt'],
    ['eng', 'en'],
    ['english', 'en'],
    ['Portuguese', 'pt'],
    ['cmn', 'zh'],
    ['zh-CN', 'zh'],
    ['fil', 'tl'],
    ['nb', 'no'],
    ['iw', 'he'],
    ['Español', 'es'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeLang(input)).toBe(expected);
  });

  it.each([[null], [undefined], [''], ['klingon']])('%s -> null', (input) => {
    expect(normalizeLang(input)).toBeNull();
  });
});

describe('LANGUAGES', () => {
  it('has unique codes and finds by code', () => {
    const codes = LANGUAGES.map((l) => l.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(findLanguage('ja')?.native).toBe('日本語');
  });
});

describe('sameLanguage', () => {
  it('compares base languages', () => {
    expect(sameLanguage('pt', 'pt-BR')).toBe(true);
    expect(sameLanguage('pt-BR', 'en')).toBe(false);
    expect(sameLanguage(null, 'en')).toBe(false);
  });
});
