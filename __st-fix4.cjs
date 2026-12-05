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

  await page.evaluateOnNewDocument(() => {
    try { sessionStorage.setItem('haven-guest', '1'); } catch (e) {}
  });

  await page.goto(URL, { waitUntil: 'networkidle2' });
  await page.waitForFunction('typeof renderHubBento === "function"', { timeout: 20000 });
  await new Promise(r => setTimeout(r, 800));

  // Enter edit mode
  await page.evaluate(() => {
    if (typeof enterHubEdit === 'function') enterHubEdit();
    else { hubEditMode = true; renderHubBento(); }
  });
  await new Promise(r => setTimeout(r, 500));

  // Set up study widget with a wider tile
  await page.evaluate(() => {
    if (!hubContent.bentoLayout) hubContent.bentoLayout = [];
    hubContent.bentoLayout = hubContent.bentoLayout.filter(b => b.t !== 'study');
    const uid = 'test-study-' + Date.now();
    hubContent.bentoLayout.push({ x: 0, y: 0, w: 4, h: 3, t: 'study', id: uid });
    hubContent.study = [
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
    try { localStorage.setItem('haven-hub-content', JSON.stringify(hubContent)); } catch(e) {}
    renderHubBento();
  });
  await new Promise(r => setTimeout(r, 1000));

  // Now measure the actual widths
  const measurements = await page.evaluate(() => {
    const bubbles = document.querySelectorAll('.bento-bubble');
    let studyBubble = null;
    for (const b of bubbles) {
      const head = b.querySelector('.w-head span');
      if (head && head.textContent === 'Study') { studyBubble = b; break; }
    }
    if (!studyBubble) return 'no study bubble';

    const br = studyBubble.getBoundingClientRect();
    const list = studyBubble.querySelector('.w-st-list');
    const lr = list ? list.getBoundingClientRect() : null;
    const subjects = studyBubble.querySelectorAll('.w-st-subj');
    const subjData = Array.from(subjects).map(s => {
      const r = s.getBoundingClientRect();
      const head = s.querySelector('.w-st-subj-head');
      const hr = head ? head.getBoundingClientRect() : null;
      const handle = s.querySelector('[data-st-drag-subj]');
      const handleR = handle ? handle.getBoundingClientRect() : null;
      const dropZone = s.querySelector('[data-st-subj-drop]');
      const dzR = dropZone ? dropZone.getBoundingClientRect() : null;
      return {
        subj_rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        head_rect: hr ? { x: Math.round(hr.x), y: Math.round(hr.y), w: Math.round(hr.width), h: Math.round(hr.height) } : null,
        handle_rect: handleR ? { x: Math.round(handleR.x), y: Math.round(handleR.y), w: Math.round(handleR.width), h: Math.round(handleR.height) } : null,
        dropZone_rect: dzR ? { x: Math.round(dzR.x), y: Math.round(dzR.y), w: Math.round(dzR.width), h: Math.round(dzR.height) } : null,
      };
    });
    return {
      bubble: { x: Math.round(br.x), y: Math.round(br.y), w: Math.round(br.width), h: Math.round(br.height) },
      list: lr ? { x: Math.round(lr.x), y: Math.round(lr.y), w: Math.round(lr.width), h: Math.round(lr.height) } : null,
      subjects: subjData
    };
  });
  console.log('Measurements:', JSON.stringify(measurements, null, 2));

  // Now check if the .w-st-subj-head actually fills the width
  // and if the drop zone is the FULL head or just part of it
  const headWidthCheck = await page.evaluate(() => {
    const heads = document.querySelectorAll('.w-st-subj-head');
    return Array.from(heads).map(h => {
      const r = h.getBoundingClientRect();
      const cs = window.getComputedStyle(h);
      const firstChild = h.firstElementChild;
      const lastChild = h.lastElementChild;
      return {
        width: Math.round(r.width),
        height: Math.round(r.height),
        display: cs.display,
        flexWrap: cs.flexWrap,
        overflow: cs.overflow,
        children: Array.from(h.children).map(c => ({
          tag: c.tagName,
          class: c.className.substring(0, 40),
          w: Math.round(c.getBoundingClientRect().width)
        }))
      };
    });
  });
  console.log('\nHead details:', JSON.stringify(headWidthCheck, null, 2));

  // Check the .w-st-subj (the outer container) width
  const subjWidthCheck = await page.evaluate(() => {
    const subjs = document.querySelectorAll('.w-st-subj');
    return Array.from(subjs).map(s => {
      const r = s.getBoundingClientRect();
      const cs = window.getComputedStyle(s);
      return { width: Math.round(r.width), display: cs.display, overflow: cs.overflow };
    });
  });
  console.log('\nSubject container:', JSON.stringify(subjWidthCheck, null, 2));

  // The key question: when dragging subject s1 over subject s2's area,
  // does e.target.closest('[data-st-subj-drop]') find the drop zone?
  // The drop zone IS the .w-st-subj-head, so it should work if the head is wide enough.
  // But if the head is only 18px wide, the drop target is tiny.

  // Check the bento-scroll width (the scrollable container inside the bubble)
  const scrollCheck = await page.evaluate(() => {
    const scrolls = document.querySelectorAll('.bento-scroll');
    return Array.from(scrolls).map(s => {
      const r = s.getBoundingClientRect();
      const cs = window.getComputedStyle(s);
      return { width: Math.round(r.width), height: Math.round(r.height), overflow: cs.overflow, overflowY: cs.overflowY };
    });
  });
  console.log('\nBento scrolls:', JSON.stringify(scrollCheck, null, 2));

  await browser.close();
})();
