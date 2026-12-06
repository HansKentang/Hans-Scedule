/* Havën Schedule — Daily Brief
   A read-only morning summary that appears once a day on app open.
   Reads: schedule, sleep, progress, goals, finance, hub widgets.
   Writes: haven-schedule-sleep (check-in only) and haven-brief-seen. */
(function () {
  'use strict';

  var SEEN_KEY = 'haven-brief-seen';
  var ARCHIVE_CAP = 14;
  var MAX_MISSED = 6;
  var MAX_TODAY = 8;
  var MAX_GOALS = 2;

  var _lastFocus = null;
  var _isOpen = false;
  var _stripEl = null;
  var _draft = null;
  var _dayTick = null;

  /* ─── helpers ─────────────────────────────────────────── */

  function _esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function _iso(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function _today() { return _iso(new Date()); }

  function _shift(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    return _iso(d);
  }

  function _read(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }

  function _write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }

  function _hub() {
    try {
      if (typeof hubContent !== 'undefined' && hubContent) return hubContent;
    } catch (e) {}
    return _read('haven-hub-content') || {};
  }

  function _hubPersist(hub) {
    try {
      if (typeof hubContent !== 'undefined' && hubContent && typeof saveHubContent === 'function') {
        saveHubContent();
        return;
      }
    } catch (e) {}
    _write('haven-hub-content', hub);
  }

  function _notifOn(type) {
    try {
      if (typeof isDueNotifEnabled === 'function') return !!isDueNotifEnabled(type);
    } catch (e) {}
    return true;
  }

  function _isWhiteboard(t) {
    try {
      if (typeof isWhiteboardTask === 'function') return !!isWhiteboardTask(t);
    } catch (e) {}
    return false;
  }

  function _label(tag) {
    if (!tag) return '';
    try {
      if (typeof TAG_LABELS !== 'undefined' && TAG_LABELS && TAG_LABELS[tag]) return TAG_LABELS[tag];
    } catch (e) {}
    return String(tag);
  }

  function _mins(hhmm) {
    var p = String(hhmm || '').split(':');
    var h = parseInt(p[0], 10);
    var m = parseInt(p[1] || '0', 10);
    if (isNaN(h)) return NaN;
    return h * 60 + (isNaN(m) ? 0 : m);
  }

  function _duration(t) {
    var s = _mins(t.startTime);
    var e = _mins(t.endTime);
    if (isNaN(s)) return 0;
    if (isNaN(e) || e <= s) return 30;
    return e - s;
  }

  function _fmtDuration(mins) {
    if (!mins || mins <= 0) return '0m';
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    if (!h) return m + 'm';
    if (!m) return h + 'h';
    return h + 'h ' + m + 'm';
  }

  function _daysBetween(from, to) {
    var a = new Date(from + 'T00:00:00');
    var b = new Date(to + 'T00:00:00');
    if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
    return Math.max(0, Math.round((b - a) / 86400000));
  }

  function _greeting() {
    var h = new Date().getHours();
    if (h < 5) return 'Still up';
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }

  function _dateLabel() {
    try {
      return new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    } catch (e) {
      return _today();
    }
  }

  function _userName() {
    try {
      var cb = _read('haven-chickbot-profile');
      if (cb && typeof cb.name === 'string' && cb.name.trim()) return cb.name.trim();
    } catch (e) {}
    return '';
  }

  /* ─── archive: keep yesterday's widget todos ───────────── */

  function _snapshotTodos() {
    try {
      var hub = (typeof hubContent !== 'undefined' && hubContent) ? hubContent : _read('haven-hub-content');
      if (!hub) return;
      var store = hub.todayTodos;
      if (!store || !Array.isArray(store.items) || !store.items.length) return;
      var key = store.date || _today();
      if (!hub.todayArchive || typeof hub.todayArchive !== 'object') hub.todayArchive = {};
      var snap = store.items.slice(0, 40);
      var prev = hub.todayArchive[key];
      if (prev && JSON.stringify(prev) === JSON.stringify(snap)) return;
      hub.todayArchive[key] = snap;
      var keys = Object.keys(hub.todayArchive).sort();
      while (keys.length > ARCHIVE_CAP) { delete hub.todayArchive[keys.shift()]; }
      _hubPersist(hub);
    } catch (e) {}
  }

  function _archivedMissed() {
    var hub = _hub();
    var arch = hub.todayArchive;
    if (!arch || typeof arch !== 'object') return [];
    var out = [];
    var today = _today();
    Object.keys(arch).forEach(function (k) {
      if (k >= today) return;
      var items = Array.isArray(arch[k]) ? arch[k] : [];
      items.forEach(function (it) {
        if (!it || it.done) return;
        var text = String(it.text || '').trim();
        if (!text) return;
        out.push({ text: text, date: k });
      });
    });
    out.sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
    return out;
  }

  /* ─── collectors ───────────────────────────────────────── */

  function _streak() {
    var raw = _read('haven-activities-completions');
    if (!Array.isArray(raw)) raw = [];
    var days = {};
    raw.forEach(function (en) {
      if (!en || !en.completedAt) return;
      var d = new Date(en.completedAt);
      if (isNaN(d.getTime())) return;
      days[_iso(d)] = (days[_iso(d)] || 0) + 1;
    });
    var cur = 0;
    var cursor = new Date();
    if (!days[_iso(cursor)]) cursor.setDate(cursor.getDate() - 1);
    while (days[_iso(cursor)]) { cur++; cursor.setDate(cursor.getDate() - 1); }
    return cur;
  }

  function _tasks() {
    try {
      var raw = _read('haven-schedule-tasks');
      if (Array.isArray(raw)) return raw;
    } catch (e) {}
    try {
      if (typeof state !== 'undefined' && state && Array.isArray(state.tasks)) return state.tasks;
    } catch (e) {}
    return [];
  }

  function _hubTodos() {
    var hub = _hub();
    var tt = hub.todayTodos;
    if (!tt || !Array.isArray(tt.items)) return [];
    if (tt.date && tt.date !== _today()) return [];
    return tt.items;
  }

  function _habitsToday() {
    var hub = _hub();
    var habits = Array.isArray(hub.habits) ? hub.habits : [];
    if (!habits.length) return [];
    var map = (hub.habitData && hub.habitData[_today()]) || {};
    return habits.map(function (h, i) {
      var name = typeof h === 'string' ? h : String((h && (h.name || h.label || h.text)) || '');
      return { name: name, done: !!map[i] };
    }).filter(function (h) { return !!h.name; });
  }

  function _habitsMissed() {
    var hub = _hub();
    var habits = Array.isArray(hub.habits) ? hub.habits : [];
    if (!habits.length) return [];
    var y = _shift(-1);
    var map = hub.habitData && hub.habitData[y];
    if (!map || typeof map !== 'object') return [];
    var out = [];
    habits.forEach(function (h, i) {
      var name = typeof h === 'string' ? h : String((h && (h.name || h.label || h.text)) || '');
      if (!name) return;
      if (map[i]) return;
      out.push({ name: name });
    });
    return out;
  }

  function _sleepLogs() {
    try {
      if (typeof loadSleepLogs !== 'function') return [];
      var logs = loadSleepLogs();
      return Array.isArray(logs) ? logs : [];
    } catch (e) { return []; }
  }

  function _sleepToday() {
    var logs = _sleepLogs();
    var t = _today();
    for (var i = 0; i < logs.length; i++) {
      if (logs[i] && logs[i].date === t) return logs[i];
    }
    return null;
  }

  function _sleepLast() {
    var logs = _sleepLogs();
    var t = _today();
    var best = null;
    logs.forEach(function (l) {
      if (!l || !l.date || l.date >= t) return;
      if (!best || l.date > best.date) best = l;
    });
    return best;
  }

  function _sleepTargets() {
    var t = _read('haven-schedule-sleep-targets');
    if (!t || typeof t !== 'object') t = {};
    return {
      bed: typeof t.targetBedtime === 'string' ? t.targetBedtime : '23:00',
      wake: typeof t.targetWakeTime === 'string' ? t.targetWakeTime : '07:00'
    };
  }

  function _goals() {
    var g = _read('haven-schedule-goals');
    if (!g || !Array.isArray(g.goals)) return [];
    return g.goals.filter(function (x) {
      return x && String(x.status || 'active') === 'active';
    });
  }

  function _goalNext(goal) {
    var tasks = Array.isArray(goal.tasks) ? goal.tasks : [];
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i] && !tasks[i].done) return String(tasks[i].text || '').trim();
    }
    return '';
  }

  function _goalProgress(goal) {
    var tasks = Array.isArray(goal.tasks) ? goal.tasks : [];
    if (!tasks.length) return null;
    var done = 0;
    tasks.forEach(function (t) { if (t && t.done) done++; });
    return { done: done, total: tasks.length, pct: Math.round(done * 100 / tasks.length) };
  }

  function _money() {
    var txns = _read('haven-schedule-finance');
    if (!Array.isArray(txns)) txns = [];
    var today = _today();
    var prefix = today.slice(0, 7);
    var spentToday = 0;
    var spentMonth = 0;
    txns.forEach(function (x) {
      if (!x || x.type === 'income') return;
      var amt = Number(x.amount || 0);
      if (!amt) return;
      var d = String(x.date || '');
      if (d === today) spentToday += amt;
      if (d.slice(0, 7) === prefix) spentMonth += amt;
    });
    var hub = _hub();
    var monthly = Number((hub.budget && hub.budget.monthly) || 0);
    var wallet = _read('haven-wallet');
    var piggy = _read('haven-piggybank');
    return {
      spentToday: spentToday,
      spentMonth: spentMonth,
      monthly: monthly,
      balance: wallet ? Number(wallet.balance || 0) : 0,
      piggy: piggy ? Number(piggy.balance || 0) : 0
    };
  }

  function _moneyLabel(v) {
    try {
      if (typeof fmtMoney === 'function') return fmtMoney(v);
    } catch (e) {}
    return '$' + Math.round(v);
  }

  function briefCollect() {
    var today = _today();
    var d = {
      date: today,
      dateLabel: _dateLabel(),
      greeting: _greeting(),
      name: _userName(),
      streak: _streak(),
      missed: [],
      today: [],
      goals: [],
      habits: [],
      money: null,
      sleepLogged: false,
      sleepTargets: _sleepTargets()
    };

    var overdue = [];
    var todays = [];
    _tasks().forEach(function (t) {
      if (!t || t.completed) return;
      if (_isWhiteboard(t)) return;
      var day = String(t.date || '');
      if (!day) return;
      if (day === today) {
        todays.push({
          id: t.id,
          title: String(t.title || 'Untitled'),
          time: String(t.startTime || ''),
          end: String(t.endTime || ''),
          mins: _duration(t),
          tag: _label(t.tag)
        });
      } else if (day < today) {
        overdue.push({
          title: String(t.title || 'Untitled'),
          days: _daysBetween(day, today),
          tag: _label(t.tag)
        });
      }
    });

    todays.sort(function (a, b) {
      return (a.time || '99:99') < (b.time || '99:99') ? -1 : ((a.time || '99:99') > (b.time || '99:99') ? 1 : 0);
    });
    overdue.sort(function (a, b) { return b.days - a.days; });

    for (var i = 1; i < todays.length; i++) {
      var prev = todays[i - 1];
      var cur = todays[i];
      if (!prev.time || !cur.time) continue;
      var pe = _mins(prev.end || prev.time);
      var cs = _mins(cur.time);
      if (isNaN(pe) || isNaN(cs)) continue;
      if (cs < pe) cur.clash = true;
    }

    var totalMins = 0;
    todays.forEach(function (t) { totalMins += t.mins; });

    if (_notifOn('tasks')) {
      overdue.slice(0, 4).forEach(function (t) {
        d.missed.push({
          title: t.title,
          meta: t.days === 1 ? '1 day late' : t.days + ' days late',
          late: true
        });
      });
    }
    _archivedMissed().slice(0, 3).forEach(function (t) {
      d.missed.push({
        title: t.text,
        meta: t.date === _shift(-1) ? 'left yesterday' : 'left ' + t.date.slice(5),
        late: false
      });
    });
    _habitsMissed().slice(0, 2).forEach(function (h) {
      d.missed.push({ title: h.name, meta: 'missed yesterday', late: false });
    });
    d.missed = d.missed.slice(0, MAX_MISSED);

    d.today = todays.slice(0, MAX_TODAY);
    _hubTodos().forEach(function (it) {
      if (!it || it.done) return;
      var text = String(it.text || '').trim();
      if (!text) return;
      if (d.today.length >= MAX_TODAY) return;
      d.today.push({ id: '', title: text, time: '', end: '', mins: 0, tag: '', todo: true });
    });
    d.habits = _habitsToday().filter(function (h) { return !h.done; }).slice(0, 4);

    d.totalMins = totalMins;
    d.taskCount = todays.length;

    var goals = _goals().slice();
    goals.sort(function (a, b) {
      var at = String(a.targetDate || '');
      var bt = String(b.targetDate || '');
      if (at && bt) return at < bt ? -1 : (at > bt ? 1 : 0);
      if (at) return -1;
      if (bt) return 1;
      return 0;
    });
    d.goals = goals.slice(0, MAX_GOALS).map(function (g) {
      return {
        title: String(g.title || 'Goal'),
        target: String(g.targetDate || ''),
        progress: _goalProgress(g),
        next: _goalNext(g)
      };
    });

    d.money = _money();

    var log = _sleepToday();
    d.sleepLogged = !!log;
    if (log) {
      d.sleep = {
        bed: log.bedtime,
        wake: log.wakeTime,
        quality: Math.min(5, Math.max(1, parseInt(log.quality, 10) || 3)),
        mins: log.duration || 0
      };
    } else {
      var last = _sleepLast();
      d.sleep = {
        bed: last ? last.bedtime : d.sleepTargets.bed,
        wake: last ? last.wakeTime : d.sleepTargets.wake,
        quality: last ? Math.min(5, Math.max(1, parseInt(last.quality, 10) || 3)) : 3,
        mins: 0,
        hint: last ? 'last time ' + last.bedtime + ' → ' + last.wakeTime : 'target ' + d.sleepTargets.bed + ' → ' + d.sleepTargets.wake
      };
    }

    return d;
  }

  /* ─── markup ───────────────────────────────────────────── */

  function _row(text, meta, cls) {
    return '<div class="brief-row ' + (cls || '') + '">' +
      '<span class="brief-dot"></span>' +
      '<span class="brief-row-text">' + _esc(text) + '</span>' +
      (meta ? '<span class="brief-row-meta">' + _esc(meta) + '</span>' : '') +
      '</div>';
  }

  function _section(label, count, body) {
    if (!body) return '';
    return '<div class="brief-sec">' +
      '<div class="brief-sec-head"><span class="brief-sec-label">' + _esc(label) + '</span>' +
      (count ? '<span class="brief-sec-count">' + _esc(count) + '</span>' : '') +
      '</div>' + body + '</div>';
  }

  function _panelHtml(d) {
    var h = [];

    h.push('<div class="brief-panel" role="dialog" aria-modal="true" aria-labelledby="briefTitle" tabindex="-1">');

    h.push('<header class="brief-head">');
    h.push('<div class="brief-head-text">');
    h.push('<div class="brief-date">' + _esc(d.dateLabel) + '</div>');
    h.push('<h2 class="brief-title" id="briefTitle">' + _esc(d.greeting) + (d.name ? ', ' + _esc(d.name) : '') + '</h2>');
    h.push('</div>');
    if (d.streak > 0) h.push('<span class="brief-pill">' + d.streak + '-day streak</span>');
    h.push('</header>');

    h.push('<div class="brief-checkin">');
    h.push('<div class="brief-checkin-head">');
    h.push('<span class="brief-sec-label">Last night</span>');
    h.push('<span class="brief-hint">' + (d.sleepLogged ? 'saved' : 'tap to adjust') + '</span>');
    h.push('</div>');
    h.push('<div class="brief-checkin-body">');
    h.push('<label class="brief-timewrap"><span class="brief-time-cap">In</span>' +
      '<input type="time" id="briefBed" class="brief-time" value="' + _esc(d.sleep.bed) + '"></label>');
    h.push('<label class="brief-timewrap"><span class="brief-time-cap">Out</span>' +
      '<input type="time" id="briefWake" class="brief-time" value="' + _esc(d.sleep.wake) + '"></label>');
    h.push('<span class="brief-dur" id="briefDur"></span>');
    h.push('<span class="brief-quality" id="briefQuality" role="group" aria-label="Sleep quality"></span>');
    h.push('</div>');
    if (d.sleep.hint) h.push('<div class="brief-hint brief-hint-line">' + _esc(d.sleep.hint) + '</div>');
    h.push('</div>');

    var missedBody = '';
    d.missed.forEach(function (m) {
      missedBody += _row(m.title, m.meta, m.late ? 'is-late' : '');
    });
    h.push(_section('Missed', d.missed.length ? d.missed.length + ' item' + (d.missed.length > 1 ? 's' : '') : '', missedBody));

    var todayBody = '';
    d.today.forEach(function (t) {
      var cls = t.clash ? 'is-clash' : (t.todo ? 'is-todo' : '');
      var meta = t.todo ? 'todo' : (t.clash ? 'clash' : _fmtDuration(t.mins));
      var time = t.time ? '<span class="brief-time-col">' + _esc(t.time) + '</span>' : '<span class="brief-time-col"></span>';
      todayBody += '<div class="brief-row ' + cls + '">' + time +
        '<span class="brief-row-text">' + _esc(t.title) + '</span>' +
        '<span class="brief-row-meta">' + _esc(meta) + '</span></div>';
    });
    h.push(_section('Today', d.taskCount ? d.taskCount + ' block' + (d.taskCount > 1 ? 's' : '') + ' · ' + _fmtDuration(d.totalMins) : '', todayBody));

    if (d.habits.length) {
      var hb = '';
      d.habits.forEach(function (hbit) {
        hb += '<div class="brief-row"><span class="brief-dot brief-dot-ring"></span>' +
          '<span class="brief-row-text">' + _esc(hbit.name) + '</span>' +
          '<span class="brief-row-meta">habit</span></div>';
      });
      h.push(_section('Habits left', d.habits.length + '', hb));
    }

    if (d.goals.length) {
      var gb = '';
      d.goals.forEach(function (g) {
        gb += '<div class="brief-goal">';
        gb += '<div class="brief-goal-top"><span class="brief-goal-title">' + _esc(g.title) + '</span>' +
          (g.target ? '<span class="brief-goal-date">' + _esc(g.target) + '</span>' : '') + '</div>';
        if (g.progress) {
          gb += '<div class="brief-bar"><span style="width:' + g.progress.pct + '%"></span></div>';
          gb += '<div class="brief-goal-meta">' + g.progress.done + '/' + g.progress.total + '</div>';
        }
        if (g.next) gb += '<div class="brief-goal-next">next: ' + _esc(g.next) + '</div>';
        gb += '</div>';
      });
      h.push(_section('Goals', '', gb));
    }

    if (d.money && (d.money.spentToday || d.money.monthly)) {
      var m = d.money;
      var mb = '<div class="brief-money">';
      mb += '<div><div class="brief-money-cap">Spent today</div><div class="brief-money-val">' + _esc(_moneyLabel(m.spentToday)) + '</div></div>';
      mb += '<div class="brief-money-side">';
      if (m.monthly) mb += '<div>' + _esc(_moneyLabel(m.spentMonth)) + ' of ' + _esc(_moneyLabel(m.monthly)) + '</div>';
      else if (m.balance) mb += '<div>Balance ' + _esc(_moneyLabel(m.balance)) + '</div>';
      mb += '</div></div>';
      h.push(_section('Money', '', mb));
    }

    h.push('<footer class="brief-foot">');
    h.push('<span class="brief-hint">Once a day</span>');
    h.push('<span class="brief-actions">');
    h.push('<button type="button" class="btn btn-sm btn-outline" id="briefLater">Later</button>');
    h.push('<button type="button" class="btn btn-sm btn-primary" id="briefStart">Start my day</button>');
    h.push('</span>');
    h.push('</footer>');

    h.push('</div>');
    return h.join('');
  }

  /* ─── overlay ──────────────────────────────────────────── */

  function _qualityHtml(q) {
    var h = [];
    for (var i = 1; i <= 5; i++) {
      h.push('<button type="button" class="brief-q' + (i <= q ? ' is-on' : '') + '" data-q="' + i + '" aria-label="Quality ' + i + '"></button>');
    }
    return h.join('');
  }

  function _mount() {
    var d = briefCollect();
    _draft = {
      bed: d.sleep.bed,
      wake: d.sleep.wake,
      quality: d.sleep.quality
    };

    var el = document.createElement('div');
    el.id = 'briefOverlay';
    el.className = 'brief-overlay';
    el.innerHTML = _panelHtml(d);
    document.body.appendChild(el);

    var q = el.querySelector('#briefQuality');
    if (q) q.innerHTML = _qualityHtml(_draft.quality);

    _syncDuration(el);

    el.addEventListener('click', function (e) {
      if (e.target === el) { _close(false); return; }
      var qb = e.target.closest ? e.target.closest('.brief-q') : null;
      if (qb) {
        var val = parseInt(qb.getAttribute('data-q'), 10) || 1;
        _draft.quality = val;
        var all = el.querySelectorAll('.brief-q');
        for (var i = 0; i < all.length; i++) {
          all[i].classList.toggle('is-on', (parseInt(all[i].getAttribute('data-q'), 10) || 0) <= val);
        }
        return;
      }
      if (e.target.closest && e.target.closest('#briefLater')) { _close(false); return; }
      if (e.target.closest && e.target.closest('#briefStart')) { _commit(); return; }
    });

    var bed = el.querySelector('#briefBed');
    var wake = el.querySelector('#briefWake');
    if (bed) bed.addEventListener('change', function () { _draft.bed = bed.value; _syncDuration(el); });
    if (bed) bed.addEventListener('input', function () { _draft.bed = bed.value; _syncDuration(el); });
    if (wake) wake.addEventListener('change', function () { _draft.wake = wake.value; _syncDuration(el); });
    if (wake) wake.addEventListener('input', function () { _draft.wake = wake.value; _syncDuration(el); });

    el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); _close(false); }
    });

    return el;
  }

  function _syncDuration(el) {
    var out = el.querySelector('#briefDur');
    if (!out) return;
    var mins = 0;
    try {
      if (typeof calculateSleepDuration === 'function' && _draft.bed && _draft.wake) {
        mins = calculateSleepDuration(_draft.bed, _draft.wake) || 0;
      }
    } catch (e) { mins = 0; }
    out.textContent = mins ? _fmtDuration(mins) : '';
  }

  function _openBrief() {
    if (_isOpen) return;
    if (document.getElementById('briefOverlay')) return;
    _lastFocus = document.activeElement;
    _isOpen = true;
    var el = _mount();
    el.classList.add('is-in');
    try {
      var panel = el.querySelector('.brief-panel');
      if (panel) {
        panel.scrollTop = 0;
        if (panel.focus) panel.focus({ preventScroll: true });
      }
    } catch (e) {}
    document.documentElement.classList.add('brief-open');
  }

  function _close() {
    var el = document.getElementById('briefOverlay');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    _isOpen = false;
    _draft = null;
    document.documentElement.classList.remove('brief-open');
    if (_lastFocus && typeof _lastFocus.focus === 'function') {
      try { _lastFocus.focus(); } catch (e) {}
    }
    _lastFocus = null;
  }

  function _markSeen() {
    try { localStorage.setItem(SEEN_KEY, _today()); } catch (e) {}
  }

  function _seenToday() {
    try { return localStorage.getItem(SEEN_KEY) === _today(); } catch (e) { return false; }
  }

  function _commit() {
    try {
      if (_draft && typeof addSleepLog === 'function') {
        addSleepLog({
          date: _today(),
          bedtime: _draft.bed,
          wakeTime: _draft.wake,
          quality: _draft.quality
        });
      }
    } catch (e) {}
    _markSeen();
    _close();
    _refreshStrip();
    try {
      if (typeof showToast === 'function') showToast('Brief saved', 'info', 1600);
    } catch (e) {}
    try {
      if (typeof renderSleepHub === 'function') renderSleepHub();
    } catch (e) {}
  }

  /* ─── strip: sleep still pending ───────────────────────── */

  function _refreshStrip() {
    if (_stripEl && _stripEl.parentNode) _stripEl.parentNode.removeChild(_stripEl);
    _stripEl = null;
    if (_sleepToday()) return;
    if (!_seenToday()) return;
    if (_isOpen) return;

    var el = document.createElement('button');
    el.type = 'button';
    el.className = 'brief-strip';
    el.textContent = 'Log last night';
    el.addEventListener('click', function () {
      _openBrief();
    });
    document.body.appendChild(el);
    _stripEl = el;
  }

  /* ─── boot ─────────────────────────────────────────────── */

  function briefInit() {
    try { _snapshotTodos(); } catch (e) {}

    try {
      if (_dayTick) clearInterval(_dayTick);
      var lastDay = _today();
      _dayTick = setInterval(function () {
        var now = _today();
        if (now === lastDay) return;
        lastDay = now;
        try { _snapshotTodos(); } catch (e) {}
      }, 60000);
    } catch (e) {}

    try {
      if (_seenToday()) { _refreshStrip(); return; }
      _openBrief();
    } catch (e) {}
  }

  function _boot() {
    try {
      if (typeof havenBoot === 'function') havenBoot(briefInit);
      else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', briefInit);
      else briefInit();
    } catch (e) {}
  }

  if (typeof window !== 'undefined') {
    window.havenBrief = {
      open: _openBrief,
      close: _close,
      refresh: function () { _refreshStrip(); },
      collect: briefCollect
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _boot);
  else _boot();
})();
