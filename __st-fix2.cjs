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

  // Add study widget with test data
  await page.evaluate(() => {
    if (!hubContent.bentoLayout) hubContent.bentoLayout = [];
    const uid = 'test-study-' + Date.now();
    hubContent.bentoLayout.push({ x: 0, y: 0, w: 2, h: 2, t: 'study', id: uid });
    if (!hubContent.study) hubContent.study = [
      { id: 's1', name: 'Mathematics', color: '#6366f1', collapsed: false, chapters: [
        { id: 'c1', name: 'Algebra', collapsed: false, items: [
          { id: 'i1', text: 'Quadratic equations', done: false }
        ]}
      ]},
      { id: 's2', name: 'Physics', color: '#ec4899', collapsed: false, chapters: [
        { id: 'c2', name: 'Mechanics', collapsed: false, items: [
          { id: 'i3', text: 'Newton laws', done: false }
        ]}
      ]}
    ];
    saveHubContent();
    renderHubBento();
  });
  await new Promise(r => setTimeout(r, 1000));

  // Check what's inside the study bubble
  const studyInfo = await page.evaluate(() => {
    const bubbles = document.querySelectorAll('.bento-bubble');
    for (const b of bubbles) {
      const head = b.querySelector('.w-head span');
      if (head && head.textContent === 'Study') {
        return {
          bubble: b.dataset.bubble,
          innerHTML_length: b.innerHTML.length,
          has_st_list: !!b.querySelector('.w-st-list'),
          has_st_subj: !!b.querySelector('.w-st-subj'),
          has_st_subj_head: !!b.querySelector('.w-st-subj-head'),
          has_drag_subj: !!b.querySelector('[data-st-drag-subj]'),
          has_st_add_subject: !!b.querySelector('[data-st-add-subject]'),
          has_st_toggle_subj: !!b.querySelector('[data-st-toggle-subj]'),
          isEdit_class: b.className,
          editUI: !!b.querySelector('.edit-ui, .bento-toolbar'),
          first_200_chars: b.innerHTML.substring(0, 200)
        };
      }
    }
    return null;
  });
  console.log('Study bubble info:', JSON.stringify(studyInfo, null, 2));

  // Check hubEditMode
  const editMode = await page.evaluate(() => typeof hubEditMode !== 'undefined' ? hubEditMode : 'no var');
  console.log('hubEditMode:', editMode);

  // Check if the study widget knows about edit mode
  const editAttr = await page.evaluate(() => {
    const bubbles = document.querySelectorAll('.bento-bubble');
    for (const b of bubbles) {
      const head = b.querySelector('.w-head span');
      if (head && head.textContent === 'Study') {
        // Check contenteditable attributes
        const editables = b.querySelectorAll('[contenteditable]');
        return Array.from(editables).map(e => ({ tag: e.tagName, ce: e.getAttribute('contenteditable'), cls: e.className }));
      }
    }
    return [];
  });
  console.log('Contenteditable elements:', JSON.stringify(editAttr, null, 2));

  // Check the study widget's editUI presence
  const editUICheck = await page.evaluate(() => {
    const bubbles = document.querySelectorAll('.bento-bubble');
    for (const b of bubbles) {
      const head = b.querySelector('.w-head span');
      if (head && head.textContent === 'Study') {
        const toolbar = b.querySelector('.bento-toolbar');
        const moveBtn = b.querySelector('[data-move-bubble]');
        const removeBtn = b.querySelector('[data-remove-bubble]');
        return {
          hasToolbar: !!toolbar,
          hasMoveBtn: !!moveBtn,
          hasRemoveBtn: !!removeBtn,
          bubbleClasses: b.className
        };
      }
    }
    return null;
  });
  console.log('Edit UI:', JSON.stringify(editUICheck, null, 2));

  // Check if isEdit is passed to the render function
  // Let's look at the actual HTML of the study widget body
  const bodyHTML = await page.evaluate(() => {
    const bubbles = document.querySelectorAll('.bento-bubble');
    for (const b of bubbles) {
      const head = b.querySelector('.w-head span');
      if (head && head.textContent === 'Study') {
        const list = b.querySelector('.w-st-list');
        return list ? list.innerHTML.substring(0, 500) : 'no .w-st-list';
      }
    }
    return 'no study bubble';
  });
  console.log('\nStudy list HTML (first 500 chars):', bodyHTML);

  await page.screenshot({ path: 'C:/Users/ASUS/AppData/Local/Temp/st_fix2.png' });

  await browser.close();
})();
