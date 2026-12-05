: 'good',
      title: 'Nothing urgent right now',
      why: 'Priorities and tasks are all clear',
      href: 'goals.html'
    });
  }
  return {
    greeting: hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening',
    items: items.slice(0, 5),
    total: items.length
  };
}

/* ─── Friends live · Supabase social snapshot ─────────────── */
var _frCache = null;
var _frBusy = false;
function _friendsLiveData() {
  if (_frCache) return _frCache;
  return { state: 'loading', friends: [], online: 0, pending: 0, unread: 0, signedOut: false };
}
function _friendsLiveRender(d) {
  if (!d || d.state === 'loading') {
    return '<div class="wf-loading"><span class="wf-spin"></span><span>Checking your circle…</span></div>';
  }
  if (d.state === 'signedout') {
    return '<div class="fr-empty"><span class="fr-empty-t">Not signed in</span>' +
      '<span class="fr-empty-s">Sign in to see who is around. The hub still works offline.</span>' +
      '<a class="fr-cta" href="login.html">Sign in</a></div>';
  }
  if (d.state === 'error') {
    return '<div class="wf-error"><span>Could not reach friends</span><button class="wf-btn" data-fr-refresh="1">Retry</button></div>';
  }
  if (!d.friends.length) {
    return '<div class="fr-empty"><span class="fr-empty-t">No friends yet</span>' +
      '<span class="fr-empty-s">Add someone with your friend code and they show up here.</span>' +
      '<a class="fr-cta" href="friends.html">Add a friend</a></div>';
  }
  var rows = d.friends.slice(0, 5).map(function(f) {
    var color = f.avatarColor || '#b4ccbc';
    var initial = String(f.displayName || '?').trim().charAt(0).toUpperCase() || '?';
    var on = f.status === 'online';
    return '<a class="fr-row" href="friends.html">' +
      '<span class="fr-av" style="background:' + escapeHtml(color) + '">' + escapeHtml(initial) +
        '<span class="fr-dot' + (on ? ' fr-dot-on' : '') + '"></span></span>' +
      '<span class="fr-main"><span class="fr-name">' + escapeHtml(f.displayName || 'Unknown') + '</span>' +
        '<span class="fr-status">' + escapeHtml(f.statusMessage || (on ? 'online' : 'offline')) + '</span></span>' +
      '<span class="fr-when">' + escapeHtml(f.lastSeen ? _wfRel(f.lastSeen) : '') + '</span>' +
    '</a>';
  }).join('');
  return '<div class="fr-stats">' +
      '<div class="fr-stat"><span class="fr-stat-val fr-on">' + d.online + '</span><span class="fr-stat-lbl">online</span></div>' +
      '<div class="fr-stat"><span class="fr-stat-val">' + d.friends.length + '</span><span class="fr-stat-lbl">friends</span></div>' +
      '<div class="fr-stat"><span class="fr-stat-val' + (d.pending ? ' fr-pend' : '') + '">' + d.pending + '</span><span class="fr-stat-lbl">requests</span></div>' +
    '</div>' +
    '<div class="fr-rows">' + rows + '</div>' +
    (d.pending ? '<a class="fr-banner" href="friends.html">' + d.pending + ' friend request' + (d.pending === 1 ? '' : 's') + ' waiting</a>' : '');
}
function _friendsLiveFetch(grid) {
  var hosts = (grid || document).querySelectorAll('[data-fr-host]');
  if (!hosts.length) return;
  if (_frCache) {
    hosts.forEach(function(h) { h.innerHTML = _friendsLiveRender(_frCache); });
    return;
  }
  if (_frBusy) return;
  var sb = (typeof getSupabaseDb === 'function') ? getSupabaseDb() : null;
  var me = (typeof getActiveUserId === 'function') ? getActiveUserId() : null;
  var setAll = function(d) {
    _frCache = d;
    hosts.forEach(function(h) { h.innerHTML = _friendsLiveRender(d); });
  };
  if (!sb || !me) { setAll({ state: 'signedout', friends: [], online: 0, pending: 0 }); return; }
  _frBusy = true;
  sb.from('friends').select('*').contains('users', [me]).then(function(res) {
    if (res.error) throw res.error;
    var rows = res.data || [];
    var ids = [];
    var pending = 0;
    rows.forEach(function(r) {
      if (r.status === 'pending') pending++;
      var other = (r.users || []).filter(function(u) { return u && u !== me; })[0];
      if (other) ids.push(other);
    });
    ids = ids.filter(function(v, i, a) { return a.indexOf(v) === i; });
    if (!ids.length) {
      _frBusy = false;
      setAll({ state: 'ok', friends: [], online: 0, pending: pending });
      return;
    }
    return sb.from('profiles_public').select('*').in('id', ids).then(function(pres) {
      if (pres.error) throw pres.error;
      var friends = (pres.data || []).map(function(p) {
        var m = (typeof mapProfileRow === 'function') ? mapProfileRow(p) : null;
        return m || { id: p.id, displayName: p.display_name || 'Unknown', status: 'offline' };
      }).sort(function(a, b) {
        if ((a.status === 'online') !== (b.status === 'online')) return a.status === 'online' ? -1 : 1;
        return String(a.displayName || '').localeCompare(String(b.displayName || ''));
      });
      _frBusy = false;
      setAll({
        state: 'ok',
        friends: friends,
        online: friends.filter(function(f) { return f.status === 'online'; }).length,
        pending: pending
      });
    });
  }).catch(function() {
    _frBusy = false;
    setAll({ state: 'error', friends: [], online: 0, pending: 0 });
  });
}

/* ─── BUBBLE DOCK (draggable add panel below canvas) ─── */
function renderBubbleDock(grid) {
  if (!grid) grid = document.querySelector('.bento-grid');
  if (!grid) return;
  var existing = document.querySelector('.bento-bubble-dock');
  if (existing) existing.remove();
  var dock = document.createElement('div');
  dock.className = 'bento-bubble-dock';
  dock.setAttribute('data-bubble-dock', '');
  var layout = normalizeBentoLayout(hubContent.bentoLayout, hubContent);
  var has = function(t) { return layout.some(function(i) { return i.t === t; }); };
  var labels = { goals:'Goals', images:'Images', priorities:'Priorities', quote:'Quote', todos:'To-Dos', today:'Today', notes:'Notes', links:'Links', progress:'Progress', clock:'Clock', weather:'Weather', calendar:'Calendar', timer:'Timer', alarm:'Alarm', pomodoro:'Pomodoro', spotify:'Spotify', strava:'Strava', flightradar:'FlightRadar24', 'sleep-score':'Sleep Score', headlines:'Headlines', countdown:'Countdown', homework:'Homework', study:'Study', weekplan:'Study Plan', upcoming:'Upcoming', streak:'Streak', budget:'Budget', airquality:'Air Quality', worldclock:'World Clock', savings:'Savings Goal', focuslog:'Focus Log', currency:'Currency', calculator:'Calculator', doodle:'Doodle', github:'GitHub', bmkgquake:'Earthquake', assistant:'Assistant', 'friends-live':'Friends', grades:'Grades', attendance:'Attendance', exams:'Exams', birthdays:'Birthdays', flashcards:'Flashcards', sleepdebt:'Sleep Debt', watchlist:'Watchlist', musicviz:'Visualiser', xp:'Level', money:'Money' };
  var blurbs = { goals:'Track goals with progress', priorities:'Top focus for today', todos:'Checklist for tasks', today:'Tasks due today', progress:'Week completion chart', homework:'Assignments + due dates', study:'Subjects + chapters', weekplan:'Your Study subjects, planned across the week', spotify:'Music playlist', strava:'Activity embed', flightradar:'Live flights map', images:'Photo widget', clock:'Time + date', weather:'Temp + forecast', calendar:'Month mini calendar', timer:'Countdown / stopwatch', alarm:'Alarms with sound + snooze', pomodoro:'Focus sessions', 'sleep-score':'Last night score', headlines:'Top world news', countdown:'Days to event', quote:'Weekly inspiration', notes:'Quick notes', links:'Favorite links', upcoming:'Next tasks on your schedule', streak:'Consecutive activity days', budget:'Monthly spend vs budget', airquality:'AQI, pollutants + UV', worldclock:'Times around the world', savings:'Progress toward a savings target', focuslog:'Track focused minutes per day', currency:'Live exchange rates', calculator:'Quick math with a keypad', doodle:'Quick sketch pad', github:'GitHub profile + repo stats', bmkgquake:'Latest quake from BMKG live feed', assistant:'What to do next, from your own data', 'friends-live':'Who is online in your circle', grades:'Subject averages + what you need next', attendance:'Present, late, absent + absences left', exams:'Countdown + syllabus checklist', birthdays:'Upcoming birthdays you track', flashcards:'Spaced-repetition vocab cards', sleepdebt:'How much sleep you owe this week', watchlist:'Films and series you are watching', musicviz:'Bars that react to sound', xp:'Your level and experience points', money:'Piggy bank and wallet in one' };
  var categories = [
    { name:'Productivity', short:'Productivity', types:['goals','priorities','todos','today','upcoming','streak','focuslog','progress','assistant'] },
    { name:'Study', short:'Study', types:['homework','study','weekplan','grades','attendance','exams','flashcards'] },
    { name:'Wellness', short:'Wellness', types:['sleep-score','sleepdebt','airquality','strava'] },
    { name:'Finance', short:'Finance', types:['budget','savings','currency','money'] },
    { name:'Utilities', short:'Utilities', types:['clock','worldclock','weather','calendar','bmkgquake','timer','alarm','pomodoro','countdown','calculator'] },
    { name:'Media', short:'Media', types:['spotify','flightradar','images','headlines','watchlist','musicviz'] },
    { name:'Content', short:'Content', types:['quote','notes','links'] },
    { name:'Social', short:'Social', types:['friends-live','birthdays','github'] },
    { name:'Fun', short:'Fun', types:['xp','doodle'] }
  ];
  var _ciHead = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
  var catIcons = {
    all: _ciHead + '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    Productivity: _ciHead + '<rect x="3" y="4" width="18" height="16" rx="2"/><polyline points="8 12 11 15 16 9"/></svg>',
    Wellness: _ciHead + '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
    Media: _ciHead + '<circle cx="12" cy="12" r="9"/><polygon points="10 8 16 12 10 16 10 8"/></svg>',
    Finance: _ciHead + '<circle cx="12" cy="12" r="9"/><path d="M12 6.5v11M14.8 9.2c-.6-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.9-2.8 2.3 0 3.2 5.6 1.6 5.6 4.9 0 1.4-1.2 2.3-2.8 2.3-1.2 0-2.2-.5-2.8-1.4"/></svg>',
    Utilities: _ciHead + '<line x1="4" y1="7" x2="20" y2="7"/><circle cx="15" cy="7" r="2"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="17" r="2"/></svg>',
    Content: _ciHead + '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/></svg>',
    Social: _ciHead + '<path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    Study: _ciHead + '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12.5V17c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/></svg>',
    Fun: _ciHead + '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 17l.7 1.8L21.5 19.5l-1.8.7L19 22l-.7-1.8L16.5 19.5l1.8-.7z"/></svg>'
  };
  function dockItemMatches(t, q) {
    if (!q) return true;
    var lbl = (labels[t] || t).toLowerCase();
    return lbl.indexOf(q) !== -1 || t.toLowerCase().indexOf(q) !== -1 || (blurbs[t] || '').toLowerCase().indexOf(q) !== -1;
  }
  function applyFilters() {
    var rawQ = (dock.querySelector('.bds-input') || {}).value || '';
    var q = String(rawQ).toLowerCase().trim();
    if (!dock._dockCat) {
      var anyBox = false;
      var allHits = [];
      categories.forEach(function(cat) {
        cat.types.forEach(function(t) { if (dockItemMatches(t, q)) allHits.push(t); });
      });
      catsEl.querySelectorAll('[data-dock-catbox]').forEach(function(box) {
        if (box.dataset.dockCatbox === 'all') {
          var showAll = !q || 'all'.indexOf(q) !== -1 || allHits.length > 0;
          box.style.display = showAll ? '' : 'none';
          if (showAll) anyBox = true;
          var cntAll = box.querySelector('.bdc-count');
          if (cntAll) cntAll.textContent = q ? allHits.length + ' found' : totalTypes + ' widgets';
          return;
        }
        var cat = null;
        for (var ci = 0; ci < categories.length; ci++) {
          if (categories[ci].name === box.dataset.dockCatbox) cat = categories[ci];
        }
        if (!cat) return;
        var hits = cat.types.filter(function(t) { return dockItemMatches(t, q); });
        var show = !q || cat.name.toLowerCase().indexOf(q) !== -1 || hits.length > 0;
        box.style.display = show ? '' : 'none';
        if (show) anyBox = true;
        var cnt = box.querySelector('.bdc-count');
        if (cnt) cnt.textContent = q ? hits.length + ' found' : cat.types.length + ' widgets';
      });
      var catsEmpty = catsEl.querySelector('[data-cats-empty]');
      if (catsEmpty) catsEmpty.style.display = anyBox ? 'none' : '';
    } else {
      var anyTile = false;
      dock.querySelectorAll('[data-dock-section]').forEach(function(sec) {
        if (sec.dataset.dockSection !== dock._dockCat) { sec.style.display = 'none'; return; }
        var secVis = false;
        sec.querySelectorAll('[data-dock-item-type]').forEach(function(it) {
          var show = dockItemMatches(it.dataset.dockItemType, q);
          it.style.display = show ? '' : 'none';
          if (show) secVis = true;
        });
        sec.style.display = secVis ? '' : 'none';
        if (secVis) anyTile = true;
      });
      var gridEmpty = widgetGrid.querySelector('[data-dock-empty]');
      if (gridEmpty) gridEmpty.style.display = anyTile ? 'none' : '';
    }
  }
  function dockRestoreTiles() {
    widgetGrid.querySelectorAll('[data-dock-item-type]').forEach(function(it) {
      if (it._homeSec && it.parentNode !== it._homeSec) it._homeSec.appendChild(it);
    });
  }
  function dockCollectAll() {
    dockRestoreTiles();
    var all = null;
    widgetGrid.querySelectorAll('[data-dock-section]').forEach(function(s) {
      if (s.dataset.dockSection === 'all') all = s;
    });
    if (!all) return;
    categories.forEach(function(cat) {
      var sec = null;
      widgetGrid.querySelectorAll('[data-dock-section]').forEach(function(s) {
        if (s.dataset.dockSection === cat.name) sec = s;
      });
      if (!sec) return;
      sec.querySelectorAll('[data-dock-item-type]').forEach(function(it) {
        all.appendChild(it);
      });
    });
  }
  function dockShowCats() {
    dock._dockCat = null;
    dockRestoreTiles();
    catsEl.style.display = '';
    subhead.style.display = 'none';
    widgetGrid.style.display = 'none';
    applyFilters();
  }
  function dockShowCat(name) {
    dock._dockCat = name;
    if (name === 'all') dockCollectAll(); else dockRestoreTiles();
    catsEl.style.display = 'none';
    subhead.style.display = '';
    widgetGrid.style.display = '';
    var t = subhead.querySelector('[data-subhead-title]');
    if (t) t.textContent = name === 'all' ? 'All widgets' : name;
    applyFilters();
  }

  function isPlacedType(t) { return t === 'images' ? false : has(t); }

  // Keeps the "already added" state in sync without rebuilding the dock
  // (rebuilding would drop the search text, the active filter and the animation)
  function updatePlacedStates() {
    if (!widgetGrid) return;
    var live = normalizeBentoLayout(hubContent.bentoLayout, hubContent);
    widgetGrid.querySelectorAll('[data-dock-item-type]').forEach(function(it) {
      var t = it.dataset.dockItemType;
      var on = t === 'images' ? false : live.some(function(i) { return i.t === t; });
      it.classList.toggle('placed', on);
      it.title = on ? labels[t] + ' — already on canvas' : 'Click to add ' + labels[t] + ' • or drag onto canvas';
      var badge = it.querySelector('.bdi-added');
      if (badge) badge.style.display = on ? '' : 'none';
    });
  }
  dock._dockSync = updatePlacedStates;

  // Top bar: search + filter pills + close
  var topbar = document.createElement('div');
  topbar.className = 'bubble-dock-topbar';

  var searchWrap = document.createElement('div');
  searchWrap.className = 'bubble-dock-search';
  var searchIcon = document.createElement('span');
  searchIcon.className = 'bds-icon';
  searchIcon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  var searchInput = document.createElement('input');
  searchInput.className = 'bds-input';
  searchInput.placeholder = 'Search widgets…';
  searchInput.type = 'text';
  searchInput.setAttribute('data-dock-search', '');
  searchWrap.appendChild(searchIcon);
  searchWrap.appendChild(searchInput);
  topbar.appendChild(searchWrap);

  dock.title = 'Click to add • Drag to place • Drop here to remove';
  var body = document.createElement('div');
  body.className = 'bubble-dock-body';

  var catsEl = document.createElement('div');
  catsEl.className = 'bubble-dock-cats';
  var totalTypes = 0;
  categories.forEach(function(cat) { totalTypes += cat.types.length; });
  var allBox = document.createElement('button');
  allBox.type = 'button';
  allBox.className = 'bdc-box';
  allBox.dataset.dockCatbox = 'all';
  allBox.title = 'All widgets';
  allBox.innerHTML = '<span class="bdc-ico">' + catIcons.all + '</span><span class="bdc-name">All</span><span class="bdc-count">' + totalTypes + ' widgets</span>';
  allBox.addEventListener('click', function() { dockShowCat('all'); });
  catsEl.appendChild(allBox);
  categories.forEach(function(cat) {
    var box = document.createElement('button');
    box.type = 'button';
    box.className = 'bdc-box';
    box.dataset.dockCatbox = cat.name;
    box.title = cat.name;
    box.innerHTML = '<span class="bdc-ico">' + (catIcons[cat.name] || '') + '</span><span class="bdc-name">' + cat.short + '</span><span class="bdc-count">' + cat.types.length + ' widgets</span>';
    box.addEventListener('click', function() { dockShowCat(cat.name); });
    catsEl.appendChild(box);
  });
  var catsEmpty = document.createElement('div');
  catsEmpty.className = 'bubble-dock-empty';
  catsEmpty.setAttribute('data-cats-empty', '');
  catsEmpty.textContent = 'No categories match your search.';
  catsEmpty.style.display = 'none';
  catsEl.appendChild(catsEmpty);
  body.appendChild(catsEl);

  var subhead = document.createElement('div');
  subhead.className = 'bubble-dock-subhead';
  subhead.style.display = 'none';
  subhead.innerHTML = '<button type="button" class="bds-back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg><span>Categories</span></button><span class="bds-sub-title" data-subhead-title></span>';
  subhead.querySelector('.bds-back').addEventListener('click', dockShowCats);
  body.appendChild(subhead);

  var closeBtn = document.createElement('button');
  closeBtn.className = 'bubble-dock-close';
  closeBtn.innerHTML = '\u00d7';
  closeBtn.title = 'Close dock';
  closeBtn.addEventListener('click', function() { _dockManuallyClosed = true; dock.remove(); });

  var doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'bubble-dock-done';
  doneBtn.title = 'Done editing';
  doneBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg><span>Done</span>';
  doneBtn.addEventListener('click', function() { toggleHubEdit(false); });
  topbar.appendChild(doneBtn);
  topbar.appendChild(closeBtn);

  dock.appendChild(topbar);

  var widgetGrid = document.createElement('div');
  widgetGrid.className = 'bubble-dock-grid';
  widgetGrid.setAttribute('data-dock-items', '');
  widgetGrid.style.display = 'none';

  categories.forEach(function(cat) {
    var section = document.createElement('div');
    section.className = 'bubble-dock-section';
    section.dataset.dockSection = cat.name;
    section.style.display = 'none';
    cat.types.forEach(function(t) {
      var placed = isPlacedType(t);
      var item = document.createElement('div');
      item.className = 'bubble-dock-item' + (placed ? ' placed' : '');
      item.dataset.bubbleDockType = t;
      item.dataset.dockItemType = t;
      item.dataset.dockCategory = cat.name;
      item.dataset.dockLabel = labels[t];
      item.title = placed ? labels[t] + ' — already on canvas' : 'Click to add ' + labels[t] + ' • or drag onto canvas';
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', placed ? '-1' : '0');
      var icon = document.createElement('span');
      icon.className = 'bdi-icon';
      icon.innerHTML = bubbleTypeIcon(t);
      var label = document.createElement('span');
      label.className = 'bdi-label';
      label.textContent = labels[t];
      var badge = document.createElement('span');
      badge.className = 'bdi-added';
      badge.textContent = '✓ Added';
      badge.style.display = placed ? '' : 'none';
      item.appendChild(icon);
      item.appendChild(label);
      item.appendChild(badge);
      /* TEMPORARY six-style marker */
      if (_widgetHasSixStyles(t)) { item.classList.add('six-done'); item.title = labels[t] + ' — six styles'; }
      item.addEventListener('click', function(ev) {
        if (item.classList.contains('placed')) return;
        if (ev.target.closest('input,select,textarea')) return;
        addBubbleTypes([t]);
      });
      item.addEventListener('keydown', function(ev) {
        if ((ev.key === 'Enter' || ev.key === ' ') && !item.classList.contains('placed')) {
          ev.preventDefault();
          addBubbleTypes([t]);
        }
      });
      item._homeSec = section;
      section.appendChild(item);
    });
    widgetGrid.appendChild(section);
  });

  var allSection = document.createElement('div');
  allSection.className = 'bubble-dock-section';
  allSection.dataset.dockSection = 'all';
  allSection.style.display = 'none';
  widgetGrid.appendChild(allSection);

  var gridEmpty = document.createElement('div');
  gridEmpty.className = 'bubble-dock-empty';
  gridEmpty.setAttribute('data-dock-empty', '');
  gridEmpty.textContent = 'No widgets match your search.';
  gridEmpty.style.display = 'none';
  widgetGrid.appendChild(gridEmpty);

  body.appendChild(widgetGrid);
  dock.appendChild(body);

  dock._dockCat = null;

  searchInput.addEventListener('input', applyFilters);

  grid.parentNode.insertBefore(dock, grid.nextSibling);
  initBubbleDockDrag(dock);
}

