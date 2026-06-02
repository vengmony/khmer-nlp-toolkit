/**
 * @file constants.js
 * @description Khmer Unicode ranges, character class helpers, and canonical
 * ordering tables. These primitives are used by every other module in the
 * toolkit (normalizer, segmenter, POS tagger) — keeping them in one place
 * guarantees a single source of truth for "what is a Khmer codepoint?".
 *
 * Unicode references:
 *   - Khmer block:        U+1780 – U+17FF
 *   - Khmer Symbols:      U+19E0 – U+19FF
 *   - See: https://www.unicode.org/charts/PDF/U1780.pdf
 */

/**
 * Numeric range constants for the Khmer block. Pulled out as plain integers
 * for fast `cp >= START && cp <= END` checks (significantly faster than
 * constructing RegExp character classes at every call site).
 */
export const KHMER = Object.freeze({
  CONSONANT_START: 0x1780,
  CONSONANT_END: 0x17a2,

  INDEPENDENT_VOWEL_START: 0x17a3,
  INDEPENDENT_VOWEL_END: 0x17b3,

  // U+17B4 (INHERENT AQ) and U+17B5 (INHERENT AA) are obsolete; we skip them
  // on purpose. The active dependent vowel signs are U+17B6 – U+17C5.
  VOWEL_SIGN_START: 0x17b6,
  VOWEL_SIGN_END: 0x17c5,

  // Diacritics / register shifters / Khmer-specific combining marks.
  DIACRITIC_START: 0x17c6,
  DIACRITIC_END: 0x17d1,

  // Coeng (subscript) marker — pairs with a following consonant.
  COENG: 0x17d2,

  SIGN_KHOMUT: 0x17d3,
  SIGN_REAHMUK_TOAL: 0x17d4,
  SIGN_KHOMUT_TRAI: 0x17d5,

  DIGIT_START: 0x17e0,
  DIGIT_END: 0x17e9,

  // Currency symbol (riel) — included so we don't accidentally strip it.
  CURRENCY_RIEL: 0x17db,

  // Full Khmer block, used by coarse-grained tests.
  BLOCK_START: 0x1780,
  BLOCK_END: 0x17ff
});

/**
 * Zero-width and bidi-control characters that frequently contaminate
 * copy-pasted Khmer text from social media, web forms, and PDF exports.
 * Exposed as an object so callers can opt into stripping by category.
 */
export const HIDDEN_CHARS = Object.freeze({
  ZWSP: '\u200B',        // Zero Width Space
  ZWNJ: '\u200C',        // Zero Width Non-Joiner
  ZWJ: '\u200D',         // Zero Width Joiner
  BOM: '\uFEFF',         // Byte Order Mark / Zero Width No-Break Space
  LRM: '\u200E',         // Left-to-Right Mark
  RLM: '\u200F'          // Right-to-Left Mark
});

/**
 * Canonical internal ordering for the components of a single Khmer cluster.
 * Lower numbers come first when we re-order a malformed sequence.
 *   base  (consonant or independent vowel)
 *   coeng (U+17D2 — subscript marker; the consonant that follows it is
 *          emitted next via the coengBase class)
 *   coengBase
 *   vowel
 *   diacritic
 *   sign
 */
export const KHMER_CLASS = Object.freeze({
  base: 0,
  coeng: 1,
  coengBase: 2,
  vowel: 3,
  diacritic: 4,
  sign: 5
});

/* --------------------------------------------------------------------------
 * Character class predicates. All are O(1) integer comparisons and are
 * inlined by V8 for the hot path inside the segmenter / normalizer loops.
 * -------------------------------------------------------------------------- */

/**
 * @param {string} ch  A single-codepoint string.
 * @returns {number}   The codepoint, or -1 if `ch` is empty / a surrogate pair
 *                     fragment.
 */
export function codePointOf(ch) {
  if (typeof ch !== 'string' || ch.length === 0) return -1;
  return ch.codePointAt(0);
}

/** @param {string} ch */
export function isConsonant(ch) {
  const cp = codePointOf(ch);
  return cp >= KHMER.CONSONANT_START && cp <= KHMER.CONSONANT_END;
}

