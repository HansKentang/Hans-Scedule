const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const all = walk(ROOT);
const rel = p => path.relative(ROOT, p).replace(/\\/g, '/');
const html = all.filter(f => f.endsWith('.html'));
const js = all.filter(f => f.endsWith('.js'));
const css = all.filter(f => f.endsWith('.css'));

const htmlText = html.map(f => [rel(f), fs.readFileSync(f, 'utf8')]);
const jsText = js.map(f => [rel(f), fs.readFileSync(f, 'utf8')]);
const cssText = css.map(f => [rel(f), fs.readFileSync(f, 'utf8')]);

// ── 1. Which JS files does any HTML actually load? ────────────────────────
const loaded = new Set();
for (const [name, t] of htmlText) {
  for (const m of t.matchAll(/<script[^>]+src=["']([^"']+)["']/g)) {
    loaded.add(m[1].replace(/^\.?\//, ''));
  }
  for (const m of t.matchAll(/<link[^>]+href=["']([^"']+\.css)["']/g)) {
    loaded.add(m[1].replace(/^\.?\//, ''));
  }
}
console.log('=== JS files never loaded by any HTML ===');
for (const [name] of jsText) {
  if (!loaded.has(name)) console.log('  ' + name);
}
console.log('\n=== CSS files never linked by any HTML ===');
for (const [name] of cssText) {
  if (!loaded.has(name)) console.log('  ' + name);
}

// ── 2. JS files never imported/loaded by anything at all ──────────────────
const jsNames = jsText.map(([n]) => n);
const jsBare = jsNames.map(n => n.replace(/^js\//, ''));
console.log('\n=== JS files not referenced by name anywhere (html/js/css) ===');
const corpus = htmlText.concat(jsText, cssText).map(([, t]) => t).join('\n');
for (const n of jsNames) {
  const bare = n.replace(/^js\//, '');
  const hits = (corpus.match(new RegExp(bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
  // count only occurrences outside its own file
  let outside = 0;
  for (const [name, t] of htmlText.concat(jsText, cssText)) {
    if (name === n) continue;
    outside += (t.match(new RegExp(bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
  }
  if (outside === 0) console.log('  ' + n);
}

// ── 3. Top-level files that are not HTML/CSS/JS and not referenced ────────
console.log('\n=== root-level scratch files (__*.html and similar) ===');
for (const f of all) {
  const r = rel(f);
  if (!r.includes('/') && /^__/.test(r)) console.log('  ' + r);
}
