/**
 * @file posTagger.js
 * @description Lightweight rule + dictionary based parts-of-speech tagger
 * for Khmer.
 *
 *   • The core lookup is a `Map<word, tag>` built from a curated seed
 *     dictionary. The seed covers the most common 150+ words across
 *     all major POS categories.
 *   • For tokens not in the dictionary we fall back to a small set of
 *     shape-based rules (Khmer digits, ASCII digits, Latin script,
 *     punctuation).
 *   • Unknown tokens are tagged `'X'` (the universal "other" tag from
 *     the Universal POS tagset), so downstream consumers can train
 *     better heuristics on top of our output without confusing it
 *     with valid labels.
 *
 * This module deliberately does NOT do automatic sequence inference
 * (HMM, CRF, neural). Those are best handled by separate, larger
 * dependencies. The contract here is: clean, fast, deterministic
 * baseline tagging suitable for analytics, search ranking, and as
 * input features for a heavier model.
 */

/**
 * @typedef {('Noun' | 'Verb' | 'Adjective' | 'Pronoun' | 'Particle' |
 *           'Adverb' | 'Conjunction' | 'Preposition' | 'Numeral' |
 *           'Determiner' | 'Interjection' | 'Punctuation' | 'Foreign' |
 *           'X' | 'Number' | 'Latin')} Tag
 */

/**
 * @typedef {Object} TaggedToken
 * @property {string} word
 * @property {Tag}    tag
 */

/**
 * Curated seed dictionary. Words here are the "core" 150+ most-frequent
 * Khmer lemmas, tagged with their primary grammatical role.
 *
 * @type {ReadonlyArray<[string, Tag]>}
 */