var _dockManuallyClosed = false;

// Refreshes the widget dock in place (or builds it if missing).
// The dock is the only "add widget" entry point, so it must stay accurate
// after deletes, duplicates, undo/redo and any other canvas mutation.
function syncBubbleDock(grid) {
  if (!grid) grid = document.querySelector('.bento-grid');
  var dock = document.querySelector('.bento-bubble-dock[data-bubble-dock]');
  if (!dock) {
    if (_dockManuallyClosed || !grid) return;
    renderBubbleDock(grid);
    return;
  }
  if (typeof dock._dockSync === 'function') dock._dockSync();
}

function initBubbleDockDrag(dock) {
  if (!dock) dock = document.querySelector('.bento-bubble-dock[data-bubble-dock]');
  if (!dock || dock._dockDragWired) return;
  dock._dockDragWired = true;
  _dockGrid = document.querySelector('.bento-grid');

  dock.addEventListener('mousedown', function(e) {
    var item = e.target.closest('.bubble-dock-item');
    if (!item || item.classList.contains('placed') || e.button !== 0) return;
    e.preventDefault();
    _startDockDrag(e, item);
  });
  dock.addEventListener('touchstart', function(e) {
    var item = e.target.closest('.bubble-dock-item');
    if (!item || item.classList.contains('placed') || e.touches.length !== 1) return;
    e.preventDefault();
    _startDockDrag(e, item, true);
  });

  function _defWidgetSize(type) {
    var defSizes = {
      goals:{w:280,h:420},priorities:{w:280,h:320},todos:{w:280,h:320},today:{w:280,h:320},
      progress:{w:280,h:240},clock:{w:280,h:160},
      weather:{w:280,h:260},calendar:{w:280,h:300},timer:{w:280,h:180},
      pomodoro:{w:280,h:180},spotify:{w:280,h:420},strava:{w:280,h:420},
      flightradar:{w:280,h:420},quote:{w:280,h:220},notes:{w:280,h:240},
      links:{w:280,h:240},images:{w:280,h:210},'sleep-score':{w:280,h:280},headlines:{w:280,h:260},
      countdown:{w:280,h:280},
      text:{w:280,h:160},homework:{w:280,h:320},study:{w:280,h:420},
      weekplan:{w:280,h:400},
      bmkgquake:{w:280,h:300},assistant:{w:280,h:360},'friends-live':{w:280,h:320},
      grades:{w:280,h:340},attendance:{w:280,h:380},exams:{w:280,h:380},
      birthdays:{w:280,h:300},flashcards:{w:280,h:300},
      sleepdebt:{w:280,h:280},watchlist:{w:280,h:320},musicviz:{w:280,h:200},
      xp:{w:280,h:220},money:{w:280,h:240}
    };
    return defSizes[type] || {w:280,h:280};
  }

  function _getGhostSize(type) {
    var d = _defWidgetSize(type);
    var maxGW = 140, maxGH = 150;
    var scale = Math.min(maxGW / d.w, maxGH / d.h, 1);
    return { w:Math.round(d.w * scale), h:Math.round(d.h * scale) };
  }

  function _startDockDrag(e, item, isTouch) {
    var pos = isTouch ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : { x: e.clientX, y: e.clientY };
    var type = item.dataset.bubbleDockType;
    var rect = item.getBoundingClientRect();
    var defSize = _defWidgetSize(type);
    var itemW = defSize.w;
    var itemH = defSize.h;
    var ghostSize = _getGhostSize(type);
    _dockGhost = document.createElement('div');
    _dockGhost.className = 'bubble-dock-ghost';
    _dockGhost.style.width = ghostSize.w + 'px';
    _dockGhost.style.height = ghostSize.h + 'px';
    _dockGhost.innerHTML = '<div class="bdg-icon">' + bubbleTypeIcon(type) + '</div><span class="bdg-label">' + (item.dataset.dockLabel || type) + '</span><span class="bdg-dim">' + itemW + ' \u00D7 ' + itemH + '</span>';
    var offX = pos.x - rect.left;
    var offY = pos.y - rect.top;
    _dockGhost.style.left = (pos.x - offX - ghostSize.w / 2 + rect.width / 2) + 'px';
    _dockGhost.style.top = (pos.y - offY - ghostSize.h / 2 + rect.height / 2) + 'px';
    document.body.appendChild(_dockGhost);
    _dockDropPreview = document.createElement('div');
    _dockDropPreview.className = 'bubble-drop-preview';
    _dockDropPreview.style.display = 'none';
    if (_dockGrid) _dockGrid.appendChild(_dockDropPreview);
    _dockDragData = { type: type, offsetX: offX, offsetY: offY, itemWidth: itemW, itemHeight: itemH };
  }

  if (!_dockDragGlobalWired) {
    _dockDragGlobalWired = true;
    function _dockMove(pos, gridRect) {
      if (!_dockDragData || !_dockGhost || !_dockDropPreview || !_dockGrid) return;
      _dockGhost.style.left = (pos.x - _dockDragData.offsetX) + 'px';
      _dockGhost.style.top = (pos.y - _dockDragData.offsetY) + 'px';
      var isOverGrid = pos.x >= gridRect.left && pos.x <= gridRect.right && pos.y >= gridRect.top && pos.y <= gridRect.bottom;
      if (isOverGrid) {
        var relX = pos.x - gridRect.left - _dockDragData.itemWidth / 2;
        var relY = pos.y - gridRect.top - _dockDragData.itemHeight / 2;
        var snappedX = Math.max(0, Math.min(snap(relX), gridRect.width - _dockDragData.itemWidth));
        var snappedY = Math.max(0, Math.min(snap(relY), gridRect.height - _dockDragData.itemHeight));
        _dockDropPreview.style.display = 'block';
        _dockDropPreview.style.left = snappedX + 'px';
        _dockDropPreview.style.top = snappedY + 'px';
        _dockDropPreview.style.width = _dockDragData.itemWidth + 'px';
        _dockDropPreview.style.height = _dockDragData.itemHeight + 'px';
        _dockGhost.classList.add('bdg-over-grid');
      } else {
        _dockDropPreview.style.display = 'none';
        _dockGhost.classList.remove('bdg-over-grid');
      }
    }
    function _dockEnd() {
      if (!_dockDragData || !_dockGhost) return;
      var placed = false;
      if (_dockGrid && _dockDropPreview && _dockDropPreview.style.display !== 'none') {
        var x = parseInt(_dockDropPreview.style.left) || 0;
        var y = parseInt(_dockDropPreview.style.top) || 0;
        addBubbleTypes([_dockDragData.type], { x: x, y: y });
        placed = true;
      }
      if (_dockGhost && _dockGhost.parentNode) _dockGhost.parentNode.removeChild(_dockGhost);
      if (_dockDropPreview && _dockDropPreview.parentNode) _dockDropPreview.parentNode.removeChild(_dockDropPreview);
      _dockGhost = null; _dockDropPreview = null; _dockDragData = null;
      if (placed) {
        var grid2 = document.querySelector('.bento-grid');
        if (grid2) syncBubbleDock(grid2);
      }
    }

    document.addEventListener('mousemove', function(e) {
      var gridRect = _dockGrid ? _dockGrid.getBoundingClientRect() : null;
      if (!gridRect) return;
      _dockMove({ x: e.clientX, y: e.clientY }, gridRect);
    });
    document.addEventListener('touchmove', function(e) {
      if (!_dockDragData || e.touches.length !== 1) return;
      e.preventDefault();
      var gridRect = _dockGrid ? _dockGrid.getBoundingClientRect() : null;
      if (!gridRect) return;
      _dockMove({ x: e.touches[0].clientX, y: e.touches[0].clientY }, gridRect);
    }, { passive: false });

    document.addEventListener('mouseup', _dockEnd);
    document.addEventListener('touchend', _dockEnd);
  }
}
/* ─── HIDE popup ───────────────────────────── */
/* ─── Gallery ──────────────────────────────── */let _galleryPopupOpen = false;

