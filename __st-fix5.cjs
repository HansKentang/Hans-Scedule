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
    else { hubEditMode = true; renderHubBento(); }
  });
  await new Promise(r => setTimeout(r, 500));

  // Set up study widget with PROPER pixel dimensions (280x280)
  await page.evaluate(() => {
    if (!hubContent.bentoLayout) hubContent.bentoLayout = [];
    hubContent.bentoLayout = hubContent.bentoLayout.filter(b => b.t !== 'study');
    const uid = 'test-study-' + Date.now();
    hubContent.bentoLayout.push({ x: 0, y: 0, w: 280, h: 400, t: 'study', id: uid, uid: uid });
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
    try { localStorage.setItem('haven-hub-content', JSON.stringify(hubContent)); } catch(e) {}
    renderHubBento();
  });
  await new Promise(r => setTimeout(r, 1000));

  // Verify widget is properly sized now
  const sizing = await page.evaluate(() => {
    const bubbles = document.querySelectorAll('.bento-bubble');
    for (const b of bubbles) {
      const head = b.querySelector('.w-head span');
      if (head && head.textContent === 'Study') {
        const r = b.getBoundingClientRect();
        const handles = b.querySelectorAll('[data-st-drag-subj]');
        const zones = b.querySelectorAll('[data-st-subj-drop]');
        const subjects = b.querySelectorAll('.w-st-subj');
        const subjInfo = Array.from(subjects).map(s => {
          const sr = s.getBoundingClientRect();
          const hr = s.querySelector('.w-st-subj-head').getBoundingClientRect();
          return {
            name: s.querySelector('.w-st-subj-name')?.textContent,
            subj_w: Math.round(sr.width),
            head_w: Math.round(hr.width),
            head_h: Math.round(hr.height),
          };
        });
        return {
          bubble_w: Math.round(r.width),
          bubble_h: Math.round(r.height),
          handles: handles.length,
          dropZones: zones.length,
          subjects: subjInfo
        };
      }
    }
    return 'no study bubble';
  });
  console.log('Sizing:', JSON.stringify(sizing, null, 2));

  // Now try the actual HTML5 drag using CDP Input.dispatchDragEvent
  if (sizing && typeof sizing === 'object' && sizing.handles > 0) {
    // Get handle and drop zone positions
    const positions = await page.evaluate(() => {
      const handles = document.querySelectorAll('[data-st-drag-subj]');
      const zones = document.querySelectorAll('[data-st-subj-drop]');
      if (handles.length < 1 || zones.length < 2) return null;
      const hR = handles[0].getBoundingClientRect();
      const zR = zones[1].getBoundingClientRect(); // drop on second subject
      return {
        handle: { x: hR.left + hR.width/2, y: hR.top + hR.height/2 },
        dropZone: { x: zR.left + zR.width/2, y: zR.top + zR.height/2 - 5 } // drop above center = before
      };
    });
    console.log('\nPositions:', JSON.stringify(positions));

    if (positions) {
      // Use CDP to do a real drag
      const client = await page.target().createCDPSession();
      
      // Listen for drag events on the page
      const dragEvents = [];
      await page.evaluate(() => {
        window.__dragLog = [];
        document.querySelector('.bento-grid').addEventListener('dragstart', function(e) {
          window.__dragLog.push({ type: 'dragstart', target: e.target.className, stDragKind: typeof _stDragKind !== 'undefined' ? _stDragKind : '?' });
        }, true);
        document.querySelector('.bento-grid').addEventListener('dragover', function(e) {
          if (typeof _stDragKind !== 'undefined' && _stDragKind === 'subject') {
            window.__dragLog.push({ type: 'dragover', preventDefault: e.defaultPrevented });
          }
        }, true);
        document.querySelector('.bento-grid').addEventListener('drop', function(e) {
          window.__dragLog.push({ type: 'drop', preventDefault: e.defaultPrevented });
        }, true);
        document.querySelector('.bento-grid').addEventListener('dragend', function(e) {
          window.__dragLog.push({ type: 'dragend' });
        }, true);
      });

      // CDP drag simulation
      await client.send('Input.setInterceptDragEvents', { enabled: true });
      
      try {
        // Move to handle
        await page.mouse.move(positions.handle.x, positions.handle.y);
        await new Promise(r => setTimeout(r, 100));
        
        // Mouse down
        await page.mouse.down();
        await new Promise(r => setTimeout(r, 100));
        
        // Start drag via CDP
        await client.send('Input.dispatchDragEvent', {
          type: 'dragEnter',
          x: positions.handle.x,
          y: positions.handle.y,
          data: { items: [{ mimeType: 'text/plain', data: 's1' }] }
        });
        
        await client.send('Input.dispatchDragEvent', {
          type: 'dragOver',
          x: positions.dropZone.x,
          y: positions.dropZone.y,
          data: { items: [{ mimeType: 'text/plain', data: 's1' }] }
        });
        
        await new Promise(r => setTimeout(r, 200));
        
        // Drop
        await client.send('Input.dispatchDragEvent', {
          type: 'drop',
          x: positions.dropZone.x,
          y: positions.dropZone.y,
          data: { items: [{ mimeType: 'text/plain', data: 's1' }] }
        });
        
        await new Promise(r => setTimeout(r, 200));
        await page.mouse.up();
      } catch(e) {
        console.log('CDP drag error:', e.message);
      }

      // Check what happened
      const log = await page.evaluate(() => window.__dragLog || []);
      console.log('\nDrag events captured:', JSON.stringify(log, null, 2));

      // Check study order after drag
      const studyAfter = await page.evaluate(() => {
        if (!hubContent.study) return 'no study';
        return hubContent.study.map(s => s.name);
      });
      console.log('Study order after drag:', JSON.stringify(studyAfter));
    }
  }

  await page.screenshot({ path: 'C:/Users/ASUS/AppData/Local/Temp/st_fix5.png' });
  await browser.close();
})();
