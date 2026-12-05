const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const TARGETS = {
  'js/goals.js': ['deleteGoalTask'],
  'js/gsi.js': ['gsiSignOutSupabase'],
  'js/hub-visuals.js': ['_alarmGet', '_alarmNewId', '_closeStudyColorPopup', '_mfSubs', '_notesRemove', '_onlineAlarmUrl', '_setHeadlinesStyle', 'refreshCurrency'],
  'js/premium.js': ['premiumCmpIcon', 'premiumCompareRows', 'premiumConfirmAsk', 'premiumConfirmDrop', 'premiumConfirmRun', 'premiumFaqHtml', 'premiumRefreshStatus'],
  'js/schedule.js': ['getDragHlColor', 'openPomodoro'],
  'js/shared.js': ['_imgDBGet', 'addCustomTag', 'callGeminiAPI', 'clearApiKey', 'detectQueryScope', 'duplicateCustomCategory', 'getDailyBriefing', 'getPreferredTag', 'getPreferredTitle', 'getSleepDebt', 'hexToHsv', 'hsvToHex', 'loadFocusMode', 'openCategoryEditPopup', 'openImageLightbox', 'openSettingsDrawer', 'popupAnimateOut', 'predictTagFromTitle', 'removeCustomTag', 'resetCardColors', 'saveApiKey', 'saveApiModel', 'saveImages', 'showAddLinkPopup', 'showSidebarImagePastePopup'],
  'js/supabase-sync.js': ['getSyncStatus', 'reSync'],
  'js/supabase.js': ['removeUserFromProfile', 'updateUserStatus'],
};

function findFunction(text, name) {
  // Locate the declaration at the start of a line, then match braces to the end.
  const declRe = new RegExp('^function\\s+' + name + '\\s*\\(', 'm');
  const m = declRe.exec(text);
  if (!m) return null;
  const start = m.index;
  // include any immediately preceding block comment / blank-line run
  let leadStart = start;
  const before = text.slice(0, start);
  const cm = /\/\*[\s\S]*?\*\/\s*$/.exec(before);
  if (cm && start - (cm.index + cm[0].length) < 3) leadStart = cm.index;

  const open = text.indexOf('{', start);
  if (open === -1) return null;
  let depth = 0, i = open, inStr = null, inComment = null;
  for (; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (inComment === 'line') { if (c === '\n') inComment = null; continue; }
    if (inComment === 'block') { if (c === '*' && n === '/') { inComment = null; i++; } continue; }
    if (inStr) { if (c === '\\') { i++; continue; } if (c === inStr) inStr = null; continue; }
    if (c === '/' && n === '/') { inComment = 'line'; i++; continue; }
    if (c === '/' && n === '*') { inComment = 'block'; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  let end = i;
  if (text[end] === '\n') end++;
  return { start: leadStart, end, len: end - start };
}

let totalRemoved = 0;
for (const [file, names] of Object.entries(TARGETS)) {
  const p = path.join(ROOT, file);
  let text = fs.readFileSync(p, 'utf8');
  const beforeLines = text.split('\n').length;
  const report = [];
  // Resolve every span first, then remove bottom-up so offsets stay valid.
  const spans = [];
  for (const n of names) {
    const s = findFunction(text, n);
    if (!s) { report.push('  !! NOT FOUND: ' + n); continue; }
    // Guard: never remove if the name appears anywhere else in the file.
    const re = new RegExp('\\b' + n + '\\b', 'g');
    const occurrences = (text.match(re) || []).length;
    if (occurrences > 1) { report.push('  !! SKIP (still referenced in file): ' + n + ' x' + occurrences); continue; }
    spans.push({ ...s, name: n });
  }
  spans.sort((a, b) => b.start - a.start);
  for (const s of spans) {
    text = text.slice(0, s.start) + text.slice(s.end);
    totalRemoved++;
    report.push('  removed ' + s.name + ' (' + s.len + ' chars)');
  }
  // collapse any triple blank lines the removal left behind
  text = text.replace(/\n{4,}/g, '\n\n\n');
  fs.writeFileSync(p, text);
  console.log(file + '  (' + beforeLines + ' -> ' + text.split('\n').length + ' lines)');
  for (const r of report) console.log(r);
}
console.log('\nFunctions removed: ' + totalRemoved);
