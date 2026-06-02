/**
 * End-to-end integration tests for the full `process()` pipeline and the
 * public API surface declared in src/index.js.
 *
 * These tests mirror what real consumers will do with the library:
 *   • import the package
 *   • run a Khmer sentence through `process()`
 *   • assert that the resulting tags make linguistic sense
 */

import { jest } from '@jest/globals';
import khmer, {
  normalize,
  segment,
  tag,
  process,
  getSeedDictionary,
  getSeedPosDictionary,
  SEED_DICTIONARY,
  SEED_POS_DICTIONARY
} from '../src/index.js';

describe('integration: process()', () => {
  test('cleans, segments, and tags "I love Khmer language"', () => {
    const dirty = '\u200B ខ្ញុំ   ស្រឡាញ់ ភាសា ខ្មែរ \u200C';
    const tagged = process(dirty);

    expect(tagged.map((t) => t.word)).toEqual([
      'ខ្ញុំ',
      'ស្រឡាញ់',
      'ភាសា',
      'ខ្មែរ'
    ]);
    expect(tagged[0].tag).toBe('Pronoun');
    expect(tagged[1].tag).toBe('Verb');
    expect(tagged[2].tag).toBe('Noun');
    expect(tagged[3].tag).toBe('Noun');
  });

  test('cleans, segments, and tags "Khmer language is great"', () => {
    const tagged = process('  ភាសាខ្មែរអស្ចារ្យ ');
    expect(tagged.map((t) => t.word)).toEqual([
      'ភាសា',
      'ខ្មែរ',
      'អស្ចារ្យ'
    ]);
    expect(tagged[0].tag).toBe('Noun');
    expect(tagged[1].tag).toBe('Noun');
    expect(tagged[2].tag).toBe('Adjective');
  });

  test('handles "The students study at school" end-to-end', () => {
    // "The students study at school" — the segmenter splits this into the
    // two dictionary words កូន (child) and សិស្ស (student).
    const tagged = process('កូនសិស្សរៀននៅសាលា');
    expect(tagged.map((t) => t.word)).toEqual([
      'កូន',
      'សិស្ស',
      'រៀន',
      'នៅ',
      'សាលា'
    ]);
    expect(tagged.map((t) => t.tag)).toEqual([
      'Noun',
      'Noun',
      'Verb',
      'Preposition',
      'Noun'
    ]);
  });
});

describe('public API surface', () => {
  test('default export exposes all helpers', () => {
    expect(typeof khmer.normalize).toBe('function');
    expect(typeof khmer.segment).toBe('function');
    expect(typeof khmer.tag).toBe('function');
    expect(typeof khmer.process).toBe('function');
    expect(Array.isArray(khmer.SEED_DICTIONARY)).toBe(true);
    expect(Array.isArray(khmer.SEED_POS_DICTIONARY)).toBe(true);
  });

  test('named imports work for every helper', () => {
    expect(typeof normalize).toBe('function');
    expect(typeof segment).toBe('function');
    expect(typeof tag).toBe('function');
    expect(typeof process).toBe('function');
    expect(typeof getSeedDictionary).toBe('function');
    expect(typeof getSeedPosDictionary).toBe('function');
  });
});

describe('pipeline options are forwarded correctly', () => {
  test('honours per-stage options', () => {
    const tagged = process('ខ្ញុំស្រឡាញ់Hello', {
      normalizer: { extractLatin: 'remove' }
    });
    expect(tagged.map((t) => t.word)).toEqual(['ខ្ញុំ', 'ស្រឡាញ់']);
  });

  test('emits offsets when the segmenter is configured for them', () => {
    // When offsets are requested, segment() returns objects — the
    // pipeline wraps them and the tagger converts back to plain words.
    const tagged = process('ខ្ញុំស្រឡាញ់', {
      segmenter: { output: 'offsets' }
    });
    // We expect the words to be tagged correctly even though the
    // segmenter returned objects.
    expect(tagged[0].word).toBe('ខ្ញុំ');
    expect(tagged[1].word).toBe('ស្រឡាញ់');
  });
});
