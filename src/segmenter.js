/**
 * @file segmenter.js
 * @description Maximum-matching word segmentation for Khmer script.
 *
 * Because Khmer is written without inter-word spaces, downstream NLP
 * tasks (POS tagging, search indexing, MT, etc.) need an explicit
 * word boundary. This module implements a *forward* maximum-matching
 * algorithm over a seed dictionary that ships inline with the package —
 * no external lexicon, no network round-trip, no extra dependencies.
 *
 * Algorithm:
 *   1. Split the input into orthographic clusters (see constants.js).
 *   2. At each cursor position, try the longest N-cluster substring
 *      that exists in the dictionary. If found, emit it as a token
 *      and advance by N clusters.
 *   3. Otherwise, emit the current cluster as its own single-cluster
 *      token (the "graceful fallback" — we never drop content).
 *
 * The dictionary is intentionally compact (≈ 200 high-frequency words)
 * and is overridable by callers who want to plug in a larger gazetteer.
 */

import { splitIntoClusters } from './constants.js';

/**
 * @typedef {Object} SegmenterOptions
 * @property {string[]} [dictionary]   Custom dictionary (overrides the
 *                                     built-in seed). Order is irrelevant
 *                                     — a `Set` is built internally.
 * @property {number}   [maxLookahead=4]  Maximum number of clusters to
 *                                     match at each step. Higher values
 *                                     are slower for long inputs.
 * @property {'strings'|'offsets'} [output='strings']
 *                                     When `'strings'`, return an array of
 *                                     token strings. When `'offsets'`,
 *                                     return `[{ token, start, end }]`
 *                                     where `start` / `end` are codepoint
 *                                     indices into the *original* string.
 */

/**
 * Built-in high-frequency Khmer seed dictionary.
 *
 * The list is deliberately small — it is meant to be a *correct* baseline
 * that demonstrates the algorithm and covers the most common tokens you
 * would see in any news article or chat message. Production users should
 * override `dictionary` with a larger gazetteer (e.g. a 50k-word list
 * loaded from disk at startup).
 *
 * Words are categorised by section for maintainability; the runtime
 * treats them uniformly.
 *
 * @type {ReadonlyArray<string>}
 */
