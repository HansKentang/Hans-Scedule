const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const cur = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

// Lines that existed in HEAD but are gone from the working tree = the widgets
// that were deleted today.
const diff = execSync('git diff -U0 js/hub-visuals.js', { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 });
const removedLines = diff.split(/\r?\n/).filter(l => l.startsWith('-') && !l.startsWith('---'));

// Every class token that the removed code referenced or produced.
const clsTokens = new Set();
for (const l of removedLines) {
  for (const m of l.matchAll(/class=\\?"([^"\\]*)\\?"/g)) {
    for (const c of m[1].split(/\s+/)) if (c) clsTokens.add(c);
  }
  for (const m of l.matchAll(/classList\.(?:add|remove|toggle)\(\s*'([^']+)'/g)) clsTokens.add(m[1]);
  for (const m of l.matchAll(/querySelector(?:All)?\(\s*['"]\.([A-Za-z0-9_-]+)/g)) clsTokens.add(m[1]);
  for (const m of l.matchAll(/'([A-Za-z0-9_-]*w-[A-Za-z0-9_-]+)'/g)) clsTokens.add(m[1]);
}
console.log('Class tokens referenced by the deleted code: ' + clsTokens.size);

const shipped = execSync('git ls-files "*.js" "*.html" "*.css"', { cwd: ROOT, encoding: 'utf8' })
  .split(/\r?\n/).filter(Boolean)
  .filter(f => !f.startsWith('scripts/') && !/^__/.test(f));
const texts = Object.fromEntries(shipped.map(f => [f, cur(f)]));

const css = texts['css/style.css'];
const cssLines = css.split('\n');

const orphanCss = [];
for (const cls of clsTokens) {
  const re = new RegExp('\\.' + cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9_-])');
  if (!re.test(css)) continue;
  // alive if any shipped JS/HTML still mentions it
  const alive = shipped.some(f => f !== 'css/style.css' && re.test(texts[f]));
  if (alive) continue;
  cssLines.forEach((ln, i) => { if (re.test(ln)) orphanCss.push({ cls, ln: i + 1, s: ln.trim() }); });
}

console.log('Orphaned CSS rules (class still styled, no JS/HTML produces it): ' + orphanCss.length + '\n');
let lastCls = null;
for (const o of orphanCss) {
  if (o.cls !== lastCls) { console.log('── .' + o.cls); lastCls = o.cls; }
  console.log('    css/style.css:' + o.ln + '  ' + o.s.slice(0, 118));
}

// Also: storage keys + i18n keys + function names left behind
console.log('\n\n═══ deleted-code identifiers that still exist elsewhere ═══');
const idents = new Set();
for (const l of removedLines) {
  for (const m of l.matchAll(/\b((?:_pt|_br|_rd|_bd|_pet|_hab)[A-Za-z0-9_]+)\b/g)) idents.add(m[1]);
  for (const m of l.matchAll(/\b([A-Z][A-Z0-9_]*(?:KEY|STYLES|PATTERNS|NAMES|FALLBACK))\b/g)) idents.add(m[1]);
}
const leftovers = [];
for (const id of idents) {
  const re = new RegExp('\\b' + id + '\\b');
  const hits = [];
  for (const f of shipped) {
    const t = texts[f];
    t.split('\n').forEach((ln, i) => { if (re.test(ln)) hits.push(f + ':' + (i + 1)); });
  }
  if (hits.length) leftovers.push([id, hits]);
}
for (const [id, hits] of leftovers.sort()) {
  console.log('  ' + id + '  →  ' + hits.slice(0, 6).join(', ') + (hits.length > 6 ? ' …' : ''));
}
