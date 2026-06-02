/**
 * @file index.js
 * @description Public entry-point for the `khmer-nlp-toolkit` package.
 *
 *   import {
 *     normalize,   // text cleaning / re-ordering
 *     segment,     // maximum-matching word segmentation
 *     tag,         // rule + dictionary POS tagging
 *     process,     // end-to-end pipeline: normalize → segment → tag
 *   } from 'khmer-nlp-toolkit';
 *
 * The library is intentionally small: three primitives, each of which
 * is also exported standalone for fine-grained control. The combined
 * `process()` helper is the recommended path for new users.
 */

import { normalize } from './normalizer.js';
import { segment, getSeedDictionary, SEED_DICTIONARY } from './segmenter.js';
import {
  tag,
  getSeedPosDictionary,
  SEED_POS_DICTIONARY
} from './posTagger.js';

/**
 * Convenience pipeline: normalize → segment → tag. Equivalent to:
 *
 *   const tokens = segment(normalize(text, normalizerOptions), segmenterOptions);
 *   const tagged = tag(tokens, taggerOptions);
 *
 * When `options.segmenter.output === 'offsets'`, the pipeline flattens
 * the `{ token, start, end }` objects back to plain strings before
 * passing them to the tagger, so the output of `process()` is always
 * a uniform array of `{ word, tag }` objects.
 *
 * @param {string} text
 * @param {object} [options]
 * @param {import('./normalizer.js').NormalizerOptions} [options.normalizer]
 * @param {import('./segmenter.js').SegmenterOptions}  [options.segmenter]
 * @param {import('./posTagger.js').PosTaggerOptions}   [options.tagger]
 * @returns {import('./posTagger.js').TaggedToken[]}
 */
function process(text, options = {}) {
  const clean = normalize(text, options.normalizer);
  const tokens = segment(clean, options.segmenter);

  // The segmenter may return either string[] or { token, start, end }[].
  // Normalise to a flat string[] for the tagger.
  const flat = tokens.map((t) => (typeof t === 'string' ? t : t.token));
  return tag(flat, options.tagger);
}

/* --------------------------------------------------------------------------
 * Re-exports — everything callers need is available either as a named
 * import or via the default `khmer` object.
 * -------------------------------------------------------------------------- */

export {
  normalize,
  segment,
  tag,
  process,
  // Bundled data, in case the caller wants to inspect / extend it.
  getSeedDictionary,
  getSeedPosDictionary,
  SEED_DICTIONARY,
  SEED_POS_DICTIONARY
};

// Default export — a namespace object so `import khmer from 'khmer-nlp-toolkit'`
// works for users who prefer it.
export default {
  normalize,
  segment,
  tag,
  process,
  getSeedDictionary,
  getSeedPosDictionary,
  SEED_DICTIONARY,
  SEED_POS_DICTIONARY
};
