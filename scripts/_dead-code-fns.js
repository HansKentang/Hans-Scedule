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
const codeFiles = all.filter(f => /\.(js|html|cjs)$/.test(f) && !rel(f).startsWith('scripts/'));

const sources = codeFiles.map(f => ({ name: rel(f), text: fs.readFileSync(f, 'utf8') }));

function countOccurrences(name, text) {
  const re = new RegExp('\\b' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g');
  return (text.match(re) || []).length;
}

function definitionLines(name, text) {
  const out = [];
  const lines = text.split('\n');
  lines.forEach((l, i) => {
    const re = new RegExp('(function\\s+' + name + '\\b|^\\s*(?:var|let|const)\\s+' + name + '\\s*=|^\\s*' + name + '\\s*:\\s*function)');
    if (re.test(l)) out.push(i + 1);
  });
  return out;
}

// Every top-level function declared in js/*.js
const decls = [];
for (const s of sources) {
  if (!s.name.startsWith('js/')) continue;
  const re = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm;
  let m;
  while ((m = re.exec(s.text))) decls.push({ file: s.name, name: m[1] });
}

const results = [];
for (const d of decls) {
  let total = 0;
  const byFile = [];
  for (const s of sources) {
    const c = countOccurrences(d.name, s.text);
    if (c > 0) byFile.push([s.name, c]);
    total += c;
  }
  const defLines = definitionLines(d.name, sources.find(s => s.name === d.file).text);
  const defCount = defLines.length;
  // references = total occurrences minus the declaration occurrences
  const refs = total - defCount;
  results.push({ ...d, refs, total, byFile, defLines });
}

const dead = results.filter(r => r.refs <= 0);
console.log('Total top-level functions scanned in js/: ' + decls.length);
console.log('Provably unreferenced (no occurrence outside their own declaration): ' + dead.length + '\n');

const byFile = {};
for (const d of dead) (byFile[d.file] = byFile[d.file] || []).push(d);
for (const f of Object.keys(byFile).sort()) {
  console.log('── ' + f + ' (' + byFile[f].length + ')');
  for (const d of byFile[f].sort((a, b) => a.name.localeCompare(b.name))) {
    console.log('   ' + d.name + '  (line ' + d.defLines.join(',') + ')');
  }
  console.log('');
}
