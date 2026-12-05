/* ChickBot's hands on the Hub canvas. Loaded ONLY on index.html, after
   hub-visuals.js, so it can use that file's globals directly. */

(function () {
  'use strict';

  var TYPES = [
    'goals','priorities','todos','today','upcoming','habits','streak','focuslog','progress','assistant',
    'homework','study','weekplan','grades','attendance','exams','flashcards',
    'sleep-score','sleepdebt','airquality','breathing','strava',
    'budget','savings','currency','money',
    'clock','worldclock','weather','calendar','prayertime','bmkgquake','timer','alarm','pomodoro','countdown','calculator',
    'spotify','flightradar','images','headlines','watchlist','musicviz',
    'quote','notes','links','reading',
    'friends-live','birthdays','github',
    'pet','garden','xp','badges','doodle'
  ];

  var BACKUP_KEY = 'haven-ai-hub-backup';

  function ready() {
    return typeof hubContent !== 'undefined' && !!hubContent;
  }
  function layout() {
    return normalizeBentoLayout(hubContent.bentoLayout, hubContent);
  }
  function tile(type) {
    var list = layout();
    for (var i = 0; i < list.length; i++) if (list[i].t === type) return list[i];
    return null;
  }
  function commitLayout(list) {
    hubContent.bentoLayout = list;
    saveHubContent();
    renderHubBento();
  }
  function ok(msg) { return { ok: true, message: msg }; }
  function no(msg) { return { ok: false, message: msg }; }
  function str(v) { return v == null ? '' : String(v); }
  function trim(s) { return str(s).trim(); }

  /* Content fields the AI may edit. Each entry knows how to add, read,
     tick and clear one item, so the same code serves every action. */
  function field(widget) {
    if (!ready()) return null;
    var hc = hubContent;
    if (widget === 'todos') return {
      list: function () { return hc.todos || (hc.todos = []); },
      make: function (d) { return { text: trim(d.text || d.title || d.name), done: false }; },
      text: function (it) { return str(it.text); },
      done: function (it, v) { it.done = !!v; },
      update: function (it, d) {
        if (d.text != null || d.title != null) it.text = trim(d.text != null ? d.text : d.title);
        if (d.done != null) it.done = !!d.done;
        return '';
      }
    };
    if (widget === 'today') return {
      list: function () { return _todayTodosItems(); },
      make: function (d) { return { text: trim(d.text || d.title || d.name), done: false }; },
      text: function (it) { return str(it.text); },
      done: function (it, v) { it.done = !!v; },
      update: function (it, d) {
        if (d.text != null || d.title != null) it.text = trim(d.text != null ? d.text : d.title);
        if (d.done != null) it.done = !!d.done;
        return '';
      }
    };
    if (widget === 'goals' || widget === 'priorities' || widget === 'habits') return {
      list: function () { return hc[widget] || (hc[widget] = []); },
      make: function (d) { return trim(d.text || d.title || d.name); },
      text: function (it) { return str(it); },
      done: null
    };
    if (widget === 'notes') return {
      list: function () { return _notesData(); },
      make: function (d) {
        return {
          id: _notesNewId(), title: trim(d.title || d.text || d.name), body: trim(d.body),
          color: '', pinned: false, created: Date.now(), updated: Date.now()
        };
      },
      text: function (it) { return str(it.title); },
      done: null,
      update: function (it, d) {
        if (d.title != null || d.text != null) it.title = trim(d.title != null ? d.title : d.text);
        if (d.body != null) it.body = str(d.body).slice(0, 5000);
        if (d.pinned != null) it.pinned = !!d.pinned;
        it.updated = Date.now();
        return '';
      }
    };
    if (widget === 'links') return {
      list: function () { return hc.links || (hc.links = []); },
      make: function (d) { return { label: trim(d.label || d.title || d.name), url: trim(d.url) }; },
      text: function (it) { return str(it.label); },
      done: null,
      update: function (it, d) {
        if (d.label != null || d.text != null) it.label = trim(d.label != null ? d.label : d.text);
        if (d.url != null) {
          var u = trim(d.url);
          if (!/^https?:\/\//i.test(u)) return 'Links need a real http:// or https:// URL.';
          it.url = u;
        }
        return '';
      }
    };
    if (widget === 'reading') return {
      list: function () { return hc.reading || (hc.reading = []); },
      make: function (d) { return { title: trim(d.title || d.text || d.name), author: trim(d.author), done: false }; },
      text: function (it) { return str(it.title); },
      done: function (it, v) { it.done = !!v; },
      update: function (it, d) {
        if (d.title != null || d.text != null) it.title = trim(d.title != null ? d.title : d.text);
        if (d.author != null) it.author = trim(d.author);
        if (d.done != null) it.done = !!d.done;
        return '';
      }
    };
    if (widget === 'homework') return {
      list: function () { return hc.homework || (hc.homework = []); },
      make: function (d) {
        return {
          text: trim(d.text || d.title || d.name), subject: trim(d.subject),
          due: trim(d.due), priority: trim(d.priority) || 'medium', done: false
        };
      },
      text: function (it) { return str(it.text); },
      done: function (it, v) { it.done = !!v; },
      update: function (it, d) {
        if (d.text != null || d.title != null) it.text = trim(d.text != null ? d.text : d.title);
        if (d.subject != null) it.subject = trim(d.subject);
        if (d.due != null) it.due = trim(d.due);
        if (d.priority != null) it.priority = trim(d.priority) || 'medium';
        if (d.done != null) it.done = !!d.done;
        return '';
      }
    };
    if (widget === 'countdown') return {
      list: function () { return hc.countdown || (hc.countdown = []); },
      make: function (d) { return { label: trim(d.label || d.title || d.name), date: trim(d.date) }; },
      text: function (it) { return str(it.label); },
      done: null,
      update: function (it, d) {
        if (d.label != null || d.text != null) it.label = trim(d.label != null ? d.label : d.text);
        if (d.date != null) {
          var dt = trim(d.date);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) return 'Countdown dates must be YYYY-MM-DD.';
          it.date = dt;
        }
        return '';
      }
    };
    if (widget === 'birthdays') return {
      list: function () { return Array.isArray(hc.birthdays) ? hc.birthdays : (hc.birthdays = []); },
      make: function (d) {
        var raw = trim(d.date || d.when);
        var m = /^(\d{4}-\d{2}-\d{2})$/.exec(raw);
        if (m) raw = raw.slice(5);
        if (raw && !/^\d{2}-\d{2}$/.test(raw)) return { error: 'Birthday dates must be YYYY-MM-DD or MM-DD.' };
        return { id: 'bd' + Date.now() + Math.floor(Math.random() * 1000), name: trim(d.text || d.name || d.title).slice(0, 40), date: raw };
      },
      text: function (it) { return str(it.name); },
      done: null,
      update: function (it, d) {
        if (d.text != null || d.name != null) it.name = trim(d.text != null ? d.text : d.name).slice(0, 40);
        if (d.date != null) {
          var raw = trim(d.date);
          if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) raw = raw.slice(5);
          if (raw && !/^\d{2}-\d{2}$/.test(raw)) return 'Birthday dates must be YYYY-MM-DD or MM-DD.';
          it.date = raw;
        }
        return '';
      }
    };
    if (widget === 'exams') return {
      list: function () { return Array.isArray(hc.exams) ? hc.exams : (hc.exams = []); },
      make: function (d) {
        var dt = trim(d.date);
        if (dt && !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return { error: 'Exam dates must be YYYY-MM-DD.' };
        return { id: 'ex' + Date.now() + Math.floor(Math.random() * 1000), title: trim(d.text || d.title || d.name).slice(0, 80), date: dt, tag: trim(d.tag || d.subject), topics: [] };
      },
      text: function (it) { return str(it.title); },
      done: null,
      update: function (it, d) {
        if (d.text != null || d.title != null) it.title = trim(d.text != null ? d.text : d.title).slice(0, 80);
        if (d.date != null) {
          var dt = trim(d.date);
          if (dt && !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return 'Exam dates must be YYYY-MM-DD.';
          it.date = dt;
        }
        if (d.tag != null || d.subject != null) it.tag = trim(d.tag != null ? d.tag : d.subject);
        return '';
      }
    };
    if (widget === 'watchlist') {
      var wl = function () {
        if (!hc.watchlist || !Array.isArray(hc.watchlist.items)) hc.watchlist = { items: [] };
        return hc.watchlist.items;
      };
      return {
        list: wl,
        make: function (d) {
          var kind = trim(d.kind).toLowerCase();
          if (kind !== 'film' && kind !== 'series') kind = 'series';
          var eps = parseInt(d.eps, 10);
          return { title: trim(d.text || d.title || d.name).slice(0, 80), kind: kind, eps: isFinite(eps) && eps >= 0 ? eps : 0, current: 0, status: 'todo' };
        },
        text: function (it) { return str(it.title); },
        done: null,
        update: function (it, d) {
          if (d.text != null || d.title != null) it.title = trim(d.text != null ? d.text : d.title).slice(0, 80);
          if (d.kind != null) { var k = trim(d.kind).toLowerCase(); if (k === 'film' || k === 'series') it.kind = k; }
          if (d.eps != null) { var e = parseInt(d.eps, 10); if (isFinite(e) && e >= 0) it.eps = e; }
          return '';
        }
      };
    }
    if (widget === 'worldclock') return {
      list: function () { return Array.isArray(hc.worldClock) ? hc.worldClock : (hc.worldClock = []); },
      make: function (d) {
        var zone = trim(d.text || d.name || d.zone);
        if (!/^[A-Za-z_]+\/[A-Za-z0-9_\/+-]{1,64}$/.test(zone)) return { error: 'Use an IANA timezone, e.g. "Europe/Paris".' };
        return zone;
      },
      text: function (it) { return str(it); },
      done: null,
      update: null
    };
    return null;
  }

  function findExact(f, match) {
    var list = f.list(), hits = [];
    if (typeof match !== 'string' || !match.trim()) return { list: list, hits: hits };
    var want = match.trim();
    for (var i = 0; i < list.length; i++) if (f.text(list[i]).trim() === want) hits.push(i);
    return { list: list, hits: hits };
  }

  /* Resolve a subject name strictly. Never guess: exactly one match or refuse.
     state: 'empty' | 'none' | 'ambiguous' | 'matched'. 'none' means the name is
     well-formed but no subject exists yet — safe to create one. */
  function findSubject(name) {
    var subs = _ensureStudy();
    var want = trim(name).toLowerCase();
    if (!want) return { subs: subs, match: null, state:'empty', reason: 'No subject name given.' };
    var exact = [], partial = [];
    for (var i = 0; i < subs.length; i++) {
      var n = str(subs[i].name), low = n.trim().toLowerCase();
      if (low === want) exact.push(i);
      else if (low.indexOf(want) !== -1 || want.indexOf(low) !== -1) partial.push(i);
    }
    var use = exact.length ? exact : partial;
    if (use.length === 1) return { subs: subs, match: subs[use[0]], state:'matched', reason: '' };
    var names = subs.map(function (s) { return '"' + str(s.name) + '"'; }).join(', ');
    if (!use.length) return { subs: subs, match: null, state:'none', reason: 'No subject matches "' + trim(name) + '".' };
    return { subs: subs, match: null, state:'ambiguous', reason: '"' + trim(name) + '" is ambiguous. Your subjects: ' + names + '.' };
  }

  /* The Study Plan widget stores subjects by their Study-widget subject ID,
     not by name, and keeps empty boxes as real positions. These helpers turn
     the AI's day/name fields into that representation without shifting slots. */
  function weekplanDay(v) {
    var raw = trim(v).toLowerCase();
    var map = { mon:'mon', monday:'mon', tue:'tue', tues:'tue', tuesday:'tue',
      wed:'wed', weds:'wed', wednesday:'wed', thu:'thu', thur:'thu', thurs:'thu', thursday:'thu',
      fri:'fri', friday:'fri', sat:'sat', saturday:'sat', sun:'sun', sunday:'sun' };
    if (map[raw]) return map[raw];
    if (raw === 'today' && typeof _weekplanTodayId === 'function') return _weekplanTodayId();
    return '';
  }

  function weekplanSubject(name, allowCreate) {
    var r = findSubject(name);
    if (r.state === 'empty') return { error: 'Which study subject? Give its exact name.' };
    if (r.state === 'ambiguous') return { error: r.reason };
    if (r.match) return { subject: r.match };
    if (!allowCreate) return { error: 'No study subject matches "' + trim(name) + '". Your subjects: ' +
      r.subs.map(function (s) { return '"' + str(s.name) + '"'; }).join(', ') + '.' };
    var fresh = { id: _studyUid('sj'), name: trim(name).slice(0, 60), color: '', collapsed: false, chapters: [] };
    r.subs.push(fresh);
    return { subject: fresh, created: true };
  }

  function applySyllabus(d) {
    if (!ready()) return no('Hub data is not ready yet.');
    var r = findSubject(d.subject);
    if (r.state === 'empty') return no('A subject name is required.');
    if (r.state === 'ambiguous') return no(r.reason);
    var subj = r.match;
    var created = false;
    if (!subj) {
      var newName = trim(d.subject).slice(0, 60);
      if (!newName) return no('A subject name is required.');
      subj = { id: _studyUid('sj'), name: newName, color: '', collapsed: false, chapters: [] };
      r.subs.push(subj);
      created = true;
    }
    var chapters = Array.isArray(d.chapters) ? d.chapters : [];
    if (!chapters.length) return no('No chapters were provided.');
    if (chapters.length > 40) return no('Too many chapters in one go (limit 40).');
    if (!Array.isArray(subj.chapters)) subj.chapters = [];

    var seen = {};
    subj.chapters.forEach(function (c) { seen[str(c.name).trim().toLowerCase()] = 1; });

    var addedCh = 0, addedItems = 0, skipped = 0;
    for (var i = 0; i < chapters.length; i++) {
      var name = trim(chapters[i] && chapters[i].name);
      if (!name) continue;
      var key = name.toLowerCase();
      if (seen[key]) { skipped++; continue; }
      var items = Array.isArray(chapters[i].items) ? chapters[i].items : [];
      if (items.length > 200) return no('Too many subtopics in "' + name + '" (limit 200).');
      var leaf = [];
      for (var j = 0; j < items.length; j++) {
        var t = trim(items[j]);
        if (t) leaf.push({ id: _studyUid('si'), text: t, done: false });
      }
      subj.chapters.push({ id: _studyUid('ch'), name: name, collapsed: false, items: leaf });
      seen[key] = 1;
      addedCh++; addedItems += leaf.length;
    }
    if (!addedCh) return no('Nothing added — all ' + skipped + ' chapters already exist in "' + str(subj.name) + '".');
    subj.collapsed = false;
    saveHubContent();
    renderHubBento();
    return ok((created ? 'Created subject "' + str(subj.name) + '" and added ' : 'Added ') + addedCh + ' chapter' + (addedCh === 1 ? '' : 's') + ' / ' + addedItems +
      ' subtopic' + (addedItems === 1 ? '' : 's') + (created ? '' : ' to "' + str(subj.name) + '"') +
      (skipped ? ' (' + skipped + ' already existed and were skipped)' : '') + '.');
  }

  function apply(action) {
    if (!ready()) return no('Hub canvas is not ready yet.');
    var d = action && action.data ? action.data : {};
    var type = action && action.type;

    if (type === 'addStudySyllabus') return applySyllabus(d);

    /* ---- arrange ---- */
    if (type === 'addWidget') {
      var wt = trim(d.type || d.widget);
      if (TYPES.indexOf(wt) === -1) return no('"' + wt + '" is not a valid widget type.');
      if (tile(wt) && wt !== 'images' && wt !== 'text') return no('A ' + wt + ' widget is already on the canvas.');
      if (typeof _hubCanAddWidget === 'function' && !_hubCanAddWidget(1))
        return no('The free plan allows 8 widgets per canvas. Remove one first.');
      var before = layout().length;
      var pos = null;
      if (typeof d.x === 'number' && typeof d.y === 'number') pos = { x: d.x, y: d.y };
      addBubbleTypes([wt], pos);
      return layout().length > before ? ok('Added a ' + wt + ' widget.') : no('Could not add the ' + wt + ' widget.');
    }
    if (type === 'moveWidget' || type === 'resizeWidget' || type === 'removeWidget') {
      var mt = trim(d.type || d.widget);
      var list = layout(), found = null;
      for (var i = 0; i < list.length; i++) if (list[i].t === mt) { found = list[i]; break; }
      if (!found) return no('No ' + mt + ' widget on the canvas.');
      pushUndoState();
      if (type === 'removeWidget') {
        list = list.filter(function (x) { return x !== found; });
        commitLayout(list);
        return ok('Removed the ' + mt + ' tile. Its saved data is kept.');
      }
      if (type === 'moveWidget') {
        if (typeof d.x !== 'number' || typeof d.y !== 'number') return no('Missing x/y position.');
        found.x = snap(Math.max(0, d.x)); found.y = snap(Math.max(0, d.y));
      } else {
        if (typeof d.w !== 'number' || typeof d.h !== 'number') return no('Missing w/h size.');
        found.w = snap(Math.max(160, d.w)); found.h = snap(Math.max(100, d.h));
      }
      resolveBubbleCollisions(list);
      commitLayout(list);
      return ok(type === 'moveWidget' ? 'Moved ' + mt + '.' : 'Resized ' + mt + '.');
    }
    if (type === 'changeWidgetStyle') {
      var st = trim(d.type || d.widget), reg = WIDGET_STYLES[st];
      if (!reg) return no('The ' + st + ' widget has no changeable designs.');
      var want = trim(d.style);
      if (reg.list.indexOf(want) === -1) return no('"' + want + '" is not a design for ' + st + '.');
      var t = tile(st);
      if (!t) return no('No ' + st + ' widget on the canvas.');
      reg.set(t.uid, want);
      renderHubBento();
      return ok('Changed ' + st + ' design to "' + want + '".');
    }
    if (type === 'setHubSkin') {
      var skin = trim(d.skin || d.id);
      var valid = HUB_SKINS.some(function (s) { return s.id === skin; });
      if (!valid) return no('"' + skin + '" is not a canvas style.');
      applyHubSkin(skin);
      return ok('Changed canvas style to "' + skin + '".');
    }
    if (type === 'clearCanvas') {
      pushUndoState();
      commitLayout([]);
      return ok('Removed every widget tile. All saved data is kept.');
    }

    /* ---- content ---- */
    var widget = trim(d.widget || d.type);
    if (widget === 'examTopics') {
      var scopeExam = trim(d.in || d.exam || d.subject);
      var exs = Array.isArray(hubContent.exams) ? hubContent.exams : [];
      function findExam(title) {
        var want = trim(title).toLowerCase();
        var exact = [], partial = [];
        for (var ei = 0; ei < exs.length; ei++) {
          var t = str(exs[ei] && exs[ei].title).trim().toLowerCase();
          if (!t) continue;
          if (t === want) exact.push(ei);
          else if (t.indexOf(want) !== -1) partial.push(ei);
        }
        return exact.length ? exact[0] : (partial.length === 1 ? partial[0] : -1);
      }
      if (type === 'addWidgetItem') {
        var ttext = trim(d.text || d.topic);
        if (!ttext) return no('The topic needs text.');
        if (!scopeExam) return no('Which exam? Add in:"<exact exam title>".');
        var aei = findExam(scopeExam);
        if (aei === -1) return no('No exam exactly matches "' + scopeExam + '". Add the exam first.');
        if (!Array.isArray(exs[aei].topics)) exs[aei].topics = [];
        exs[aei].topics.push({ t: ttext, done: false });
        saveHubContent(); renderHubBento();
        return ok('Added topic "' + ttext + '" to "' + str(exs[aei].title) + '".');
      }
      if (type === 'clearWidgetContent') {
        if (!scopeExam) return no('Clear topics for which exam? Use in:"<exact exam title>".');
        var cei = findExam(scopeExam);
        if (cei === -1) return no('No exam exactly matches "' + scopeExam + '".');
        var before = Array.isArray(exs[cei].topics) ? exs[cei].topics.length : 0;
        exs[cei].topics = [];
        saveHubContent(); renderHubBento();
        return ok('Cleared ' + before + ' topic' + (before === 1 ? '' : 's') + ' from "' + str(exs[cei].title) + '".');
      }
      if (type === 'completeWidgetItem' || type === 'updateWidgetItem' || type === 'removeWidgetItem') {
        var match = trim(d.match || d.text || d.topic);
        if (!match) return no('Which topic? Use the exact topic text.');
        var want = match.toLowerCase();
        var hits = [];
        for (var i = 0; i < exs.length; i++) {
          if (scopeExam) {
            var t = str(exs[i] && exs[i].title).trim().toLowerCase();
            var sw = scopeExam.toLowerCase();
            if (t !== sw && t.indexOf(sw) === -1) continue;
          }
          var tps = Array.isArray(exs[i] && exs[i].topics) ? exs[i].topics : [];
          for (var j = 0; j < tps.length; j++) {
            if (str(tps[j] && tps[j].t).trim().toLowerCase() === want) hits.push({ e: i, t: j });
          }
        }
        if (!hits.length) return no('No topic exactly matches "' + match + '"' + (scopeExam ? ' in "' + scopeExam + '"' : '') + '.');
        if (hits.length > 1) return no('More than one topic matches "' + match + '". Add in:"<exam title>" to narrow it down.');
        var hit = hits[0], topics = exs[hit.e].topics;
        if (type === 'removeWidgetItem') {
          var removedT = str(topics[hit.t].t);
          topics.splice(hit.t, 1);
          saveHubContent(); renderHubBento();
          return ok('Removed topic "' + removedT + '" from "' + str(exs[hit.e].title) + '".');
        }
        if (type === 'completeWidgetItem') {
          topics[hit.t].done = d.done === undefined ? true : !!d.done;
          saveHubContent(); renderHubBento();
          return ok((topics[hit.t].done ? 'Ticked off ' : 'Un-ticked ') + '"' + str(topics[hit.t].t) + '" in "' + str(exs[hit.e].title) + '".');
        }
        var newT = trim(d.text || d.topic);
        if (newT && newT !== match) {
          topics[hit.t].t = newT;
          saveHubContent(); renderHubBento();
          return ok('Renamed topic "' + match + '" to "' + newT + '" in "' + str(exs[hit.e].title) + '".');
        }
        return ok('Nothing to change.');
      }
      return no('"' + str(type) + '" is not supported by exam topics.');
    }

    if (widget === 'flashcards') {
      if (!hubContent.flashcards || typeof hubContent.flashcards !== 'object') hubContent.flashcards = { decks: {} };
      if (!hubContent.flashcards.decks || typeof hubContent.flashcards.decks !== 'object') hubContent.flashcards.decks = {};
      var decks = hubContent.flashcards.decks;
      var deckName = trim(d.deck || d.subject);
      function deckKey(name) {
        var want = trim(name);
        if (!want) return '';
        var wl = want.toLowerCase();
        var subs = (typeof _ensureStudy === 'function') ? _ensureStudy() : [];
        for (var i = 0; i < subs.length; i++) {
          if (str(subs[i].name).trim().toLowerCase() === wl) return str(subs[i].id);
        }
        return want;
      }
      function matchingDecks() {
        if (deckName) {
          var k = deckKey(deckName);
          return decks[k] ? [k] : [];
        }
        return Object.keys(decks);
      }
      if (type === 'addWidgetItem') {
        var front = trim(d.front || d.text || d.title || d.match);
        var back = trim(d.back || d.answer);
        if (!front) return no('The card needs front text (front:).');
        var key = deckName ? deckKey(deckName) : '';
        if (!key) return no('Which deck? Add deck:"<study subject name>".');
        if (!Array.isArray(decks[key])) decks[key] = [];
        decks[key].push({ id: 'fc' + Date.now() + Math.floor(Math.random() * 1000), front: front, back: back, box: 1, due: '' });
        saveHubContent(); renderHubBento();
        return ok('Added flashcard "' + front + '" to deck "' + deckName + '".');
      }
      if (type === 'completeWidgetItem') return no('Flashcards are not tick-off items — use study mode to review them.');
      if (type === 'clearWidgetContent') {
        var scope = matchingDecks();
        if (deckName && !scope.length) return no('No deck "' + deckName + '" found.');
        var cleared = 0;
        scope.forEach(function (k) { cleared += (decks[k] || []).length; decks[k] = []; });
        saveHubContent(); renderHubBento();
        return ok('Cleared ' + cleared + ' card' + (cleared === 1 ? '' : 's') + (deckName ? ' from deck "' + deckName + '".' : ' from all decks.'));
      }
      if (type === 'updateWidgetItem' || type === 'removeWidgetItem') {
        var fmatch = trim(d.match || d.front || d.text);
        if (!fmatch) return no('Which card? Use the exact front text.');
        var fw = fmatch.toLowerCase();
        var hits = [];
        matchingDecks().forEach(function (k) {
          var cards = decks[k] || [];
          for (var i = 0; i < cards.length; i++) {
            if (str(cards[i] && cards[i].front).trim().toLowerCase() === fw) hits.push({ k: k, i: i });
          }
        });
        if (!hits.length) return no('No card exactly matches "' + fmatch + '"' + (deckName ? ' in deck "' + deckName + '"' : '') + '.');
        if (hits.length > 1) return no('More than one card matches "' + fmatch + '". Add deck:"<subject>" to narrow it down.');
        var hit = hits[0], cards = decks[hit.k];
        if (type === 'removeWidgetItem') {
          var removedCard = str(cards[hit.i].front);
          cards.splice(hit.i, 1);
          saveHubContent(); renderHubBento();
          return ok('Removed flashcard "' + removedCard + '".');
        }
        var nf = trim(d.front || d.text);
        var nb = trim(d.back || d.answer);
        if (nf) cards[hit.i].front = nf;
        if (nb) cards[hit.i].back = nb;
        saveHubContent(); renderHubBento();
        return ok('Updated flashcard "' + str(cards[hit.i].front) + '".');
      }
      return no('"' + str(type) + '" is not supported by flashcards.');
    }

    if (type === 'setWidgetSetting') {
      var f = trim(d.field), v = d.value;
      var pairs = {
        'budget.monthly': function () {
          if (!hubContent.budget) hubContent.budget = { monthly: 0 };
          hubContent.budget.monthly = Math.max(0, parseFloat(v) || 0);
        },
        'savings.name': function () { if (!hubContent.savings) hubContent.savings = {}; hubContent.savings.name = str(v).slice(0, 40); },
        'savings.target': function () { if (!hubContent.savings) hubContent.savings = {}; hubContent.savings.target = Math.max(0, parseFloat(v) || 0); },
        'savings.saved': function () { if (!hubContent.savings) hubContent.savings = {}; hubContent.savings.saved = Math.max(0, parseFloat(v) || 0); },
        'currency.from': function () { if (!hubContent.currency) hubContent.currency = { from: 'USD', to: 'EUR', amount: 1 }; hubContent.currency.from = str(v).slice(0, 6); },
        'currency.to': function () { if (!hubContent.currency) hubContent.currency = { from: 'USD', to: 'EUR', amount: 1 }; hubContent.currency.to = str(v).slice(0, 6); },
        'currency.amount': function () { if (!hubContent.currency) hubContent.currency = { from: 'USD', to: 'EUR', amount: 1 }; hubContent.currency.amount = Math.max(0, parseFloat(v) || 0); },
        'github.username': function () { if (!hubContent.github) hubContent.github = {}; hubContent.github.username = str(v).trim().slice(0, 39); },
        'pomodoro.sessionMinutes': function () { if (!hubContent.focusCfg) hubContent.focusCfg = {}; hubContent.focusCfg.sessionMinutes = Math.min(240, Math.max(1, parseFloat(v) || 25)); },
        'upcoming.days': function () { if (!hubContent.upcoming) hubContent.upcoming = {}; hubContent.upcoming.days = Math.min(60, Math.max(1, parseInt(v, 10) || 14)); },
        'quote.text': function () { if (!hubContent.quote || typeof hubContent.quote !== 'object') hubContent.quote = {}; hubContent.quote.text = str(v).slice(0, 220); },
        'quote.author': function () { if (!hubContent.quote || typeof hubContent.quote !== 'object') hubContent.quote = {}; hubContent.quote.author = str(v).slice(0, 80); },
        'greeting.text': function () { hubContent.greeting = str(v).slice(0, 80); }
      };
      var fn = pairs[widget + '.' + f] || (f.indexOf('.') !== -1 ? pairs[f] : null);
      if (!fn) return no('"' + widget + '.' + f + '" is not an allowed setting.');
      fn();
      saveHubContent();
      renderHubBento();
      return ok('Set ' + widget + '.' + f + ' to ' + str(v) + '.');
    }

    if (widget === 'study' && type === 'addWidgetItem') {
      var sname = trim(d.name || d.text || d.title);
      if (!sname) return no('A subject name is required.');
      var subs = _ensureStudy();
      subs.push({ id: _studyUid('sj'), name: sname, color: '', collapsed: false, chapters: [] });
      saveHubContent(); renderHubBento();
      return ok('Added subject "' + sname + '".');
    }
    if (widget === 'study' && type === 'removeWidgetItem') {
      var rmMatch = trim(d.match || d.name || d.text || d.subject);
      if (!rmMatch) return no('Which subject should I remove? Use the exact subject name.');
      var rmSubs = _ensureStudy();
      var rmIdx = -1;
      for (var si = 0; si < rmSubs.length; si++) {
        if (str(rmSubs[si].name).trim().toLowerCase() === rmMatch.toLowerCase()) { rmIdx = si; break; }
      }
      if (rmIdx === -1) {
        var fuzzy = [];
        for (var sj = 0; sj < rmSubs.length; sj++) {
          var low = str(rmSubs[sj].name).trim().toLowerCase();
          if (low.indexOf(rmMatch.toLowerCase()) !== -1 || rmMatch.toLowerCase().indexOf(low) !== -1) fuzzy.push(sj);
        }
        if (fuzzy.length === 1) rmIdx = fuzzy[0];
        if (rmIdx === -1) {
          var names = rmSubs.map(function (s) { return '"' + str(s.name) + '"'; }).join(', ');
          return no('No subject exactly matches "' + rmMatch + '". Your subjects: ' + names + '.');
        }
      }
      var removed = rmSubs[rmIdx];
      var chCount = (removed.chapters || []).length;
      var itemCount = 0;
      (removed.chapters || []).forEach(function (c) { itemCount += (c.items || []).length; });
      rmSubs.splice(rmIdx, 1);
      saveHubContent(); renderHubBento();
      return ok('Removed subject "' + str(removed.name) + '"' +
        (chCount ? ' (' + chCount + ' chapter' + (chCount === 1 ? '' : 's') + ' / ' + itemCount + ' subtopic' + (itemCount === 1 ? '' : 's') + ')' : '') +
        '.');
    }
    if (widget === 'study' && type === 'clearWidgetContent') {
      var clrSubs = _ensureStudy();
      var clrCount = clrSubs.length;
      clrSubs.length = 0;
      saveHubContent(); renderHubBento();
      return ok('Cleared all ' + clrCount + ' subject' + (clrCount === 1 ? '' : 's') + ' from the study widget.');
    }

    if (widget === 'weekplan' || type === 'addWeekplanItem' || type === 'completeWeekplanItem' ||
        type === 'removeWeekplanItem' || type === 'clearWeekplanDay') {
      var dayId = weekplanDay(d.day || d.date || d.when);
      if (!dayId) return no('Which day? Use Monday, Tuesday, Wednesday, Thursday, Friday, Saturday or Sunday.');
      var wp = _weekplanEnsure();
      var wlist = wp.days[dayId];
      if (type === 'clearWeekplanDay') {
        var wBefore = _weekplanCount(wlist);
        if (!wBefore) return ok('Nothing was planned for ' + _weekplanDayFull(dayId) + '.');
        wp.days[dayId] = [];
        saveHubContent(); renderHubBento();
        return ok('Cleared ' + wBefore + ' subject slot' + (wBefore === 1 ? '' : 's') + ' from ' + _weekplanDayFull(dayId) + '.');
      }
      var wname = d.subject || d.match || d.name || d.text;
      var wr = weekplanSubject(wname, type === 'addWeekplanItem');
      if (wr.error) return no(wr.error);
      var tag = str(wr.subject.id);
      var widx = -1;
      for (var wi = 0; wi < wlist.length; wi++) {
        if (wlist[wi] && wlist[wi].tag === tag) { widx = wi; break; }
      }
      var subName = str(wr.subject.name);
      if (type === 'addWeekplanItem') {
        if (widx !== -1) return ok(subName + ' was already planned for ' + _weekplanDayFull(dayId) + '.');
        _weekplanAdd(dayId, tag);
        saveHubContent(); renderHubBento();
        return ok((wr.created ? 'Added subject "' + subName + '" and planned it' : 'Planned "' + subName + '"') +
          ' for ' + _weekplanDayFull(dayId) + '.');
      }
      if (widx === -1) return no(subName + ' is not planned for ' + _weekplanDayFull(dayId) + '.');
      if (type === 'removeWeekplanItem') {
        wlist[widx] = { tag: '', done: false };
        _weekplanTrim(wlist);
        saveHubContent(); renderHubBento();
        return ok('Removed "' + subName + '" from ' + _weekplanDayFull(dayId) + '.');
      }
      if (type === 'completeWeekplanItem') {
        wlist[widx].done = d.done === undefined ? true : !!d.done;
        saveHubContent(); renderHubBento();
        return ok((wlist[widx].done ? 'Ticked off ' : 'Un-ticked ') + '"' + subName + '" for ' + _weekplanDayFull(dayId) + '.');
      }
      return no('"' + str(type) + '" is not supported by the Study Plan widget.');
    }

    var F = field(widget);
    if (!F) return no('The ' + widget + ' widget has no editable items.');

    if (type === 'addWidgetItem') {
      var item = F.make(d);
      if (item && item.error) return no(item.error);
      if (!item) return no('The new item needs text.');
      if (!F.text(item).trim()) return no('The new item needs text.');
      F.list().push(item);
      saveHubContent(); renderHubBento();
      return ok('Added "' + F.text(item) + '" to ' + widget + '.');
    }
    if (type === 'clearWidgetContent') {
      F.list().length = 0;
      saveHubContent(); renderHubBento();
      return ok('Cleared all items in ' + widget + '.');
    }
    if (type === 'updateWidgetItem' || type === 'completeWidgetItem' || type === 'removeWidgetItem') {
      var r = findExact(F, d.match);
      if (!r.hits.length) return no('No item exactly matches "' + trim(d.match) + '" in ' + widget + '.');
      if (r.hits.length > 1) return no('More than one item matches "' + trim(d.match) + '". Use the exact text.');
      var idx = r.hits[0];
      if (type === 'removeWidgetItem') {
        var label = F.text(r.list[idx]);
        r.list.splice(idx, 1);
        saveHubContent(); renderHubBento();
        return ok('Removed "' + label + '" from ' + widget + '.');
      }
      if (type === 'completeWidgetItem') {
        if (!F.done) return no('Items in ' + widget + ' cannot be ticked off.');
        F.done(r.list[idx], d.done === undefined ? true : !!d.done);
        saveHubContent(); renderHubBento();
        return ok('Ticked off "' + F.text(r.list[idx]) + '" in ' + widget + '.');
      }
      var old = F.text(r.list[idx]);
      if (F.update) {
        var err = F.update(r.list[idx], d);
        if (err) return no(err);
      } else {
        var nt = trim(d.text || d.title || d.label || d.name);
        if (!nt) return no('A replacement text is required.');
        if (typeof r.list[idx] === 'string') r.list[idx] = nt;
        else if ('text' in r.list[idx]) r.list[idx].text = nt;
        else if ('title' in r.list[idx]) r.list[idx].title = nt;
        else if ('label' in r.list[idx]) r.list[idx].label = nt;
        else return no('Items in ' + widget + ' cannot be edited.');
      }
      saveHubContent(); renderHubBento();
      return ok('Updated "' + old + '" in ' + widget + '.');
    }

    return no('"' + str(type) + '" is not supported by the Hub canvas.');
  }

  function context() {
    if (!ready()) return 'Hub canvas data is not ready.';
    var list = layout();
    var lines = [];
    lines.push('WIDGET TILES (' + list.length + '):');
    if (!list.length) lines.push('  (canvas is empty)');
    list.forEach(function (b) {
      var reg = WIDGET_STYLES[b.t];
      var style = reg ? ' design=' + reg.get(b.uid) : '';
      lines.push('  - ' + b.t + ' @ ' + (b.x || 0) + ',' + (b.y || 0) + ' size ' + (b.w || 0) + 'x' + (b.h || 0) + style);
    });
    lines.push('CANVAS STYLE: ' + _readHubSkin());
    lines.push('WIDGETS HOLDING YOUR DATA (never clear these on a vague request):');
    var holders = [];
    [['todos', hubContent.todos], ['goals', hubContent.goals], ['priorities', hubContent.priorities],
     ['habits', hubContent.habits], ['notes', hubContent.notesList], ['links', hubContent.links],
     ['reading', hubContent.reading], ['homework', hubContent.homework], ['countdown', hubContent.countdown],
     ['study', hubContent.study], ['birthdays', hubContent.birthdays], ['exams', hubContent.exams],
     ['watchlist', hubContent.watchlist && hubContent.watchlist.items], ['worldclock', hubContent.worldClock]].forEach(function (p) {
      if (Array.isArray(p[1]) && p[1].length) holders.push('  - ' + p[0] + ': ' + p[1].length + ' item' + (p[1].length === 1 ? '' : 's'));
    });
    var fcDecks = (hubContent.flashcards && hubContent.flashcards.decks) || {};
    var fcTotal = 0; Object.keys(fcDecks).forEach(function (k) { fcTotal += (fcDecks[k] || []).length; });
    if (fcTotal) holders.push('  - flashcards: ' + fcTotal + ' card' + (fcTotal === 1 ? '' : 's'));
    lines.push.apply(lines, holders.length ? holders : ['  (none yet)']);
    lines.push('STUDY WIDGET vs STUDY PLAN WIDGET (two DIFFERENT widgets — do not mix them up):');
    lines.push('  - study = the list of SUBJECTS and their chapters/syllabus content (what you are learning).');
    lines.push('  - weekplan = the weekly grid of which day you plan to study each subject, with a done tick.');
    var subs = _ensureStudy();
    lines.push('STUDY SUBJECTS (exact names — use one verbatim for addStudySyllabus.subject and as the subject for Study Plan actions):');
    if (!subs.length) lines.push('  (no subjects yet)');
    subs.forEach(function (s) {
      var n = 0; (s.chapters || []).forEach(function (c) { n += (c.items || []).length; });
      lines.push('  - "' + str(s.name) + '": ' + (s.chapters || []).length + ' chapters / ' + n + ' subtopics');
    });
    if (typeof _weekplanEnsure === 'function') {
      var wp = _weekplanEnsure();
      lines.push('STUDY PLAN (weekplan) — current week, subject names and tick state:');
      ['mon','tue','wed','thu','fri','sat','sun'].forEach(function (id) {
        var list = wp.days[id] || [];
        var entries = [];
        list.forEach(function (it) {
          if (!it || !it.tag) return;
          var match = null;
          for (var k = 0; k < subs.length; k++) if (str(subs[k].id) === str(it.tag)) { match = subs[k]; break; }
          entries.push(str(match ? match.name : it.tag) + (it.done ? ' [done]' : ''));
        });
        lines.push('  - ' + id + ': ' + (entries.length ? entries.join(', ') : '(empty)'));
      });
    }
    lines.push('EDITABLE TEXT YOU CAN ADD / EDIT / REMOVE (words only — never styling):');
    lines.push('  - existing: todos, today, goals, priorities, habits, notes (title/body), links (label/url), reading, homework, countdown, study (subjects + addStudySyllabus), weekplan');
    lines.push('  - birthdays: addWidgetItem{widget:"birthdays", text:"Mum", date:"1990-05-12"} — date MM-DD or YYYY-MM-DD');
    lines.push('  - exams: addWidgetItem{widget:"exams", text:"Biology final", date:"YYYY-MM-DD", tag?:"<subject>"}');
    lines.push('  - examTopics: addWidgetItem{widget:"examTopics", in:"<exact exam title>", text:"Cell division"} | completeWidgetItem / removeWidgetItem with match:"<topic>" (+ in:)');
    lines.push('  - flashcards: addWidgetItem{widget:"flashcards", deck:"<study subject name>", front:"...", back:"..."} | updateWidgetItem{match:"<front>", back?} | removeWidgetItem{match:"<front>"} (deck: optional)');
    lines.push('  - watchlist: addWidgetItem{widget:"watchlist", text:"Severance", kind:"series"|"film", eps?:9}');
    lines.push('  - worldclock: addWidgetItem{widget:"worldclock", text:"Europe/Paris"} (IANA name only) | removeWidgetItem{match:"Europe/Paris"}');
    lines.push('  - singles via setWidgetSetting: quote.text, quote.author, greeting.text, savings.name, currency.from/to/amount, github.username, budget.monthly, pomodoro.sessionMinutes, upcoming.days');
    lines.push('CURRENT GREETING: ' + (typeof hubContent.greeting === 'string' && hubContent.greeting ? hubContent.greeting : '(default)'));
    if (hubContent.quote && typeof hubContent.quote === 'object') {
      lines.push('CURRENT QUOTE: "' + str(hubContent.quote.text) + '" — ' + str(hubContent.quote.author));
    }
    return lines.join('\n');
  }

  /* Raw localStorage (bypassing the prefix/cloud shims) keeps the undo
     snapshot on this device only — it must never bloat the synced blob. */
  function rawGet(k) {
    try { if (typeof __origLS !== 'undefined' && __origLS.getItem) return __origLS.getItem(k); } catch (e) {}
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function rawSet(k, v) {
    try { if (typeof __origLS !== 'undefined' && __origLS.setItem) { __origLS.setItem(k, v); return true; } } catch (e) {}
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  }
  function backup() {
    if (!ready()) return false;
    try {
      var snap = { hub: JSON.parse(JSON.stringify(hubContent)), skin: _readHubSkin() };
      return rawSet(BACKUP_KEY, JSON.stringify(snap));
    } catch (e) { return false; }
  }
  function hasBackup() {
    try { return !!rawGet(BACKUP_KEY); } catch (e) { return false; }
  }
  function restore() {
    try {
      var raw = rawGet(BACKUP_KEY);
      if (!raw) return { ok: false, message: 'No backup found.' };
      var snap = JSON.parse(raw);
      if (!snap || !snap.hub) return { ok: false, message: 'Backup is unreadable.' };
      hubContent = snap.hub;
      saveHubContent();
      if (snap.skin) applyHubSkin(snap.skin, true);
      renderHubBento();
      return { ok: true, message: 'Hub canvas restored.' };
    } catch (e) { return { ok: false, message: 'Could not restore the backup.' }; }
  }

  window.HubAI = {
    available: ready,
    catalogString: function () { return TYPES.join(', '); },
    styleOptions: function (type) { var r = WIDGET_STYLES[type]; return r ? r.list.slice() : []; },
    skinOptions: function () { return HUB_SKINS.map(function (s) { return s.id; }); },
    context: context,
    apply: apply,
    backup: backup,
    hasBackup: hasBackup,
    restore: restore,
    subjectNames: function () { return ready() ? _ensureStudy().map(function (s) { return str(s.name); }) : []; },
    resolveSubject: function (name) {
      if (!ready()) return { name: '', state:'unavailable', reason: 'Hub data is not ready yet.' };
      var r = findSubject(name);
      return { name: r.match ? str(r.match.name) : '', state: r.state, reason: r.reason };
    }
  };
})();
