export type LangCode = string;

export interface Language {
  code: LangCode;
  iso3: string[];
  aliases: string[];
  english: string;
  native: string;
}

const L = (code: string, iso3: string[], english: string, native: string, aliases: string[] = []): Language => ({
  code,
  iso3,
  aliases,
  english,
  native,
});

export const LANGUAGES: Language[] = [
  L('en', ['eng'], 'English', 'English'),
  L('pt', ['por'], 'Portuguese', 'Português'),
  L('es', ['spa'], 'Spanish', 'Español'),
  L('fr', ['fra', 'fre'], 'French', 'Français'),
  L('de', ['deu', 'ger'], 'German', 'Deutsch'),
  L('it', ['ita'], 'Italian', 'Italiano'),
  L('nl', ['nld', 'dut'], 'Dutch', 'Nederlands'),
  L('pl', ['pol'], 'Polish', 'Polski'),
  L('ru', ['rus'], 'Russian', 'Русский'),
  L('uk', ['ukr'], 'Ukrainian', 'Українська'),
  L('tr', ['tur'], 'Turkish', 'Türkçe'),
  L('ar', ['ara', 'arb'], 'Arabic', 'العربية'),
  L('he', ['heb'], 'Hebrew', 'עברית', ['iw']),
  L('fa', ['fas', 'per', 'pes'], 'Persian', 'فارسی'),
  L('hi', ['hin'], 'Hindi', 'हिन्दी'),
  L('bn', ['ben'], 'Bengali', 'বাংলা'),
  L('ur', ['urd'], 'Urdu', 'اردو'),
  L('ta', ['tam'], 'Tamil', 'தமிழ்'),
  L('te', ['tel'], 'Telugu', 'తెలుగు'),
  L('zh', ['zho', 'chi', 'cmn', 'yue'], 'Chinese', '中文'),
  L('ja', ['jpn'], 'Japanese', '日本語'),
  L('ko', ['kor'], 'Korean', '한국어'),
  L('id', ['ind'], 'Indonesian', 'Bahasa Indonesia', ['in']),
  L('ms', ['msa', 'may', 'zsm'], 'Malay', 'Bahasa Melayu'),
  L('vi', ['vie'], 'Vietnamese', 'Tiếng Việt'),
  L('th', ['tha'], 'Thai', 'ไทย'),
  L('tl', ['tgl', 'fil'], 'Filipino', 'Filipino', ['fil']),
  L('sv', ['swe'], 'Swedish', 'Svenska'),
  L('no', ['nor', 'nob', 'nno'], 'Norwegian', 'Norsk', ['nb', 'nn']),
  L('da', ['dan'], 'Danish', 'Dansk'),
  L('fi', ['fin'], 'Finnish', 'Suomi'),
  L('el', ['ell', 'gre'], 'Greek', 'Ελληνικά'),
  L('cs', ['ces', 'cze'], 'Czech', 'Čeština'),
  L('sk', ['slk', 'slo'], 'Slovak', 'Slovenčina'),
  L('ro', ['ron', 'rum'], 'Romanian', 'Română'),
  L('hu', ['hun'], 'Hungarian', 'Magyar'),
  L('bg', ['bul'], 'Bulgarian', 'Български'),
  L('hr', ['hrv'], 'Croatian', 'Hrvatski'),
  L('sr', ['srp'], 'Serbian', 'Српски'),
  L('sw', ['swa', 'swh'], 'Swahili', 'Kiswahili'),
];

const BY_CODE = new Map(LANGUAGES.map((l) => [l.code, l]));

export function findLanguage(code: LangCode | null | undefined): Language | undefined {
  return code ? BY_CODE.get(code) : undefined;
}

/** Accepts ISO 639-1 (with region), ISO 639-3, or English/native names. */
export function normalizeLang(raw: string | null | undefined): LangCode | null {
  if (!raw) return null;
  const full = raw.trim().toLowerCase().replace('_', '-');
  if (!full) return null;
  const base = full.split('-')[0];
  for (const l of LANGUAGES) {
    if (
      l.code === base ||
      l.iso3.includes(base) ||
      l.aliases.includes(base) ||
      l.english.toLowerCase() === full ||
      l.native.toLowerCase() === full
    ) {
      return l.code;
    }
  }
  return null;
}

export function browserLang(): LangCode {
  return normalizeLang(globalThis.navigator?.language) ?? 'en';
}

/** Same base language ("pt" and "pt-BR" match). */
export function sameLanguage(a: LangCode | null | undefined, b: LangCode | null | undefined): boolean {
  const base = (c: LangCode | null | undefined) => (c ?? '').split('-')[0].toLowerCase();
  return !!a && !!b && base(a) === base(b);
}
