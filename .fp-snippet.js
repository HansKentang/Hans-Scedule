
// ─── FLOATING FOCUS TIMER ──────────────────────────────────────────────────
const FP_KEY = (typeof POMODORO_KEY !== 'undefined') ? POMODORO_KEY : 'haven-schedule-pomodoro';
const FP_OPEN_KEY = 'haven-pomofloat-open';
const FP_XY_KEY = 'haven-pomofloat-xy';
const FP_BREAK_SHORT = 5;
const FP_BREAK_LONG = 15;
const FP_FOCUS_BEFORE_LONG = 4;
const FP_RING = 282.74;
const FP_PIP_RING = 270.18;
let _fpState = null;
let _fpInterval = null;
let _fpPipWin = null;

function _fpNum(v, d) { var n = parseFloat(v); return isFinite(n) ? n : (d || 0); }

function _fpDefaults() {
  return { phase: 'focus', totalMinutes: 25, elapsedSeconds: 0, isRunning: false, startedAt: null, completedCycles: 0, breakMinutes: FP_BREAK_SHORT };
}

function _fpReadRaw() {
  try { var raw = localStorage.getItem(FP_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}

function _fpNormalize(raw) {
  var s = _fpDefaults();
  if (!raw || typeof raw !== 'object') return s;
  var isBreak = raw.isBreak === true || raw.phase === 'break';
  s.phase = isBreak ? 'break' : 'focus';
  s.totalMinutes = _fpNum(raw.totalMinutes, 25) || 25;
  s.elapsedSeconds = Math.max(0, _fpNum(raw.elapsedSeconds, 0));
  s.isRunning = !!raw.isRunning;
  s.startedAt = isFinite(raw.startedAt) && raw.startedAt > 0 ? raw.startedAt : null;
  s.completedCycles = _fpNum(raw.completedCycles, 0);
  s.breakMinutes = _fpNum(raw.breakMinutes, FP_BREAK_SHORT) || FP_BREAK_SHORT;
  if (s.isRunning && s.startedAt) s.startedAt = Date.now() - s.elapsedSeconds * 1000;
  else if (s.isRunning && !s.startedAt) s.isRunning = false;
  else s.startedAt = null;
  return s;
}

function _fpSave(state) {
  _fpState = state;
  try { localStorage.setItem(FP_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

function fpTotalSeconds() {
  if (!_fpState) return 25 * 60;
  return (_fpState.phase === 'break' ? _fpState.breakMinutes : _fpState.totalMinutes) * 60;
}

function fpElapsed() {
  if (!_fpState) return 0;
  if (_fpState.isRunning && _fpState.startedAt) {
    return Math.min(fpTotalSeconds(), Math.floor((Date.now() - _fpState.startedAt) / 1000));
  }
  return Math.min(fpTotalSeconds(), Math.floor(_fpState.elapsedSeconds || 0));
}

function _fpFmt(sec) {
  sec = Math.max(0, Math.floor(sec));
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
}

var FP_FOCUS_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
var FP_PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none" style="width:14px;height:14px"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
var FP_PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none" style="width:14px;height:14px"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
var FP_RESET_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>';
var FP_SKIP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>';
var FP_POP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px"><path d="M15 3h6v6"/><path d="M10 14L21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>';
var FP_CLOSE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

function _fpMarkup() {
  var presets = [5, 10, 25, 50];
  var p = presets.map(function(m) { return '<button class="fp-preset" data-mins="' + m + '">' + m + '</button>'; }).join('');
  var dots = '<span class="fp-dot"></span><span class="fp-dot"></span><span class="fp-dot"></span><span class="fp-dot"></span>';
  return [
    '<div class="fp-card fp-hidden" id="fpCard" role="dialog" aria-label="Focus timer">',
      '<div class="fp-head" id="fpHead">',
        '<span class="fp-head-ic">' + FP_FOCUS_ICON + '</span>',
        '<span class="fp-title">Focus</span>',
        '<button class="fp-icon fp-popout" id="fpPopout" title="Pop out (always on top)" aria-label="Pop out">' + FP_POP_ICON + '</button>',
        '<button class="fp-icon fp-close" id="fpClose" aria-label="Close timer">' + FP_CLOSE_ICON + '</button>',
      '</div>',
      '<div class="fp-body">',
        '<div class="fp-ring-wrap">',
          '<svg class="fp-ring" viewBox="0 0 100 100" aria-hidden="true">',
            '<circle class="fp-ring-bg" cx="50" cy="50" r="45"/>',
            '<circle class="fp-ring-fill" id="fpRingFill" cx="50" cy="50" r="45"/>',
          '</svg>',
          '<div class="fp-inner">',
            '<div class="fp-phase" id="fpPhase">Focus</div>',
            '<div class="fp-time" id="fpTime">25:00</div>',
            '<div class="fp-dots" id="fpDots">' + dots + '</div>',
          '</div>',
        '</div>',
        '<div class="fp-presets" id="fpPresets">' + p + '</div>',
      '</div>',
      '<div class="fp-foot">',
        '<button class="fp-main" id="fpStart" aria-label="Start or pause focus timer">Start</button>',
        '<button class="fp-icon fp-reset" id="fpReset" aria-label="Reset session">' + FP_RESET_ICON + '</button>',
        '<button class="fp-icon fp-skip" id="fpSkip" aria-label="Skip to next phase">' + FP_SKIP_ICON + '</button>',
      '</div>',
      '<div class="fp-status" id="fpStatus">Ready to focus</div>',
    '</div>'
  ].join('');
}

function _fpEnsureDom() {
  if (document.getElementById('fpCard')) return;
  var holder = document.createElement('div');
  holder.innerHTML = _fpMarkup();
  var card = holder.firstChild;
  document.body.appendChild(card);
  var bar = document.querySelector('.hub-footer-btns');
  if (bar && !bar.querySelector('#floatingPomBtn')) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'floatingPomBtn';
    btn.className = 'btn btn-ghost fp-footer-btn';
    btn.title = 'Focus timer';
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span>Focus</span>';
    btn.addEventListener('click', fpToggle);
    var sync = bar.querySelector('.sync-dot, #syncStatusDot');
    if (sync) bar.insertBefore(btn, sync); else bar.appendChild(btn);
  }
  document.getElementById('fpClose')?.addEventListener('click', fpHide);
  document.getElementById('fpPopout')?.addEventListener('click', fpPopOut);
  document.getElementById('fpStart')?.addEventListener('click', fpToggleRun);
  document.getElementById('fpReset')?.addEventListener('click', fpReset);
  document.getElementById('fpSkip')?.addEventListener('click', fpSkipPhase);
  document.getElementById('fpPresets')?.addEventListener('click', function(ev) {
    var b = ev.target.closest('.fp-preset'); if (!b) return;
    var mins = _fpNum(b.dataset.mins, 25);
    if (_fpState && (_fpState.isRunning || (_fpState.elapsedSeconds || 0) > 0)) return;
    _fpState = _fpDefaults();
    _fpState.totalMinutes = mins;
    _fpSave(_fpState); fpRender();
  });
  _fpMakeDraggable();
}

function _fpRestoreCardPosition() {
  var raw = localStorage.getItem(FP_XY_KEY);
  if (!raw) return;
  try {
    var pos = JSON.parse(raw);
    var card = document.getElementById('fpCard');
    if (card && pos && isFinite(pos.x) && isFinite(pos.y)) {
      card.style.left = pos.x + 'px';
      card.style.top = pos.y + 'px';
      card.style.right = 'auto';
      card.style.bottom = 'auto';
    }
  } catch (e) { /* ignore */ }
}

function _fpMakeDraggable() {
  var head = document.getElementById('fpHead');
  var card = document.getElementById('fpCard');
  if (!head || !card) return;
  var startX = 0, startY = 0, origX = 0, origY = 0, dragging = false;
  head.addEventListener('pointerdown', function(e) {
    if (e.target.closest('button')) return;
    var rect = card.getBoundingClientRect();
    card.style.left = rect.left + 'px';
    card.style.top = rect.top + 'px';
    card.style.right = 'auto';
    card.style.bottom = 'auto';
    dragging = true;
    startX = e.clientX; startY = e.clientY;
    origX = rect.left; origY = rect.top;
    if (head.setPointerCapture) try { head.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  head.addEventListener('pointermove', function(e) {
    if (!dragging) return;
    var nx = origX + (e.clientX - startX);
    var ny = origY + (e.clientY - startY);
    nx = Math.max(0, Math.min(window.innerWidth - 80, nx));
    ny = Math.max(0, Math.min(window.innerHeight - 80, ny));
    card.style.left = nx + 'px';
    card.style.top = ny + 'px';
  });
  function _end() {
    if (!dragging) return;
    dragging = false;
    var rect = card.getBoundingClientRect();
    try { localStorage.setItem(FP_XY_KEY, JSON.stringify({ x: rect.left, y: rect.top })); } catch (err) {}
  }
  head.addEventListener('pointerup', _end);
  head.addEventListener('pointercancel', _end);
}

function fpShow() {
  _fpEnsureDom();
  _fpRestoreCardPosition();
  var card = document.getElementById('fpCard');
  if (card) card.classList.remove('fp-hidden');
  try { localStorage.setItem(FP_OPEN_KEY, '1'); } catch (e) {}
  if (!_fpInterval) _fpInterval = setInterval(fpTick, 500);
  fpRender();
}
function fpHide() {
  var card = document.getElementById('fpCard');
  if (card) card.classList.add('fp-hidden');
  try { localStorage.removeItem(FP_OPEN_KEY); } catch (e) {}
}
function fpToggle() {
  _fpEnsureDom();
  var card = document.getElementById('fpCard');
  if (!card) return;
  if (card.classList.contains('fp-hidden')) fpShow(); else fpHide();
}

function fpToggleRun() {
  _fpEnsureDom();
  if (!_fpState) _fpState = _fpDefaults();
  if (_fpState.isRunning) {
    _fpState.elapsedSeconds = fpElapsed();
    _fpState.isRunning = false;
    _fpState.startedAt = null;
  } else {
    var total = fpTotalSeconds();
    if ((_fpState.elapsedSeconds || 0) >= total) {
      _fpState.elapsedSeconds = 0;
      _fpState.phase = 'focus';
    }
    _fpState.isRunning = true;
    _fpState.startedAt = Date.now() - (_fpState.elapsedSeconds || 0) * 1000;
  }
  _fpSave(_fpState);
  fpRender();
}

function fpReset() {
  _fpEnsureDom();
  if (!_fpState) _fpState = _fpDefaults();
  _fpState.elapsedSeconds = 0;
  _fpState.startedAt = _fpState.isRunning ? Date.now() : null;
  _fpSave(_fpState);
  fpRender();
}

function fpAdvancePhase() {
  if (!_fpState) return;
  if (_fpState.phase === 'focus') {
    _fpState.completedCycles = (_fpState.completedCycles || 0) + 1;
    _fpState.breakMinutes = (_fpState.completedCycles % FP_FOCUS_BEFORE_LONG === 0) ? FP_BREAK_LONG : FP_BREAK_SHORT;
    _fpState.phase = 'break';
  } else {
    _fpState.phase = 'focus';
  }
  _fpState.elapsedSeconds = 0;
  if (_fpState.isRunning) _fpState.startedAt = Date.now();
  _fpSave(_fpState);
  if (typeof playChime === 'function') try { playChime(); } catch (e) {}
  if (typeof showToast === 'function') {
    try { showToast(_fpState.phase === 'break' ? 'Time for a break' : 'Back to focus', 'info', 3000); } catch (e) {}
  }
}

function fpSkipPhase() {
  _fpEnsureDom();
  if (!_fpState) _fpState = _fpDefaults();
  if (_fpState.phase === 'focus') {
    _fpState.completedCycles = (_fpState.completedCycles || 0) + 1;
    _fpState.breakMinutes = (_fpState.completedCycles % FP_FOCUS_BEFORE_LONG === 0) ? FP_BREAK_LONG : FP_BREAK_SHORT;
    _fpState.phase = 'break';
  } else {
    _fpState.phase = 'focus';
  }
  _fpState.elapsedSeconds = 0;
  _fpState.startedAt = _fpState.isRunning ? Date.now() : null;
  _fpSave(_fpState);
  fpRender();
  if (typeof playChime === 'function') try { playChime(); } catch (e) {}
}

function fpTick() {
  var fresh = _fpNormalize(_fpReadRaw());
  _fpState = fresh;
  if (_fpState.isRunning && _fpState.startedAt) {
    var elapsed = Math.floor((Date.now() - _fpState.startedAt) / 1000);
    if (elapsed >= fpTotalSeconds()) {
      fpAdvancePhase();
      _fpState = _fpNormalize(_fpReadRaw());
    } else {
      _fpState.elapsedSeconds = elapsed;
    }
  }
  fpRender();
}

function fpRender() {
  _fpState = _fpNormalize(_fpReadRaw());
  var total = fpTotalSeconds();
  var elapsed = fpElapsed();
  var remaining = Math.max(0, total - elapsed);
  var timeEl = document.getElementById('fpTime');
  var phaseEl = document.getElementById('fpPhase');
  var dotEl = document.getElementById('fpDots');
  var ring = document.getElementById('fpRingFill');
  var startBtn = document.getElementById('fpStart');
  var statusEl = document.getElementById('fpStatus');
  if (timeEl) timeEl.textContent = _fpFmt(remaining);
  if (phaseEl) phaseEl.textContent = _fpState.phase === 'break' ? 'Break' : 'Focus';
  if (dotEl) {
    var n = (_fpState.completedCycles || 0) % FP_FOCUS_BEFORE_LONG;
    var html = '';
    for (var i = 0; i < FP_FOCUS_BEFORE_LONG; i++) html += '<span class="fp-dot' + (i < n ? ' on' : '') + '"></span>';
    dotEl.innerHTML = html;
  }
  if (ring) {
    var pct = total > 0 ? Math.min(1, elapsed / total) : 0;
    ring.style.strokeDashoffset = String(FP_RING * (1 - pct));
  }
  if (startBtn) startBtn.innerHTML = _fpState.isRunning ? FP_PAUSE_ICON + ' Pause' : FP_PLAY_ICON + ' Start';
  if (statusEl) {
    if (_fpState.isRunning) statusEl.textContent = _fpState.phase === 'break' ? 'Break in progress' : 'Focusing — good luck';
    else if (elapsed > 0) statusEl.textContent = 'Paused';
    else statusEl.textContent = _fpState.phase === 'break' ? 'Break ready' : 'Ready to focus';
  }
  var presets = document.querySelectorAll('#fpPresets .fp-preset');
  presets.forEach(function(b) {
    b.classList.toggle('active', _fpNum(b.dataset.mins, 0) === _fpState.totalMinutes && _fpState.phase === 'focus');
  });
}

var FP_PIP_HTML = [
  '<div class="fp-pip-card" id="fpPipCard">',
    '<div class="fp-pip-head">',
      '<span class="fp-pip-title">Focus</span>',
      '<button class="fp-pip-icon" id="fpPipReset" title="Reset">' + FP_RESET_ICON + '</button>',
      '<button class="fp-pip-icon" id="fpPipClose" title="Close pop-out">' + FP_CLOSE_ICON + '</button>',
    '</div>',
    '<div class="fp-pip-ring">',
      '<svg class="fp-pip-svg" viewBox="0 0 100 100" aria-hidden="true">',
        '<circle class="fp-pip-ring-bg" cx="50" cy="50" r="43"/>',
        '<circle class="fp-pip-ring-fill" id="fpPipRingFill" cx="50" cy="50" r="43"/>',
      '</svg>',
      '<div class="fp-pip-inner">',
        '<div class="fp-pip-phase" id="fpPipPhase">Focus</div>',
        '<div class="fp-pip-time" id="fpPipTime">25:00</div>',
      '</div>',
    '</div>',
    '<div class="fp-pip-foot">',
      '<button class="fp-pip-main" id="fpPipStart">Start</button>',
      '<button class="fp-pip-skip" id="fpPipSkip" title="Skip">' + FP_SKIP_ICON + '</button>',
    '</div>',
  '</div>'
].join('');

var FP_PIP_CSS = [
  'html,body{margin:0;padding:0;}',
  '.fp-pip-page{display:flex;align-items:center;justify-content:center;width:100vw;height:100vh;font-family:ui-sans-serif,system-ui,sans-serif;}',
  'html.light .fp-pip-page{background:#f5f5f2;color:#1c1b1b;}',
  'html:not(.light) .fp-pip-page{background:#111111;color:#e8e6e3;}',
  '.fp-pip-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:100%;height:100%;box-sizing:border-box;padding:12px;}',
  '.fp-pip-head{display:flex;align-items:center;justify-content:space-between;width:100%;gap:8px;}',
  '.fp-pip-title{flex:1;font-size:0.62rem;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;opacity:0.7;}',
  '.fp-pip-icon{width:28px;height:28px;border:none;border-radius:8px;background:transparent;color:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;opacity:0.8;}',
  '.fp-pip-icon:hover{background:rgba(128,128,128,0.25);opacity:1;}',
  '.fp-pip-ring{position:relative;display:flex;align-items:center;justify-content:center;}',
  '.fp-pip-svg{width:110px;height:110px;transform:rotate(-90deg);}',
  '.fp-pip-ring-bg,.fp-pip-ring-fill{fill:none;stroke-width:9;stroke-linecap:round;}',
  '.fp-pip-ring-bg{stroke:rgba(128,128,128,0.25);}',
  '.fp-pip-ring-fill{stroke:#8ab4a8;stroke-dasharray:270.18;stroke-dashoffset:0;transition:stroke-dashoffset 0.5s ease;}',
  'html.light .fp-pip-ring-fill{stroke:#2d5a52;}',
  '.fp-pip-inner{position:absolute;display:flex;flex-direction:column;align-items:center;gap:2px;}',
  '.fp-pip-phase{font-size:0.58rem;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;opacity:0.65;}',
  '.fp-pip-time{font-size:1.6rem;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-0.02em;line-height:1;}',
  '.fp-pip-foot{display:flex;align-items:center;gap:8px;width:100%;}',
  '.fp-pip-main{flex:1;height:34px;border:none;border-radius:10px;background:#1c1b1b;color:#f5f5f2;font-size:0.76rem;font-weight:700;letter-spacing:0.05em;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;}',
  'html:not(.light) .fp-pip-main{background:#e8e6e3;color:#111111;}',
  '.fp-pip-skip{width:34px;height:34px;border:none;border-radius:10px;background:transparent;color:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;opacity:0.8;}',
  '.fp-pip-skip:hover{background:rgba(128,128,128,0.25);opacity:1;}'
].join('\n');

function fpPiPRender(pipDoc) {
  var fresh = _fpNormalize(_fpReadRaw());
  _fpState = fresh;
  if (_fpState.isRunning && _fpState.startedAt) {
    var elapsed = Math.floor((Date.now() - _fpState.startedAt) / 1000);
    if (elapsed >= fpTotalSeconds()) {
      fpAdvancePhase();
      _fpState = _fpNormalize(_fpReadRaw());
      elapsed = 0;
    } else {
      _fpState.elapsedSeconds = elapsed;
    }
  }
  var total = fpTotalSeconds();
  var elapsedP = fpElapsed();
  var remaining = Math.max(0, total - elapsedP);
  var timeEl = pipDoc.getElementById('fpPipTime');
  var phaseEl = pipDoc.getElementById('fpPipPhase');
  var ring = pipDoc.getElementById('fpPipRingFill');
  var startBtn = pipDoc.getElementById('fpPipStart');
  if (timeEl) timeEl.textContent = _fpFmt(remaining);
  if (phaseEl) phaseEl.textContent = _fpState.phase === 'break' ? 'Break' : 'Focus';
  if (ring) {
    var pct = total > 0 ? Math.min(1, elapsedP / total) : 0;
    ring.style.strokeDashoffset = String(FP_PIP_RING * (1 - pct));
  }
  if (startBtn) startBtn.innerHTML = _fpState.isRunning ? FP_PAUSE_ICON + ' Pause' : FP_PLAY_ICON + ' Start';
}

function fpPopOut() {
  if (!window.documentPictureInPicture || typeof window.documentPictureInPicture.requestWindow !== 'function') {
    if (typeof showToast === 'function') showToast('Pop-out is not supported in this browser', 'info', 4000);
    return;
  }
  window.documentPictureInPicture.requestWindow({ width: 230, height: 230 }).then(function(pip) {
    _fpPipWin = pip;
    var doc = pip.document;
    doc.title = 'Focus';
    doc.documentElement.className = document.documentElement.className || '';
    doc.head.innerHTML = '<meta charset="utf-8"><title>Focus</title><style>' + FP_PIP_CSS + '</style>';
    doc.body.className = 'fp-pip-page';
    doc.body.innerHTML = FP_PIP_HTML;
    doc.getElementById('fpPipStart')?.addEventListener('click', function() { fpToggleRun(); fpPiPRender(doc); });
    doc.getElementById('fpPipReset')?.addEventListener('click', function() { fpReset(); fpPiPRender(doc); });
    doc.getElementById('fpPipSkip')?.addEventListener('click', function() { fpSkipPhase(); fpPiPRender(doc); });
    doc.getElementById('fpPipClose')?.addEventListener('click', function() { try { pip.close(); } catch (e) {} });
    var pipInterval = setInterval(function() { fpPiPRender(doc); }, 500);
    pip.addEventListener('pagehide', function() { clearInterval(pipInterval); _fpPipWin = null; });
    fpPiPRender(doc);
    _fpEnsureDom();
    fpShow();
  }).catch(function() {
    if (typeof showToast === 'function') showToast('Pop-out could not be opened', 'error', 4000);
  });
}

function fpInit() {
  _fpEnsureDom();
  _fpState = _fpNormalize(_fpReadRaw());
  var shouldOpen = (localStorage.getItem(FP_OPEN_KEY) === '1');
  _fpInterval = setInterval(fpTick, 500);
  if (shouldOpen) fpShow();
  fpRender();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fpInit);
else setTimeout(fpInit, 0);
