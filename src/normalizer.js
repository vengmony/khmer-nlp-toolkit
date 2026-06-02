/**
 * @file normalizer.js
 * @description Robust text cleaner for Khmer script.
 *
 *   • Strips hidden / zero-width characters that frequently contaminate
 *     copy-pasted text from social media, PDFs, and form fields.
 *   • Re-orders the components of each Khmer orthographic cluster into
 *     Unicode's canonical layout (base → coeng → vowel → diacritic → sign)
 *     so that visually-equivalent strings compare equal.
 *   • Optionally extracts or removes Latin characters and ASCII / Khmer
 *     digits.
 *   • Normalises whitespace runs.
 *
 * The normalizer is intentionally pure and stateless — every transform is
 * driven by the `options` argument so callers can compose behaviour.
 */

import {
  HIDDEN_CHARS,
  KHMER_CLASS,
  isCoeng,
  isConsonant,
  isDiacritic,
  isIndependentVowel,
  isKhmer,
  isSign,
  isVowelSign
} from './constants.js';

/**
 * @typedef {Object} NormalizerOptions
 * @property {boolean} [stripZeroWidth=true]   Remove ZWSP, ZWNJ, ZWJ, BOM, LRM, RLM.
 * @property {boolean} [stripBidi=true]        Whether to strip LRM/RLM. Ignored
 *                                             unless `stripZeroWidth` is on.
 * @property {boolean} [reorderClusters=true]  Re-order the components of each
 *                                             Khmer cluster into canonical
 *                                             sequence.
 * @property {'keep'|'remove'|'extract'} [extractLatin='keep']
 *                                             What to do with a/b/c… A/B/C…
 * @property {'keep'|'remove'|'extract'} [extractDigits='keep']
 *                                             What to do with 0-9 and Khmer digits.
 * @property {boolean} [normalizeWhitespace=true]
 *                                             Collapse consecutive whitespace
 *                                             runs into a single ASCII space
 *                                             and trim the ends.
 * @property {boolean} [nfc=true]              Apply Unicode NFC normalisation
 *                                             (uses the platform `String.normalize`
 *                                             when available).
 */

const DEFAULTS = Object.freeze({
  stripZeroWidth: true,
  stripBidi: false,
  reorderClusters: true,
  extractLatin: 'keep',
  extractDigits: 'keep',
  normalizeWhitespace: true,
  nfc: true
});

/**
 * Apply the normalizer to a single Khmer text string.
 *
 * @param {string} input
 * @param {NormalizerOptions} [options]
 * @returns {string}
 */
export function normalize(input, options = {}) {
  if (input == null) return '';
  if (typeof input !== 'string') {
    throw new TypeError('normalize() expects a string input');
  }

  const opts = { ...DEFAULTS, ...options };
  let text = input;

  // 1. NFC — only if the runtime supports it (modern Node, browsers).
  if (opts.nfc && typeof text.normalize === 'function') {
    try {
      text = text.normalize('NFC');
    } catch {
      // Some old runtimes throw on lone surrogates; degrade gracefully.
    }
  }

  // 2. Hidden character removal.
  if (opts.stripZeroWidth) {
    text = stripHidden(text, opts.stripBidi);
  }

  // 3. Optional Latin / digit extraction.
  if (opts.extractLatin === 'remove') text = removeLatin(text);
  if (opts.extractDigits === 'remove') text = removeDigits(text);

  // 4. Re-order each Khmer cluster into canonical component order.
  if (opts.reorderClusters) {
    text = reorderKhmer(text);
  }

  // 5. Whitespace tidy-up.
  if (opts.normalizeWhitespace) {
    text = text.replace(/\s+/g, ' ').trim();
  }

  return text;
}

/**
 * Strip hidden characters. Exposed as a public helper so callers can use it
 * standalone (for example, a custom pre-processing pipeline).
 *
 * @param {string} text
 * @param {boolean} [includeBidi=false]  Also strip LRM/RLM.
 * @returns {string}
 */
export function stripHidden(text, includeBidi = false) {
  if (!text) return text;
  let out = text;
  out = out.replace(/[\u200B\u200C\u200D\uFEFF]/g, '');
  if (includeBidi) {
    out = out.replace(/[\u200E\u200F]/g, '');
  }
  return out;
}

/**
 * Remove every Latin (ASCII a-z, A-Z) character from the input.
 *
 * @param {string} text
 * @returns {string}
 */
export function removeLatin(text) {
  return text.replace(/[A-Za-z]/g, '');
}

/**
 * Remove every ASCII digit AND every Khmer digit.
 *
 * @param {string} text
 * @returns {string}
 */
export function removeDigits(text) {
  return text.replace(/[0-9\u17E0-\u17E9]/g, '');
}

/**
 * Walk the string and re-order the components of every Khmer cluster
 * into canonical sequence. The algorithm is O(n): it scans the input
 * once, accumulating cluster components, then flushes each cluster
 * sorted by `KHMER_CLASS`.
 *
 * A "cluster boundary" is detected whenever we see a base-class
 * character (consonant or independent vowel) that is not paired with
 * an immediately preceding coeng marker — i.e. it cannot be a
 * subscript base. This guarantees that `ខ្មែរ` (Khmer) is split into
 * the two clusters `ខ្មែ` and `រ` instead of being mangled.
 *
 * The sort is *stable* (ECMAScript guarantees TimSort in V8) so the
 * relative order of two components in the same class — e.g. two
 * coeng+consonant pairs — is preserved.
 *
 * @param {string} text
 * @returns {string}
 */