export const SEED_DICTIONARY = Object.freeze([
  // ── Pronouns & demonstratives ──────────────────────────────────────────
  'ខ្ញុំ', 'អ្នក', 'គាត់', 'នាង', 'យើង', 'ពួកគេ', 'ពួកយើង', 'ពួកអ្នក',
  'វា', 'ឯង', 'ខ្លួនឯង', 'គេ', 'នេះ', 'នោះ', 'ទីនេះ', 'ទីនោះ',
  'អ្វី', 'ណា', 'ពេល', 'ថ្ងៃ', 'យប់', 'ខែ', 'ឆ្នាំ', 'ម៉ោង', 'នាទី',

  // ── Conjunctions, particles, adverbs ───────────────────────────────────
  'និង', 'ឬ', 'តែ', 'ដែរ', 'ទេ', 'មិន', 'ក៏', 'គឺ', 'ជា', 'ដែល',
  'ដើម្បី', 'ពេលដែល', 'បើ', 'ទើប', 'ហើយ', 'នៅតែ', 'យ៉ាងណា',
  'ក្នុងន័យ', 'ទៀត', 'ដូច្នេះ', 'ពីព្រោះ', 'ប៉ុន្តែ',

  // ── Prepositions & locatives ───────────────────────────────────────────
  'ក្នុង', 'លើ', 'ក្រោម', 'ខាង', 'ពី', 'ទៅ', 'មក', 'ជាមួយ', 'ដោយ',
  'ចំពោះ', 'ក្រៅពី', 'តាម', 'រវាង', 'ខាងក្នុង', 'ខាងក្រៅ',

  // ── Nouns: people & family ─────────────────────────────────────────────
  'មនុស្ស', 'កូន', 'ឪពុក', 'ម៉ាក់', 'បង', 'ប្អូន', 'បងប្អូន', 'ចាស់ទុំ',
  'នារី', 'បុរស', 'ភ្ញៀវ', 'មិត្តភក្តិ', 'គ្រូ', 'សិស្ស', 'និស្សិត', 'មន្ត្រី',
  'កសិករ', 'អ្នកសរសេរ', 'អ្នកនិពន្ធ',

  // ── Nouns: places ──────────────────────────────────────────────────────
  'ផ្ទះ', 'សាលា', 'សាលារៀន', 'សកលវិទ្យាល័យ', 'មន្ទីរពេទ្យ', 'ផ្សារ',
  'ប្រទេស', 'រាជធានី', 'ខេត្ត', 'ស្រុក', 'ឃុំ', 'ភូមិ', 'ភពផែនដី',
  'ទីក្រុង', 'ភ្នំ', 'ទន្លេ', 'សមុទ្រ',

  // ── Nouns: things & abstract ───────────────────────────────────────────
  'ភាសា', 'ខ្មែរ', 'សៀវភៅ', 'ការងារ', 'សិទ្ធិ', 'សេរីភាព', 'សុខភាព',
  'សុភមង្គល', 'វប្បធម៌', 'ប្រាជ្ញសិស្ស', 'សន្តិភាព', 'ធម្មជាតិ',
  'កីឡា', 'តន្ត្រី', 'ភាពយន្ត', 'គេហទំព័រ',

  // ── Nouns: body parts ──────────────────────────────────────────────────
  'ដៃ', 'ជើង', 'ភ្នែក', 'ត្រចៀក', 'ច្រមុះ', 'មាត់', 'ក្បាល', 'បេះដូង',

  // ── Nouns: food & daily life ───────────────────────────────────────────
  'ទឹក', 'បាយ', 'សាច់', 'បន្លែ', 'ផ្លែឈើ', 'តែ', 'កាហ្វេ',

  // ── Verbs ──────────────────────────────────────────────────────────────
  'ញ៉ាំ', 'ផឹក', 'ដើរ', 'រត់', 'និយាយ', 'ស្ដាប់', 'មើល', 'អាន', 'សរសេរ',
  'រៀន', 'ធ្វើ', 'ចាប់ផ្ដើម', 'បញ្ចប់', 'ទៅ', 'មក', 'ស្រឡាញ់', 'ខឹង', 'សើច',
  'យំ', 'គេង', 'ភ្ញាក់', 'កើត', 'ស្លាប់', 'រស់នៅ', 'ចង់', 'គិត', 'ដឹង', 'យល់',
  'ឃើញ', 'ឮ', 'ពាក្យ', 'ដេក', 'អង្គុយ', 'ឈរ', 'ផ្លាស់បីង', 'ជួយ', 'សាងសង់',
  'បង្កើត', 'បំផ្លាញ', 'ការពារ', 'ចងកំណាព្យ', 'និង', 'តែងនិពន្ធ',

  // ── Adjectives ─────────────────────────────────────────────────────────
  'ល្អ', 'អាក្រក់', 'ធំ', 'តូច', 'ថ្មី', 'ចាស់', 'ខ្ពស់', 'ទាប', 'វែង', 'ខ្លី',
  'ក្រាស់', 'ស្តើង', 'ក្ដៅ', 'ត្រជាក់', 'សើម', 'ស្ងួត', 'ស', 'ខ្មៅ', 'ក្រហម',
  'លឿង', 'បៃតង', 'ខៀវ', 'ស្អាត', 'ស្រស់', 'អស្ចារ្យ', 'រីករាយ', 'ក្រៀមក្រំ',
  'ឈឺ', 'សុខ', 'លឿន', 'យឺត', 'ពូកែ', 'ខ្សោយ', 'សម្បូរ', 'កម្រ', 'ច្រើន', 'តិច',

  // ── Numerals & quantifiers (word form) ─────────────────────────────────
  'មួយ', 'ពីរ', 'បី', 'បួន', 'ប្រាំ', 'ប្រាំមួយ', 'ប្រាំពីរ', 'ប្រាំបី',
  'ប្រាំបួន', 'ដប់', 'រយ', 'ពាន់', 'ម៉ឺន', 'សែន', 'លាន',
  'ទាំងអស់', 'ខ្លះ', 'គ្រប់', 'មួយចំនួន'
]);

