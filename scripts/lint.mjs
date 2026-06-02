#!/usr/bin/env node
/**
 * Tiny zero-dependency linter for the khmer-nlp-toolkit source tree.
 *
 * Strategy: walk every `.js` file in `src/` and `tests/`, and ask Node
 * to syntax-check it. That's it. No ESLint, no Babel, no Prettier — we
 * keep the dependency graph at zero.
 *
 * The script is intentionally short and dumb: it fails fast on the
 * first error, prints the offending file, and exits with a non-zero
 * status code so CI can detect a regression.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

/** @param {string} dir */
function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const stat = statSync(p);
    if (stat.isDirectory()) {
      yield* walk(p);
    } else if (p.endsWith('.js')) {
      yield p;
    }
  }
}

let failed = 0;
let checked = 0;
for (const file of walk(join(ROOT, 'src'))) {
  checked += 1;
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failed += 1;
    process.stderr.write(`✗ syntax error in ${relative(ROOT, file)}\n`);
    process.stderr.write(err.stderr ? err.stderr.toString() : err.message);
    process.stderr.write('\n');
  }
}
for (const file of walk(join(ROOT, 'tests'))) {
  checked += 1;
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failed += 1;
    process.stderr.write(`✗ syntax error in ${relative(ROOT, file)}\n`);
    process.stderr.write(err.stderr ? err.stderr.toString() : err.message);
    process.stderr.write('\n');
  }
}

if (failed > 0) {
  process.stderr.write(`\n${failed}/${checked} file(s) failed syntax check.\n`);
  process.exit(1);
}
process.stdout.write(`✓ ${checked} file(s) pass syntax check.\n`);
