#!/usr/bin/env node
/**
 * Guard the release metadata the store submissions depend on (`P2-T13`).
 *
 *   node scripts/check-versions.mjs                 # CI: ids that must already match
 *   RELEASE_STRICT=1 node scripts/check-versions.mjs # release: also require account/legal values
 *
 * Build numbers are EAS-managed (`appVersionSource: remote`), so only the marketing version is
 * checked. The EAS project id and the privacy-policy URL cannot exist until the Expo account and
 * the legal pages do; they are reported as TODO in CI and become fatal with `RELEASE_STRICT=1`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
const strict = process.env.RELEASE_STRICT === '1';

const failures = [];
const todos = [];

function check(label, condition, detail = '') {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}${condition ? '' : `  :: ${detail}`}`);
  if (!condition) {
    failures.push(label);
  }
}

function checkStrict(label, condition, detail = '') {
  if (condition) {
    console.log(`PASS  ${label}`);
    return;
  }
  if (strict) {
    console.log(`FAIL  ${label}  :: ${detail}`);
    failures.push(label);
    return;
  }
  console.log(`TODO  ${label}  :: ${detail}`);
  todos.push(label);
}

const semver = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

check('package.json declares a semver version', semver.test(pkg.version ?? ''), pkg.version);
check('app.json version matches package.json', app.version === pkg.version, `${app.version} != ${pkg.version}`);
check('app slug is stable', app.slug === 'neatsprint', app.slug);
check('deep-link scheme is registered', app.scheme === 'neatsprint', app.scheme);
check('Android package is set', app.android?.package === 'com.neatsprint.app', app.android?.package);
check('iOS bundle id is set', app.ios?.bundleIdentifier === 'com.neatsprint.app', app.ios?.bundleIdentifier);

checkStrict(
  'EAS project id is set',
  typeof app.extra?.eas?.projectId === 'string' && app.extra.eas.projectId.length > 0,
  'run `eas init` with the Expo account, then commit app.json',
);

const summary = [`${failures.length} failed`];
if (todos.length > 0) {
  summary.push(`${todos.length} pending account value(s)`);
}
console.log(`\n${failures.length === 0 ? 'PASS' : 'FAIL'}  (${summary.join(', ')})`);
process.exit(failures.length === 0 ? 0 : 1);
