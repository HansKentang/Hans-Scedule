const puppeteer = require('puppeteer');
const URL = 'http://127.0.0.1:8321/index.html';

(async () => {
  const fs = require('fs');
  const exe = ['C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
               'C:/Program Files/Google/Chrome/Application/chrome.exe']
              .filter(p => fs.existsSync(p))[0];
  const browser = await puppeteer.launch({ headless: 'new', executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  page.on('pageerror', e => console.log('PAGE ERROR:', e));
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });

  await page.evaluateOnNewDocument(() => {
    try { sessionStorage.setItem('haven-guest', '1'); } catch (e) {}
  });

  await page.goto(URL, { waitUntil: 'networkidle2' });
  await page.waitForFunction('typeof renderHubBento === "function"', { timeout: 20000 });
  await new Promise(r => setTimeout(r, 800));

  // Enter edit mode
  await page.evaluate(() => {
    if (typeof enterHubEdit === 'function') enterHubEdit();
    else if (typeof toggleHubEdit === 'function') toggleHubEdit();
    else { hubEditMode = true; renderHubBento(); }
  });
  await new Promise(r => setTimeout(r, 800));

  const editOn = await page.evaluate(() => typeof hubEditMode !== 'undefined' ? hubEditMode : 'no var');
  console.log('Edit mode:', editOn);

  // Check if study widget exists, add if not
  let studyBubble = await page.evaluate(() => {
    const bubbles = document.querySelectorAll('.bento-bubble');
    for (const b of bubbles) {
      const head = b.querySelector('.w-head span');
      if (head && head.textContent === 'Study') return b.dataset.bubble;
    }
    return null;
  });
  console.log('Study bubble:', studyBubble);

  if (!studyBubble) {
    // Add a study widget via hubContent
    await page.evaluate(() => {
      if (!hubContent.bentoLayout) hubContent.bentoLayout = [];
      const uid = 'test-study-' + Date.now();
      hubContent.bentoLayout.push({ x: 0, y: 0, w: 2, h: 2, t: 'study', id: uid });
      if (!hubContent.study) hubContent.study = [
        { id: 's1', name: 'Mathematics', color: '#6366f1', collapsed: false, chapters: [
          { id: 'c1', name: 'Algebra', collapsed: false, items: [
            { id: 'i1', text: 'Quadratic equations', done: false },
            { id: 'i2', text: 'Linear systems', done: true }
          ]},
          { id: 'c2', name: 'Calculus', collapsed: false, items: [
            { id: 'i3', text: 'Limits', done: false }
          ]}
        ]},
        { id: 's2', name: 'Physics', color: '#ec4899', collapsed: false, chapters: [
          { id: 'c3', name: 'Mechanics', collapsed: false, items: [
            { id: 'i4', text: 'Newton laws', done: false }
          ]}
        ]},
        { id: 's3', name: 'Chemistry', color: '#14b8a6', collapsed: false, chapters: [
          { id: 'c4', name: 'Organic', collapsed: false, items: [
            { id: 'i5', text: 'Alkanes', done: false }
          ]}
        ]}
      ];
      saveHubContent();
      renderHubBento();
    });
    await new Promise(r => setTimeout(r, 800));
    studyBubble = await page.evaluate(() => {
      const bubbles = document.querySelectorAll('.bento-bubble');
      for (const b of bubbles) {
        const head = b.querySelector('.w-head span');
        if (head && head.textContent === 'Study') return b.dataset.bubble;
      }
      return null;
    });
    console.log('Study bubble after add:', studyBubble);
  }

  // Check drag handles
  const handles = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('[data-st-drag-subj]')).map(h => ({
      id: h.dataset.stDragSubj,
      draggable: h.draggable,
      text: h.textContent.trim(),
      rect: { x: Math.round(h.getBoundingClientRect().x), y: Math.round(h.getBoundingClientRect().y), w: Math.round(h.getBoundingClientRect().width), h: Math.round(h.getBoundingClientRect().height) }
    }));
  });
  console.log('\nSubject drag handles:', handles.length);
  handles.forEach(h => console.log('  ', JSON.stringify(h)));

  // Check drop zones
  const zones = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('[data-st-subj-drop]')).map(z => ({
      id: z.dataset.stSubjDrop,
      rect: { x: Math.round(z.getBoundingClientRect().x), y: Math.round(z.getBoundingClientRect().y), w: Math.round(z.getBoundingClientRect().width), h: Math.round(z.getBoundingClientRect().height) }
    }));
  });
  console.log('\nSubject drop zones:', zones.length);
  zones.forEach(z => console.log('  ', JSON.stringify(z)));

  // Check _holdExcluded
  const holdCheck = await page.evaluate(() => {
    if (typeof _holdExcluded !== 'function') return 'no function';
    const test = document.createElement('span');
    test.setAttribute('data-st-drag-subj', 'test');
    document.body.appendChild(test);
    const result = _holdExcluded(test);
    test.remove();
    return String(result);
  });
  console.log('\n_holdExcluded(dragSubjHandle):', holdCheck);

  // Simulate mousedown on a handle and check if _holdPending is null (should be)
  const holdTest = await page.evaluate(() => {
    const handle = document.querySelector('[data-st-drag-subj]');
    if (!handle) return 'no handle';
    const rect = handle.getBoundingClientRect();
    handle.dispatchEvent(new MouseEvent('mousedown', {
      bubbles: true,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
      button: 0
    }));
    return {
      holdPending: typeof _holdPending !== 'undefined' ? (_holdPending ? 'SET (BUG!)' : 'null (OK)') : 'no var'
    };
  });
  console.log('After mousedown on handle:', JSON.stringify(holdTest));

  // Check if the handle's parent (.w-st-subj-head) has pointer-events issues
  const cssCheck = await page.evaluate(() => {
    const handle = document.querySelector('[data-st-drag-subj]');
    if (!handle) return 'no handle';
    const s = window.getComputedStyle(handle);
    const parent = handle.closest('.w-st-subj-head');
    const ps = parent ? window.getComputedStyle(parent) : null;
    const bubble = handle.closest('.bento-bubble');
    const bs = bubble ? window.getComputedStyle(bubble) : null;
    return {
      handle: { pointerEvents: s.pointerEvents, cursor: s.cursor, touchAction: s.touchAction, userSelect: s.userSelect, opacity: s.opacity, display: s.display, visibility: s.visibility },
      parent: ps ? { pointerEvents: ps.pointerEvents, cursor: ps.cursor, touchAction: ps.touchAction, userSelect: ps.userSelect } : null,
      bubble: bs ? { pointerEvents: bs.pointerEvents, overflow: bs.overflow, userSelect: bs.userSelect } : null
    };
  });
  console.log('\nCSS check:', JSON.stringify(cssCheck, null, 2));

  // Now try an actual HTML5 drag simulation
  // Use CDP session to dispatch drag events
  const client = await page.target().createCDPSession();

  // Get handle position
  const handlePos = await page.evaluate(() => {
    const h = document.querySelector('[data-st-drag-subj]');
    if (!h) return null;
    const r = h.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  console.log('\nHandle center:', JSON.stringify(handlePos));

  // Get second subject drop zone position
  const zonePos = await page.evaluate(() => {
    const zones = document.querySelectorAll('[data-st-subj-drop]');
    if (zones.length < 2) return null;
    const r = zones[1].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, id: zones[1].dataset.stSubjDrop };
  });
  console.log('Target drop zone:', JSON.stringify(zonePos));

  // Simulate drag via mouse events (Puppeteer doesn't support HTML5 DnD natively)
  // Instead, let's check if dragstart fires correctly
  const dragTest = await page.evaluate(() => {
    return new Promise((resolve) => {
      const handle = document.querySelector('[data-st-drag-subj]');
      if (!handle) { resolve('no handle'); return; }

      let dragStarted = false;
      let dragKind = null;
      let dragId = null;

      // Listen on bento-grid for dragstart
      const grid = document.querySelector('.bento-grid');
      const origDragStart = grid.__dragStartTest;
      grid.addEventListener('dragstart', function testHandler(e) {
        dragStarted = true;
        dragKind = typeof _stDragKind !== 'undefined' ? _stDragKind : 'no var';
        dragId = typeof _stDragId !== 'undefined' ? _stDragId : 'no var';
        grid.removeEventListener('dragstart', testHandler);
        resolve({ dragStarted, dragKind, dragId });
      }, true);

      // Also set a timeout in case dragstart never fires
      setTimeout(() => {
        if (!dragStarted) resolve({ dragStarted: false, reason: 'dragstart never fired' });
      }, 2000);

      // Dispatch a synthetic dragstart event on the handle
      const rect = handle.getBoundingClientRect();
      const ds = new DragEvent('dragstart', {
        bubbles: true,
        cancelable: true,
        dataTransfer: new DataTransfer()
      });
      handle.dispatchEvent(ds);
    });
  });
  console.log('\nDrag test:', JSON.stringify(dragTest));

  await page.screenshot({ path: 'C:/Users/ASUS/AppData/Local/Temp/st_fix_probe.png' });
  console.log('\nScreenshot saved.');

  await browser.close();
})();