export const SEED_POS_DICTIONARY = Object.freeze([
  // ── Pronouns ───────────────────────────────────────────────────────────
  ['ខ្ញុំ', 'Pronoun'], ['អ្នក', 'Pronoun'], ['គាត់', 'Pronoun'],
  ['នាង', 'Pronoun'], ['យើង', 'Pronoun'], ['ពួកគេ', 'Pronoun'],
  ['ពួកយើង', 'Pronoun'], ['ពួកអ្នក', 'Pronoun'], ['វា', 'Pronoun'],
  ['ឯង', 'Pronoun'], ['ខ្លួនឯង', 'Pronoun'], ['គេ', 'Pronoun'],
  ['នេះ', 'Pronoun'], ['នោះ', 'Pronoun'], ['ទីនេះ', 'Pronoun'],
  ['ទីនោះ', 'Pronoun'], ['អ្វី', 'Pronoun'], ['ណា', 'Pronoun'],

  // ── Determiners (demonstrative determiners are tagged separately) ─────
  ['នេះបើយ៉ាងណា', 'Determiner'],

  // ── Conjunctions ───────────────────────────────────────────────────────
  ['និង', 'Conjunction'], ['ឬ', 'Conjunction'], ['តែ', 'Conjunction'],
  ['ប៉ុន្តែ', 'Conjunction'], ['ព្រោះ', 'Conjunction'],
  ['ដូច្នេះ', 'Conjunction'], ['ទើប', 'Conjunction'],
  ['បើ', 'Conjunction'], ['ដើម្បី', 'Conjunction'],

  // ── Particles (sentence-final & modal) ─────────────────────────────────
  ['ទេ', 'Particle'], ['ដែរ', 'Particle'], ['ហើយ', 'Particle'],
  ['ក៏', 'Particle'], ['គឺ', 'Particle'], ['ជា', 'Particle'],
  ['ទៀត', 'Particle'], ['នៅតែ', 'Particle'], ['ទេហ្នឹង', 'Particle'],
  ['ណាស់', 'Particle'],

  // ── Adverbs ────────────────────────────────────────────────────────────
  ['មិន', 'Adverb'], ['លឿន', 'Adverb'], ['យឺត', 'Adverb'],
  ['ញឹកញាប់', 'Adverb'], ['កម្រ', 'Adverb'], ['តែងតែ', 'Adverb'],
  ['ពេលខ្លះ', 'Adverb'],

  // ── Prepositions ───────────────────────────────────────────────────────
  ['ក្នុង', 'Preposition'], ['លើ', 'Preposition'], ['ក្រោម', 'Preposition'],
  ['ខាង', 'Preposition'], ['ពី', 'Preposition'], ['ទៅ', 'Preposition'],
  ['មក', 'Preposition'], ['ជាមួយ', 'Preposition'], ['ដោយ', 'Preposition'],
  ['ចំពោះ', 'Preposition'], ['ក្រៅពី', 'Preposition'], ['តាម', 'Preposition'],
  ['រវាង', 'Preposition'], ['ខាងក្នុង', 'Preposition'],
  ['ខាងក្រៅ', 'Preposition'], ['នៅ', 'Preposition'],

  // ── Nouns: people & family ─────────────────────────────────────────────
  ['មនុស្ស', 'Noun'], ['កូន', 'Noun'], ['ឪពុក', 'Noun'],
  ['ម៉ាក់', 'Noun'], ['បង', 'Noun'], ['ប្អូន', 'Noun'],
  ['បងប្អូន', 'Noun'], ['ចាស់ទុំ', 'Noun'], ['នារី', 'Noun'],
  ['បុរស', 'Noun'], ['ភ្ញៀវ', 'Noun'], ['មិត្តភក្តិ', 'Noun'],
  ['គ្រូ', 'Noun'], ['សិស្ស', 'Noun'], ['និស្សិត', 'Noun'],
  ['មន្ត្រី', 'Noun'], ['កសិករ', 'Noun'], ['អ្នកសរសេរ', 'Noun'],
  ['អ្នកនិពន្ធ', 'Noun'],

  // ── Nouns: places ──────────────────────────────────────────────────────
  ['ផ្ទះ', 'Noun'], ['សាលា', 'Noun'], ['សាលារៀន', 'Noun'],
  ['សកលវិទ្យាល័យ', 'Noun'], ['មន្ទីរពេទ្យ', 'Noun'], ['ផ្សារ', 'Noun'],
  ['ប្រទេស', 'Noun'], ['រាជធានី', 'Noun'], ['ខេត្ត', 'Noun'],
  ['ស្រុក', 'Noun'], ['ឃុំ', 'Noun'], ['ភូមិ', 'Noun'],
  ['ភពផែនដី', 'Noun'], ['ទីក្រុង', 'Noun'], ['ភ្នំ', 'Noun'],
  ['ទន្លេ', 'Noun'], ['សមុទ្រ', 'Noun'],

  // ── Nouns: things & abstract ───────────────────────────────────────────
  ['ភាសា', 'Noun'], ['ខ្មែរ', 'Noun'], ['សៀវភៅ', 'Noun'],
  ['ការងារ', 'Noun'], ['សិទ្ធិ', 'Noun'], ['សេរីភាព', 'Noun'],
  ['សុខភាព', 'Noun'], ['សុភមង្គល', 'Noun'], ['វប្បធម៌', 'Noun'],
  ['ប្រាជ្ញសិស្ស', 'Noun'], ['សន្តិភាព', 'Noun'], ['ធម្មជាតិ', 'Noun'],
  ['កីឡា', 'Noun'], ['តន្ត្រី', 'Noun'], ['ភាពយន្ត', 'Noun'],
  ['គេហទំព័រ', 'Noun'],

  // ── Nouns: body parts ──────────────────────────────────────────────────
  ['ដៃ', 'Noun'], ['ជើង', 'Noun'], ['ភ្នែក', 'Noun'],
  ['ត្រចៀក', 'Noun'], ['ច្រមុះ', 'Noun'], ['មាត់', 'Noun'],
  ['ក្បាល', 'Noun'], ['បេះដូង', 'Noun'],

  // ── Nouns: food & daily life ───────────────────────────────────────────
  ['ទឹក', 'Noun'], ['បាយ', 'Noun'], ['សាច់', 'Noun'],
  ['បន្លែ', 'Noun'], ['ផ្លែឈើ', 'Noun'],
  ['កាហ្វេ', 'Noun'],

  // ── Time nouns ─────────────────────────────────────────────────────────
  ['ថ្ងៃ', 'Noun'], ['យប់', 'Noun'], ['ខែ', 'Noun'], ['ឆ្នាំ', 'Noun'],
  ['ម៉ោង', 'Noun'], ['នាទី', 'Noun'], ['ពេល', 'Noun'],

  // ── Verbs ──────────────────────────────────────────────────────────────
  ['ញ៉ាំ', 'Verb'], ['ផឹក', 'Verb'], ['ដើរ', 'Verb'], ['រត់', 'Verb'],
  ['និយាយ', 'Verb'], ['ស្ដាប់', 'Verb'], ['មើល', 'Verb'], ['អាន', 'Verb'],
  ['សរសេរ', 'Verb'], ['រៀន', 'Verb'], ['ធ្វើ', 'Verb'],
  ['ចាប់ផ្ដើម', 'Verb'], ['បញ្ចប់', 'Verb'], ['ស្រឡាញ់', 'Verb'],
  ['ខឹង', 'Verb'], ['សើច', 'Verb'], ['យំ', 'Verb'], ['គេង', 'Verb'],
  ['ភ្ញាក់', 'Verb'], ['កើត', 'Verb'], ['ស្លាប់', 'Verb'],
  ['រស់នៅ', 'Verb'], ['ចង់', 'Verb'], ['គិត', 'Verb'], ['ដឹង', 'Verb'],
  ['យល់', 'Verb'], ['ឃើញ', 'Verb'], ['ឮ', 'Verb'], ['ដេក', 'Verb'],
  ['អង្គុយ', 'Verb'], ['ឈរ', 'Verb'], ['ជួយ', 'Verb'],
  ['សាងសង់', 'Verb'], ['បង្កើត', 'Verb'], ['បំផ្លាញ', 'Verb'],
  ['ការពារ', 'Verb'],

  // ── Adjectives ─────────────────────────────────────────────────────────
  ['ល្អ', 'Adjective'], ['អាក្រក់', 'Adjective'], ['ធំ', 'Adjective'],
  ['តូច', 'Adjective'], ['ថ្មី', 'Adjective'], ['ចាស់', 'Adjective'],
  ['ខ្ពស់', 'Adjective'], ['ទាប', 'Adjective'], ['វែង', 'Adjective'],
  ['ខ្លី', 'Adjective'], ['ក្រាស់', 'Adjective'], ['ស្តើង', 'Adjective'],
  ['ក្ដៅ', 'Adjective'], ['ត្រជាក់', 'Adjective'], ['សើម', 'Adjective'],
  ['ស្ងួត', 'Adjective'], ['ស', 'Adjective'], ['ខ្មៅ', 'Adjective'],
  ['ក្រហម', 'Adjective'], ['លឿង', 'Adjective'], ['បៃតង', 'Adjective'],
  ['ខៀវ', 'Adjective'], ['ស្អាត', 'Adjective'], ['ស្រស់', 'Adjective'],
  ['អស្ចារ្យ', 'Adjective'], ['រីករាយ', 'Adjective'],
  ['ក្រៀមក្រំ', 'Adjective'], ['ឈឺ', 'Adjective'], ['សុខ', 'Adjective'],
  ['ពូកែ', 'Adjective'], ['ខ្សោយ', 'Adjective'], ['សម្បូរ', 'Adjective'],
  ['ច្រើន', 'Adjective'], ['តិច', 'Adjective'],

  // ── Numerals (word form) ───────────────────────────────────────────────
  ['មួយ', 'Numeral'], ['ពីរ', 'Numeral'], ['បី', 'Numeral'],
  ['បួន', 'Numeral'], ['ប្រាំ', 'Numeral'], ['ប្រាំមួយ', 'Numeral'],
  ['ប្រាំពីរ', 'Numeral'], ['ប្រាំបី', 'Numeral'], ['ប្រាំបួន', 'Numeral'],
  ['ដប់', 'Numeral'], ['រយ', 'Numeral'], ['ពាន់', 'Numeral'],
  ['ម៉ឺន', 'Numeral'], ['សែន', 'Numeral'], ['លាន', 'Numeral'],
  ['ទាំងអស់', 'Numeral'], ['ខ្លះ', 'Numeral'], ['គ្រប់', 'Numeral']
]);

