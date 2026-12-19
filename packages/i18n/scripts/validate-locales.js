#!/usr/bin/env node
/**
 * Locale validation script
 *
 * Checks every locale against en-US: JSON parse, key parity, placeholders,
 * untranslated English, raw key names, en-GB spelling, regional vocabulary,
 * glossary terms, and USD price formatting.
 *
 * Run manually: npm run validate:locales
 * Run in CI:    included in test suite via locale-quality.test.js
 *
 * Exit code 0 = all locales in sync
 * Exit code 1 = one or more checks failed
 */

import { readFileSync, existsSync, readdirSync, realpathSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = join(__dirname, '../locales');
const ALLOWLIST_PATH = join(__dirname, 'locale-allowlist.json');

export const LOCALES = ['en-US', 'en-GB', 'es-ES', 'es-MX', 'fr', 'it', 'pt-BR', 'pt-PT'];
export const TARGET_LOCALES = LOCALES.filter((l) => l !== 'en-US');
export const NON_ENGLISH = LOCALES.filter((l) => l !== 'en-US' && l !== 'en-GB');
export const NAMESPACES = [
  'common', 'errors', 'validation', 'notifications', 'emails',
  'giftCards', 'eposnow', 'shopify', 'clover', 'marketing', 'wordpress',
];

/**
 * US → British spelling pairs, longest first, used only to recognise a
 * title-cased key that was lightly Britishised (program → programme) and
 * to spell en-GB replacements. Word boundaries keep "programme" and
 * "programming" intact.
 */
const SPELLING_PAIRS = [
  ['organizational', 'organisational'],
  ['organizations', 'organisations'],
  ['organization', 'organisation'],
  ['personalization', 'personalisation'],
  ['personalizing', 'personalising'],
  ['personalized', 'personalised'],
  ['personalize', 'personalise'],
  ['customization', 'customisation'],
  ['customizing', 'customising'],
  ['customized', 'customised'],
  ['customize', 'customise'],
  ['optimization', 'optimisation'],
  ['optimizing', 'optimising'],
  ['optimized', 'optimised'],
  ['optimize', 'optimise'],
  ['unauthorized', 'unauthorised'],
  ['authorization', 'authorisation'],
  ['authorizing', 'authorising'],
  ['authorized', 'authorised'],
  ['authorize', 'authorise'],
  ['analyzing', 'analysing'],
  ['analyzed', 'analysed'],
  ['analyze', 'analyse'],
  ['organizing', 'organising'],
  ['organized', 'organised'],
  ['organize', 'organise'],
  ['canceling', 'cancelling'],
  ['canceled', 'cancelled'],
  ['enrollments', 'enrolments'],
  ['enrollment', 'enrolment'],
  ['enrolls', 'enrols'],
  ['enroll', 'enrol'],
  ['favorites', 'favourites'],
  ['favorite', 'favourite'],
  ['behaviors', 'behaviours'],
  ['behavioral', 'behavioural'],
  ['behavior', 'behaviour'],
  ['colors', 'colours'],
  ['colored', 'coloured'],
  ['coloring', 'colouring'],
  ['color', 'colour'],
  ['flavors', 'flavours'],
  ['flavor', 'flavour'],
  ['honoring', 'honouring'],
  ['honored', 'honoured'],
  ['honors', 'honours'],
  ['honor', 'honour'],
  ['neighbors', 'neighbours'],
  ['neighbor', 'neighbour'],
  ['traveling', 'travelling'],
  ['traveled', 'travelled'],
  ['traveler', 'traveller'],
  ['modeling', 'modelling'],
  ['modeled', 'modelled'],
  ['labeling', 'labelling'],
  ['labeled', 'labelled'],
  ['fulfillment', 'fulfilment'],
  ['fulfill', 'fulfil'],
  ['acknowledgments', 'acknowledgements'],
  ['acknowledgment', 'acknowledgement'],
  ['catalogs', 'catalogues'],
  ['catalog', 'catalogue'],
  ['jewelry', 'jewellery'],
  ['dialogs', 'dialogues'],
  ['dialog', 'dialogue'],
  ['defense', 'defence'],
  ['offense', 'offence'],
  ['programs', 'programmes'],
  ['program', 'programme'],
  ['centers', 'centres'],
  ['center', 'centre'],
  ['licenses', 'licences'],
  ['license', 'licence'],
  ['aging', 'ageing'],
  ['artifacts', 'artefacts'],
  ['artifact', 'artefact'],
  ['gray', 'grey'],
];

const PROTECTED = /(\{\{[\s\S]*?\}\}|\{[A-Za-z_][^}]*\}|<\/?[A-Za-z][^>]*>)/g;
const TRIPLE_BRACE = /\{\{\{\s*([A-Za-z_][A-Za-z0-9_.]*)\s*\}\}\}/g;
const DOUBLE_BRACE = /(?<!\{)\{\{\s*([A-Za-z_][A-Za-z0-9_.]*)\s*(?:,[^}]*)?\}\}(?!\})/g;

