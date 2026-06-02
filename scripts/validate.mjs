#!/usr/bin/env node
/**
 * Top-level validation: runs the syntax-check linter, then the full
 * Jest test suite. Exits non-zero on any failure so CI can rely on it.
 */
import { spawnSync } from 'node:child_process';

const steps = [
  { name: 'lint', cmd: process.execPath, args: ['scripts/lint.mjs'] },
  { name: 'test', cmd: process.execPath, args: ['--test', '--test-reporter=spec', 'tests/'] }
];

let failed = false;
for (const step of steps) {
  process.stdout.write(`\n=== ${step.name} ===\n`);
  const res = spawnSync(step.cmd, step.args, { stdio: 'inherit' });
  if (res.status !== 0) {
    failed = true;
    process.stderr.write(`\n✗ ${step.name} failed (exit ${res.status})\n`);
  }
}

if (failed) process.exit(1);
process.stdout.write('\n✓ all validation steps passed\n');