function showGalleryPopup(idx, anchor) {
  if (_galleryPopupOpen) { document.querySelector('.hub-edit-popup')?.remove(); _galleryPopupOpen = false; return; }
  const card = hubContent.gallery[idx];
  const popup = document.createElement('div');
  popup.className = 'hub-edit-popup';
  popup.innerHTML = `
    <input type="text" id="gpLabel" value="${escapeHtml(card.label)}" placeholder="Label">
    <input type="text" id="gpDesc" value="${escapeHtml(card.desc)}" placeholder="Description">
    <input type="text" id="gpHref" value="${escapeHtml(card.href)}" placeholder="Link URL">
    <input type="text" id="gpColor" value="${escapeHtml(card.color)}" placeholder="Accent color (CSS var)">
    <div class="hub-edit-popup-actions">
      <button class="cancel" id="gpCancel">Cancel</button>
      <button class="primary" id="gpSave">Save</button>
    </div>
  `;
  document.body.appendChild(popup);
  _galleryPopupOpen = true;
  const rect = anchor.getBoundingClientRect();
  popup.style.top = Math.min(rect.bottom + 4, window.innerHeight - 260) + 'px';
  popup.style.right = '24px';

  document.getElementById('gpCancel')?.addEventListener('click', () => { popup.remove(); _galleryPopupOpen = false; });
  document.getElementById('gpSave')?.addEventListener('click', () => {
    hubContent.gallery[idx] = {
      label: document.getElementById('gpLabel')?.value || card.label,
      desc: document.getElementById('gpDesc')?.value || card.desc,
      href: document.getElementById('gpHref')?.value || card.href,
      icon: card.icon,
      color: document.getElementById('gpColor')?.value || card.color,
      bg: card.bg
    };
    saveHubContent();
    popup.remove();
    _galleryPopupOpen = false;
  });
}