/**
 * @typedef {Object} PosTaggerOptions
 * @property {Array<[string, Tag]>} [dictionary]
 *   Optional override. If supplied, completely replaces the seed.
 * @property {Tag} [unknownTag='X']
 *   Tag applied to tokens that match no rule and no dictionary entry.
 */

/**
 * Tag an array of already-segmented tokens.
 *
 * @param {string[]} tokens
 * @param {PosTaggerOptions} [options]
 * @returns {TaggedToken[]}
 */
export function tag(tokens, options = {}) {
  if (!Array.isArray(tokens)) {
    throw new TypeError('tag() expects an array of tokens');
  }
  const dict = options.dictionary
    ? new Map(options.dictionary)
    : new Map(SEED_POS_DICTIONARY);
  const unknown = options.unknownTag || 'X';

  return tokens.map((word) => ({
    word,
    tag: lookup(word, dict, unknown)
  }));
}

/**
 * @param {string} word
 * @param {Map<string, Tag>} dict
 * @param {Tag} unknown
 * @returns {Tag}
 */
function lookup(word, dict, unknown) {
  if (dict.has(word)) return /** @type {Tag} */ (dict.get(word));
  const rule = ruleBasedTag(word);
  return rule || unknown;
}

/**
 * Shape-based rules for tokens missing from the dictionary.
 * These are deliberately conservative — we tag clearly identifiable
 * shapes and leave everything else to `unknownTag` so callers can
 * inspect failures.
 *
 * @param {string} word
 * @returns {Tag | null}
 */
function ruleBasedTag(word) {
  if (!word) return null;

  // Khmer digits ០-៩ or ASCII digits 0-9.
  if (/^[\d\u17E0-\u17E9]+$/.test(word)) return /** @type {Tag} */ ('Number');

  // Pure Latin (incl. numbers, hashtags, mentions) — tag as 'Foreign' / 'Latin'.
  if (/^[A-Za-z]+$/.test(word)) return /** @type {Tag} */ ('Latin');

  // Mixed Latin/Khmer — still foreign.
  if (/[A-Za-z]/.test(word) && /[\u1780-\u17FF]/.test(word)) {
    return /** @type {Tag} */ ('Foreign');
  }

  // Punctuation (Khmer signs and ASCII punctuation).
  if (/^[\u17D4-\u17D5.,!?;:"'()\-\u2013\u2014]+$/.test(word)) {
    return /** @type {Tag} */ ('Punctuation');
  }

  return null;
}

/**
 * Return the bundled POS seed dictionary (handy for callers who want to
 * extend it programmatically).
 *
 * @returns {ReadonlyArray<[string, Tag]>}
 */
export function getSeedPosDictionary() {
  return SEED_POS_DICTIONARY;
}

export default tag;