const PRODUCT_NAMES = [
  'LoyaltyDog', 'Loyalty Dog', 'Square', 'WooCommerce', 'Stripe', 'Shopify',
  'Clover', 'EPOS Now', 'EPOSNow', 'Lightspeed', 'WordPress', 'Apple Wallet',
  'Google Wallet', 'Apple', 'Google', 'PayPal', 'SendGrid', 'OpenRouter',
  'Estimote', 'CodeReadr', 'Qwen3', 'Claude', 'GPT-4o', 'Llama', 'Scout',
  'Android', 'iOS', 'PHP', 'SAPI', 'GDPR', 'DPA', 'SMS', 'API', 'URL', 'URI',
  'PIN', 'PDF', 'CSV', 'JSON', 'HTML', 'QR', 'POS', 'SKU', 'VAT', 'OK', 'ID',
  'IDs', 'INFO', 'N/A', 'Webhook', 'Webhooks', 'Cron', 'OAuth', 'Claude',
  'Sonnet', 'Opus', 'Mini', 'Llama', 'GPT-4o', 'Debug', 'Inc',
];

const REGIONAL_FORBIDDEN = {
  'es-ES': ['computadora', 'computadoras', 'celular', 'celulares', 'ahorita', 'platicar'],
  'es-MX': ['ordenador', 'ordenadores', 'vosotros', 'vosotras', 'vuestro', 'vuestra', 'vuestros', 'vuestras'],
  'pt-PT': ['usuário', 'usuária', 'usuários', 'usuárias', 'tela', 'telas', 'celular', 'celulares', 'você', 'vocês', 'ônibus', 'aplicativo', 'aplicativos'],
  'pt-BR': ['utilizador', 'utilizadora', 'utilizadores', 'utilizadoras', 'ecrã', 'ecrãs', 'telemóvel', 'telemóveis', 'autocarro', 'ficheiro', 'ficheiros'],
};