/* ─── Event wiring ─────────────────────────── */
var _hubEditEventsWired = false;
function setupHubEditEvents() {
  if (_hubEditEventsWired) return;
  _hubEditEventsWired = true;
  document.getElementById('hubEditToggle')?.addEventListener('click', toggleHubEdit);


  // Hub FAB speed-dial
  const _fabMain = document.getElementById('hubAccessMain');
  if (_fabMain && !_fabMain.dataset._fabWired) {
    _fabMain.dataset._fabWired = '1';
    _fabMain.addEventListener('click', toggleHubAccess);
    document.getElementById('hubFabCustomize')?.addEventListener('click', function() { toggleHubAccess(); toggleHubEdit(); });
    document.getElementById('hubFabSnapshot')?.addEventListener('click', function() { toggleHubAccess(); setTimeout(captureHubSnapshot, 200); });
    document.getElementById('hubFabGuide')?.addEventListener('click', function() { toggleHubAccess(); showCanvasGuide(); });
    document.getElementById('hubFabStyle')?.addEventListener('click', function() { toggleHubAccess(); showStylePanel(); });
  }
  document.addEventListener('click', function(e) {
    const hub = document.getElementById('hubAccessHub');
    if (hub && !hub.contains(e.target)) {
      document.getElementById('hubAccessItems')?.classList.remove('open');
      document.getElementById('hubAccessMain')?.classList.remove('open');
    }
  });

  document.addEventListener('blur', function(e) {
    const span = e.target.closest('[data-edit]');
    if (!span) return;
    if (!hubEditMode) return;
    if (!span.textContent.trim()) span.innerHTML = '';
    const field = span.dataset.edit;
    const idx = parseInt(span.dataset.idx);
    if (field === 'goals' && !isNaN(idx)) {
      hubContent.goals[idx] = span.textContent.trim();
      saveHubContent();
    } else if (field === 'priorities' && !isNaN(idx)) {
      hubContent.priorities[idx] = span.textContent.trim();
      saveHubContent();
    } else if (field === 'todos' && !isNaN(idx)) {
      hubContent.todos[idx].text = span.textContent.trim();
      saveHubContent();
    } else if (field === 'todayTodos' && !isNaN(idx)) {
      var _ttl = _todayTodosItems();
      if (_ttl[idx]) { _ttl[idx].text = span.textContent.trim(); saveHubContent(); }
    } else if (field === 'today') {
      var _ett = span.dataset.tid;
      if (_ett && typeof getTask === 'function' && typeof updateTask === 'function' && getTask(_ett)) updateTask(_ett, { title: span.textContent.trim() });
    } else if (field === 'links-label' && !isNaN(idx)) {
      hubContent.links[idx].label = span.textContent.trim();
      saveHubContent();
    } else if (field === 'links-url' && !isNaN(idx)) {
      hubContent.links[idx].url = span.textContent.trim();
      saveHubContent();
    } else if (field === 'homework' && !isNaN(idx)) {
      hubContent.homework[idx].text = span.textContent.trim();
      saveHubContent();
    } else if (field === 'study-subject') {
      var _ss = _findStudy(span.dataset.sid);
      if (_ss.sj) { _ss.sj.name = span.textContent.trim(); saveHubContent(); }
    } else if (field === 'study-chapter') {
      var _sc = _findStudy(span.dataset.sid, span.dataset.cid);
      if (_sc.ch) { _sc.ch.name = span.textContent.trim(); saveHubContent(); }
    } else if (field === 'study-item') {
      var _si = _findStudy(span.dataset.sid, span.dataset.cid, span.dataset.iid);
      if (_si.it) { _si.it.text = span.textContent.trim(); saveHubContent(); }
    }
  }, true);

  document.querySelector('.bento-grid')?.addEventListener('blur', function(e) {
    const q = e.target.closest('.w-quote-text');
    if (!q || !hubEditMode) return;
    hubContent.quote.text = q.textContent.trim().replace(/^["\u201C]|["\u201D]$/g, '');
    saveHubContent();
  }, true);

  document.querySelector('.bento-grid')?.addEventListener('blur', function(e) {
    const el = e.target.closest('[data-save]');
    if (!el || !hubEditMode) return;
    const field = el.dataset.save;
    if (field === 'notes') {
      hubContent.notes = el.textContent.trim();
      saveHubContent();
    } else if (field === 'text') {
      var textUid = el.dataset.textUid;
      if (textUid) {
        var layout = normalizeBentoLayout(hubContent.bentoLayout, hubContent);
        var item = layout.find(function(i) { return i.uid === textUid; });
        if (item) {
          item.text = el.textContent.trim();
          hubContent.bentoLayout = layout;
          saveHubContent();
        }
      }
    }
  }, true);

  document.getElementById('hubGreeting')?.addEventListener('blur', function() {
    if (!hubEditMode) return;
    hubContent.greeting = this.textContent.trim();
    hubContent.greeting = hubContent.greeting === 'Good morning' || hubContent.greeting === 'Good afternoon' || hubContent.greeting === 'Good evening' ? '' : hubContent.greeting;
    saveHubContent();
  });

  var _todoDragIdx = null;
  var _ttDragIdx = null;
  document.querySelector('.bento-grid')?.addEventListener('dragstart', function(e) {
    var tth = e.target.closest('[data-tt-drag]');
    if (tth) {
      _ttDragIdx = parseInt(tth.dataset.ttDrag);
      _todoDragIdx = null;
      e.dataTransfer.effectAllowed = 'move';
      return;
    }
    var handle = e.target.closest('[data-todo-drag]');
    if (!handle) return;
    _todoDragIdx = parseInt(handle.dataset.todoDrag);
    _ttDragIdx = null;
    e.dataTransfer.effectAllowed = 'move';
  });
  document.querySelector('.bento-grid')?.addEventListener('dragover', function(e) {
    var item = e.target.closest('.w-item[data-idx]');
    if (item && !item.querySelector('[data-edit="todayTodos"]') && item.querySelector('[data-tt-toggle]')) { /* today row */ }
    if ((_todoDragIdx === null && _ttDragIdx === null) || !item) return;
    if (_ttDragIdx !== null && !item.querySelector('[data-edit="todayTodos"]')) return;
    if (_todoDragIdx !== null && item.querySelector('[data-edit="todayTodos"]')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('.w-item.drag-over').forEach(function(el) { el.classList.remove('drag-over'); });
    item.classList.add('drag-over');
  });
  document.querySelector('.bento-grid')?.addEventListener('drop', function(e) {
    var item = e.target.closest('.w-item[data-idx]');
    if (!item) { _todoDragIdx = null; _ttDragIdx = null; return; }
    if (_ttDragIdx !== null) {
      if (!item.querySelector('[data-edit="todayTodos"]')) { _ttDragIdx = null; return; }
      e.preventDefault();
      var toTt = parseInt(item.dataset.idx);
      if (toTt !== _ttDragIdx) {
        var tarr = _todayTodosItems();
        var tmoved = tarr.splice(_ttDragIdx, 1)[0];
        tarr.splice(toTt, 0, tmoved);
        saveHubContent();
        renderHubBento();
      }
      _ttDragIdx = null;
      document.querySelectorAll('.w-item.drag-over').forEach(function(el) { el.classList.remove('drag-over'); });
      return;
    }
    if (_todoDragIdx === null) return;
    if (item.querySelector('[data-edit="todayTodos"]')) { _todoDragIdx = null; return; }
    e.preventDefault();
    var toIdx = parseInt(item.dataset.idx);
    if (toIdx !== _todoDragIdx) {
      var arr = hubContent.todos;
      var moved = arr.splice(_todoDragIdx, 1)[0];
      arr.splice(toIdx, 0, moved);
      saveHubContent();
      renderHubBento();
    }
    _todoDragIdx = null;
    document.querySelectorAll('.w-item.drag-over').forEach(function(el) { el.classList.remove('drag-over'); });
  });
  document.querySelector('.bento-grid')?.addEventListener('dragend', function(e) {
    if (_todoDragIdx !== null || _ttDragIdx !== null) {
      _todoDragIdx = null;
      _ttDragIdx = null;
      document.querySelectorAll('.w-item.drag-over').forEach(function(el) { el.classList.remove('drag-over'); });
    }
  });

  var _stDragId = null;
  function _stClearDropMarks() {
    document.querySelectorAll('.w-st-drop-before,.w-st-drop-after,.w-st-dragging').forEach(function(el) { el.classList.remove('w-st-drop-before'); el.classList.remove('w-st-drop-after'); el.classList.remove('w-st-dragging'); });
  }
  document.querySelector('.bento-grid')?.addEventListener('dragstart', function(e) {
    var handle = e.target.closest('[data-st-drag]');
    if (!handle) return;
    _stDragId = handle.dataset.stDrag;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', _stDragId); } catch (err) {}
    var leaf = handle.closest('.w-st-leaf');
    if (leaf) leaf.classList.add('w-st-dragging');
  });
  document.querySelector('.bento-grid')?.addEventListener('dragover', function(e) {
    if (!_stDragId) return;
    var leaf = e.target.closest('.w-st-leaf[data-st-leaf]');
    var zone = e.target.closest('[data-st-drop-chap]');
    if (!leaf && !zone) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    _stClearDropMarks();
    if (leaf && leaf.dataset.stLeaf !== _stDragId) {
      var r = leaf.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) leaf.classList.add('w-st-drop-before');
      else leaf.classList.add('w-st-drop-after');
    }
  });
  document.querySelector('.bento-grid')?.addEventListener('drop', function(e) {
    if (!_stDragId) return;
    var leaf = e.target.closest('.w-st-leaf[data-st-leaf]');
    var zone = e.target.closest('[data-st-drop-chap]');
    if (!leaf && !zone) { _stDragId = null; _stClearDropMarks(); return; }
    var leafId = leaf ? leaf.dataset.stLeaf : null;
    var zoneId = zone ? zone.dataset.stDropChap : null;
    if (leafId && leafId === _stDragId) { _stDragId = null; _stClearDropMarks(); return; }
    e.preventDefault();
    var before = false;
    if (leaf && leafId) {
      var r = leaf.getBoundingClientRect();
      before = e.clientY < r.top + r.height / 2;
    }
    if (_moveStudyItem(_stDragId, leafId, zoneId, before)) {
      saveHubContent();
      renderHubBento();
    }
    _stDragId = null;
    _stClearDropMarks();
  });
  document.querySelector('.bento-grid')?.addEventListener('dragend', function(e) {
    if (_stDragId !== null) {
      _stDragId = null;
      _stClearDropMarks();
    }
  });

  document.querySelector('.bento-grid')?.addEventListener('click', function(e) {
    if (e.target.closest('.bento-bubble[data-suppress-click]')) return;
    const alarmToggle = e.target.closest('[data-alarm-toggle]');
    if (alarmToggle) {
      var _arow = alarmToggle.closest('[data-alarm-id]');
      var _abub = alarmToggle.closest('.bento-bubble');
      var _auid = _abub ? _abub.dataset.bubble : null;
      var _aid = _arow ? _arow.dataset.alarmId : null;
      var _apitem = _auid ? _alarmItem(_auid) : null;
      var _alist = _alarmList(_apitem);
      var _a = null;
      for (var _ai3 = 0; _ai3 < _alist.length; _ai3++) { if (_alist[_ai3].id === _aid) _a = _alist[_ai3]; }
      if (_a) {
        _a.enabled = _a.enabled === false ? true : false;
        if (_a.enabled !== false && _a.lastFired === _hubTodayKey()) _a.lastFired = '';
        _alarmPersist(_auid, _alist);
        renderHubBento();
      }
      return;
    }
    const alarmDel = e.target.closest('[data-alarm-del]');
    if (alarmDel) {
      var _drow = alarmDel.closest('[data-alarm-id]');
      var _dbub = alarmDel.closest('.bento-bubble');
      var _duid = _dbub ? _dbub.dataset.bubble : null;
      var _did = _drow ? _drow.dataset.alarmId : null;
      var _dpitem = _duid ? _alarmItem(_duid) : null;
      var _dlist = _alarmList(_dpitem).filter(function(x) { return x.id !== _did; });
      _alarmPersist(_duid, _dlist);
      renderHubBento();
      return;
    }
    const alarmAdd = e.target.closest('[data-alarm-add]');
    if (alarmAdd) {
      if (!hubEditMode) return;
      var _nuid = alarmAdd.dataset.alarmAdd;
      var _npitem = _alarmItem(_nuid);
      var _nlist = _alarmList(_npitem);
      if (_nlist.length >= 5) {
        if (typeof showToast === 'function') showToast('Max 5 alarms per widget', 'info', 2500);
        return;
      }
      _nlist.push(_alarmNorm({ time: '', label: '', enabled: true }));
      _alarmPersist(_nuid, _nlist);
      renderHubBento();
      return;
    }
    const alarmSnooze = e.target.closest('[data-alarm-snooze]');
    if (alarmSnooze) {
      var _srow = alarmSnooze.closest('[data-alarm-id]');
      var _sbub = alarmSnooze.closest('.bento-bubble');
      var _suid = _sbub ? _sbub.dataset.bubble : null;
      var _sid = _srow ? _srow.dataset.alarmId : null;
      var _spitem = _suid ? _alarmItem(_suid) : null;
      var _slist = _alarmList(_spitem);
      for (var _si = 0; _si < _slist.length; _si++) {
        if (_slist[_si].id === _sid) { _slist[_si].snoozeUntil = Date.now() + 5 * 60 * 1000; }
      }
      _alarmPersist(_suid, _slist);
      if (typeof showToast === 'function') showToast('Snoozed 5 minutes', 'info', 2500);
      renderHubBento();
      return;
    }
    const alarmDismiss = e.target.closest('[data-alarm-dismiss]');
    if (alarmDismiss) {
      var _xrow = alarmDismiss.closest('[data-alarm-id]');
      var _xbub = alarmDismiss.closest('.bento-bubble');
      var _xuid = _xbub ? _xbub.dataset.bubble : null;
      var _xid = _xrow ? _xrow.dataset.alarmId : null;
      var _xpitem = _xuid ? _alarmItem(_xuid) : null;
      var _xlist = _alarmList(_xpitem);
      for (var _xi = 0; _xi < _xlist.length; _xi++) {
        if (_xlist[_xi].id === _xid) { _xlist[_xi].ringing = 0; _xlist[_xi].snoozeUntil = 0; }
      }
      _alarmPersist(_xuid, _xlist);
      renderHubBento();
      return;
    }
    const alarmPreview = e.target.closest('[data-alarm-preview]');
    if (alarmPreview) {
      var _prow = alarmPreview.closest('[data-alarm-id]');
      var _psel = _prow ? _prow.querySelector('[data-alarm-sound]') : null;
      var _pvol = _prow ? _prow.querySelector('[data-alarm-vol]') : null;
      _playAlarmSound(_psel ? _psel.value : '', _pvol ? parseInt(_pvol.value, 10) : 80);
      return;
    }
    const alarmBrowse = e.target.closest('[data-alarm-browse]');
    if (alarmBrowse) {
      var _brow = alarmBrowse.closest('[data-alarm-id]');
      var _bub = alarmBrowse.closest('.bento-bubble');
      _openSoundBrowser(_bub ? _bub.dataset.bubble : null, _brow ? _brow.dataset.alarmId : null);
      return;
    }
    const todayToggle = e.target.closest('[data-today-toggle]');
    if (todayToggle) {
      var _tid = todayToggle.dataset.todayToggle;
      if (_tid && typeof toggleComplete === 'function') {
        toggleComplete(_tid);
        renderHubBento();
        if (typeof updateHub === 'function') { try { updateHub(); } catch(_err) {} }
      }
      return;
    }
    const todayAddBtn = e.target.closest('[data-today-add-btn]');
    if (todayAddBtn) {
      if (!hubEditMode) return;
      var _tbubble = todayAddBtn.closest('.bento-bubble');
      var _tinput = _tbubble ? _tbubble.querySelector('[data-today-add]') : null;
      _todayQuickAdd(_tinput ? _tinput.value : '');
      return;
    }
    const todayDel = e.target.closest('[data-today-del]');
    if (todayDel) {
      if (!hubEditMode) return;
      var _dtid = todayDel.dataset.todayDel;
      if (_dtid && typeof deleteTask === 'function') {
        deleteTask(_dtid);
        renderHubBento();
        if (typeof updateHub === 'function') { try { updateHub(); } catch(_err) {} }
      }
      return;
    }
    const delBtn = e.target.closest('[data-del]');
    if (!delBtn || !hubEditMode) return;
    const field = delBtn.dataset.del;
    const idx = parseInt(delBtn.dataset.idx);
    if (isNaN(idx)) return;
    if (field === 'goals') { hubContent.goals.splice(idx, 1); saveHubContent(); renderHubBento(); }
    else if (field === 'priorities') { hubContent.priorities.splice(idx, 1); saveHubContent(); renderHubBento(); }
    else if (field === 'todos') { hubContent.todos.splice(idx, 1); saveHubContent(); renderHubBento(); }
    else if (field === 'todayTodos') { var _ttd = _todayTodosItems(); if (_ttd[idx]) { _ttd.splice(idx, 1); saveHubContent(); renderHubBento(); } }
    else if (field === 'links') { hubContent.links.splice(idx, 1); saveHubContent(); renderHubBento(); }
    else if (field === 'countdown') { hubContent.countdown.splice(idx, 1); saveHubContent(); renderHubBento(); }
    else if (field === 'homework') { hubContent.homework.splice(idx, 1); saveHubContent(); renderHubBento(); }
  });

  document.querySelector('.bento-grid')?.addEventListener('click', function(e) {
    if (e.target.closest('.bento-bubble[data-suppress-click]')) return;
    /* The shared empty state's CTA. The real add buttons only respond in edit mode
       ([data-add] bails on !hubEditMode), so switch edit mode on first and then
       click the real button — that keeps one implementation of "add an item". */
    const emptyAdd = e.target.closest('[data-empty-add]');
    if (emptyAdd) {
      const field = emptyAdd.dataset.emptyAdd;
      /* Notes is a content action, not a layout one — it does not need edit mode,
         and there is no [data-add="notes"] button to forward to. */
      if (field === 'notes') { _notesNewAndEdit(emptyAdd.dataset.emptyUid || ''); return; }
      if (!hubEditMode) toggleHubEdit(true);
      /* An empty tile deliberately emits NO add button: a <button> counts as
         content to the blank-detection walk, so keeping one would suppress this
         empty state entirely. That leaves the forward-click with nothing to land
         on, so synthesize a target inside the grid — the [data-add] listener is
         on .bento-grid, so the event has to bubble from in there. */
      let realAdd = document.querySelector('[data-add="' + field + '"]');
      let synthAdd = null;
      if (!realAdd) {
        const gridEl = document.querySelector('.bento-grid');
        if (gridEl) {
          synthAdd = document.createElement('button');
          synthAdd.setAttribute('data-add', field);
          synthAdd.style.display = 'none';
          gridEl.appendChild(synthAdd);
          realAdd = synthAdd;
        }
      }
      if (realAdd) realAdd.click();
      if (synthAdd && synthAdd.parentNode) synthAdd.parentNode.removeChild(synthAdd);
      return;
    }
    /* Notes: tick a checklist line straight from the tile. Must run before the
       row-open branch below, since the checkbox lives inside a note row. */
    const notesCheck = e.target.closest('[data-notes-check]');
    if (notesCheck) {
      var _ncId = notesCheck.dataset.notesId;
      var _ncLine = parseInt(notesCheck.dataset.notesLine, 10);
      var _ncNote = _notesFind(_ncId);
      if (_ncNote && !isNaN(_ncLine)) {
        _ncNote.body = _notesToggleLine(_ncNote.body, _ncLine);
        _ncNote.updated = Date.now();
        _notesSave();
        renderHubBento();
      }
      return;
    }
    /* Notes: open the editor for a note row / card. */
    const notesOpen = e.target.closest('[data-notes-open]');
    if (notesOpen) {
      openNotesEditor(notesOpen.dataset.notesOpen, notesOpen.dataset.notesId);
      return;
    }
    /* Notes: brand-new note. Works outside edit mode too. */
    const notesNew = e.target.closest('[data-notes-new]');
    if (notesNew) {
      _notesNewAndEdit(notesNew.dataset.notesNew);
      return;
    }
    /* Notes: browse every note. The tile only renders the first N, so without
       this the overflow is unreachable. */
    const notesAll = e.target.closest('[data-notes-all]');
    if (notesAll) {
      openNotesAll(notesAll.dataset.notesAll);
      return;
    }
    /* Notes: display options (layout, size, font, preview lines). */
    const notesOpts = e.target.closest('[data-notes-opts]');
    if (notesOpts) {
      openNotesOptions(notesOpts.dataset.notesOpts);
      return;
    }
    const addBtn = e.target.closest('[data-add]');
    if (!addBtn) return;
    if (!hubEditMode) return;
    const field = addBtn.dataset.add;
    if (field === 'goals') { hubContent.goals.push(''); saveHubContent(); renderHubBento(); setTimeout(() => { const els = document.querySelectorAll('.w-item-text[data-edit="goals"]'); const last = els[els.length - 1]; if (last) { last.focus(); } }, 50); }
    else if (field === 'priorities') { hubContent.priorities.push(''); saveHubContent(); renderHubBento(); setTimeout(() => { const els = document.querySelectorAll('.w-item-text[data-edit="priorities"]'); const last = els[els.length - 1]; if (last) { last.focus(); } }, 50); }
    else if (field === 'todos') { hubContent.todos.push({ text: '', done: false }); saveHubContent(); renderHubBento(); setTimeout(() => { const els = document.querySelectorAll('.w-item-text[data-edit="todos"]'); const last = els[els.length - 1]; if (last) { last.focus(); } }, 50); }
    else if (field === 'todayTodos') { _todayTodosItems().push({ text: '', done: false }); saveHubContent(); renderHubBento(); setTimeout(() => { const els = document.querySelectorAll('.w-item-text[data-edit="todayTodos"]'); const last = els[els.length - 1]; if (last) { last.focus(); } }, 50); }
    else if (field === 'links') { hubContent.links.push({ label: '', url: '' }); saveHubContent(); renderHubBento(); setTimeout(() => { const els = document.querySelectorAll('.hub-editable[data-edit="links-label"]'); const last = els[els.length - 1]; if (last) { last.focus(); } }, 50); }
    else if (field === 'countdown') { hubContent.countdown.push({ label: '', date: _hubTodayKey() }); saveHubContent(); renderHubBento(); }
    else if (field === 'homework') { hubContent.homework.push({ text: '', subject: '', due: '', priority: 'medium', done: false }); saveHubContent(); renderHubBento(); setTimeout(() => { const els = document.querySelectorAll('.w-item-text[data-edit="homework"]'); const last = els[els.length - 1]; if (last) { last.focus(); } }, 50); }
  });

  document.querySelector('.hub-layout')?.addEventListener('click', function(e) {
    const toggle = e.target.closest('.hub-section-vis-toggle');
    if (!toggle || !hubEditMode) return;
    const wrap = toggle.closest('.hub-section-wrap');
    if (wrap) toggleSectionVis(wrap.dataset.hubSection);
  });

  document.querySelector('.hub-gallery')?.addEventListener('click', function(e) {
    const editBtn = e.target.closest('[data-edit-gallery]');
    if (!editBtn || !hubEditMode) return;
    const idx = parseInt(editBtn.dataset.editGallery);
    if (isNaN(idx)) return;
    showGalleryPopup(idx, editBtn);
  });

  document.querySelector('.hub-gallery')?.addEventListener('click', function(e) {
    const addBtn = e.target.closest('[data-add="gallery"]');
    if (!addBtn || !hubEditMode) return;
    hubContent.gallery.push({ label: 'New View', desc: 'Description', href: '#', icon: 'chart', color: 'var(--text-secondary)', bg: 'var(--surface-container)' });
    saveHubContent();
  });

  // Snap-presets submenu on right-click of bubble handle/button area in edit mode
  document.querySelector('.bento-grid')?.addEventListener('contextmenu', function(e) {
    var handle = e.target.closest('.bento-toolbar, .bento-toolbar-remove, .bento-toolbar-style, .bento-tool-btn');
    if (!handle || !hubEditMode) return;
    e.preventDefault();
    var bubble = handle.closest('.bento-bubble');
    if (!bubble) return;
    var uid = bubble.dataset.bubble;

    // Remove any existing snap menu
    var old = document.querySelector('.snap-preset-menu');
    if (old) old.remove();

    var menu = document.createElement('div');
    menu.className = 'snap-preset-menu';
    var itemColor = hubContent.bubbleColors && hubContent.bubbleColors[uid];
    menu.innerHTML =
      '<div class="snap-preset-head">Resize</div>' +
      '<div class="snap-preset-item" data-snap-preset="' + uid + '" data-snap-size="small">Small (160×100)</div>' +
      '<div class="snap-preset-item" data-snap-preset="' + uid + '" data-snap-size="medium">Medium (240×160)</div>' +
      '<div class="snap-preset-item" data-snap-preset="' + uid + '" data-snap-size="large">Large (340×240)</div>' +
      '<div class="snap-preset-head" style="margin-top:4px">Accent Color</div>' +
      '<div class="snap-preset-colors"><button class="cpop-trigger" data-accent-popup="' + uid + '" style="margin:2px 8px 8px"><span class="cpop-trigger-dot" style="background:' + (itemColor || 'var(--text-primary)') + '"></span><span class="cpop-trigger-hex">' + (itemColor || 'default') + '</span></button></div>';
    var menuW = 180, menuH = 250;
    menu.style.left = Math.min(e.pageX, window.innerWidth - menuW - 8) + 'px';
    menu.style.top = Math.min(e.pageY, window.innerHeight - menuH - 8) + 'px';
    document.body.appendChild(menu);
    setTimeout(function() { menu.addEventListener('wheel', function(we) { we.stopPropagation(); }); }, 0);
  });
  document.addEventListener('click', function(e) {
    var snapItem = e.target.closest('[data-snap-preset]');
    if (snapItem) {
      e.preventDefault();
      var uid = snapItem.dataset.snapPreset;
      var layout = normalizeBentoLayout(hubContent.bentoLayout, hubContent);
      var item = layout.find(function(i) { return i.uid === uid; });
      if (item) {
        var presets = {small:{w:snap(160),h:snap(100)}, medium:{w:snap(240),h:snap(160)}, large:{w:snap(340),h:snap(240)}};
        var p = presets[snapItem.dataset.snapSize] || presets.medium;
        item.w = p.w; item.h = p.h;
        hubContent.bentoLayout = layout;
        saveHubContent();
        renderHubBento();
      }
      var menu = document.querySelector('.snap-preset-menu');
      if (menu) menu.remove();
      return;
    }
    var accentBtn = e.target.closest('[data-accent-popup]');
    if (accentBtn) {
      e.stopPropagation();
      var auid = accentBtn.dataset.accentPopup;
      var cur = (hubContent.bubbleColors && hubContent.bubbleColors[auid]) || '';
      if (typeof openColorPopup === 'function') {
        openColorPopup(accentBtn, { title: 'Bubble accent', value: cur, allowAuto: true, autoLabel: 'Default', autoValue: '', onPick: function(hex) {
          hubContent.bubbleColors = hubContent.bubbleColors || {};
          hubContent.bubbleColors[auid] = hex;
          saveHubContent();
          renderHubBento();
        } });
      }
      var smenu = document.querySelector('.snap-preset-menu');
      if (smenu) smenu.remove();
      return;
    }
    if (!e.target.closest('.snap-preset-menu')) {
      var menu = document.querySelector('.snap-preset-menu');
      if (menu) menu.remove();
    }
  }, true);

  document.querySelector('.bento-grid')?.addEventListener('click', function(e) {
    if (e.target.closest('.bento-bubble[data-suppress-click]')) return;
    const ttBox = e.target.closest('[data-tt-toggle]');
    if (ttBox) {
      const ttIdx = parseInt(ttBox.dataset.ttToggle);
      var _ttl = _todayTodosItems();
      if (!isNaN(ttIdx) && _ttl[ttIdx]) {
        _ttl[ttIdx].done = !_ttl[ttIdx].done;
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    const todoBox = e.target.closest('.w-todo-box');
    if (todoBox && !todoBox.closest('.w-hw-item') && !todoBox.closest('.w-st-leaf') && !todoBox.hasAttribute('data-st-toggle-item')) {
      const item = todoBox.closest('.w-item');
      if (!item) return;
      const idx = parseInt(item.dataset.idx);
      if (isNaN(idx) || !hubContent.todos[idx]) return;
      hubContent.todos[idx].done = !hubContent.todos[idx].done;
      saveHubContent();
      renderHubBento();
      return;
    }
    const hwBox = e.target.closest('.w-hw-item .w-todo-box');
    if (hwBox) {
      const hwItem = hwBox.closest('.w-hw-item');
      if (!hwItem) return;
      const idx = parseInt(hwItem.dataset.idx);
      if (isNaN(idx) || !hubContent.homework || !hubContent.homework[idx]) return;
      hubContent.homework[idx].done = !hubContent.homework[idx].done;
      saveHubContent();
      renderHubBento();
      return;
    }
    const calNav = e.target.closest('[data-cal-nav]');
    if (calNav) {
      e.preventDefault();
      const bubble = calNav.closest('.bento-bubble');
      if (!bubble) return;
      const uid = bubble.dataset.bubble;
  const layout = normalizeBentoLayout(hubContent.bentoLayout, hubContent);
  hubContent.bentoLayout = layout;
      const item = layout.find(i => i.uid === uid);
      if (item) {
        item.calOffset = (item.calOffset || 0) + parseInt(calNav.dataset.calNav);
        hubContent.bentoLayout = layout;
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    const hwDue = e.target.closest('[data-hw-due]');
    if (hwDue) {
      e.stopPropagation();
      var idx = parseInt(hwDue.dataset.hwDue);
      if (isNaN(idx) || !hubContent.homework || !hubContent.homework[idx]) return;
      var input = document.createElement('input');
      input.type = 'date';
      input.value = hubContent.homework[idx].due || '';
      input.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:9999;padding:8px 12px;border-radius:8px;border:1px solid var(--border-color);background:var(--surface-container-high);color:var(--text-primary);font-size:0.85rem;';
      function closePicker() {
        if (input.value !== hubContent.homework[idx].due) {
          hubContent.homework[idx].due = input.value;
          saveHubContent();
          renderHubBento();
        }
        input.remove();
      }
      input.addEventListener('blur', closePicker);
      input.addEventListener('change', closePicker);
      document.body.appendChild(input);
      input.focus();
      input.showPicker && input.showPicker();
      return;
    }
    const stDelSubj = e.target.closest('[data-st-del-subject]');
    if (stDelSubj) {
      if (!hubEditMode) return;
      e.stopPropagation();
      var _dss = _ensureStudy();
      var _dsi = -1;
      for (var _di = 0; _di < _dss.length; _di++) if (_dss[_di].id === stDelSubj.dataset.stDelSubject) { _dsi = _di; break; }
      if (_dsi !== -1) { _dss.splice(_dsi, 1); saveHubContent(); renderHubBento(); }
      return;
    }
    const stDelChap = e.target.closest('[data-st-del-chapter]');
    if (stDelChap) {
      if (!hubEditMode) return;
      e.stopPropagation();
      var _dcp = (stDelChap.dataset.stDelChapter || '').split('|');
      var _dc = _findStudy(_dcp[0], _dcp[1]);
      if (_dc.sj && _dc.ch) {
        var _dci = _dc.sj.chapters.indexOf(_dc.ch);
        if (_dci !== -1) { _dc.sj.chapters.splice(_dci, 1); saveHubContent(); renderHubBento(); }
      }
      return;
    }
    const stDelItem = e.target.closest('[data-st-del-item]');
    if (stDelItem) {
      if (!hubEditMode) return;
      e.stopPropagation();
      var _dip = (stDelItem.dataset.stDelItem || '').split('|');
      var _dit = _findStudy(_dip[0], _dip[1], _dip[2]);
      if (_dit.ch && _dit.it) {
        var _dii = _dit.ch.items.indexOf(_dit.it);
        if (_dii !== -1) { _dit.ch.items.splice(_dii, 1); saveHubContent(); renderHubBento(); }
      }
      return;
    }
    const stTogItem = e.target.closest('[data-st-toggle-item]');
    if (stTogItem) {
      var _tip = (stTogItem.dataset.stToggleItem || '').split('|');
      var _tit = _findStudy(_tip[0], _tip[1], _tip[2]);
      if (_tit.it) { _tit.it.done = !_tit.it.done; saveHubContent(); renderHubBento(); }
      return;
    }
    const stAddSubj = e.target.closest('[data-st-add-subject]');
    if (stAddSubj) {
      if (!hubEditMode) return;
      var _nss = _ensureStudy();
      var _nsj = { id: _studyUid('sj'), name: 'New subject', collapsed: false, chapters: [{ id: _studyUid('ch'), name: 'Chapter 1', collapsed: false, items: [] }] };
      _nss.push(_nsj);
      saveHubContent();
      renderHubBento();
      setTimeout(function() { var el = document.querySelector('.w-st-subj-name[data-sid="' + _nsj.id + '"]'); if (el) el.focus(); }, 50);
      return;
    }
    const stAddChap = e.target.closest('[data-st-add-chapter]');
    if (stAddChap) {
      if (!hubEditMode) return;
      var _acs = _findStudy(stAddChap.dataset.stAddChapter);
      if (_acs.sj) {
        var _nch = { id: _studyUid('ch'), name: 'Chapter ' + (_acs.sj.chapters.length + 1), collapsed: false, items: [] };
        _acs.sj.chapters.push(_nch);
        _acs.sj.collapsed = false;
        saveHubContent();
        renderHubBento();
        setTimeout(function() { var el = document.querySelector('.w-st-chap-name[data-cid="' + _nch.id + '"]'); if (el) el.focus(); }, 50);
      }
      return;
    }
    const stAddItem = e.target.closest('[data-st-add-item]');
    if (stAddItem) {
      if (!hubEditMode) return;
      var _aip = (stAddItem.dataset.stAddItem || '').split('|');
      var _ait = _findStudy(_aip[0], _aip[1]);
      if (_ait.ch) {
        var _nit = { id: _studyUid('si'), text: '', done: false };
        _ait.ch.items.push(_nit);
        _ait.sj.collapsed = false;
        _ait.ch.collapsed = false;
        saveHubContent();
        renderHubBento();
        setTimeout(function() { var els = document.querySelectorAll('.w-item-text[data-edit="study-item"][data-iid="' + _nit.id + '"]'); var last = els[els.length - 1]; if (last) last.focus(); }, 50);
      }
      return;
    }
    const stColorDot = e.target.closest('[data-st-color]');
    if (stColorDot) {
      e.stopPropagation();
      _openStudyColorPopup(stColorDot.dataset.stColor, stColorDot);
      return;
    }
    const stTogChap = e.target.closest('[data-st-toggle-chap]');
    if (stTogChap) {
      if (e.target.closest('[contenteditable],button,.w-todo-box,[data-st-toggle-item],[data-st-add-item]')) return;
      var _tcp = (stTogChap.dataset.stToggleChap || '').split('|');
      var _tct = _findStudy(_tcp[0], _tcp[1]);
      if (_tct.ch) { _tct.ch.collapsed = !_tct.ch.collapsed; saveHubContent(); renderHubBento(); }
      return;
    }
    const stTogSubj = e.target.closest('[data-st-toggle-subj]');
    if (stTogSubj) {
      if (e.target.closest('[contenteditable],button,.w-todo-box,[data-st-toggle-item],[data-st-add-item],[data-st-add-chapter],[data-st-color]')) return;
      var _tst = _findStudy(stTogSubj.dataset.stToggleSubj);
      if (_tst.sj) { _tst.sj.collapsed = !_tst.sj.collapsed; saveHubContent(); renderHubBento(); }
      return;
    }
    const calDay = e.target.closest('[data-cal-day]');
    if (calDay) {
      var oldTip = document.querySelector('.cal-tooltip');
      if (oldTip) oldTip.remove();
      var dateStr = calDay.dataset.calDay;
      var tasks = _hubAllTasks().filter(function(t) { return t.date === dateStr; });
      if (tasks.length === 0) return;
      var tip = document.createElement('div');
      tip.className = 'cal-tooltip';
      tip.innerHTML = '<div class="cal-tooltip-head">' + dateStr + ' — ' + tasks.length + ' task' + (tasks.length !== 1 ? 's' : '') + '</div><div class="cal-tooltip-body">' + tasks.slice(0, 5).map(function(t) { return '<div class="cal-tooltip-item' + (t.completed ? ' cal-done' : '') + '">' + escapeHtml(t.title) + '</div>'; }).join('') + (tasks.length > 5 ? '<div class="cal-tooltip-more">+' + (tasks.length - 5) + ' more</div>' : '') + '</div>';
      document.body.appendChild(tip);
      var r = calDay.getBoundingClientRect();
      tip.style.left = Math.min(r.left + r.width / 2 - tip.offsetWidth / 2, window.innerWidth - tip.offsetWidth - 8) + 'px';
      tip.style.top = (r.bottom + 6) + 'px';
      function closeTip(e2) { if (!e2.target.closest('.cal-tooltip')) { tip.remove(); document.removeEventListener('mousedown', closeTip); } }
      setTimeout(function() { document.addEventListener('mousedown', closeTip); }, 0);
      return;
    }
    // Watchlist: log minutes watched (films)
    var _wlTadd = e.target.closest('[data-wl-tadd]');
    if (_wlTadd) {
      var _wlTP = String(_wlTadd.dataset.wlTadd || '').split('|');
      var _wlTI = parseInt(_wlTP[0], 10);
      var _wlTD = parseInt(_wlTP[1], 10) || 0;
      var _wlST = _watchlistData();
      if (!isNaN(_wlTI) && _wlST.items[_wlTI]) {
        var _wlTIt = _wlST.items[_wlTI];
        _wlTIt.watchedMins = Math.max(0, (parseInt(_wlTIt.watchedMins, 10) || 0) + _wlTD);
        if (_wlTIt.status === 'plan') _wlTIt.status = 'watching';
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Watchlist: cycle status
    var _wlCycle = e.target.closest('[data-wl-cycle]');
    if (_wlCycle) {
      var _wlI = parseInt(_wlCycle.dataset.wlCycle, 10);
      var _wlS = _watchlistData();
      if (!isNaN(_wlI) && _wlS.items[_wlI]) {
        var _wlIt0 = _wlS.items[_wlI];
        var _wlCur = _wlIt0.status || 'plan';
        var _wlNext = _wlCur === 'plan' ? 'watching' : (_wlCur === 'watching' ? 'done' : 'plan');
        _wlIt0.status = _wlNext;
        var _wlTot0 = parseInt(_wlIt0.totalEpisodes, 10) || 0;
        if (_wlNext === 'done' && _wlTot0 > 0) _wlIt0.episode = _wlTot0;
        if (_wlNext === 'plan') _wlIt0.episode = 0;
        if (_wlNext === 'plan') _wlIt0.watchedMins = 0;
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Watchlist: next episode
    var _wlStep = e.target.closest('[data-wl-step]');
    if (_wlStep) {
      var _wlJ = parseInt(_wlStep.dataset.wlStep, 10);
      var _wlS2 = _watchlistData();
      if (!isNaN(_wlJ) && _wlS2.items[_wlJ]) {
        var _wlIt = _wlS2.items[_wlJ];
        var _wlTot = parseInt(_wlIt.totalEpisodes, 10) || 0;
        var _wlEp = (parseInt(_wlIt.episode, 10) || 0) + 1;
        if (_wlTot > 0 && _wlEp > _wlTot) _wlEp = _wlTot;
        _wlIt.episode = _wlEp;
        if (_wlTot > 0 && _wlEp >= _wlTot) _wlIt.status = 'done';
        else if (_wlIt.status === 'plan') _wlIt.status = 'watching';
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Watchlist: add
    var _wlAdd = e.target.closest('[data-wl-add]');
    if (_wlAdd) {
      var _wlWrap = _wlAdd.closest('.wl-add');
      var _wlTitleEl = _wlWrap ? _wlWrap.querySelector('[data-wl-input]') : null;
      var _wlKindEl = _wlWrap ? _wlWrap.querySelector('[data-wl-kind]') : null;
      var _wlEpsEl = _wlWrap ? _wlWrap.querySelector('[data-wl-eps]') : null;
      var _wlTitle = _wlTitleEl ? String(_wlTitleEl.value || '').trim() : '';
      if (_wlTitle) {
        var _wlStore = _watchlistData();
        _wlStore.items.unshift({
          title: _wlTitle,
          kind: _wlKindEl ? _wlKindEl.value : 'film',
          status: 'plan',
          episode: 0,
          totalEpisodes: _wlEpsEl ? (parseInt(_wlEpsEl.value, 10) || 0) : 0,
          added: Date.now()
        });
        if (_wlStore.items.length > 30) _wlStore.items = _wlStore.items.slice(0, 30);
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Watchlist: remove
    var _wlDel = e.target.closest('[data-wl-del]');
    if (_wlDel) {
      var _wlK = parseInt(_wlDel.dataset.wlDel, 10);
      var _wlS3 = _watchlistData();
      if (!isNaN(_wlK) && _wlK >= 0 && _wlK < _wlS3.items.length) {
        _wlS3.items.splice(_wlK, 1);
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Music visualiser mic toggle
    var _mvBtn = e.target.closest('[data-mv-toggle]');
    if (_mvBtn) {
      _mvToggle(_mvBtn);
      return;
    }
    // Study plan: tick a subject off (or undo) for that day
    var wkToggle = e.target.closest('[data-wk-toggle]');
    if (wkToggle) {
      var _wkT = String(wkToggle.dataset.wkToggle || '').split('|');
      if (_wkT[0] && _wkT[1] && _weekplanToggle(_wkT[0], _wkT[1])) {
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Study plan: open/close that day's subject picker
    var wkPick = e.target.closest('[data-wk-pick]');
    if (wkPick) {
      var _wkP = wkPick.dataset.wkPick;
      _weekplanPickerDay = (_weekplanPickerDay === _wkP) ? null : _wkP;
      _weekplanPickerCell = null;   /* only one picker at a time */
      renderHubBento();
      return;
    }
    // Study plan: open/close the picker for one exact box (grid style)
    var wkCell = e.target.closest('[data-wk-cell]');
    if (wkCell) {
      var _wkCellKey = String(wkCell.dataset.wkCell || '');
      _weekplanPickerCell = (_weekplanPickerCell === _wkCellKey) ? null : _wkCellKey;
      _weekplanPickerDay = null;
      renderHubBento();
      return;
    }
    // Study plan: put a subject in one exact box (or empty that box)
    var wkSet = e.target.closest('[data-wk-set]');
    if (wkSet) {
      var _wkS = String(wkSet.dataset.wkSet || '').split('|');
      var _wkSIdx = parseInt(_wkS[1], 10);
      if (_wkS[0] && _wkS[2] && !isNaN(_wkSIdx) && _weekplanSet(_wkS[0], _wkSIdx, _wkS[2])) {
        saveHubContent();
        renderHubBento();   /* the box picker stays open, so it can be ticked straight away */
      }
      return;
    }
    // Study plan: add / remove a subject for that day
    var wkAdd = e.target.closest('[data-wk-add]');
    if (wkAdd) {
      var _wkA = String(wkAdd.dataset.wkAdd || '').split('|');
      if (_wkA[0] && _wkA[1] && _weekplanAdd(_wkA[0], _wkA[1])) {
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Study plan: from the agenda's empty state, hand over to the style that can plan
    var wkRowsBtn = e.target.closest('[data-wk-rows]');
    if (wkRowsBtn) {
      var _wkBub = wkRowsBtn.closest('.bento-bubble');
      if (_wkBub && _wkBub.dataset.bubble) _setWeekplanStyle(_wkBub.dataset.bubble, 'default');
      renderHubBento();
      return;
    }
    // Upcoming horizon
    var upDayBtn = e.target.closest('[data-upcoming-days]');
    if (upDayBtn) {
      var _ud = parseInt(upDayBtn.dataset.upcomingDays, 10);
      if (!isNaN(_ud)) {
        if (!hubContent.upcoming) hubContent.upcoming = { days: 14 };
        hubContent.upcoming.days = _ud;
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Air quality refresh
    var aqRef = e.target.closest('[data-aq-refresh]');
    if (aqRef) { refreshAirQuality(); return; }
    // Widget pack: earthquake refresh
    var qkRef = e.target.closest('[data-qk-refresh]');
    if (qkRef) {
      try { localStorage.removeItem(QK_KEY); } catch (err) {}
      var _qkG = document.querySelector('.bento-grid');
      if (_qkG) _qkFetch(_qkG);
      return;
    }
    // Widget pack: friends refresh
    var frRef = e.target.closest('[data-fr-refresh]');
    if (frRef) {
      _frCache = null;
      var _frG = document.querySelector('.bento-grid');
      if (_frG) _friendsLiveFetch(_frG);
      return;
    }
    // ─── Widget pack 2: attendance marking ───
    var attMark = e.target.closest('[data-att-mark]');
    if (attMark) {
      var _attTag = attMark.dataset.attSubject;
      var _attKind = attMark.dataset.attMark;
      if (_attTag && _attKind) {
        if (!hubContent.attendance) hubContent.attendance = { allowedPct: 20, subjects: {} };
        if (!hubContent.attendance.subjects) hubContent.attendance.subjects = {};
        if (!hubContent.attendance.subjects[_attTag]) hubContent.attendance.subjects[_attTag] = { p: 0, l: 0, a: 0 };
        var _attS = hubContent.attendance.subjects[_attTag];
        if (_attKind === 'u') {
          if ((_attS.a || 0) > 0) _attS.a -= 1;
          else if ((_attS.l || 0) > 0) _attS.l -= 1;
          else if ((_attS.p || 0) > 0) _attS.p -= 1;
        } else {
          _attS[_attKind] = (_attS[_attKind] || 0) + 1;
        }
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // ─── Widget pack 2: add a grade ───
    var grAdd = e.target.closest('[data-gr-add]');
    if (grAdd) {
      var _grBub = grAdd.closest('.bento-bubble');
      var _grSel = _grBub ? _grBub.querySelector('[data-gr-subject]') : null;
      var _grScoreIn = _grBub ? _grBub.querySelector('[data-gr-score]') : null;
      var _grWeightIn = _grBub ? _grBub.querySelector('[data-gr-weight]') : null;
      var _grSub = _grSel ? _grSel.value : '';
      var _grVal = _grScoreIn ? parseFloat(_grScoreIn.value) : NaN;
      var _grWt = _grWeightIn ? parseFloat(_grWeightIn.value) : 1;
      if (_grSub && isFinite(_grVal)) {
        if (!hubContent.grades) hubContent.grades = { target: 85, subjects: {} };
        if (!hubContent.grades.subjects) hubContent.grades.subjects = {};
        if (!Array.isArray(hubContent.grades.subjects[_grSub])) hubContent.grades.subjects[_grSub] = [];
        hubContent.grades.subjects[_grSub].push({
          v: Math.max(0, Math.min(100, _grVal)),
          w: Math.max(0.1, isFinite(_grWt) ? _grWt : 1),
          d: _hubTodayKey()
        });
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // ─── Widget pack 2: remove the last grade for the selected subject ───
    var grUndo = e.target.closest('[data-gr-undo]');
    if (grUndo) {
      var _grBub2 = grUndo.closest('.bento-bubble');
      var _grSel2 = _grBub2 ? _grBub2.querySelector('[data-gr-subject]') : null;
      var _grSub2 = _grSel2 ? _grSel2.value : '';
      var _grArr = (hubContent.grades && hubContent.grades.subjects && hubContent.grades.subjects[_grSub2]) || null;
      if (Array.isArray(_grArr) && _grArr.length) {
        _grArr.pop();
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // ─── Widget pack 2: add an exam ───
    var exAdd = e.target.closest('[data-ex-add]');
    if (exAdd) {
      var _exBub = exAdd.closest('.bento-bubble');
      var _exTitleIn = _exBub ? _exBub.querySelector('[data-ex-title]') : null;
      var _exDateIn = _exBub ? _exBub.querySelector('[data-ex-date]') : null;
      var _exTitle = _exTitleIn ? String(_exTitleIn.value || '').trim() : '';
      var _exDate = _exDateIn ? String(_exDateIn.value || '').trim() : '';
      if (_exTitle && /^\d{4}-\d{2}-\d{2}$/.test(_exDate)) {
        if (!Array.isArray(hubContent.exams)) hubContent.exams = [];
        hubContent.exams.push({
          id: 'ex' + Date.now() + Math.floor(Math.random() * 1000),
          title: _exTitle.slice(0, 60),
          date: _exDate,
          topics: []
        });
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // ─── Widget pack 2: add topics to the soonest exam ───
    var exTopicAdd = e.target.closest('[data-ex-topic-add]');
    if (exTopicAdd) {
      var _exBub3 = exTopicAdd.closest('.bento-bubble');
      var _exTopicIn = _exBub3 ? _exBub3.querySelector('[data-ex-topics]') : null;
      var _exRaw = _exTopicIn ? String(_exTopicIn.value || '') : '';
      var _exParts = _exRaw.split(',').map(function(s) { return s.trim(); }).filter(Boolean);
      if (_exParts.length) {
        var _exData = _examsData();
        var _exTarget = _exData.items.length ? _exData.items[0] : null;
        if (_exTarget && Array.isArray(hubContent.exams)) {
          for (var _ei = 0; _ei < hubContent.exams.length; _ei++) {
            if (hubContent.exams[_ei].id === _exTarget.id) {
              if (!Array.isArray(hubContent.exams[_ei].topics)) hubContent.exams[_ei].topics = [];
              _exParts.slice(0, 20).forEach(function(p) {
                hubContent.exams[_ei].topics.push({ t: p.slice(0, 60), done: false });
              });
              break;
            }
          }
          saveHubContent();
          renderHubBento();
        }
      }
      return;
    }
    // ─── Widget pack 2: toggle an exam topic ───
    var exTopic = e.target.closest('[data-exam-topic]');
    if (exTopic) {
      var _etId = exTopic.dataset.examTopic;
      var _etIdx = parseInt(exTopic.dataset.examIdx, 10);
      if (_etId && !isNaN(_etIdx) && Array.isArray(hubContent.exams)) {
        for (var _ej = 0; _ej < hubContent.exams.length; _ej++) {
          var _exm = hubContent.exams[_ej];
          if (_exm && _exm.id === _etId && Array.isArray(_exm.topics) && _exm.topics[_etIdx]) {
            _exm.topics[_etIdx].done = !_exm.topics[_etIdx].done;
            saveHubContent();
            renderHubBento();
            break;
          }
        }
      }
      return;
    }
    // ─── Widget pack 2: clear exams ───
    var exClear = e.target.closest('[data-ex-clear]');
    if (exClear) {
      hubContent.exams = [];
      saveHubContent();
      renderHubBento();
      return;
    }
    // ─── Widget pack 2: add a birthday ───
    var bdAdd = e.target.closest('[data-bd-add]');
    if (bdAdd) {
      var _bdBub = bdAdd.closest('.bento-bubble');
      var _bdNameIn = _bdBub ? _bdBub.querySelector('[data-bd-name]') : null;
      var _bdDateIn = _bdBub ? _bdBub.querySelector('[data-bd-date]') : null;
      var _bdName = _bdNameIn ? String(_bdNameIn.value || '').trim() : '';
      var _bdDate = _bdDateIn ? String(_bdDateIn.value || '').trim() : '';
      if (_bdName && /^\d{4}-\d{2}-\d{2}$/.test(_bdDate)) {
        if (!Array.isArray(hubContent.birthdays)) hubContent.birthdays = [];
        hubContent.birthdays.push({
          id: 'bd' + Date.now() + Math.floor(Math.random() * 1000),
          name: _bdName.slice(0, 40),
          date: _bdDate.slice(5)
        });
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // ─── Widget pack 2: clear birthdays ───
    var bdClear = e.target.closest('[data-bd-clear]');
    if (bdClear) {
      hubContent.birthdays = [];
      saveHubContent();
      renderHubBento();
      return;
    }
    // ─── Widget pack 2: flashcard reveal ───
    var fcShow = e.target.closest('[data-fc-show]');
    if (fcShow) {
      if (!hubContent.flashcards) hubContent.flashcards = { decks: {}, reviewed: {} };
      hubContent.flashcards.showBack = true;
      saveHubContent();
      renderHubBento();
      return;
    }
    // ─── Widget pack 2: flashcard grade ───
    var fcAgain = e.target.closest('[data-fc-again]');
    var fcGood = e.target.closest('[data-fc-good]');
    if (fcAgain || fcGood) {
      var _fcData = _flashcardsData();
      var _fcActive = _fcData.active;
      var _fcCard = _fcData.current;
      if (_fcActive && _fcCard && hubContent.flashcards && hubContent.flashcards.decks && hubContent.flashcards.decks[_fcActive.id]) {
        var _fcList = hubContent.flashcards.decks[_fcActive.id];
        for (var _fk = 0; _fk < _fcList.length; _fk++) {
          if (_fcList[_fk] === _fcCard || (_fcCard.id && _fcList[_fk].id === _fcCard.id)) {
            var _fcBox = Math.max(1, Math.min(5, parseInt(_fcList[_fk].box, 10) || 1));
            if (fcAgain) {
              _fcList[_fk].box = 1;
            } else {
              _fcBox = Math.min(5, _fcBox + 1);
              _fcList[_fk].box = _fcBox;
            }
            var _fcGap = FC_BOX_DAYS[Math.max(0, Math.min(4, _fcList[_fk].box - 1))] || 1;
            _fcList[_fk].due = _hubTodayKey(new Date(Date.now() + _fcGap * 86400000));
            break;
          }
        }
        if (!hubContent.flashcards.reviewed) hubContent.flashcards.reviewed = {};
        var _fcToday = _hubTodayKey();
        hubContent.flashcards.reviewed[_fcToday] = (parseInt(hubContent.flashcards.reviewed[_fcToday], 10) || 0) + 1;
        hubContent.flashcards.showBack = false;
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // ─── Widget pack 2: add a flashcard ───
    var fcAdd = e.target.closest('[data-fc-add]');
    if (fcAdd) {
      var _fcBub = fcAdd.closest('.bento-bubble');
      var _fcDeckIn = _fcBub ? _fcBub.querySelector('[data-fc-deck]') : null;
      var _fcFrontIn = _fcBub ? _fcBub.querySelector('[data-fc-front]') : null;
      var _fcBackIn = _fcBub ? _fcBub.querySelector('[data-fc-back]') : null;
      var _fcDeck = _fcDeckIn ? String(_fcDeckIn.value || '').trim() : '';
      var _fcFront = _fcFrontIn ? String(_fcFrontIn.value || '').trim() : '';
      var _fcBack = _fcBackIn ? String(_fcBackIn.value || '').trim() : '';
      if (_fcDeck && _fcFront) {
        if (!hubContent.flashcards) hubContent.flashcards = { decks: {}, reviewed: {} };
        if (!hubContent.flashcards.decks) hubContent.flashcards.decks = {};
        if (!Array.isArray(hubContent.flashcards.decks[_fcDeck])) hubContent.flashcards.decks[_fcDeck] = [];
        hubContent.flashcards.decks[_fcDeck].push({
          id: 'fc' + Date.now() + Math.floor(Math.random() * 1000),
          front: _fcFront.slice(0, 200),
          back: _fcBack.slice(0, 200),
          box: 1,
          due: _hubTodayKey()
        });
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // ─── Widget pack 2: reset flashcard review state ───
    var fcReset = e.target.closest('[data-fc-reset]');
    if (fcReset) {
      if (hubContent.flashcards && hubContent.flashcards.decks) {
        var _fcTodayKey = _hubTodayKey();
        Object.keys(hubContent.flashcards.decks).forEach(function(k) {
          (hubContent.flashcards.decks[k] || []).forEach(function(c) {
            if (!c) return;
            c.box = 1;
            c.due = _fcTodayKey;
          });
        });
        hubContent.flashcards.reviewed = {};
        hubContent.flashcards.showBack = false;
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // World clock remove
    var wcDel = e.target.closest('[data-wc-del]');
    if (wcDel) {
      var _wi = parseInt(wcDel.dataset.wcDel, 10);
      if (!isNaN(_wi) && Array.isArray(hubContent.worldClock)) {
        hubContent.worldClock.splice(_wi, 1);
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // World clock add
    var wcAdd = e.target.closest('[data-wc-add-btn]');
    if (wcAdd) {
      if (!hubEditMode) return;
      var _wsel = wcAdd.closest('.w-wc-add') ? wcAdd.closest('.w-wc-add').querySelector('[data-wc-add-select]') : null;
      var _wtv = _wsel ? _wsel.value : '';
      if (_wtv) {
        if (!Array.isArray(hubContent.worldClock)) hubContent.worldClock = [];
        if (hubContent.worldClock.indexOf(_wtv) === -1) hubContent.worldClock.push(_wtv);
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    // Focus log session
    var focusAdd = e.target.closest('[data-focus-add]');
    if (focusAdd) {
      var _fmins = _focusCfg().sessionMinutes;
      var _fkey = formatDate(new Date());
      if (!hubContent.focusLog) hubContent.focusLog = {};
      var _fday = hubContent.focusLog[_fkey] || { sessions: 0, minutes: 0 };
      _fday.sessions = (_fday.sessions || 0) + 1;
      _fday.minutes = (_fday.minutes || 0) + _fmins;
      hubContent.focusLog[_fkey] = _fday;
      _pruneFocusLog();
      saveHubContent();
      renderHubBento();
      return;
    }
    var focusReset = e.target.closest('[data-focus-reset]');
    if (focusReset) {
      var _frk = formatDate(new Date());
      if (hubContent.focusLog) delete hubContent.focusLog[_frk];
      saveHubContent();
      renderHubBento();
      return;
    }
    // Currency swap
    var curSwap = e.target.closest('[data-cur-swap]');
    if (curSwap) {
      if (!hubContent.currency) hubContent.currency = { from: 'USD', to: 'EUR', amount: 1 };
      var _cf = hubContent.currency.from;
      hubContent.currency.from = hubContent.currency.to;
      hubContent.currency.to = _cf;
      saveHubContent();
      renderHubBento();
      return;
    }
    // Calculator keys
    var calcKey = e.target.closest('[data-calc-key]');
    if (calcKey) { _calcApplyKey(calcKey.dataset.calcUid, calcKey.dataset.calcKey); return; }
    var calcHist = e.target.closest('[data-calc-hist]');
    if (calcHist) {
      var _hu = calcHist.dataset.calcHist;
      var _hst = _calcState(_hu);
      _hst.expr = calcHist.dataset.calcHistExpr || '';
      _hst.result = '';
      saveHubContent();
      _calcRefreshDom(_hu);
      return;
    }
    // Doodle color
    const ddColor = e.target.closest('[data-doodle-color]');
    if (ddColor) { _doodleSetColor(ddColor.dataset.doodleColor, ddColor.dataset.color); return; }
    // Doodle clear
    const ddClear = e.target.closest('[data-doodle-clear]');
    if (ddClear) { _doodleClear(ddClear.dataset.doodleClear); return; }
    // GitHub refresh
    const ghRefresh = e.target.closest('[data-gh-refresh]');
    if (ghRefresh) {
      const _ghUser = (hubContent.github && hubContent.github.username) || '';
      if (_ghUser) {
        delete _ghCache[_ghUser];
        try { localStorage.removeItem('hub-github-' + _ghUser.toLowerCase()); } catch(err) {}
      }
      _ghFetchedUser = null;
      var _ghGrid = document.querySelector('.bento-grid');
      if (_ghGrid) _fetchGithub(_ghGrid);
      return;
    }
    // Countdown date/label change
    const cdDate = e.target.closest('[data-cd-date]');
    if (cdDate) {
      const idx = parseInt(cdDate.dataset.cdDate);
      if (!isNaN(idx) && hubContent.countdown?.[idx] !== undefined) {
        hubContent.countdown[idx].date = cdDate.value;
        saveHubContent();
        renderHubBento();
      }
      return;
    }
    const cdLabel = e.target.closest('[data-cd-label]');
    if (cdLabel) {
      const idx = parseInt(cdLabel.dataset.cdLabel);
      if (!isNaN(idx) && hubContent.countdown?.[idx] !== undefined) {
        hubContent.countdown[idx].label = cdLabel.value;
        saveHubContent();
      }
      return;
    }
    const wrap = e.target.closest('[data-img-picker]');
    if (!wrap) return;
    if (!hubEditMode) return;
    var _pickerBubble = wrap.closest('.bento-bubble');
    window._onImageSaved = function(_imgId, _url) {
      var _uid = _pickerBubble ? _pickerBubble.dataset.bubble : null;
      if (!_uid) return;
      var _layout = normalizeBentoLayout(hubContent.bentoLayout, hubContent);
      hubContent.bentoLayout = _layout;
      saveHubContent();
    };
    openImagePicker(wrap.dataset.imgPicker);
  });
  document.querySelector('.bento-grid')?.addEventListener('error', function(e) {
    var vEl = e.target && e.target.closest ? e.target.closest('video[data-image-id]') : null;
    if (!vEl || !vEl.closest('.bento-img-wrap')) return;
    vEl.style.display = 'none';
    var w = vEl.closest('.bento-img-wrap');
    var ph = w && w.querySelector('.bento-img-placeholder');
    if (ph) ph.style.display = 'flex';
  }, true);

  // Gallery card images — clickable in hub edit mode only
  document.addEventListener('click', function(e) {
    if (!hubEditMode) return;
    var cover = e.target.closest('.hub-gallery-cover');
    if (!cover) return;
    var galImg = cover.querySelector('img[data-image-id], video[data-image-id]');
    if (!galImg) return;
    var id = galImg.dataset.imageId;
    if (e.target.closest('a')) e.preventDefault();
    window._onImageSaved = function(imgId, url) {
      if (imgId !== id) return;
      var cur = cover.querySelector('img[data-image-id="' + id + '"], video[data-image-id="' + id + '"]');
      if (!cur) return;
      if (typeof setMediaSrc === 'function') setMediaSrc(cur, id, url);
      else { cur.src = url; cur.style.display = url ? 'block' : 'none'; }
    };
    openImagePicker(id);
  });
}

/* ─── Hub FAB (speed-dial) ──────────────────── */
function positionHubFAB() {
  const hub = document.getElementById('hubAccessHub');
  if (!hub) return;
  const allItems = hub.querySelectorAll('.access-item');
  const btn = document.getElementById('hubAccessMain');
  if (!btn || !allItems.length) return;
  const items = Array.from(allItems).filter(el => el.style.display !== 'none');
  if (!items.length) return;

  const S = 40;
  const N = items.length;
  const br = btn.getBoundingClientRect();
  const cx = br.left + br.width / 2;
  const cy = br.top + br.height / 2;

  const maxL = cx - S / 2;
  const maxT = cy - S / 2;

  const startAngle = Math.PI;
  const arcSpan = Math.PI / 2;
  const step = N > 1 ? arcSpan / (N - 1) : 0;
  let maxR = Infinity;
  for (let i = 0; i < N; i++) {
    const a = startAngle + i * step;
    const dx = Math.cos(a), dy = Math.sin(a);
    let r = Infinity;
    if (dx < -0.001) r = Math.min(r, maxL / -dx);
    if (dy < -0.001) r = Math.min(r, maxT / -dy);
    maxR = Math.min(maxR, r);
  }

  const R = Math.round(Math.max(48, Math.min(100, maxR)));

  const hr = hub.getBoundingClientRect();
  const ox = hr.right - 26;
  const oy = hr.bottom - 26;

  allItems.forEach(el => {
    if (el.style.display === 'none') {
      el.style.setProperty('--x', '0px');
      el.style.setProperty('--y', '0px');
    }
  });
  for (let i = 0; i < N; i++) {
    const a = startAngle + i * step;
    items[i].style.setProperty('--x', Math.round(cx + Math.cos(a) * R + S / 2 - ox) + 'px');
    items[i].style.setProperty('--y', Math.round(cy + Math.sin(a) * R + S / 2 - oy) + 'px');
    items[i].style.setProperty('--dl-open', (0.02 + i * 0.035).toFixed(3) + 's');
    items[i].style.setProperty('--dl', ((N - 1 - i) * 0.035 + 0.02).toFixed(3) + 's');
  }
}

function toggleHubAccess() {
  const items = document.getElementById('hubAccessItems');
  const btn = document.getElementById('hubAccessMain');
  if (items && btn) {
    const opening = !items.classList.contains('open');
    if (opening) positionHubFAB();
    items.classList.toggle('open');
    btn.classList.toggle('open');
  }
}
function initHubEditMode() {
  // Ensure canvas is always visible
  document.querySelectorAll('.hub-section-wrap[data-hub-section="bento"]').forEach(w => w.classList.remove('hidden-section'));
  document.querySelectorAll('.hub-section-wrap').forEach(wrap => {
    const header = wrap.querySelector('.hub-section-header');
    if (header && !header.querySelector('.hub-section-vis-toggle')) {
      const toggle = document.createElement('button');
      toggle.className = 'hub-section-vis-toggle';
      toggle.title = 'Toggle section visibility';
      header.appendChild(toggle);
    }
  });
  setupHubEditEvents();
  renderHubGreeting();
  applyHubEditMode();
  if (typeof _paintHubSkin === 'function') _paintHubSkin();

  // (No longer syncing hubEditMode from state.editMode — they are independent)
}

/* ─── Admin: Ctrl+Shift+D to save preset, Ctrl+Shift+A to open admin panel ─── */
document.addEventListener('keydown', function(e) {
  if (e.ctrlKey && e.shiftKey) {
    if (e.key === 'D' || e.key === 'd') {
      e.preventDefault();
      var name = prompt('Name this preset:');
      if (name && typeof savePreset === 'function') savePreset(name.trim());
    } else if (e.key === 'A' || e.key === 'a') {
      e.preventDefault();
      var target = 'admin.html';
      if (location.pathname.indexOf(target) !== -1) return;
      location.href = target;
    }
  }
});

/* ─── Initialize hub FAB positioning ────────── */
if (document.getElementById('hubAccessHub')) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', positionHubFAB);
  } else {
    positionHubFAB();
  }
  window.addEventListener('resize', positionHubFAB);
  window.addEventListener('resize', function() { if (typeof _fitTextWidgets === 'function') _fitTextWidgets(); });
  window.addEventListener('resize', function() { if (typeof _notesFit === 'function') _notesFit(document.querySelector('.bento-grid')); });

  // Directly wire the FAB toggle + outside-close (skip if already wired by setupHubEditEvents)
  const _wireHubFab = () => {
    const main = document.getElementById('hubAccessMain');
    const items = document.getElementById('hubAccessItems');
    if (main && items && !main.dataset._fabWired) {
      main.dataset._fabWired = '1';
      main.addEventListener('click', function(e) {
        const opening = !items.classList.contains('open');
        if (opening) positionHubFAB();
        items.classList.toggle('open');
        main.classList.toggle('open');
      });
      document.addEventListener('click', function(e) {
        const hub = document.getElementById('hubAccessHub');
        if (hub && !hub.contains(e.target)) {
          items.classList.remove('open');
          main.classList.remove('open');
        }
      });
      document.getElementById('hubFabCustomize')?.addEventListener('click', function() { try { toggleHubAccess(); toggleHubEdit(); } catch(e) { console.error('Edit error:', e); } });
      document.getElementById('hubFabSnapshot')?.addEventListener('click', function() { toggleHubAccess(); setTimeout(captureHubSnapshot, 200); });
      document.getElementById('hubFabGuide')?.addEventListener('click', function() { toggleHubAccess(); showCanvasGuide(); });
      document.getElementById('hubFabStyle')?.addEventListener('click', function() { toggleHubAccess(); showStylePanel(); });
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _wireHubFab);
  } else {
    _wireHubFab();
  }
}

function _roundedRect(ctx, x, y, w, h, r) {
  var corners = Array.isArray(r) ? r : [r, r, r, r];
  var tl = corners[0]||0, tr = corners[1]||0, br = corners[2]||0, bl = corners[3]||0;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

/* ─── Hub snapshot (canvas render + share/download) ─── */
function _snapshotBubblePreview(el, type) {
  if (!el || !type) return { title: type || '', lines: [] };
  var title = type.charAt(0).toUpperCase() + type.slice(1);
  var lines = [];
  try {
    if (type === 'clock') {
      var t = el.querySelector('.clock-time') || el.querySelector('.clock-flip-val') || el.querySelector('.clock-minimal-h');
      var d = el.querySelector('.clock-date');
      var s = el.querySelector('.clock-split-num');
      if (t) lines.push(t.textContent.trim().replace(/\s+/g,' '));
      else if (s) lines.push(s.textContent.trim() + ':' + (el.querySelectorAll('.clock-split-num')[1]?.textContent || ''));
      if (d) lines.push(d.textContent.trim().replace(/\s+/g,' '));
    } else if (type === 'weather') {
      var tmp = el.querySelector('.w-temp'); var cd = el.querySelector('.w-cond'); var lc = el.querySelector('.w-loc');
      if (tmp) lines.push(tmp.textContent.trim().replace(/\s+/g,' '));
      if (cd) lines.push(cd.textContent.trim().replace(/\s+/g,' '));
      if (lc) lines.push(lc.textContent.trim().replace(/\s+/g,' '));
    } else if (type === 'timer' || type === 'pomodoro') {
      var tv = el.querySelector('[class*="display"], [class*="time"]');
      if (tv) lines.push(tv.textContent.trim().replace(/\s+/g,' '));
      var st = el.querySelector('[class*="status"], [class*="phase"]');
      if (st) lines.push(st.textContent.trim().replace(/\s+/g,' '));
    } else if (type === 'spotify') {
      var sn = el.querySelector('.sp-track-name'); var sa = el.querySelector('.sp-artist');
      if (sn) lines.push(sn.textContent.trim().replace(/\s+/g,' '));
      if (sa) lines.push(sa.textContent.trim().replace(/\s+/g,' '));
      if (!lines.length) lines.push('Not playing');
    } else if (type === 'goals' || type === 'todos' || type === 'priorities' || type === 'study' || type === 'homework') {
      var items = el.querySelectorAll('.w-item-text');
      items.forEach(function(it) { var t = it.textContent.trim().replace(/\s+/g,' '); if (t) lines.push(t); });
    } else if (type === 'notes') {
      var nt = el.querySelector('[contenteditable]');
      if (nt) { var nt2 = nt.textContent.trim().replace(/\s+/g,' '); if (nt2) lines.push(nt2.substring(0,80)); }
    } else if (type === 'links') {
      var lks = el.querySelectorAll('.w-item-text');
      lks.forEach(function(lk) { var t = lk.textContent.trim().replace(/\s+/g,' '); if (t) lines.push(t); });
    } else if (type === 'quote') {
      var q = el.querySelector('[class*="text"], [contenteditable]');
      if (q) lines.push(q.textContent.trim().replace(/\s+/g,' ').substring(0,80));
    } else if (type === 'calendar') {
      var calTxt = el.textContent.trim().replace(/\s+/g,' ').substring(0,60);
      if (calTxt) lines.push(calTxt);
    } else if (type === 'progress') {
      var pr = el.querySelector('[class*="pct"], [class*="num"]');
      if (pr) lines.push(pr.textContent.trim().replace(/\s+/g,' '));
    } else if (type === 'sleep-score') {
      var rv = el.querySelector('.ss-ring-val');
      var sn = el.querySelector('.ss-score-note');
      if (rv) lines.push('Score: ' + rv.textContent.trim().replace(/\s+/g,' '));
      if (sn) lines.push(sn.textContent.trim().replace(/\s+/g,' '));
    } else if (type === 'headlines') {
      var hlTitles = el.querySelectorAll('.hl-item-title');
      hlTitles.forEach(function(ht) { var txt = ht.textContent.trim().replace(/\s+/g,' '); if (txt) lines.push(txt); });
      if (!lines.length) lines.push('No headlines');
    } else if (type === 'strava' || type === 'flightradar') {
      lines.push('Embedded content');
    } else if (type === 'images') {
      lines.push('Image widget');
    }
  } catch(e) {}
  return { title: title, lines: lines.slice(0,4) };
}

var _snapshotColors = {
  goals:'#bdbdbd', priorities:'#b0b0b0', todos:'#a3a3a3',
  progress:'#8a8a8a', clock:'#bdbdbd', weather:'#b0b0b0', calendar:'#a3a3a3',timer:'#979797', pomodoro:'#8a8a8a', spotify:'#c7c7c7', strava:'#9a9a9a',
      flightradar:'#8d8d8d', 'sleep-score':'#b5b5b5', quote:'#a8a8a8', notes:'#9c9c9c', headlines:'#ababab',
       links:'#909090', images:'#c2c2c2', homework:'#9a9a9a', study:'#8e44ad'
};

window.captureHubSnapshot = function() {
  var layout = [];
  try { layout = JSON.parse(JSON.stringify(state && state.hubLayout ? state.hubLayout : [])); } catch(e) {}
  if (!layout || !layout.length) { if (typeof showToast === 'function') showToast('No bubbles to capture', 'error', 1500); return; }

  var grid = document.getElementById('bentoGrid');
  var MARGIN = 20, PAD = 24, HEADER_H = 60, CORNER = 12;
  var minX = Infinity, minY = Infinity, maxR = 0, maxB = 0;
  layout.forEach(function(it) {
    if (it.x < minX) minX = it.x; if (it.y < minY) minY = it.y;
    var r = it.x + it.w, b = it.y + it.h;
    if (r > maxR) maxR = r; if (b > maxB) maxB = b;
  });
  if (minX === Infinity) { minX = 0; minY = 0; }
  var innerW = maxR - minX + MARGIN * 2;
  var innerH = HEADER_H + (maxB - minY) + MARGIN * 2;
  var outerW = innerW + PAD * 2;
  var outerH = innerH + PAD * 2;

  var isDark = document.documentElement.classList.contains('dark') ||
    (!document.documentElement.classList.contains('light') && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var bg1 = isDark ? '#0a0a0a' : '#f9f8f4';
  var bg2 = isDark ? '#111111' : '#f0ece6';
  var text1 = isDark ? '#e5e2e1' : '#1c1b1b';
  var text2 = isDark ? '#8c928d' : '#7a7670';
  var text3 = isDark ? '#6b6b6b' : '#a09c96';
  var border = isDark ? '#2a2a2a' : '#d7d2ca';
  var borderLight = isDark ? '#1a1a1a' : '#e2ddd6';
  var accent = isDark ? '#ffffff' : '#1c1b1b';

  var scale = 2, c = document.createElement('canvas');
  c.width = outerW * scale; c.height = outerH * scale;
  var ctx = c.getContext('2d');
  ctx.scale(scale, scale);

  ctx.shadowColor = 'rgba(0,0,0,' + (isDark ? '0.5' : '0.12') + ')';
  ctx.shadowBlur = 40; ctx.shadowOffsetY = 8;
  ctx.beginPath(); _roundedRect(ctx, PAD, PAD, innerW, innerH, CORNER);
  ctx.fillStyle = bg1; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.save();
  ctx.beginPath(); _roundedRect(ctx, PAD, PAD, innerW, innerH, CORNER); ctx.clip();

  var ox = PAD, oy = PAD;

  var hdrGrad = ctx.createLinearGradient(0, oy, 0, oy + HEADER_H);
  hdrGrad.addColorStop(0, isDark ? '#111111' : '#ffffff');
  hdrGrad.addColorStop(1, isDark ? '#0a0a0a' : '#f5f2ed');
  ctx.fillStyle = hdrGrad; ctx.fillRect(ox, oy, innerW, HEADER_H);
  ctx.fillStyle = border; ctx.fillRect(ox, oy + HEADER_H - 1, innerW, 1);

  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = text1; ctx.fillText('Hav\u00ebn Hub', ox + 16, oy + HEADER_H / 2 - 9);
  ctx.font = '400 10px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = text2;
  var now = new Date(); var dateStr = now.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric', year:'numeric' });
  ctx.fillText(dateStr, ox + 16, oy + HEADER_H / 2 + 11);

  ctx.textAlign = 'right';
  var cnt = layout.length; ctx.font = '600 12px sans-serif';
  ctx.fillStyle = text2; ctx.fillText(cnt + ' widget' + (cnt !== 1 ? 's' : ''), ox + innerW - 16, oy + HEADER_H / 2 + 2);

  ctx.textAlign = 'left';
  layout.forEach(function(item) {
    var bx = ox + MARGIN + (item.x - minX), by = oy + HEADER_H + MARGIN + (item.y - minY);
    var bw = item.w, bh = item.h;
    var col = _snapshotColors[item.t] || accent;
    var prev = _snapshotBubblePreview(grid ? grid.querySelector('[data-bubble="' + item.uid + '"]') : null, item.t);

    ctx.fillStyle = isDark ? '#161616' : '#ffffff';
    ctx.beginPath(); _roundedRect(ctx, bx, by, bw, bh, 8); ctx.fill();
    ctx.strokeStyle = borderLight; ctx.lineWidth = 1;
    ctx.beginPath(); _roundedRect(ctx, bx, by, bw, bh, 8); ctx.stroke();

    var stripH = 26;
    ctx.fillStyle = col;
    ctx.beginPath(); _roundedRect(ctx, bx, by, bw, stripH, [8,8,0,0]); ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#fff'; ctx.fillText(prev.title, bx + 10, by + stripH / 2);

    ctx.fillStyle = text1;
    ctx.font = '400 9px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
    var lineY = by + stripH + 8;
    var maxLines = Math.max(0, Math.floor((bh - stripH - 8) / 15));
    prev.lines.slice(0, maxLines).forEach(function(line) {
      var tw = ctx.measureText(line).width;
      if (tw > bw - 16) {
        while (line.length > 1 && ctx.measureText(line + '\u2026').width > bw - 16) line = line.slice(0, -1);
        line += '\u2026';
      }
      ctx.fillStyle = text1; ctx.fillText(line, bx + 10, lineY + 7);
      lineY += 15;
    });
  });

  ctx.restore();
  var blob = null;
  try {
    c.toBlob(function(b) {
      blob = b;
      if (!blob) { if (typeof showToast === 'function') showToast('Failed to capture snapshot', 'error', 2000); return; }
      var file = new File([blob], 'haven-hub-snapshot.png', { type: 'image/png' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Hav\u00ebn Hub' }).catch(function(){});
      } else {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'haven-hub-snapshot.png';
        document.body.appendChild(a); a.click();
        setTimeout(function() { document.body.removeChild(a); URL.revokeObjectURL(a.href); }, 1000);
      }
    }, 'image/png');
  } catch(e) { if (typeof showToast === 'function') showToast('Snapshot failed', 'error', 2000); }
};

/* ─── Auto-save canvas on page unload ─────────── */
(function initCanvasAutoSave() {
  window.addEventListener('beforeunload', function() {
    if (typeof HAVEN_UNLOAD_BLOCKED !== 'undefined' && HAVEN_UNLOAD_BLOCKED) return;
    if (typeof saveHubContent === 'function') {
      try { saveHubContent(); } catch(e) {}
    }
  });
})();

/* ─── Spotify sidebar sync ──────────────────── */
(function initSpotifySync() {
  var _origNav = window.spSideNav;
  if (typeof _origNav === 'function') {
    window.spSideNav = function(dir) {
      _origNav(dir);
      _updateSpotifyBubbles();
    };
  }
  // Also patch spAddPlaylist / spRemovePlaylist
  var _origAdd = window.spAddPlaylist;
  if (typeof _origAdd === 'function') {
    window.spAddPlaylist = function() {
      _origAdd();
      _updateSpotifyBubbles();
    };
  }
  var _origDel = window.spDeletePlaylist;
  if (typeof _origDel === 'function') {
    window.spDeletePlaylist = function(id) {
      _origDel(id);
      _updateSpotifyBubbles();
    };
  }
  var _origPlay = window.spPlayPlaylist;
  if (typeof _origPlay === 'function') {
    window.spPlayPlaylist = function(id) {
      _origPlay(id);
      _updateSpotifyBubbles();
    };
  }
  function _updateSpotifyBubbles() {
    var _id = null, _playlists = [];
    try { _id = localStorage.getItem('haven-spotify-active') || null; } catch(e) {}
    try { _playlists = JSON.parse(localStorage.getItem('haven-spotify-playlists') || '[]'); } catch(e) {}
    if (!Array.isArray(_playlists)) _playlists = [];
    if (typeof spCleanId === 'function') {
      _id = spCleanId(_id);
      _playlists = _playlists.filter(function(p) { return p && spCleanId(p.id); });
      _playlists.forEach(function(p) { p.id = spCleanId(p.id); });
    }
    if (_id && _playlists.length && !_playlists.some(function(p) { return p.id === _id; })) _id = _playlists[0].id;
    var _active = _playlists.find(function(p) { return p.id === _id; });
    document.querySelectorAll('.spotify-widget').forEach(function(w) {
      var ifr = w.querySelector('iframe');
      var header = w.querySelector('.spotify-header span');
      if (ifr && _active) {
        var _targetSrc = 'https://open.spotify.com/embed/playlist/' + _active.id + '?utm_source=generator';
        if (ifr.src !== _targetSrc) ifr.src = _targetSrc;
        if (header) header.textContent = _active.name;
      } else if (w.classList.contains('spotify-empty') && _active) {
        // Had empty state, now has playlist — re-render to get the iframe
        renderHubBento();
      } else if (ifr && !_active) {
        // Had playlist, now empty — re-render to show empty state
        renderHubBento();
      }
    });
  }
  window._updateSpotifyBubbles = _updateSpotifyBubbles;
})();

/* ─── Patch updateSectionHandles ────────────── */
const _origUpdateHandles = typeof updateSectionHandles === 'function' ? updateSectionHandles : function() {};
updateSectionHandles = function() {
  if (typeof _origUpdateHandles === 'function') _origUpdateHandles();
  if (hubEditMode) {
    document.querySelectorAll('.hub-section-header').forEach(h => h.classList.add('visible'));
    document.querySelectorAll('.hub-section-drag-handle').forEach(h => h.classList.add('hub-section-drag-handle-visible'));
  }
};

// ─── Hub Plus Bubble ──────────────────────────────────────
(function initHubPlusBubble() {
  var KEY = 'haven-plus-bubble-hub';
  var DEFAULTS = [
    { id: 'add-widget', label: 'Add Widget', icon: '+', color: 'var(--accent)' },
    { id: 'guide', label: 'Show Guide', icon: '?', color: 'var(--text-primary)' },
    { id: 'edit', label: 'Toggle Edit', icon: '✎', color: 'var(--text-primary)' },
    { id: 'today', label: 'Today Overview', icon: '◎', color: 'var(--text-primary)' },
  ];

  function loadCfg() {
    try { return JSON.parse(localStorage.getItem(KEY)) || DEFAULTS; }
    catch { return DEFAULTS; }
  }
  function saveCfg(cfg) { localStorage.setItem(KEY, JSON.stringify(cfg)); }

  function renderPopup() {
    var list = document.getElementById('menuPlusList');
    if (!list) return;
    var cfg = loadCfg();
    list.innerHTML = '';
    cfg.forEach(function(a) {
      if (a.visible === false) return;
      var btn = document.createElement('button');
      btn.className = 'plus-action-item';
      btn.innerHTML = '<span style="width:18px;text-align:center;flex-shrink:0;color:' + (a.color || 'var(--text-primary)') + '">' + a.icon + '</span>' + a.label;
      btn.addEventListener('click', function() { closeHubMenu(); handleAction(a.id); });
      list.appendChild(btn);
    });
  }

  function renderEditMode() {
    var list = document.getElementById('menuPlusList');
    if (!list) return;
    var cfg = loadCfg();
    list.innerHTML = '';
    cfg.forEach(function(a, i) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 8px;border-radius:6px;margin-bottom:2px';
      row.innerHTML =
        '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;font-size:0.8rem">' +
          '<input type="checkbox" data-plus-idx="' + i + '" ' + (a.visible !== false ? 'checked' : '') + ' style="margin:0">' +
          '<span>' + a.label + '</span>' +
        '</label>';
      row.querySelector('input')?.addEventListener('change', function() {
        var idx = parseInt(this.dataset.plusIdx);
        var c = loadCfg();
        c[idx].visible = this.checked;
        saveCfg(c);
      });
      list.appendChild(row);
    });
  }

  function handleAction(id) {
    switch (id) {
      case 'add-widget':
        var fabAdd = document.getElementById('hubFabCustomize');
        if (fabAdd) fabAdd.click();
        break;
      case 'guide':
        if (typeof showCanvasGuide === 'function') showCanvasGuide();
        break;
      case 'edit':
        var fabEdit = document.getElementById('hubFabCustomize');
        if (fabEdit) fabEdit.click();
        break;
      case 'today':
        var todaySec = document.querySelector('[data-hub-section="today"]');
        if (todaySec) todaySec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
    }
  }

  var menuPlus = document.getElementById('menuPlus');
  var menuPlusPopup = document.getElementById('menuPlusPopup');
  var plusEditing = false;
  if (menuPlus && menuPlusPopup) {
    menuPlus.addEventListener('click', function(e) {
      e.stopPropagation();
      plusEditing = false;
      var clbl = document.getElementById('menuPlusCustLabel');
      if (clbl) clbl.textContent = 'Customize';
      var cust = document.getElementById('menuPlusCustomize');
      if (cust) cust.style.opacity = '0.6';
      renderPopup();
      menuPlusPopup.classList.toggle('hidden');
    });
    document.getElementById('menuPlusCustomize')?.addEventListener('click', function(e) {
      e.stopPropagation();
      plusEditing = !plusEditing;
      var lbl = document.getElementById('menuPlusCustLabel');
      if (plusEditing) {
        if (lbl) lbl.textContent = 'Done';
        this.style.opacity = '1';
        renderEditMode();
      } else {
        if (lbl) lbl.textContent = 'Customize';
        this.style.opacity = '0.6';
        renderPopup();
      }
    });
    document.addEventListener('click', function(e) {
      if (!menuPlus.contains(e.target) && !menuPlusPopup.contains(e.target)) {
        menuPlusPopup.classList.add('hidden');
        plusEditing = false;
        var clbl = document.getElementById('menuPlusCustLabel');
        if (clbl) clbl.textContent = 'Customize';
        var cust = document.getElementById('menuPlusCustomize');
        if (cust) cust.style.opacity = '0.6';
      }
    });
  }
})();
