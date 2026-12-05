const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const shipped = execSync('git ls-files "*.js" "*.html"', { cwd: ROOT, encoding: 'utf8' })
  .split(/\r?\n/).filter(Boolean)
  .filter(f => !f.startsWith('scripts/') && !/^__/.test(f));
const jsHtml = shipped.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');

const cssPath = path.join(ROOT, 'css/style.css');
const css = fs.readFileSync(cssPath, 'utf8');
const lines = css.split('\n');

// Class names owned by the six widgets removed today.
const ORPHAN_PREFIX = [
  /^w-hab(?:it)?[-_]/, /^habits?[-_]/, /\.habit/,
  /^w-br(?:eath)?[-_]/, /^breath[-_]/,
  /^w-rd(?:eading)?[-_]/, /^read[-_]/,
  /^w-pt[-_]/, /^prayer[-_]/, /^pt[-_]/,
  /^w-pet[-_]/, /^pet[-_]/,
  /^w-bd[-_]/, /^badges?[-_]/,
];

// Every class selector in the stylesheet.
const selRe = /\.([A-Za-z][A-Za-z0-9_-]*)/g;
const seen = new Map(); // class -> [line numbers]
lines.forEach((ln, i) => {
  // skip comment-only lines
  if (/^\s*(\/\*|\*)/.test(ln)) return;
  let m;
  selRe.lastIndex = 0;
  while ((m = selRe.exec(ln))) {
    const c = m[1];
    if (!seen.has(c)) seen.set(c, []);
    if (seen.get(c).length < 40) seen.get(c).push(i + 1);
  }
});

const hits = [];
for (const [cls, lns] of seen) {
  if (!ORPHAN_PREFIX.some(re => re.test(cls))) continue;
  const re = new RegExp('[\'"\\s.]' + cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9_-])');
  if (re.test(jsHtml)) continue; // still produced somewhere
  hits.push([cls, lns]);
}

console.log('CSS classes matching removed-widget prefixes that no JS/HTML produces: ' + hits.length + '\n');
for (const [cls, lns] of hits.sort((a, b) => a[0].localeCompare(b[0]))) {
  console.log('  .' + cls + '   css/style.css:' + lns.join(','));
}

// Same treatment for CSS custom properties those widgets declared.
console.log('\n═══ custom properties declared but never used ═══');
const declared = new Set();
lines.forEach(ln => {
  const m = ln.match(/^\s*(--[a-z0-9-]+)\s*:/);
  if (m) declared.add(m[1]);
});
const unusedVars = [];
for (const v of declared) {
  const uses = (jsHtml.match(new RegExp('var\\(\\s*' + v + '\\b', 'g')) || []).length
    + (css.match(new RegExp('var\\(\\s*' + v + '\\b', 'g')) || []).length;
  if (uses <= 1) unusedVars.push([v, uses]);
}
console.log('declared=' + declared.size + '  with 0 real uses: ' + unusedVars.length);
for (const [v] of unusedVars.slice(0, 40)) console.log('  ' + v);
