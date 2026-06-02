# khmer-nlp-toolkit

> **A zero-dependency, production-grade JavaScript toolkit for processing Khmer script.**
> Word segmentation, POS tagging, and text normalization — clean, fast, deterministic.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A516-green.svg)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#-zero-external-dependencies)
[![Tests](https://img.shields.io/badge/tests-jest-blue.svg)](#-testing)

---

## 🇰🇭 Why this library?

Khmer (ភាសាខ្មែរ) is the official language of **Cambodia**, spoken by more than
**16 million people** and the mother tongue of an entire generation of
developers, students, and creators who deserve first-class software
infrastructure. Yet the JavaScript ecosystem has long lacked a focused,
maintained, and **dependency-free** toolkit for the script's three most
common pain points:

1. **Word segmentation** — Khmer is written continuously. There are no
   spaces between words. *You can't build a search box, a chat filter,
   a spell-checker, or a translation pipeline without solving this first.*
2. **POS tagging** — A foundational building block for analytics,
   machine translation, content moderation, and education tech.
3. **Text normalization** — Real-world Khmer text from social media,
   PDFs, and form fields is contaminated with ZWSP, BOM, scrambled
   diacritics, and mixed Latin digits. *Equality checks fail. Search
   ranks wrong. Strings refuse to compare.*

`khmer-nlp-toolkit` solves all three problems in **< 30 KB of source**,
with **zero production dependencies**, in **pure ESM JavaScript** with
complete JSDoc typings.

> Built for the **Codex / OpenAI OSS board**, the **Cambodian tech
> community**, and any maintainer who wants a clean, auditable baseline
> to build on.

---

## ✨ Features

| Module              | What it does                                                                      |
| ------------------- | --------------------------------------------------------------------------------- |
| `normalize()`       | Strip ZWSP/ZWNJ/ZWJ/BOM, reorder Khmer clusters, extract/remove Latin & digits.   |
| `segment()`         | Forward maximum-matching word segmentation with graceful single-cluster fallback.  |
| `tag()`             | Rule + dictionary POS tagger with shape-based fallback for digits, Latin, etc.    |
| `process()`         | One-call pipeline: `normalize → segment → tag`.                                   |
| `splitIntoClusters()` | Utility: split a string into orthographic clusters.                             |

### 🎯 Why it's different

- 🚫 **Zero production dependencies** — the whole library is pure
  JavaScript. No `npm audit` alerts, no supply-chain risk, no broken
  transitive upgrades.
- 🪶 **< 30 KB minified** — ships inside a mobile bundle, an Electron
  app, or a serverless function without breaking the bank.
- ⚡ **Deterministic, single-pass** — no neural networks, no WASM, no
  native bindings. Pure V8-friendliness.
- 🧪 **Real Khmer test fixtures** — every test case uses authentic
  Khmer phrases, not transliterated Latin stand-ins.
- 🔧 **Customizable** — every module accepts an override dictionary
  for callers who own a larger gazetteer.

---

## 📦 Installation

```bash
npm install khmer-nlp-toolkit
```

Or with `pnpm` / `yarn`:

```bash
pnpm add khmer-nlp-toolkit
yarn add khmer-nlp-toolkit
```

The package is **pure ESM**. Use it from:

- ✅ Node.js ≥ 16
- ✅ Modern browsers (via your bundler of choice)
- ✅ Deno and Bun
- ✅ React Native / Hermes (with a small polyfill for `String.normalize` if you
  target older runtimes)

---

## 🚀 Quick start

```js
import { process } from 'khmer-nlp-toolkit';

// "I love the Khmer language" — note the lack of spaces in the input.
const dirty = '  \u200Bខ្ញុំ   ស្រឡាញ់ ភាសា ខ្មែរ\u200C  ';

const tagged = process(dirty);
console.log(tagged);
// [
//   { word: 'ខ្ញុំ',    tag: 'Pronoun'   },
//   { word: 'ស្រឡាញ់', tag: 'Verb'      },
//   { word: 'ភាសា',   tag: 'Noun'      },
//   { word: 'ខ្មែរ',   tag: 'Noun'      },
// ]
```

That's it. No training step. No model download. No language detection.

---

## 📚 Module-by-module guide

### 1. `normalize(text, options?)` — Text normalization

Cleans dirty Khmer text so downstream comparisons don't fail because of
hidden whitespace or scrambled diacritic ordering.

```js
import { normalize } from 'khmer-nlp-toolkit';

normalize('Hello\u200B ខ្មែរ \u200C១២៣', {
  stripZeroWidth: true,    // remove ZWSP, ZWNJ, ZWJ, BOM (default: true)
  stripBidi: false,        // also strip LRM/RLM (default: false)
  reorderClusters: true,   // canonical base → coeng → vowel → diacritic
  extractLatin: 'remove',  // 'keep' | 'remove' | 'extract'
  extractDigits: 'remove', // 'keep' | 'remove' | 'extract'
  normalizeWhitespace: true,
  nfc: true                // apply Unicode NFC normalization
});
// → 'ខ្មែរ'
```

**Standalone helpers** (for custom pipelines):

```js
import { stripHidden, removeLatin, removeDigits, extractLatin, extractDigits } from 'khmer-nlp-toolkit';

stripHidden('ខ្មែរ\u200B');        // 'ខ្មែរ'
removeLatin('Hello ខ្មែរ');       // ' ខ្មែរ'
removeDigits('១២៣abc456');         // 'abc'
extractLatin('Hello ខ្មែរ');       // { khmer: ' ខ្មែរ', latin: 'Hello' }
extractDigits('១២៣abc456');        // { khmer: 'abc', digits: '១២៣456' }
```

### 2. `segment(text, options?)` — Word segmentation

Splits a continuous Khmer string into word tokens. Ships with a
**~200-word high-frequency seed dictionary**; pass your own to go bigger.

```js
import { segment } from 'khmer-nlp-toolkit';

segment('ភាសាខ្មែរអស្ចារ្យ');
// → ['ភាសា', 'ខ្មែរ', 'អស្ចារ្យ']

// Ask for character offsets (handy for search indexers, highlighters).
segment('ភាសាខ្មែរអស្ចារ្យ', { output: 'offsets' });
// → [
//     { token: 'ភាសា',   start: 0,  end: 5  },
//     { token: 'ខ្មែរ',   start: 5,  end: 9  },
//     { token: 'អស្ចារ្យ', start: 9,  end: 14 },
//   ]

// Plug in a larger gazetteer.
segment('...', { dictionary: myGazetteer, maxLookahead: 5 });
```

**Algorithm.** Forward *maximum matching*: at each cursor position, the
segmenter tries the longest N-cluster substring present in the dictionary
and emits it. If no match exists, it falls back to emitting the single
cluster — **no content is ever silently dropped**.

### 3. `tag(tokens, options?)` — Parts-of-speech tagging

Rule + dictionary based tagger covering the major Khmer POS categories
(Noun, Verb, Adjective, Pronoun, Particle, Adverb, Conjunction,
Preposition, Numeral, plus shape-based fallbacks for Number, Latin,
Foreign, Punctuation).

```js
import { tag } from 'khmer-nlp-toolkit';

tag(['ខ្ញុំ', 'ស្រឡាញ់', 'ភាសា', 'ខ្មែរ']);
// → [
//     { word: 'ខ្ញុំ',    tag: 'Pronoun' },
//     { word: 'ស្រឡាញ់', tag: 'Verb'    },
//     { word: 'ភាសា',   tag: 'Noun'    },
//     { word: 'ខ្មែរ',   tag: 'Noun'    },
//   ]

// Unknown words are tagged 'X' (Universal POS "other"). Customize it:
tag(['ពាក្យអសកម្ម'], { unknownTag: 'UNK' });
// → [{ word: 'ពាក្យអសកម្ម', tag: 'UNK' }]
```

### 4. `process(text, options?)` — One-call pipeline

Composes the three primitives. **This is the recommended entry-point.**

```js
import { process } from 'khmer-nlp-toolkit';

process('  កូនសិស្សរៀននៅសាលា  ');
// → [
//     { word: 'កូនសិស្ស', tag: 'Noun'        },
//     { word: 'រៀន',     tag: 'Verb'        },
//     { word: 'នៅ',      tag: 'Preposition' },
//     { word: 'សាលា',    tag: 'Noun'        },
//   ]

// Per-stage options, all optional.
process(text, {
  normalizer: { extractLatin: 'remove' },
  segmenter:  { maxLookahead: 6, dictionary: myBiggerDict },
  tagger:     { unknownTag: 'OOV' }
});
```

### 5. `splitIntoClusters(text)` — Utility

Splits a Khmer string into orthographic clusters — useful when you need
a low-level primitive (e.g. building your own segmenter or a Khmer
transliterator).

```js
import { splitIntoClusters } from 'khmer-nlp-toolkit';

splitIntoClusters('ខ្មែរ');
// → ['ខ្មែរ']   (one cluster: base + coeng + consonant + vowel + diacritic)
```

---

## 🧪 Testing

```bash
npm test                 # run all tests once
npm run test:watch       # watch mode
npm run test:coverage    # write coverage report to ./coverage
```

The suite uses **Jest** with **real Khmer text** as fixtures. Coverage
focuses on the public surface (`src/normalizer.js`, `src/segmenter.js`,
`src/posTagger.js`).

```
PASS  tests/normalizer.test.js
PASS  tests/segmenter.test.js
PASS  tests/posTagger.test.js
PASS  tests/integration.test.js
```

---

## 🛠️ Project structure

```
khmer-nlp-toolkit/
├── src/
│   ├── index.js         # Public API & pipeline composer
│   ├── constants.js     # Unicode ranges, cluster helpers
│   ├── normalizer.js    # Text cleaning & reordering
│   ├── segmenter.js     # Maximum-matching segmenter
│   └── posTagger.js     # Rule + dictionary POS tagger
├── tests/               # Jest unit & integration tests
├── package.json
├── jest.config.js
├── LICENSE              # MIT
├── .gitignore
└── README.md            # you are here
```

---

## 🧩 Extending the toolkit

### Plug in a larger dictionary

```js
import { readFileSync } from 'node:fs';
import { segment } from 'khmer-nlp-toolkit';

const gazetteer = readFileSync('./khmer-words.txt', 'utf8')
  .split('\n')
  .map((w) => w.trim())
  .filter(Boolean);

const tokens = segment(longText, { dictionary: gazetteer });
```

### Plug in a domain-specific POS dictionary

```js
import { tag } from 'khmer-nlp-toolkit';

const medicalPOS = [
  ['ជំងឺ', 'Noun'],
  ['ថ្នាំ', 'Noun'],
  ['ព្យាបាល', 'Verb']
  // …
];

tag(tokens, { dictionary: medicalPOS });
```

---

## 🇨🇭 Roadmap

- [ ] Bigram frequency fallback for OOV words (Lightweight `Map` lookup).
- [ ] Pluggable tokenizer (CRF, Hugging Face integration).
- [ ] WebAssembly build of the segmenter for client-side search.
- [ ] Bundled Khmer stop-word list.

---

## 🤝 Contributing

Contributions are warmly welcome — especially from **Khmer-speaking
developers** who can validate linguistic correctness.

1. **Fork & clone** the repository.
2. Create a feature branch: `git checkout -b feat/better-cluster-reorder`.
3. Add tests first (TDD). All new behaviour must be covered by a
   test in `tests/`.
4. Make sure `npm test` is green.
5. Open a pull request with a clear description of the change and
   links to any references (Unicode specs, Khmer linguistic
   resources, etc.).

### Coding standards

- **No new production dependencies.** If you need one, open an
  issue first to discuss.
- **Pure ESM, JSDoc types.** Don't add a TypeScript build step.
- **Jest**, ESM-style (`import`). Tests live in `tests/*.test.js`.
- All new modules must be exported from `src/index.js`.

### Reporting bugs

Use the GitHub issue tracker. Please include:

- A minimal reproduction (a single string is enough)
- The expected vs actual output
- Your Node version (`node -v`)

---

## 📚 References

- [Unicode Chapter 16: Khmer — UAX #16](https://www.unicode.org/versions/Unicode16.0.0/ch16.pdf)
- [The Unicode Standard, Chapter 17: Southeast Asian Scripts](https://www.unicode.org/versions/latest/ch17.pdf)
- [Khmer Unicode Block (U+1780 – U+17FF)](https://www.unicode.org/charts/PDF/U1780.pdf)
- [Universal POS Tags](https://universaldependencies.org/u/pos/)

---

## 📄 License

[MIT](./LICENSE) © 2024 khmer-nlp-toolkit contributors

> _Built with respect for the Khmer language, Khmer culture, and the
> Cambodian developer community. សូមអរគុណ។_