const GLOSSARY = {
  'en-GB': {
    required: [
      { source: /\brewards?\b/i, expect: /\brewards?\b/i },
      { source: /\bpoints?\b/i, expect: /\bpoints?\b/i },
      { source: /\bvouchers?\b/i, expect: /\bvouchers?\b/i },
      { source: /\bgift cards?\b/i, expect: /\bgift cards?\b/i },
      { source: /\btiers?\b/i, expect: /\btiers?\b/i },
      { source: /\bmembers?\b/i, expect: /\bmembers?\b/i },
      { source: /\bprogrammes?\b|\bprograms?\b/i, expect: /\bprogrammes?\b/i },
      { source: /\bAdvisor\b/, expect: /\bAdvisor\b/ },
    ],
  },
  'es-ES': {
    required: [
      { source: /\brewards?\b/i, expect: /\brecompensas?\b/i },
      { source: /\bpoints?\b/i, expect: /\bpuntos?\b/i },
      { source: /\bvouchers?\b/i, expect: /\bvales?\b/i },
      { source: /\bgift cards?\b/i, expect: /\btarjetas? regalo\b/i },
      { source: /\btiers?\b/i, expect: /\bnivel(es)?\b/i },
      { source: /\bmembers?\b/i, expect: /\bmiembros?\b/i },
      { source: /\bprograms?\b/i, expect: /\bprogramas?\b/i },
      { source: /\bAdvisor\b/, expect: /\bAsesor\b/i },
    ],
    forbiddenWhen: [
      { source: /\brewards?\b/i, forbid: /\bpremios?\b/i },
      { source: /\bvouchers?\b/i, forbid: /\bcupon(es)?\b/i },
    ],
  },
  'es-MX': {
    required: [
      { source: /\brewards?\b/i, expect: /\brecompensas?\b/i },
      { source: /\bpoints?\b/i, expect: /\bpuntos?\b/i },
      { source: /\bvouchers?\b/i, expect: /\b(vales?|cupon(es)?)\b/i },
      { source: /\bgift cards?\b/i, expect: /\btarjetas? de regalo\b/i },
      { source: /\btiers?\b/i, expect: /\bnivel(es)?\b/i },
      { source: /\bmembers?\b/i, expect: /\bmiembros?\b/i },
      { source: /\bprograms?\b/i, expect: /\bprogramas?\b/i },
      { source: /\bAdvisor\b/, expect: /\bAsesor\b/i },
    ],
    forbiddenWhen: [
      { source: /\brewards?\b/i, forbid: /\bpremios?\b/i },
    ],
  },
  fr: {
    required: [
      { source: /\brewards?\b/i, expect: /\brécompenses?\b/i },
      { source: /\bpoints?\b/i, expect: /\bpoints?\b/i },
      { source: /\bvouchers?\b/i, expect: /\bbons?\b/i },
      { source: /\bgift cards?\b/i, expect: /\bcartes? cadeaux?\b/i },
      { source: /\btiers?\b/i, expect: /\bniveaux?\b/i },
      { source: /\bmembers?\b/i, expect: /\bmembres?\b/i },
      { source: /\bprograms?\b/i, expect: /\bprogrammes?\b/i },
      { source: /\bAdvisor\b/, expect: /\bConseiller\b/i },
    ],
    forbiddenWhen: [
      { source: /\brewards?\b/i, forbid: /\bprimes?\b/i },
    ],
  },
  it: {
    required: [
      { source: /\brewards?\b/i, expect: /\bprem[io]+\b/i },
      { source: /\bpoints?\b/i, expect: /\bpunt[io]\b/i },
      { source: /\bvouchers?\b/i, expect: /\b(buon[oi]|voucher)\b/i },
      { source: /\bgift cards?\b/i, expect: /\bcart[ae] regalo\b/i },
      { source: /\btiers?\b/i, expect: /\blivell[oi]\b/i },
      { source: /\bmembers?\b/i, expect: /\bmembr[oi]\b/i },
      { source: /\bprograms?\b/i, expect: /\bprogramm[ai]\b/i },
      { source: /\bAdvisor\b/, expect: /\bConsulente\b/i },
    ],
    forbiddenWhen: [
      { source: /\brewards?\b/i, forbid: /\bricompens[ae]\b/i },
    ],
  },
  'pt-BR': {
    required: [
      { source: /\brewards?\b/i, expect: /\brecompensas?\b/i },
      { source: /\bpoints?\b/i, expect: /\bpontos?\b/i },
      { source: /\bvouchers?\b/i, expect: /\b(vouchers?|vales?)\b/i },
      { source: /\bgift cards?\b/i, expect: /\bcart(ão|ões)[- ]presente\b/i },
      { source: /\btiers?\b/i, expect: /\bníve(l|is)\b/i },
      { source: /\bmembers?\b/i, expect: /\bmembros?\b/i },
      { source: /\bprograms?\b/i, expect: /\bprogramas?\b/i },
      { source: /\bAdvisor\b/, expect: /\bConsultor\b/i },
    ],
    forbiddenWhen: [
      { source: /\brewards?\b/i, forbid: /\bprêmios?\b/i },
      { source: /\bgift cards?\b/i, forbid: /\bvale-presente/i },
    ],
  },
  'pt-PT': {
    required: [
      { source: /\brewards?\b/i, expect: /\b(prémios?|recompensas?)\b/i },
      { source: /\bpoints?\b/i, expect: /\bpontos?\b/i },
      { source: /\bvouchers?\b/i, expect: /\b(cup(ão|ões)|vouchers?|vales?)\b/i },
      { source: /\bgift cards?\b/i, expect: /\bcart(ão|ões)[- ](presente|oferta)\b/i },
      { source: /\btiers?\b/i, expect: /\bníve(l|is)\b/i },
      { source: /\bmembers?\b/i, expect: /\bmembros?\b/i },
      { source: /\bprograms?\b/i, expect: /\bprogramas?\b/i },
      { source: /\bAdvisor\b/, expect: /\bConsultor\b/i },
    ],
  },
};

function applyCase(src, repl) {
  if (src === src.toUpperCase()) return repl.toUpperCase();
  if (src[0] === src[0].toUpperCase()) return repl[0].toUpperCase() + repl.slice(1);
  return repl;
}

