import { describe, it, expect } from 'vitest';
import { looksLikeEmail, safeNext } from '../src/lib/next';

describe('where sign-in sends you afterwards', () => {
  it('keeps pages on this site', () => {
    expect(safeNext('/leagues')).toBe('/leagues');
    expect(safeNext('/l/ABC123?from=whatsapp')).toBe('/l/ABC123?from=whatsapp');
  });

  it('falls back to Today when nothing is given', () => {
    expect(safeNext(null)).toBe('/today');
    expect(safeNext('')).toBe('/today');
    expect(safeNext(undefined)).toBe('/today');
  });

  it('refuses anything that could lead to another site', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'evil.example', 'javascript:alert(1)', '/ok\nLocation: x']) {
      expect(safeNext(bad)).toBe('/today');
    }
  });
});

describe('the email address check', () => {
  it('accepts ordinary addresses and ignores spaces around them', () => {
    expect(looksLikeEmail('ade@gmail.com')).toBe(true);
    expect(looksLikeEmail('  chidi.okafor+cbfc@yahoo.co.uk ')).toBe(true);
  });

  it('catches typos and phone numbers', () => {
    for (const bad of ['', 'ade', 'ade@gmail', 'ade@.com', '@gmail.com', 'ade @gmail.com', '08031234567']) {
      expect(looksLikeEmail(bad)).toBe(false);
    }
  });
});
