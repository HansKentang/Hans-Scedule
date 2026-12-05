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

  // Clear storage to start fresh
  await page.evaluateOnNewDocument(() => {
    try { sessionStorage.setItem('haven-guest', '1'); } catch (e) {}
  });

  await page.goto(URL, { waitUntil: 'networkidle2' });
  await page.waitForFunction('typeof renderHubBento === "function"', { timeout: 20000 });
  await new Promise(r => setTimeout(r, 800));

  // First, add a study widget using the widget picker
  // Enter edit mode
  await page.evaluate(() => {
    if (typeof enterHubEdit === 'function') enterHubEdit();
    else if (typeof toggleHubEdit === 'function') toggleHubEdit();
    else { hubEditMode = true; renderHubBento(); }
  });
  await new Promise(r => setTimeout(r, 500));

  // Click the "Add" button to open the widget picker
  const addBtnClicked = await page.evaluate(() => {
    const btn = document.querySelector('[data-action="add"], #hubAddBtn, .bento-tool-btn[data-action="add"]');
    if (btn) { btn.click(); return true; }
    return false;
  });
  console.log('Add button clicked:', addBtnClicked);
  await new Promise(r => setTimeout(r, 500));

  // Look for study option in the picker
  const pickerContent = await page.evaluate(() => {
    // Check for any open picker/menu
    const picker = document.querySelector('.widget-picker, .bento-picker, .add-widget-menu, [data-widget-type]');
    if (!picker) {
      // Maybe it's a popup
      const popups = document.querySelectorAll('.hub-popup-overlay, .bento-popup, [class*="picker"]');
      return { popups: Array.from(popups).map(p => p.className), pickerFound: false };
    }
    return { pickerFound: true, html: picker.innerHTML.substring(0, 300) };
  });
  console.log('Picker:', JSON.stringify(pickerContent));

  // Alternative: directly manipulate hubContent and force render
  // The issue might be that saveHubContent reads from localStorage which overwrites hubContent.study
  // Let's try setting localStorage directly
  await page.evaluate(() => {
    // First, ensure we have a clean hubContent
    if (!hubContent.bentoLayout) hubContent.bentoLayout = [];
    
    // Check current bentoLayout
    const existing = hubContent.bentoLayout.find(b => b.t === 'study');
    if (!existing) {
      const uid = 'test-study-' + Date.now();
      hubContent.bentoLayout.push({ x: 0, y: 0, w: 2, h: 2, t: 'study', id: uid });
    }
    
    // Set study data
    hubContent.study = [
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
    
    // Save to localStorage first, THEN render
    // The save function might use _p() prefix
    try {
      localStorage.setItem('haven-hub-content', JSON.stringify(hubContent));
    } catch(e) { console.log('localStorage save error:', e); }
    
    console.log('hubContent.study before render:', JSON.stringify(hubContent.study ? hubContent.study.map(s => s.name) : 'empty'));
    renderHubBento();
  });
  await new Promise(r => setTimeout(r, 1000));

  // Check study widget state
  const studyInfo = await page.evaluate(() => {
    const bubbles = document.querySelectorAll('.bento-bubble');
    for (const b of bubbles) {
      const head = b.querySelector('.w-head span');
      if (head && head.textContent === 'Study') {
        const handles = b.querySelectorAll('[data-st-drag-subj]');
        const dropZones = b.querySelectorAll('[data-st-subj-drop]');
        const subjects = b.querySelectorAll('.w-st-subj');
        const contentEditables = b.querySelectorAll('[contenteditable]');
        return {
          has_st_subj: subjects.length,
          has_drag_subj: handles.length,
          has_drop_zones: dropZones.length,
          contenteditable_count: contentEditables.length,
          editMode: typeof hubEditMode !== 'undefined' ? hubEditMode : 'no var',
          study_data: JSON.stringify(hubContent.study ? hubContent.study.map(s => s.name) : 'empty')
        };
      }
    }
    return 'no study bubble';
  });
  console.log('\nStudy info:', JSON.stringify(studyInfo, null, 2));

  // If we have handles, test the drag
  if (studyInfo && typeof studyInfo === 'object' && studyInfo.has_drag_subj > 0) {
    // Check handle details
    const handleInfo = await page.evaluate(() => {
      const handles = document.querySelectorAll('[data-st-drag-subj]');
      return Array.from(handles).map(h => {
        const r = h.getBoundingClientRect();
        const s = window.getComputedStyle(h);
        return {
          id: h.dataset.stDragSubj,
          draggable: h.draggable,
          rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
          css: { pointerEvents: s.pointerEvents, cursor: s.cursor, touchAction: s.touchAction, opacity: s.opacity, display: s.display, visibility: s.visibility }
        };
      });
    });
    console.log('\nHandle details:', JSON.stringify(handleInfo, null, 2));

    // Check drop zones
    const dropInfo = await page.evaluate(() => {
      const zones = document.querySelectorAll('[data-st-subj-drop]');
      return Array.from(zones).map(z => {
        const r = z.getBoundingClientRect();
        return { id: z.dataset.stSubjDrop, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
      });
    });
    console.log('Drop zones:', JSON.stringify(dropInfo, null, 2));

    // Test _holdExcluded
    const holdCheck = await page.evaluate(() => {
      const h = document.querySelector('[data-st-drag-subj]');
      if (!h || typeof _holdExcluded !== 'function') return 'cant test';
      return String(_holdExcluded(h));
    });
    console.log('_holdExcluded(handle):', holdCheck);

    // Test mousedown doesn't start hold
    const mousedownTest = await page.evaluate(() => {
      const h = document.querySelector('[data-st-drag-subj]');
      if (!h) return 'no handle';
      const r = h.getBoundingClientRect();
      h.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: r.left + 5, clientY: r.top + 5, button: 0 }));
      return _holdPending ? 'HOLD SET (BUG)' : 'hold null (OK)';
    });
    console.log('Mousedown test:', mousedownTest);

    // Now test if there are any event listeners that call preventDefault on dragstart
    // by checking if the dragstart event gets cancelled
    const dragStartTest = await page.evaluate(() => {
      const h = document.querySelector('[data-st-drag-subj]');
      if (!h) return 'no handle';
      
      // Check if there's a parent element with draggable=false or user-select that blocks
      let el = h;
      const chain = [];
      while (el && el !== document.body) {
        chain.push({
          tag: el.tagName,
          class: el.className,
          draggable: el.draggable,
          style_userSelect: el.style.userSelect || '',
          style_pointerEvents: el.style.pointerEvents || '',
        });
        el = el.parentElement;
      }
      return chain;
    });
    console.log('\nParent chain:', JSON.stringify(dragStartTest, null, 2));
  }

  await page.screenshot({ path: 'C:/Users/ASUS/AppData/Local/Temp/st_fix3.png' });
  await browser.close();
})();
