const puppeteer = require('puppeteer');

const URL = 'http://127.0.0.1:8321/index.html';

function fail(msg) { console.log('FAIL ' + msg); process.exitCode = 1; }
function ok(msg) { console.log('ok   ' + msg); }

(async () => {
  const fs = require('fs');
  const candidates = [
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
  ];
  const exe = candidates.filter(p => p && fs.existsSync(p))[0];
  const browser = await puppeteer.launch({ headless: 'new', executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('haven-guest', '1'); } catch (e) {} });

  await page.goto(URL, { waitUntil: 'networkidle2' });
  await page.waitForFunction('typeof addBubbleTypes === "function" && typeof renderHubBento === "function"', { timeout: 20000 });
  await new Promise(r => setTimeout(r, 800));

  const hasStudy = await page.evaluate(() => !!document.querySelector('[data-st-add-subject],[data-st-toggle-subj]'));
  if (!hasStudy) {
    await page.evaluate(() => { try { addBubbleTypes(['study']); } catch (e) {} });
    await new Promise(r => setTimeout(r, 600));
  }
  const studyPresent = await page.evaluate(() => !!document.querySelector('[data-st-add-subject],[data-st-toggle-subj]'));
  if (!studyPresent) { fail('could not place a Study widget on the canvas'); await browser.close(); return; }
  ok('study widget present');

  const seeded = await page.evaluate(() => {
    var subs = _ensureStudy();
    subs.length = 0;
    subs.push({ id: 'sjA', name: 'Math', color: '', collapsed: false, chapters: [
      { id: 'chA1', name: 'Algebra', collapsed: false, items: [{ id: 'i1', text: 'x squared', done: false }] },
      { id: 'chA2', name: 'Geometry', collapsed: false, items: [{ id: 'i2', text: 'triangles', done: false }] }
    ] });
    subs.push({ id: 'sjB', name: 'Physics', color: '', collapsed: false, chapters: [
      { id: 'chB1', name: 'Motion', collapsed: false, items: [{ id: 'i3', text: 'velocity', done: false }] }
    ] });
    toggleHubEdit(true);
    renderHubBento();
    return subs.map(s => s.id + ':' + s.chapters.map(c => c.id).join(',')).join(' | ');
  });
  ok('seeded -> ' + seeded);
  await new Promise(r => setTimeout(r, 300));

  const counts = await page.evaluate(() => ({
    chapGrips: document.querySelectorAll('[data-st-drag-chap]').length,
    subjGrips: document.querySelectorAll('[data-st-drag-subj]').length,
    leafGrips: document.querySelectorAll('[data-st-drag]').length,
    chapRows: document.querySelectorAll('[data-st-chap]').length,
    subjRows: document.querySelectorAll('[data-st-subj]').length
  }));
  console.log('     grips: chapter=' + counts.chapGrips + ' subject=' + counts.subjGrips + ' subchapter=' + counts.leafGrips +
              ' rows: chapter=' + counts.chapRows + ' subject=' + counts.subjRows);
  if (counts.chapGrips === 3 && counts.subjGrips === 2) ok('grips rendered for every chapter + subject');
  else fail('expected 3 chapter grips and 2 subject grips');

  const dragScript = `
    window.__stDrag = function (handleSel, targetSel, half) {
      var handle = document.querySelector(handleSel);
      var target = document.querySelector(targetSel);
      if (!handle || !target) return 'missing ' + (!handle ? handleSel : targetSel);
      var dt = new DataTransfer();
      function fire(el, type, y) {
        el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: 40, clientY: y }));
      }
      var r = target.getBoundingClientRect();
      var y = half === 'before' ? r.top + 2 : r.bottom - 2;
      fire(handle, 'dragstart', handle.getBoundingClientRect().top + 2);
      fire(target, 'dragover', y);
      fire(target, 'drop', y);
      fire(handle, 'dragend', y);
      return 'done';
    };`;

  await page.evaluate(dragScript);

  const state1 = await page.evaluate(() => {
    var r = window.__stDrag('[data-st-drag-chap="sjA|chA2"]', '[data-st-chap-drop="sjB|chB1"]', 'before');
    if (r !== 'done') return r;
    return _ensureStudy().map(s => s.name + '[' + s.chapters.map(c => c.name).join(',') + ']').join(' | ');
  });
  console.log('     after chapter drag: ' + state1);
  if (state1 === 'Math[Algebra] | Physics[Geometry,Motion]') ok('chapter moved from Math to Physics, above Motion');
  else fail('chapter move produced the wrong tree');

  const state2 = await page.evaluate(() => {
    var r = window.__stDrag('[data-st-drag-subj="sjB"]', '[data-st-subj-drop="sjA"]', 'before');
    if (r !== 'done') return r;
    return _ensureStudy().map(s => s.name).join(',');
  });
  console.log('     after subject drag: ' + state2);
  if (state2 === 'Physics,Math') ok('subject reordered to Physics, Math');
  else fail('subject reorder produced ' + state2);

  const state3 = await page.evaluate(() => {
    var r = window.__stDrag('[data-st-drag-chap="sjB|chB1"]', '[data-st-chap-drop="sjB|chA2"]', 'after');
    if (r !== 'done') return r;
    var sj = _ensureStudy().filter(s => s.id === 'sjB')[0];
    return sj ? sj.chapters.map(c => c.name).join(',') : 'none';
  });
  console.log('     after in-subject reorder: ' + state3);
  if (state3 === 'Geometry,Motion') ok('chapter reordered inside its own subject');
  else fail('in-subject reorder produced ' + state3);

  const persisted = await page.evaluate(() => {
    var raw = localStorage.getItem(_contentKey());
    if (!raw) return 'no key';
    var d = JSON.parse(raw);
    return (d.study || []).map(s => s.name + '[' + s.chapters.map(c => c.name).join(',') + ']').join(' | ');
  });
  console.log('     saved to storage: ' + persisted);
  if (persisted === 'Physics[Geometry,Motion] | Math[Algebra]') ok('new order persisted to storage');
  else fail('storage does not match the on-screen order');

  const guards = await page.evaluate(() => {
    var before = _ensureStudy().filter(s => s.id === 'sjB')[0].collapsed;
    document.querySelector('[data-st-drag-subj="sjB"]').click();
    var after = _ensureStudy().filter(s => s.id === 'sjB')[0].collapsed;
    return before === after;
  });
  if (guards) ok('clicking a grip does not collapse the row');
  else fail('grip click toggled the row');

  if (errors.length) { console.log('     page errors: ' + errors.slice(0, 4).join(' // ')); }
  else ok('no page errors');

  await browser.close();
})();
