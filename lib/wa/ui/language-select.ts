import { findLanguage, LANGUAGES, type LangCode } from '../../languages';
import { h } from './dom';

export function languageSelect(value: LangCode, onChange: (code: LangCode) => void): HTMLSelectElement {
  const select = h('select', { onchange: () => onChange(select.value) });
  for (const l of LANGUAGES) select.add(new Option(`${l.native} (${l.code})`, l.code));
  if (!findLanguage(value)) select.add(new Option(value, value));
  select.value = value;
  return select;
}

/** Short display tag, e.g. "EN". */
export function langTag(code: LangCode | null | undefined): string {
  return (code ?? '?').split('-')[0].toUpperCase();
}

export function langName(code: LangCode | null | undefined): string {
  return findLanguage(code)?.native ?? code ?? '?';
}