/** @param {string} ch */
export function isIndependentVowel(ch) {
  const cp = codePointOf(ch);
  return cp >= KHMER.INDEPENDENT_VOWEL_START && cp <= KHMER.INDEPENDENT_VOWEL_END;
}

/** @param {string} ch */
export function isVowelSign(ch) {
  const cp = codePointOf(ch);
  return cp >= KHMER.VOWEL_SIGN_START && cp <= KHMER.VOWEL_SIGN_END;
}

/** @param {string} ch */
export function isDiacritic(ch) {
  const cp = codePointOf(ch);
  return cp >= KHMER.DIACRITIC_START && cp <= KHMER.DIACRITIC_END;
}

/** @param {string} ch */
export function isCoeng(ch) {
  return codePointOf(ch) === KHMER.COENG;
}

/** @param {string} ch */
export function isSign(ch) {
  const cp = codePointOf(ch);
  return (
    cp === KHMER.SIGN_KHOMUT ||
    cp === KHMER.SIGN_REAHMUK_TOAL ||
    cp === KHMER.SIGN_KHOMUT_TRAI
  );
}

/** @param {string} ch */
export function isKhmerDigit(ch) {
  const cp = codePointOf(ch);
  return cp >= KHMER.DIGIT_START && cp <= KHMER.DIGIT_END;
}

/** @param {string} ch */
export function isKhmer(ch) {
  const cp = codePointOf(ch);
  return cp >= KHMER.BLOCK_START && cp <= KHMER.BLOCK_END;
}

/** @param {string} ch */
export function isLatin(ch) {
  const cp = codePointOf(ch);
  return (cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a);
}

/** @param {string} ch */
export function isAsciiDigit(ch) {
  const cp = codePointOf(ch);
  return cp >= 0x30 && cp <= 0x39;
}

/**
 * Classify a codepoint into one of the canonical cluster-component classes
 * (used by the normalizer's reorder step). Returns `null` for codepoints
 * that are not part of a Khmer cluster (whitespace, Latin, digits, etc.).
 *
 * @param {string} ch
 * @returns {keyof typeof KHMER_CLASS | null}
 */
export function classifyClusterComponent(ch) {
  if (isConsonant(ch) || isIndependentVowel(ch)) return 'base';
  if (isCoeng(ch)) return 'coeng';
  if (isVowelSign(ch)) return 'vowel';
  if (isDiacritic(ch)) return 'diacritic';
  if (isSign(ch)) return 'sign';
  return null;
}

/**
 * A Khmer orthographic cluster is the smallest unit of text the segmenter
 * is allowed to emit. The matching grammar is:
 *
 *   cluster := base ( coeng base )* vowel* diacritic* sign*
 *           |  sign+
 *
 * The regex below is intentionally hand-rolled (not built with
 * `new RegExp` per call) so V8 caches it once at module load.
 */
export const KHMER_CLUSTER_REGEX =
  /[\u17A3-\u17B3](?:\u17D2[\u1780-\u17A2])*[\u17B6-\u17C5]*[\u17C6-\u17D1]*[\u17D3-\u17D5]*|[\u1780-\u17A2](?:\u17D2[\u1780-\u17A2])*[\u17B6-\u17C5]*[\u17C6-\u17D1]*[\u17D3-\u17D5]*|[\u17D3-\u17D5]+/gu;

/**
 * Split a string into Khmer orthographic clusters, preserving the
 * exact text of each cluster (including coengs, vowels, and diacritics).
 * Non-matching substrings (whitespace, Latin, punctuation, etc.) are
 * returned as their own single-element runs.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function splitIntoClusters(text) {
  if (text == null) return [];
  const out = [];
  let cursor = 0;
  // Reset the lastIndex defensively in case the regex was used elsewhere.
  KHMER_CLUSTER_REGEX.lastIndex = 0;
  let match;
  while ((match = KHMER_CLUSTER_REGEX.exec(text)) !== null) {
    if (match.index > cursor) {
      // Emit the gap between the previous cluster and this one as raw
      // codepoints so we never silently drop non-Khmer content.
      out.push(text.slice(cursor, match.index));
    }
    out.push(match[0]);
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    out.push(text.slice(cursor));
  }
  return out;
}