/** British spelling for prose copied from en-US. Placeholders and tags are left byte-for-byte. */
export function toBritish(text) {
  const parts = String(text).split(PROTECTED);
  return parts.map((part, i) => {
    if (i % 2 === 1) return part;
    let out = part;
    for (const [us, uk] of SPELLING_PAIRS) {
      out = out.replace(new RegExp(`\\b${us}\\b`, 'gi'), (m) => applyCase(m, uk));
    }
    out = out.replace(/\bZIP CODES\b/g, 'POSTCODES');
    out = out.replace(/\bZIP CODE\b/g, 'POSTCODE');
    out = out.replace(/\bZIP Codes\b/g, 'Postcodes');
    out = out.replace(/\bZIP Code\b/g, 'Postcode');
    out = out.replace(/\bZIP codes\b/g, 'Postcodes');
    out = out.replace(/\bZIP code\b/g, 'Postcode');
    out = out.replace(/\bZip Codes\b/g, 'Postcodes');
    out = out.replace(/\bZip Code\b/g, 'Postcode');
    out = out.replace(/\bzip codes\b/g, 'postcodes');
    out = out.replace(/\bzip code\b/g, 'postcode');
    out = out.replace(/\bTrash\b/g, 'Bin');
    out = out.replace(/\btrash\b/g, 'bin');
    return out;
  }).join('');
}

