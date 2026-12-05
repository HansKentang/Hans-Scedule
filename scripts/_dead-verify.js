const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const CANDIDATES = [
  ['js/goals.js', 'deleteGoalTask'],
  ['js/gsi.js', 'gsiSignOutSupabase'],
  ['js/hub-visuals.js', '_alarmGet'], ['js/hub-visuals.js', '_alarmNewId'],
  ['js/hub-visuals.js', '_closeStudyColorPopup'], ['js/hub-visuals.js', '_mfSubs'],
  ['js/hub-visuals.js', '_notesRemove'], ['js/hub-visuals.js', '_onlineAlarmUrl'],
  ['js/hub-visuals.js', '_setHeadlinesStyle'], ['js/hub-visuals.js', 'refreshCurrency'],
  ['js/premium.js', 'premiumCmpIcon'], ['js/premium.js', 'premiumCompareRows'],
  ['js/premium.js', 'premiumConfirmAsk'], ['js/premium.js', 'premiumConfirmDrop'],
  ['js/premium.js', 'premiumConfirmRun'], ['js/premium.js', 'premiumFaqHtml'],
  ['js/premium.js', 'premiumRefreshStatus'],
  ['js/schedule.js', 'getDragHlColor'], ['js/schedule.js', 'openPomodoro'],
  ['js/shared.js', '_imgDBGet'], ['js/shared.js', 'addCustomTag'], ['js/shared.js', 'callGeminiAPI'],
  ['js/shared.js', 'clearApiKey'], ['js/shared.js', 'detectQueryScope'],
  ['js/shared.js', 'duplicateCustomCategory'], ['js/shared.js', 'getDailyBriefing'],
  ['js/shared.js', 'getPreferredTag'], ['js/shared.js', 'getPreferredTitle'],
  ['js/shared.js', 'getSleepDebt'], ['js/shared.js', 'hexToHsv'], ['js/shared.js', 'hsvToHex'],
  ['js/shared.js', 'loadFocusMode'], ['js/shared.js', 'openCategoryEditPopup'],
  ['js/shared.js', 'openImageLightbox'], ['js/shared.js', 'openSettingsDrawer'],
  ['js/shared.js', 'popupAnimateOut'], ['js/shared.js', 'predictTagFromTitle'],
  ['js/shared.js', 'removeCustomTag'], ['js/shared.js', 'resetCardColors'],
  ['js/shared.js', 'saveApiKey'], ['js/shared.js', 'saveApiModel'], ['js/shared.js', 'saveImages'],
  ['js/shared.js', 'showAddLinkPopup'], ['js/shared.js', 'showSidebarImagePastePopup'],
  ['js/supabase-sync.js', 'getSyncStatus'], ['js/supabase-sync.js', 'reSync'],
  ['js/supabase.js', 'removeUserFromProfile'], ['js/supabase.js', 'updateUserStatus'],
];

// Only real shipped files count as evidence of life. Scratch probes and this
// script's own directory are excluded so they cannot keep dead code "alive".
const realFiles = execSync(
  'git ls-files "*.js" "*.html" "*.css" "*.cjs"', { cwd: ROOT, encoding: 'utf8' }
).split(/\r?\n/).filter(Boolean)
 .filter(f => !f.startsWith('scripts/') && !/^__/.test(f) && !f.startsWith('server-test'));

const corpus = realFiles.map(f => ({ f, t: fs.readFileSync(path.join(ROOT, f), 'utf8') }));

console.log('Shipped files scanned: ' + corpus.length + '\n');

for (const [file, name] of CANDIDATES) {
  const hits = [];
  for (const { f, t } of corpus) {
    const lines = t.split('\n');
    lines.forEach((l, i) => {
      if (new RegExp('\\b' + name + '\\b').test(l)) hits.push({ f, ln: i + 1, l: l.trim() });
    });
  }
  const outsideOwn = hits.filter(h => h.f !== file);
  const status = outsideOwn.length === 0 ? 'DEAD' : 'ALIVE';
  console.log('[' + status + '] ' + name + '  (' + file + ')  total hits=' + hits.length);
  for (const h of hits) {
    console.log('    ' + h.f + ':' + h.ln + '  ' + h.l.slice(0, 130));
  }
  console.log('');
}
