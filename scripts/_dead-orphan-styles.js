const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const KEYWORDS = {
  habits: [/\bhabits?\b/i, /habitData/, /habit/i],
  breathing: [/\bbreath/i, /breathing/i],
  reading: [/\bread(?:ing)?\b/i, /_read/i, /READ_STYLES/],
  prayertime: [/\bprayer/i, /_pt[A-Z]/, /PT_KEY/, /aladhan/i, /adhan/i],
  pet: [/\bpet\b/i, /_pet/i],
  badges: [/\bbadges?\b/i, /_bd[A-Z]/, /_funBadges/],
};

const files = execSync('git ls-files "*.js" "*.html" "*.css"', { cwd: ROOT, encoding: 'utf8' })
  .split(/\r?\n/).filter(Boolean)
  .filter(f => !f.startsWith('scripts/') && !/^__/.test(f));

const corpus = files.map(f => ({ f, t: fs.readFileSync(path.join(ROOT, f), 'utf8') }));

for (const [w, pats] of Object.entries(KEYWORDS)) {
  console.log('\n════════ ' + w.toUpperCase() + ' ════════');
  for (const { f, t } of corpus) {
    const lines = t.split('\n');
    const hits = [];
    lines.forEach((l, i) => {
      if (pats.some(p => p.test(l))) hits.push({ ln: i + 1, l: l.trim() });
    });
    if (!hits.length) continue;
    console.log('  ── ' + f + ' (' + hits.length + ')');
    for (const h of hits.slice(0, 14)) console.log('     ' + h.ln + ': ' + h.l.slice(0, 120));
    if (hits.length > 14) console.log('     … ' + (hits.length - 14) + ' more');
  }
}
