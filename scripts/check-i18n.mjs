import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const LOCALES = join(ROOT, 'src', 'locales');

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      // Tests and generated DTOs never hold literal UI keys.
      if (entry === '__tests__' || entry === 'generated') continue;
      walk(full, files);
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.(spec|test)\./.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

function extractKeys(content) {
  const keys = new Set();
  // Only literal calls like t('key'), t("key"), t(`key`) optionally followed by
  // arguments. Requiring `,` or `)` after the closing quote avoids matching
  // expressions such as t('key' in obj ? ...).
  const re = /\bt\(\s*['"`]([^'"`$]+)['"`]\s*[,)]/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    keys.add(m[1]);
  }
  return keys;
}

const files = walk(SRC);
const usedKeys = new Set();
for (const file of files) {
  const content = readFileSync(file, 'utf8');
  for (const k of extractKeys(content)) usedKeys.add(k);
}

const locales = ['en', 'pt-BR'];
const localeKeys = {};
for (const loc of locales) {
  const raw = readFileSync(join(LOCALES, `${loc}.json`), 'utf8');
  localeKeys[loc] = new Set(Object.keys(JSON.parse(raw)));
}

let hasError = false;
for (const loc of locales) {
  const missing = [...usedKeys].filter((k) => !localeKeys[loc].has(k)).sort();
  const extra = [...localeKeys[loc]].filter((k) => !usedKeys.has(k)).sort();
  console.log(`\n=== ${loc}.json ===`);
  console.log(`Used keys: ${usedKeys.size} | Locale keys: ${localeKeys[loc].size}`);
  if (missing.length) {
    hasError = true;
    console.log(`\nMISSING (${missing.length}):`);
    for (const k of missing) console.log(`  - ${k}`);
  } else {
    console.log('No missing keys.');
  }
  if (extra.length) {
    // Keys are also referenced dynamically (e.g. snapshot labels coming from
    // the Rust backend), so this list is informational only and never fails.
    console.log(`\nNot statically referenced (${extra.length}) — informational:`);
    for (const k of extra) console.log(`  - ${k}`);
  }
}

// Cross-locale consistency
const enKeys = localeKeys['en'];
const ptKeys = localeKeys['pt-BR'];
const onlyEn = [...enKeys].filter((k) => !ptKeys.has(k));
const onlyPt = [...ptKeys].filter((k) => !enKeys.has(k));
if (onlyEn.length || onlyPt.length) {
  hasError = true;
  console.log('\n=== Locale mismatch ===');
  if (onlyEn.length) {
    console.log('Only in en.json:');
    for (const k of onlyEn) console.log(`  - ${k}`);
  }
  if (onlyPt.length) {
    console.log('Only in pt-BR.json:');
    for (const k of onlyPt) console.log(`  - ${k}`);
  }
}

console.log(hasError ? '\n❌ Issues found.' : '\n✅ All i18n keys consistent.');
process.exit(hasError ? 1 : 0);
