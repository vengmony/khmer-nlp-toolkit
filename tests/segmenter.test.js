/**
 * Tests for src/segmenter.js
 *
 * Covers:
 *   • basic segmentation of common Khmer words
 *   • multi-cluster word boundaries
 *   • the "graceful fallback" to single-cluster tokens for unknown words
 *   • the `output: 'offsets'` option
 *   • custom dictionary override
 *   • defensive behaviour (null, empty, non-string)
 *   • maxLookahead clamping
 */

import { jest } from '@jest/globals';
import { segment, SEED_DICTIONARY, getSeedDictionary } from '../src/segmenter.js';

describe('segment() — basic word boundaries', () => {
  test('segments a continuous Khmer phrase into known words', () => {
    // "I love the Khmer language" — written without spaces in Khmer.
    const input = 'ខ្ញុំស្រឡាញ់ភាសាខ្មែរ';
    const tokens = segment(input);
    expect(tokens).toEqual(['ខ្ញុំ', 'ស្រឡាញ់', 'ភាសា', 'ខ្មែរ']);
  });

  test('matches the canonical "Khmer language is great" example', () => {
    const input = 'ភាសាខ្មែរអស្ចារ្យ';
    expect(segment(input)).toEqual(['ភាសា', 'ខ្មែរ', 'អស្ចារ្យ']);
  });

  test('segments a more complex sentence about studying', () => {
    // "The students study at school" — the segmenter splits this into
    // the two dictionary words កូន (child) and សិស្ស (student).
    const tokens = segment('កូនសិស្សរៀននៅសាលា');
    expect(tokens).toEqual(['កូន', 'សិស្ស', 'រៀន', 'នៅ', 'សាលា']);
  });

  test('segments "He says no" correctly', () => {
    // គាត់ = he/she ; និយាយ = speak ; ថា = (quotative) ; ទេ = no
    const tokens = segment('គាត់និយាយថាទេ');
    expect(tokens).toEqual(['គាត់', 'និយាយ', 'ថា', 'ទេ']);
  });
});

describe('segment() — graceful fallback', () => {
  test('emits a single cluster when the dictionary has no match', () => {
    // Construct a synthetic cluster that almost certainly is not in the
    // seed dictionary. We use a rare subscript combo.
    const unknown = 'ក្ឧ';
    const tokens = segment(unknown);
    expect(tokens.length).toBeGreaterThan(0);
    // The first token should contain the original (possibly reordered) input.
    expect(tokens.join('')).toBe(unknown);
  });

  test('does not crash on empty / null / non-string input', () => {
    expect(segment(null)).toEqual([]);
    expect(segment('')).toEqual([]);
    expect(segment(undefined)).toEqual([]);
    expect(() => segment(123)).toThrow(TypeError);
  });

  test('keeps a non-Khmer chunk as a single token (no whitespace)', () => {
    // Latin / digits never match a Khmer dictionary entry, and there
    // is no whitespace in the input — so the whole chunk is emitted
    // unchanged as a single token (the "graceful fallback" path).
    const tokens = segment('abc123');
    expect(tokens).toEqual(['abc123']);
  });

  test('splits on whitespace and segments each chunk independently', () => {
    const tokens = segment('Hello   ខ្ញុំ   world');
    expect(tokens).toEqual(['Hello', 'ខ្ញុំ', 'world']);
  });
});

describe('segment() — output option', () => {
  test('returns string tokens by default', () => {
    const out = segment('ខ្ញុំស្រឡាញ់ភាសាខ្មែរ');
    expect(out).toEqual(['ខ្ញុំ', 'ស្រឡាញ់', 'ភាសា', 'ខ្មែរ']);
  });

  test('returns offset annotations when output: "offsets"', () => {
    const text = 'ខ្ញុំស្រឡាញ់ភាសាខ្មែរ';
    const out = /** @type {Array<{token:string,start:number,end:number}>} */ (
      segment(text, { output: 'offsets' })
    );
    expect(out).toHaveLength(4);
    expect(out[0]).toEqual({ token: 'ខ្ញុំ', start: 0, end: 5 });
    expect(out[1].token).toBe('ស្រឡាញ់');
    expect(out[2].token).toBe('ភាសា');
    expect(out[3].token).toBe('ខ្មែរ');
    // Reconstruct the full original text from the offsets.
    const reassembled = out.map((t) => t.token).join('');
    expect(reassembled).toBe(text);
  });
});

describe('segment() — custom dictionary', () => {
  test('honours a caller-supplied dictionary', () => {
    const customDict = ['ខ្ញុំ', 'ស្រឡាញ់'];
    const out = segment('ខ្ញុំស្រឡាញ់', { dictionary: customDict });
    expect(out).toEqual(['ខ្ញុំ', 'ស្រឡាញ់']);
  });

  test('falls back to clusters for words not in the custom dictionary', () => {
    const out = segment('ខ្ញុំស្រឡាញ់', { dictionary: ['ខ្ញុំ'] });
    // "ស្រឡាញ់" is not in the custom dict — it will be emitted as a
    // single unknown cluster.
    expect(out[0]).toBe('ខ្ញុំ');
    expect(out.length).toBeGreaterThan(1);
  });
});

describe('segment() — option clamping', () => {
  test('clamps maxLookahead to [1, 16]', () => {
    // A pathological maxLookahead should be clamped, not loop forever.
    const a = segment('ខ្ញុំស្រឡាញ់', { maxLookahead: 0 });
    const b = segment('ខ្ញុំស្រឡាញ់', { maxLookahead: 9999 });
    expect(Array.isArray(a)).toBe(true);
    expect(Array.isArray(b)).toBe(true);
  });
});

describe('dictionary helpers', () => {
  test('getSeedDictionary() returns a non-empty array', () => {
    const dict = getSeedDictionary();
    expect(Array.isArray(dict)).toBe(true);
    expect(dict.length).toBeGreaterThan(50);
  });

  test('SEED_DICTIONARY is frozen', () => {
    expect(Object.isFrozen(SEED_DICTIONARY)).toBe(true);
  });
});
