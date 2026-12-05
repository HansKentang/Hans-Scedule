const puppeteer = require('puppeteer');
(async () => {
  const exe = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('haven-guest', '1'); } catch (e) {} });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:8321/index.html?dev=true', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 1000));

  await page.evaluate(() => {
    const px = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#355c7d"/><circle cx="300" cy="200" r="120" fill="#f8b195"/></svg>');
    setImage('zoom-probe', px);
    hubContent.study = [{ id: 'sj1', name: 'Biology', collapsed: false, chapters: [{ id: 'ch1', name: 'Chapter 1', collapsed: false, items: [{ id: 'i1', text: 'Cell', done: false }] }] }];
    hubContent.bentoLayout = [
      { x: 0, y: 0, w: 320, h: 260, t: 'images', uid: 'img-1', imageId: 'zoom-probe' },
      { x: 340, y: 0, w: 280, h: 260, t: 'study', uid: 'study-1' }
    ];
    renderHubBento();
  });
  await new Promise(r => setTimeout(r, 500));

  const rightClick = sel => page.evaluate((s) => {
    const el = document.querySelector(s);
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 30, clientY: r.top + 30 }));
  }, sel);

  await rightClick('[data-bubble="study-1"] .bento-scroll');
  await new Promise(r => setTimeout(r, 200));
  console.log('study right-click overlay:', await page.evaluate(() => !!document.querySelector('.bento-image-zoom')));

  await rightClick('[data-bubble="img-1"] .bento-img-wrap');
  await new Promise(r => setTimeout(r, 350));
  console.log('image right-click:', JSON.stringify(await page.evaluate(() => {
    const o = document.querySelector('.bento-image-zoom');
    if (!o) return { overlay: false };
    const img = o.querySelector('img');
    return { overlay: true, open: o.classList.contains('is-open'), hasClose: !!o.querySelector('.bento-image-zoom-close'), imgW: img ? Math.round(img.getBoundingClientRect().width) : 0, tileW: Math.round(document.querySelector('[data-bubble="img-1"]').getBoundingClientRect().width) };
  })));
  await page.screenshot({ path: 'C:/Users/ASUS/AppData/Local/Temp/zoom-open.png' });

  await page.click('.bento-image-zoom-close');
  await new Promise(r => setTimeout(r, 300));
  console.log('after close click:', await page.evaluate(() => !!document.querySelector('.bento-image-zoom')));

  await rightClick('[data-bubble="img-1"] .bento-img-wrap');
  await new Promise(r => setTimeout(r, 250));
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 300));
  console.log('after Escape:', await page.evaluate(() => !!document.querySelector('.bento-image-zoom')));

  await page.evaluate(() => { toggleHubEdit(); });
  await new Promise(r => setTimeout(r, 500));
  await rightClick('[data-bubble="img-1"] .bento-toolbar');
  await new Promise(r => setTimeout(r, 200));
  console.log('edit image menu:', JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('.bento-context-menu button')).map(b => b.dataset.action))));
  await rightClick('[data-bubble="img-1"] .bento-scroll');
  await new Promise(r => setTimeout(r, 200));
  console.log('edit bubble menu:', JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('.bento-context-menu button')).map(b => b.dataset.action))));
  console.log('errors:', errs.length ? errs.slice(0, 4) : 'none');
  await browser.close();
})();