/**
 * Segment a Khmer string into word tokens.
 *
 * Whitespace inside `text` is treated as a *boundary*, not as part of a
 * token — the segmenter splits on `\s+` and runs the maximum-matching
 * algorithm on each non-empty chunk independently. This is the
 * pragmatic behaviour for modern Khmer which sometimes does include
 * spaces, and also makes the tool robust to ASCII/Latin noise in
 * mixed-script input.
 *
 * @param {string} text
 * @param {SegmenterOptions} [options]
 * @returns {string[] | Array<{ token: string, start: number, end: number }>}
 */
export function segment(text, options = {}) {
  if (text == null) return [];
  if (typeof text !== 'string') {
    throw new TypeError('segment() expects a string input');
  }

  const opts = parseOptions(options);
  if (text.length === 0) return [];

  /** @type {Array<string|{token:string,start:number,end:number}>} */
  const tokens = [];

  for (const chunk of text.split(/\s+/)) {
    if (chunk.length === 0) continue;
    pushChunk(chunk, opts, tokens);
  }

  return /** @type {any} */ (tokens);
}

/**
 * Run the maximum-matching algorithm over a single whitespace-delimited
 * chunk and append the resulting tokens to `out`.
 *
 * @param {string} chunk
 * @param {{dictionary: Set<string>, maxLookahead: number, output: 'strings'|'offsets'}} opts
 * @param {Array<string|{token:string,start:number,end:number}>} out
 */
function pushChunk(chunk, opts, out) {
  const clusters = splitIntoClusters(chunk);
  if (clusters.length === 0) return;

  let i = 0;
  // Pre-compute cluster-end codepoint offsets for the `offsets` mode.
  /** @type {number[]} */
  const clusterEnds = new Array(clusters.length);
  let codepointCursor = 0;
  for (let k = 0; k < clusters.length; k++) {
    codepointCursor += [...clusters[k]].length;
    clusterEnds[k] = codepointCursor;
  }

  while (i < clusters.length) {
    let bestN = 0;
    let bestWord = '';

    for (let n = opts.maxLookahead; n >= 1; n--) {
      if (i + n > clusters.length) continue;
      const candidate = clusters.slice(i, i + n).join('');
      if (opts.dictionary.has(candidate)) {
        bestN = n;
        bestWord = candidate;
        break;
      }
    }

    if (bestN > 0) {
      if (opts.output === 'offsets') {
        const start = i === 0 ? 0 : clusterEnds[i - 1];
        const end = clusterEnds[i + bestN - 1];
        out.push({ token: bestWord, start, end });
      } else {
        out.push(bestWord);
      }
      i += bestN;
    } else {
      // Graceful fallback — emit the single cluster as its own token.
      const word = clusters[i];
      if (opts.output === 'offsets') {
        const start = i === 0 ? 0 : clusterEnds[i - 1];
        const end = clusterEnds[i];
        out.push({ token: word, start, end });
      } else {
        out.push(word);
      }
      i += 1;
    }
  }
}

/**
 * @param {SegmenterOptions} raw
 */
function parseOptions(raw) {
  const dict = raw.dictionary
    ? new Set(raw.dictionary)
    : new Set(SEED_DICTIONARY);

  // Sanity-check the look-ahead.
  let max = raw.maxLookahead == null ? 4 : raw.maxLookahead;
  if (!Number.isFinite(max) || max < 1) max = 1;
  if (max > 16) max = 16; // safety cap — Khmer words rarely exceed 4 clusters

  const output = raw.output === 'offsets' ? 'offsets' : 'strings';

  return { dictionary: dict, maxLookahead: max, output };
}

/**
 * Return the bundled seed dictionary (handy for callers that want to
 * extend it without re-importing the underlying array).
 *
 * @returns {ReadonlyArray<string>}
 */
export function getSeedDictionary() {
  return SEED_DICTIONARY;
}

export default segment;
