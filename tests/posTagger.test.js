/**
 * Tests for src/posTagger.js
 *
 * Covers:
 *   • dictionary-based tagging for known words
 *   • rule-based fallback for digits, Latin, mixed-script tokens
 *   • `unknownTag` customisation
 *   • custom dictionary override
 *   • defensive behaviour
 */

import { jest } from '@jest/globals';
import {
  tag,
  SEED_POS_DICTIONARY,
  getSeedPosDictionary
} from '../src/posTagger.js';

describe('tag() — known words', () => {
  test('tags pronouns correctly', () => {
    const tagged = tag(['ខ្ញុំ', 'អ្នក', 'គាត់']);
    expect(tagged).toEqual([
      { word: 'ខ្ញុំ', tag: 'Pronoun' },
      { word: 'អ្នក', tag: 'Pronoun' },
      { word: 'គាត់', tag: 'Pronoun' }
    ]);
  });

  test('tags verbs and nouns correctly', () => {
    const tagged = tag(['ញ៉ាំ', 'បាយ', 'ផឹក', 'ទឹក']);
    expect(tagged).toEqual([
      { word: 'ញ៉ាំ', tag: 'Verb' },
      { word: 'បាយ', tag: 'Noun' },
      { word: 'ផឹក', tag: 'Verb' },
      { word: 'ទឹក', tag: 'Noun' }
    ]);
  });

  test('tags adjectives and adverbs correctly', () => {
    const tagged = tag(['ល្អ', 'ធំ', 'មិន', 'លឿន']);
    expect(tagged[0].tag).toBe('Adjective');
    expect(tagged[1].tag).toBe('Adjective');
    expect(tagged[2].tag).toBe('Adverb');
    expect(tagged[3].tag).toBe('Adverb');
  });

  test('tags conjunctions and particles correctly', () => {
    const tagged = tag(['និង', 'តែ', 'ទេ', 'ដែរ']);
    expect(tagged.map((t) => t.tag)).toEqual([
      'Conjunction',
      'Conjunction',
      'Particle',
      'Particle'
    ]);
  });
});

describe('tag() — rule-based fallback', () => {
  test('tags Khmer digits as Number', () => {
    const tagged = tag(['១២៣']);
    expect(tagged[0].tag).toBe('Number');
  });

  test('tags ASCII digits as Number', () => {
    const tagged = tag(['2024']);
    expect(tagged[0].tag).toBe('Number');
  });

  test('tags pure Latin tokens as Latin', () => {
    const tagged = tag(['Hello']);
    expect(tagged[0].tag).toBe('Latin');
  });

  test('tags mixed Latin/Khmer tokens as Foreign', () => {
    const tagged = tag(['Helloខ្មែរ']);
    expect(tagged[0].tag).toBe('Foreign');
  });

  test('tags punctuation tokens as Punctuation', () => {
    const tagged = tag(['។', ',', '!']);
    expect(tagged.every((t) => t.tag === 'Punctuation')).toBe(true);
  });
});

describe('tag() — unknown handling', () => {
  test('default unknown tag is "X"', () => {
    const tagged = tag(['ពាក្យអសកម្ម']);
    expect(tagged[0].tag).toBe('X');
  });

  test('honours a custom unknownTag', () => {
    const tagged = tag(['ពាក្យអសកម្ម'], { unknownTag: 'UNK' });
    expect(tagged[0].tag).toBe('UNK');
  });
});

describe('tag() — custom dictionary', () => {
  test('overrides the seed dictionary when supplied', () => {
    const tagged = tag(['ខ្ញុំ'], {
      dictionary: [['ខ្ញុំ', 'Noun']]
    });
    expect(tagged[0].tag).toBe('Noun');
  });
});

describe('tag() — defensive behaviour', () => {
  test('throws on non-array input', () => {
    expect(() => tag('not an array')).toThrow(TypeError);
    expect(() => tag(null)).toThrow(TypeError);
  });

  test('handles empty arrays', () => {
    expect(tag([])).toEqual([]);
  });
});

describe('seed dictionary helpers', () => {
  test('getSeedPosDictionary returns a non-empty array of [word, tag] tuples', () => {
    const dict = getSeedPosDictionary();
    expect(Array.isArray(dict)).toBe(true);
    expect(dict.length).toBeGreaterThan(50);
    for (const entry of dict) {
      expect(Array.isArray(entry)).toBe(true);
      expect(entry).toHaveLength(2);
      expect(typeof entry[0]).toBe('string');
      expect(typeof entry[1]).toBe('string');
    }
  });

  test('SEED_POS_DICTIONARY is frozen', () => {
    expect(Object.isFrozen(SEED_POS_DICTIONARY)).toBe(true);
  });
});