/** Compare words ignoring case, punctuation, and US/UK spelling. */
export function canonicalWords(text) {
  let out = String(text).toLowerCase();
  const byUk = [...SPELLING_PAIRS].sort((a, b) => b[1].length - a[1].length);
  for (const [us, uk] of byUk) {
    out = out.replace(new RegExp(`\\b${uk}\\b`, 'g'), us);
  }
  return out.replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Title-case a leaf key the way the placeholder generator did:
 * camelCase splits, including a capital after a digit ("step1Link" → "Step1 Link"),
 * but "step1" stays one word.
 */
export function titleCaseLeaf(key) {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return spaced.split(/\s+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function stripEllipsis(value) {
  return value.replace(/(?:\.{3}|…)+$/u, '').trim();
}

function acronymDamaged(value, source) {
  const caps = source.match(/\b[A-Z]{2,}s?\b/g) || [];
  for (const cap of caps) {
    const titled = cap[0] + cap.slice(1).toLowerCase();
    if (titled !== cap && value.includes(titled) && !value.includes(cap)) return true;
  }
  return false;
}

function punctuationDamaged(value, source) {
  const count = (s, re) => (s.match(re) || []).length;
  if (count(value, /[()]/g) !== count(source, /[()]/g)) return true;
  const hyphens = source.match(/\b[A-Za-z]+-[A-Za-z]+\b/g) || [];
  for (const hyphenated of hyphens) {
    const split = hyphenated.replace('-', ' ');
    if (!value.includes(hyphenated) && value.includes(split)) return true;
  }
  return false;
}

/**
 * True when an en-GB value is the leaf key turned into a label
 * ("warningDescription" → "Warning Description", or the British spelling of
 * that label) instead of the en-US text.
 */
export function isKeyNamePlaceholder(leaf, value, source) {
  if (typeof value !== 'string' || typeof source !== 'string') return false;
  if (value === source || toBritish(source) === value) return false;

  const label = titleCaseLeaf(leaf);
  const ukLabel = toBritish(label);
  const sentence = label.charAt(0) + label.slice(1).toLowerCase();
  const ukSentence = toBritish(sentence);
  const core = stripEllipsis(value);
  const titleForms = new Set([label, ukLabel]);
  const sentenceForms = new Set([sentence, ukSentence]);
  const exactTitle = titleForms.has(value) || titleForms.has(core);
  const exactSentence = sentenceForms.has(value) || sentenceForms.has(core);

  const sourceWords = canonicalWords(source).split(/\s+/).filter(Boolean);
  const valueWords = canonicalWords(core).split(/\s+/).filter(Boolean);
  const muchLongerSource = sourceWords.length >= valueWords.length + 3;

  if (!exactTitle && !exactSentence) {
    const labelWords = canonicalWords(label).split(/\s+/).filter(Boolean);
    const sameAsLabel = canonicalWords(core) === canonicalWords(label);
    if (sameAsLabel && canonicalWords(value) !== canonicalWords(source) && muchLongerSource) return true;
    if (valueWords.length >= 2 && valueWords.length <= 4 && /helper|label$/.test(valueWords[valueWords.length - 1])) {
      const suffix = labelWords.slice(-valueWords.length).join(' ');
      if (suffix === valueWords.join(' ') && muchLongerSource && canonicalWords(value) !== canonicalWords(source)) {
        return true;
      }
    }
    return false;
  }

  if (canonicalWords(value) === canonicalWords(source)) {
    return acronymDamaged(value, source) || punctuationDamaged(value, source);
  }
  if (!exactTitle && exactSentence) return muchLongerSource;
  return true;
}

function getKeys(obj, prefix = '') {
  const keys = [];
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...getKeys(value, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

function flattenStrings(obj, prefix = '', out = []) {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) flattenStrings(value, full, out);
    else if (typeof value === 'string') out.push({ full, leaf: key, value });
  }
  return out;
}

function nonStringLeaves(obj, prefix = '', out = []) {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) nonStringLeaves(value, full, out);
    else if (typeof value !== 'string') out.push({ full, value });
  }
  return out;
}

function loadJSON(path) {
  return JSON.parse(readFileSync(path, 'utf-8'));
}

function loadAllowlist() {
  if (!existsSync(ALLOWLIST_PATH)) {
    return { identical: [], keyName: [], spelling: [], regional: [], glossary: [], prices: [], placeholders: [], legal: [] };
  }
  return JSON.parse(readFileSync(ALLOWLIST_PATH, 'utf-8'));
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Unicode-aware whole-word match. ASCII `\\b` misses words that end in an accented letter. */
export function hasRegionalWord(text, word) {
  const re = new RegExp(`(?<![\\p{L}\\p{M}])${escapeRegExp(word)}(?![\\p{L}\\p{M}])`, 'iu');
  return re.test(String(text));
}

function allowEntries(list) {
  if (!Array.isArray(list)) return [];
  return list.map((entry) => (typeof entry === 'string' ? { id: entry, value: null } : entry));
}

function allowed(list, id, value, used) {
  const hit = allowEntries(list).find((entry) => entry.id === id && entry.value === value);
  if (!hit) return false;
  if (used) used.add(`${id}\0${value}`);
  return true;
}

const DOLLAR_BRACE = /\$\{([A-Za-z_][A-Za-z0-9_.]*)\}/g;
const SINGLE_BRACE = /(?<!\{)(?<!\$)\{([A-Za-z_][A-Za-z0-9_.]*)\}(?!\})/g;
const PRINTF = /%[sd]/g;

/** Placeholder tokens, keeping repeats. Includes {{var}}, {var}, ${var}, and %s/%d. */
export function placeholderTokens(value) {
  const text = String(value);
  const tokens = [];
  for (const match of text.matchAll(TRIPLE_BRACE)) tokens.push(`{{{${match[1]}}}}`);
  for (const match of text.matchAll(DOUBLE_BRACE)) tokens.push(`{{${match[1]}}}`);
  for (const match of text.matchAll(DOLLAR_BRACE)) tokens.push(`\${${match[1]}}`);
  for (const match of text.matchAll(SINGLE_BRACE)) tokens.push(`{${match[1]}}`);
  for (const match of text.matchAll(PRINTF)) tokens.push(match[0]);
  return tokens.sort();
}

export function bracesBalanced(value) {
  const text = String(value);
  let depth = 0;
  for (const ch of text) {
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

function varsIn(value) {
  return placeholderTokens(value);
}

function stripProtected(text) {
  let out = String(text);
  out = out.replace(PROTECTED, ' ');
  out = out.replace(/https?:\/\/\S+/gi, ' ');
  out = out.replace(/\b[\w.+-]+@[\w.-]+\.\w+\b/g, ' ');
  out = out.replace(/\bwww\.[^\s]+/gi, ' ');
  for (const name of PRODUCT_NAMES) {
    out = out.replace(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), ' ');
  }
  return out.replace(/[^A-Za-zÀ-ÿ]+/g, ' ').trim();
}

export function isExemptIdentical(value) {
  const raw = String(value).trim();
  if (raw.length <= 3) return true;
  const stripped = stripProtected(raw);
  if (!stripped) return true;
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.every((w) => w.length <= 2)) return true;
  if (/^[\d\s+./:%-]+$/.test(raw)) return true;
  if (/^[+\d\s().-]+$/.test(raw)) return true;
  if (/^\d[\d\sX]+$/.test(raw)) return true;
  if (/lee@loyalty\.dog/.test(raw) && /Lee Bernstein/.test(raw)) return true;
  if (/^LoyaltyDog Inc\.?$/.test(raw)) return true;
  const remainder = stripProtected(raw).toLowerCase();
  if (['total', 'error', 'plan', 'code', 'points', 'description', 'contact', 'type', 'date', 'notes', 'actions', 'page', 'format', 'message', 'info', 'source', 'general', 'data', 'images', 'status', 'digital', 'simple', 'standard', 'natural', 'decimal', 'admin', 'loyalty'].includes(remainder)) {
    return true;
  }
  return false;
}

function looksLikeRawKey(value, leaf, source) {
  const v = String(value).trim();
  if (/^www\./i.test(v) || /@/.test(v) || /^https?:/i.test(v)) return false;
  if (/^[a-z][a-zA-Z0-9]*(\.[A-Za-z0-9_]+)+$/.test(v)) return true;
  if (v === leaf && v !== source) return true;
  const titled = titleCaseLeaf(leaf);
  if (v === titled && canonicalWords(v) !== canonicalWords(source)) return true;
  return false;
}

function usSpellingsIn(text) {
  const hits = [];
  const parts = String(text).split(PROTECTED);
  for (let i = 0; i < parts.length; i += 2) {
    const part = parts[i];
    for (const [us] of SPELLING_PAIRS) {
      if (us === 'license') {
        if (/\b(a|the|your|our|this|valid|driver'?s)\s+license\b/i.test(part) || /\blicenses\b/i.test(part)) {
          hits.push('license');
        }
        continue;
      }
      if (new RegExp(`\\b${us}\\b`, 'i').test(part)) hits.push(us);
    }
    if (/\bzip codes?\b/i.test(part) || /\bzipcode\b/i.test(part)) hits.push('zip code');
    if (/\btrash\b/i.test(part)) hits.push('trash');
  }
  return [...new Set(hits)];
}

function priceIssues(locale, value) {
  const issues = [];
  const v = String(value);
  if (/[£€]|R\$/.test(v)) issues.push('non-USD currency symbol');
  const hasDollarAmount = /\$\s?\d/.test(v) || /\d[\d\s.,]*\s?\$/.test(v);
  if (!hasDollarAmount) return issues;
  if (locale === 'en-US') return issues;
  if (!/\bUSD\b/.test(v)) issues.push('USD code missing');
  return issues;
}

function loadLocaleMaps(localesDir) {
  const maps = {};
  const parseErrors = [];
  for (const locale of LOCALES) {
    maps[locale] = {};
    for (const ns of NAMESPACES) {
      const path = join(localesDir, locale, `${ns}.json`);
      if (!existsSync(path)) {
        parseErrors.push(`${locale}/${ns}.json missing`);
        maps[locale][ns] = new Map();
        continue;
      }
      try {
        const json = loadJSON(path);
        const strings = flattenStrings(json);
        const byKey = new Map(strings.map((e) => [e.full, e]));
        byKey._keys = getKeys(json);
        byKey._nonStrings = nonStringLeaves(json);
        maps[locale][ns] = byKey;
      } catch (err) {
        parseErrors.push(`${locale}/${ns}.json: ${err.message}`);
        maps[locale][ns] = new Map();
      }
    }
  }
  return { maps, parseErrors };
}

/**
 * en-GB values that are a title-cased key name rather than the en-US text.
 * Kept for existing tests; collectIssues also scans every locale.
 */
export function findKeyNamePlaceholders(localesDir = LOCALES_DIR) {
  const sourceDir = join(localesDir, 'en-US');
  const targetDir = join(localesDir, 'en-GB');
  if (!existsSync(sourceDir) || !existsSync(targetDir)) return [];
  const files = readdirSync(sourceDir).filter((name) => name.endsWith('.json') && existsSync(join(targetDir, name)));
  const hits = [];
  for (const file of files) {
    const source = new Map(flattenStrings(loadJSON(join(sourceDir, file))).map((e) => [e.full, e.value]));
    for (const entry of flattenStrings(loadJSON(join(targetDir, file)))) {
      const enUs = source.get(entry.full);
      if (enUs === undefined) continue;
      if (isKeyNamePlaceholder(entry.leaf, entry.value, enUs)) {
        hits.push(`en-GB/${file} ${entry.full}: ${JSON.stringify(entry.value)}`);
      }
    }
  }
  return hits;
}

export function collectIssues(localesDir = LOCALES_DIR, allowlist = null) {
  const allow = allowlist || loadAllowlist();
  const used = new Set();
  const issues = {
    parse: [],
    keys: [],
    placeholders: [],
    identical: [],
    keyName: [],
    spelling: [],
    regional: [],
    glossary: [],
    prices: [],
    allowlist: [],
  };

  const { maps, parseErrors } = loadLocaleMaps(localesDir);
  issues.parse.push(...parseErrors);

  for (const locale of LOCALES) {
    for (const ns of NAMESPACES) {
      for (const leaf of maps[locale][ns]._nonStrings || []) {
        issues.keys.push(`${locale}/${ns}.${leaf.full}: expected a string, got ${JSON.stringify(leaf.value)}`);
      }
    }
  }

  for (const ns of NAMESPACES) {
    const sourceKeys = new Set(maps['en-US'][ns]._keys || maps['en-US'][ns].keys());
    for (const locale of TARGET_LOCALES) {
      const targetKeys = new Set(maps[locale][ns]._keys || maps[locale][ns].keys());
      const missing = [...sourceKeys].filter((k) => !targetKeys.has(k));
      const extra = [...targetKeys].filter((k) => !sourceKeys.has(k));
      if (missing.length) issues.keys.push(`${locale}/${ns}: missing ${missing.join(', ')}`);
      if (extra.length) issues.keys.push(`${locale}/${ns}: extra ${extra.join(', ')}`);
    }
  }

  for (const ns of NAMESPACES) {
    for (const [key, sourceEntry] of maps['en-US'][ns]) {
      const source = sourceEntry.value;
      const expected = varsIn(source);
      for (const locale of TARGET_LOCALES) {
        const target = maps[locale][ns].get(key);
        if (!target) continue;
        const actual = varsIn(target.value);
        const id = `${locale}:${ns}.${key}`;
        const mismatch = JSON.stringify(expected) !== JSON.stringify(actual);
        const unbalanced = !bracesBalanced(target.value);
        if ((mismatch || unbalanced) && !allowed(allow.placeholders, id, target.value, used)) {
          if (mismatch) issues.placeholders.push(`${id}: en-US=[${expected}] ${locale}=[${actual}]`);
          if (unbalanced) issues.placeholders.push(`${id}: unbalanced braces in ${JSON.stringify(target.value)}`);
        }
      }
      if (!bracesBalanced(source)) {
        issues.placeholders.push(`en-US:${ns}.${key}: unbalanced braces in ${JSON.stringify(source)}`);
      }
    }
  }

  for (const locale of NON_ENGLISH) {
    for (const ns of NAMESPACES) {
      for (const [key, sourceEntry] of maps['en-US'][ns]) {
        const target = maps[locale][ns].get(key);
        if (!target) continue;
        const id = `${locale}:${ns}.${key}`;
        const identical = target.value === sourceEntry.value;
        const englishGap = identical && !isExemptIdentical(sourceEntry.value) && (
          sourceEntry.value.length > 18 || /\s/.test(sourceEntry.value) || /[A-Z][a-z]+[A-Z]/.test(sourceEntry.value)
        );
        if (englishGap && !allowed(allow.identical, id, target.value, used) && !allowed(allow.legal, id, target.value, used)) {
          issues.identical.push(`${id}: ${JSON.stringify(sourceEntry.value)}`);
        }
      }
    }
  }

  for (const locale of TARGET_LOCALES) {
    for (const ns of NAMESPACES) {
      for (const [key, sourceEntry] of maps['en-US'][ns]) {
        const target = maps[locale][ns].get(key);
        if (!target) continue;
        const id = `${locale}:${ns}.${key}`;
        const raw = (locale === 'en-GB' && isKeyNamePlaceholder(target.leaf, target.value, sourceEntry.value))
          || looksLikeRawKey(target.value, target.leaf, sourceEntry.value);
        if (raw && !allowed(allow.keyName, id, target.value, used) && !allowed(allow.legal, id, target.value, used)) {
          issues.keyName.push(`${id}: ${JSON.stringify(target.value)}`);
        }
      }
    }
  }

  for (const ns of NAMESPACES) {
    for (const [key, entry] of maps['en-GB'][ns]) {
      const id = `en-GB:${ns}.${key}`;
      const hits = usSpellingsIn(entry.value);
      if (hits.length && !allowed(allow.spelling, id, entry.value, used) && !allowed(allow.legal, id, entry.value, used)) {
        issues.spelling.push(`${id}: ${hits.join(', ')} in ${JSON.stringify(entry.value)}`);
      }
    }
  }

  for (const [locale, words] of Object.entries(REGIONAL_FORBIDDEN)) {
    for (const ns of NAMESPACES) {
      for (const [key, entry] of maps[locale][ns]) {
        const id = `${locale}:${ns}.${key}`;
        const found = words.filter((w) => hasRegionalWord(entry.value, w));
        if (found.length && !allowed(allow.regional, id, entry.value, used) && !allowed(allow.legal, id, entry.value, used)) {
          issues.regional.push(`${id}: ${found.join(', ')} in ${JSON.stringify(entry.value)}`);
        }
      }
    }
  }

  for (const locale of TARGET_LOCALES) {
    const rules = GLOSSARY[locale];
    if (!rules) continue;
    for (const ns of NAMESPACES) {
      for (const [key, sourceEntry] of maps['en-US'][ns]) {
        const target = maps[locale][ns].get(key);
        if (!target) continue;
        const id = `${locale}:${ns}.${key}`;
        const src = sourceEntry.value;
        const val = target.value;
        const canonical = /^(nav\.(rewards|members|programs|vouchers|aiAdvisor)|loyalty\.(points|reward|member)|labels\.(points|reward))$/.test(key)
          || key.endsWith('.aiAdvisor')
          || /(^|\.)aiAdvisor$/.test(key);
        const glossaryHits = [];
        if (!canonical) {
          if (locale !== 'en-GB' && /\bAdvisor\b/.test(src) && /\bAdvisor\b/.test(val)) {
            glossaryHits.push(`${id}: Advisor left in English in ${JSON.stringify(val)}`);
          }
        } else {
          for (const rule of rules.required || []) {
            if (rule.source.test(src) && !rule.expect.test(val)) {
              glossaryHits.push(`${id}: expected glossary term for ${rule.source} in ${JSON.stringify(val)}`);
            }
          }
          for (const rule of rules.forbiddenWhen || []) {
            if (rule.source.test(src) && rule.forbid.test(val)) {
              glossaryHits.push(`${id}: forbidden glossary variant ${rule.forbid} in ${JSON.stringify(val)}`);
            }
          }
        }
        if (glossaryHits.length && !allowed(allow.glossary, id, val, used) && !allowed(allow.legal, id, val, used)) {
          issues.glossary.push(...glossaryHits);
        }
      }
    }
  }

  for (const locale of LOCALES) {
    for (const ns of NAMESPACES) {
      for (const [key, entry] of maps[locale][ns]) {
        const id = `${locale}:${ns}.${key}`;
        const found = priceIssues(locale, entry.value);
        if (found.length && !allowed(allow.prices, id, entry.value, used) && !allowed(allow.legal, id, entry.value, used)) {
          issues.prices.push(`${id}: ${found.join(', ')} in ${JSON.stringify(entry.value)}`);
        }
      }
    }
  }

  for (const entry of allowEntries(allow.legal)) {
    if (entry.value == null) continue;
    const colon = entry.id.indexOf(':');
    const locale = entry.id.slice(0, colon);
    const rest = entry.id.slice(colon + 1);
    const dot = rest.indexOf('.');
    const ns = rest.slice(0, dot);
    const key = rest.slice(dot + 1);
    const current = maps[locale]?.[ns]?.get(key)?.value;
    if (current === entry.value) used.add(`${entry.id}\0${entry.value}`);
  }

  for (const [bucket, list] of Object.entries(allow)) {
    for (const entry of allowEntries(list)) {
      if (entry.value == null) {
        issues.allowlist.push(`${bucket} ${entry.id}: exemption must include the exact accepted value`);
        continue;
      }
      if (!used.has(`${entry.id}\0${entry.value}`)) {
        issues.allowlist.push(`${bucket} ${entry.id}: stale exemption for ${JSON.stringify(entry.value)}`);
      }
    }
  }

  return issues;
}

export function flattenIssues(issues) {
  return Object.entries(issues).flatMap(([check, list]) => list.map((item) => `${check}: ${item}`));
}

function main() {
  const issues = collectIssues();
  let errors = 0;
  const labels = {
    parse: 'JSON parse',
    keys: 'key parity',
    placeholders: 'placeholder parity',
    identical: 'untranslated English',
    keyName: 'raw key names',
    spelling: 'en-GB US spelling',
    regional: 'regional vocabulary',
    glossary: 'glossary consistency',
    prices: 'USD prices',
    allowlist: 'allow-list',
  };

  for (const [check, list] of Object.entries(issues)) {
    if (list.length) {
      console.error(`❌  ${labels[check]} (${list.length}):\n    ${list.join('\n    ')}`);
      errors += list.length;
    } else {
      console.log(`✅  ${labels[check]}`);
    }
  }

  if (errors) {
    console.error(`\n${errors} issue(s) found.`);
    process.exit(1);
  }
  console.log('\nAll locales in sync with en-US ✓');
}

const invokedDirectly = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) main();
