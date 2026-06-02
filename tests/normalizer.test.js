/**
 * Tests for src/normalizer.js
 *
 * Real Khmer text examples are used throughout. The test cases cover:
 *   • zero-width character removal
 *   • cluster re-ordering (base + coeng + vowel + diacritic)
 *   • Latin and digit extraction / removal
 *   • whitespace normalization
 *   • NFC normalization
 *   • defensive behaviour with empty / null / non-string input
 */

import { jest } from '@jest/globals';
import {
  normalize,
  stripHidden,
  removeLatin,
  removeDigits,
  extractLatin,
  extractDigits,
  reorderKhmer
} from '../src/normalizer.js';

describe('normalize()', () => {
  test('returns empty string for null / undefined / empty input', () => {
    expect(normalize(null)).toBe('');
    expect(normalize(undefined)).toBe('');
    expect(normalize('')).toBe('');
  });

  test('throws when given a non-string value (after the nullish check)', () => {
    expect(() => normalize(123)).toThrow(TypeError);
    expect(() => normalize({})).toThrow(TypeError);
  });

  test('removes ZWSP, ZWNJ, ZWJ and BOM by default', () => {
    const input = 'ខ្មែរ\u200Bភាសា\u200Cខ្មែរ\u200D\uFEFF';
    const out = normalize(input);
    expect(out).toBe('ខ្មែរភាសាខ្មែរ');
    // No hidden chars left
    expect(/[\u200B-\u200D\uFEFF]/.test(out)).toBe(false);
  });

  test('keeps ZWSP when stripZeroWidth is false', () => {
    const input = 'ខ្មែរ\u200B';
    const out = normalize(input, { stripZeroWidth: false });
    expect(out).toBe(input);
  });

  test('strips bidi marks only when stripBidi is true', () => {
    const input = 'ខ្មែរ\u200E';
    // Default: bidi marks (LRM, RLM) are kept.
    expect(normalize(input)).toBe(input);
    // Opt-in: bidi marks are stripped.
    expect(normalize(input, { stripBidi: true })).toBe('ខ្មែរ');
  });

  test('reorders out-of-order Khmer clusters into canonical form', () => {
    // Compose a cluster where the vowel sign appears BEFORE the coeng+base.
    // Canonical order is: base → coeng → vowel → diacritic → sign.
    const base = 'ក';
    const coeng = '្';         // coeng marker
    const coengBase = 'ន';      // subscript ន
    const vowel = 'ា';          // AA vowel sign
    const diacritic = 'ំ';      // NIKAHIT (register) — placed after vowel

    // Out of order: vowel first, then base, then coeng+base, then diacritic
    const scrambled = vowel + base + coeng + coengBase + diacritic;
    const expected = base + coeng + coengBase + vowel + diacritic;

    expect(reorderKhmer(scrambled)).toBe(expected);
  });

  test('a properly-ordered cluster passes through unchanged', () => {
    const cluster = 'ធ្វើ'; // base + coeng + consonant + vowel
    expect(reorderKhmer(cluster)).toBe(cluster);
  });

  test('removes ASCII Latin characters when extractLatin is "remove"', () => {
    const input = 'Hello ខ្មែរ world';
    const out = normalize(input, { extractLatin: 'remove' });
    expect(out).toBe('ខ្មែរ');
  });

  test('removes both ASCII and Khmer digits when extractDigits is "remove"', () => {
    const input = '១២៣abc456';
    const out = normalize(input, { extractDigits: 'remove' });
    expect(out).toBe('abc');
  });

  test('collapses consecutive whitespace into a single space and trims', () => {
    expect(normalize('  ខ្មែរ   ភាសា\t\n  ')).toBe('ខ្មែរ ភាសា');
  });

  test('full pipeline cleans dirty social-media style input', () => {
    const dirty = '\u200B Hello\u200C ខ្មែរ   ភាសា\u200D ';
    const out = normalize(dirty, { extractLatin: 'remove' });
    expect(out).toBe('ខ្មែរ ភាសា');
  });
});

describe('stripHidden()', () => {
  test('removes ZWSP, ZWNJ, ZWJ, BOM by default', () => {
    expect(stripHidden('a\u200Bb\u200Cc\u200Dd\uFEFFe')).toBe('abcde');
  });

  test('optionally strips bidi marks', () => {
    expect(stripHidden('a\u200Eb\u200Fc', true)).toBe('abc');
  });

  test('is a no-op for strings with no hidden characters', () => {
    expect(stripHidden('ខ្មែរ')).toBe('ខ្មែរ');
  });
});

describe('removeLatin() / removeDigits()', () => {
  test('removeLatin strips a–z and A–Z only', () => {
    expect(removeLatin('Hello123 ខ្មែរ')).toBe('123 ខ្មែរ');
  });

  test('removeDigits strips 0–9 and ០-៩', () => {
    expect(removeDigits('១២៣abc456')).toBe('abc');
  });
});

describe('extractLatin() / extractDigits()', () => {
  test('extractLatin returns the Latin and Khmer portions separately', () => {
    const { khmer, latin } = extractLatin('Hello ខ្មែរ World 123');
    expect(khmer).toBe(' ខ្មែរ  123');
    expect(latin).toBe('HelloWorld');
  });

  test('extractDigits returns the digits and the rest', () => {
    const { khmer, digits } = extractDigits('១២៣abc456');
    expect(khmer).toBe('abc');
    expect(digits).toBe('១២៣456');
  });
});