export function reorderKhmer(text) {
  if (!text) return text;

  /** @type {string[]} */
  const buffer = [];
  /**
   * The current cluster being assembled. Starts as `null` (no cluster
   * in progress). Becomes an array on the first base, with the option
   * of pre-existing "leading" components (vowels / diacritics that
   * arrived before the base).
   *
   * @type {string[] | null}
   */
  let cluster = null;
  /** @type {string[]} */
  let leading = [];

  const flush = () => {
    if (cluster === null) {
      leading = [];
      return;
    }
    const all = [...leading, ...cluster];
    buffer.push(sortCluster(all).join(''));
    cluster = null;
    leading = [];
  };

  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    const isBase = isConsonant(ch) || isIndependentVowel(ch);

    if (cluster === null) {
      // No cluster in progress.
      if (isBase) {
        // A base ALWAYS starts a new cluster, even if `leading` is
        // non-empty. The leading components are folded into the new
        // cluster and will be sorted to their canonical positions.
        cluster = [...leading, ch];
        leading = [];
        i += 1;
        continue;
      }
      if (isVowelSign(ch) || isDiacritic(ch) || isSign(ch)) {
        leading.push(ch);
        i += 1;
        continue;
      }
      // Plain non-cluster character — emit leading (if any) first,
      // then this character as-is.
      if (leading.length > 0) {
        // No base ever arrived, so the leading components stand alone.
        buffer.push(leading.join(''));
        leading = [];
      }
      buffer.push(ch);
      i += 1;
      continue;
    }

    // A cluster is in progress.
    if (isBase) {
      // A new base. If the last char in the cluster is a coeng, this
      // base is a subscript base of the CURRENT cluster.
      const last = cluster[cluster.length - 1];
      if (isCoeng(last)) {
        cluster.push(ch);
        i += 1;
        continue;
      }
      // Otherwise, the current cluster is closed.
      flush();
      continue;
    }

    if (isCoeng(ch) || isVowelSign(ch) || isDiacritic(ch) || isSign(ch)) {
      cluster.push(ch);
      i += 1;
      continue;
    }

    // Non-cluster character — flush and re-evaluate without consuming.
    flush();
  }

  flush();
  return buffer.join('');
}

/**
 * Stable sort a list of cluster components by their canonical class.
 * The "consonant-after-coeng" rule (class `coengBase`) is handled by
 * pre-classifying each component in source order, then sorting.
 *
 * @param {string[]} components
 * @returns {string[]}
 */
function sortCluster(components) {
  const classes = components.map((ch, idx) => {
    const prev = idx > 0 ? components[idx - 1] : '';
    return { ch, idx, cls: classifyForReorder(ch, prev) };
  });
  classes.sort((a, b) => {
    if (a.cls !== b.cls) return a.cls - b.cls;
    return a.idx - b.idx; // preserve original order within a class
  });
  return classes.map((entry) => entry.ch);
}

/**
 * Classify a single cluster component for sorting.
 * Note: a consonant that follows a coeng marker is classified as
 * `coengBase` so it sticks next to the coeng in the canonical layout.
 *
 * @param {string} ch
 * @param {string} [prev]
 * @returns {number}
 */
function classifyForReorder(ch, prev = '') {
  if (isCoeng(ch)) return KHMER_CLASS.coeng;
  if (isConsonant(ch) && isCoeng(prev)) return KHMER_CLASS.coengBase;
  if (isConsonant(ch) || isIndependentVowel(ch)) return KHMER_CLASS.base;
  if (isVowelSign(ch)) return KHMER_CLASS.vowel;
  if (isDiacritic(ch)) return KHMER_CLASS.diacritic;
  if (isSign(ch)) return KHMER_CLASS.sign;
  return 99; // fall-through; should not happen in normal use
}

/**
 * Predicate: is `ch` a valid starting character for a Khmer cluster?
 *
 * @param {string} ch
 * @returns {boolean}
 */
function isClusterStart(ch) {
  return isConsonant(ch) || isIndependentVowel(ch) || isKhmer(ch) && isSign(ch);
}

/**
 * Pull every Latin character out of the input and return them in a
 * separate string. Useful when a downstream pipeline needs to handle
 * Latin mentions or hashtags differently from the surrounding Khmer.
 *
 * @param {string} text
 * @returns {{ khmer: string, latin: string }}
 */
export function extractLatin(text) {
  const khmer = [];
  const latin = [];
  for (const ch of text) {
    if (/[A-Za-z]/.test(ch)) latin.push(ch);
    else khmer.push(ch);
  }
  return { khmer: khmer.join(''), latin: latin.join('') };
}

/**
 * Pull every digit (ASCII and Khmer) out of the input.
 *
 * @param {string} text
 * @returns {{ khmer: string, digits: string }}
 */
export function extractDigits(text) {
  const khmer = [];
  const digits = [];
  for (const ch of text) {
    if (/[0-9\u17E0-\u17E9]/.test(ch)) digits.push(ch);
    else khmer.push(ch);
  }
  return { khmer: khmer.join(''), digits: digits.join('') };
}

export default normalize;
