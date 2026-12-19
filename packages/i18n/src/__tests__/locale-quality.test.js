/**
 * Locale quality checks that `npm run validate:locales` also runs.
 * CI executes this file through `npm test`.
 */

import { describe, it, expect } from 'vitest';
import {
  collectIssues,
  flattenIssues,
  isExemptIdentical,
  toBritish,
} from '../../scripts/validate-locales.js';

describe('Locale quality checks', () => {
  it('converts US spelling, ZIP code, and trash to British English', () => {
    expect(toBritish('Organize the color catalog')).toBe('Organise the colour catalogue');
    expect(toBritish('Enter your ZIP code')).toBe('Enter your Postcode');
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

  it('reports no locale quality issues', () => {
    const issues = collectIssues();
    expect(flattenIssues(issues)).toEqual([]);
  });
});
