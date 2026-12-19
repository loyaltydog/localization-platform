/**
 * Locale quality checks that `npm run validate:locales` also runs.
 * CI executes this file through `npm test`.
 */

import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  collectIssues,
  flattenIssues,
  isExemptIdentical,
  toBritish,
  placeholderTokens,
  bracesBalanced,
  hasRegionalWord,
  LOCALES,
  NAMESPACES,
} from '../../scripts/validate-locales.js';

function writeLocaleTree(root, overrides = {}) {
  for (const locale of LOCALES) {
    mkdirSync(join(root, locale), { recursive: true });
    for (const ns of NAMESPACES) {
      const value = overrides[`${locale}/${ns}`] ?? { hello: 'Hello {{name}} and ${Name}' };
      writeFileSync(join(root, locale, `${ns}.json`), `${JSON.stringify(value, null, 2)}\n`);
    }
  }
}

describe('Locale quality checks', () => {
  it('converts US spelling, ZIP code, and trash to British English', () => {
    expect(toBritish('Organize the color catalog')).toBe('Organise the colour catalogue');
    expect(toBritish('Enter your ZIP code')).toBe('Enter your Postcode');
    expect(toBritish('Enter your Zip Code')).toBe('Enter your Postcode');
    expect(toBritish('Enter your ZIP CODE')).toBe('Enter your POSTCODE');
    expect(toBritish('Move this customer to the trash')).toBe('Move this customer to the bin');
    expect(toBritish('Start enrollment in the program')).toBe('Start enrolment in the programme');
    expect(toBritish('Already enrolled')).toBe('Already enrolled');
  });

  it('treats product names and short tokens as legitimate identical values', () => {
    expect(isExemptIdentical('LoyaltyDog')).toBe(true);
    expect(isExemptIdentical('OK')).toBe(true);
    expect(isExemptIdentical('{{merchantName}}: {{promoMessage}}')).toBe(true);
    expect(isExemptIdentical('Security check failed')).toBe(false);
  });

  it('compares placeholder tokens, including single-brace and repeats', () => {
    expect(placeholderTokens('Hi {{name}} and {{name}}')).toEqual(['{{name}}', '{{name}}']);
    expect(placeholderTokens('Use ${Name} or {name}')).toEqual(['${Name}', '{name}']);
    expect(placeholderTokens('{{{name}}}')).toEqual(['{{{name}}}']);
    expect(placeholderTokens('{{name}}')).toEqual(['{{name}}']);
    expect(bracesBalanced('{{ provider }}')).toBe(true);
    expect(bracesBalanced('{{ provider }}}')).toBe(false);
    expect(bracesBalanced('{{{ programEmail }}')).toBe(false);
  });

  it('matches accented regional words with Unicode boundaries', () => {
    expect(hasRegionalWord('Você já está conectado.', 'você')).toBe(true);
    expect(hasRegionalWord('ecrã principal', 'ecrã')).toBe(true);
    expect(hasRegionalWord('voceamento', 'você')).toBe(false);
  });

  it('flags a removed single-brace placeholder, unbalanced braces, and a stale allow-list entry', () => {
    const root = mkdtempSync(join(tmpdir(), 'locale-fixture-'));
    writeLocaleTree(root, {
      'es-MX/common': { hello: 'Hola {{name}}' },
      'it/emails': { hello: '{{ name }}}' },
    });
    const issues = collectIssues(root, {
      identical: [],
      keyName: [],
      spelling: [],
      regional: [],
      glossary: [],
      prices: [],
      placeholders: [],
      legal: [],
    });
    const flat = flattenIssues(issues).join('\n');
    expect(flat).toContain('es-MX:common.hello');
    expect(flat).toContain('${Name}');
    expect(flat).toContain('unbalanced braces');

    const stale = collectIssues(root, {
      identical: [{ id: 'es-MX:common.missing', value: 'gone' }],
      keyName: [],
      spelling: [],
      regional: [],
      glossary: [],
      prices: [],
      placeholders: [],
      legal: [],
    });
    expect(flattenIssues(stale).join('\n')).toContain('stale exemption');
  });

  it('fails when a translation leaf is null, a number, or an array', () => {
    const root = mkdtempSync(join(tmpdir(), 'locale-nonstr-'));
    writeLocaleTree(root, {
      'en-US/common': { hello: 'Hello {{name}} and ${Name}', count: 5 },
      'es-MX/common': { hello: null, count: '5' },
      'it/common': { hello: ['Hello {{name}} and ${Name}'], count: '5' },
    });
    const issues = collectIssues(root, {
      identical: [],
      keyName: [],
      spelling: [],
      regional: [],
      glossary: [],
      prices: [],
      placeholders: [],
      legal: [],
    });
    const flat = flattenIssues(issues).join('\n');
    expect(flat).toContain('en-US/common.count: expected a string');
    expect(flat).toContain('es-MX/common.hello: expected a string');
    expect(flat).toContain('it/common.hello: expected a string');
  });

  it('reports no locale quality issues', () => {
    const issues = collectIssues();
    expect(flattenIssues(issues)).toEqual([]);
  });
});
