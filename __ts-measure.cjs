const puppeteer = require('puppeteer');
const BASE = 'http://127.0.0.1:8321/';

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  await page.goto(BASE + 'login.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    var uid = 'local_test_1';
    localStorage.setItem('haven-gsi-accounts', JSON.stringify([{ id: uid, name: 'Guest', createdAt: Date.now(), local: true }]));
    localStorage.setItem('haven-gsi-active', uid);
  });

  const probe = async (size) => {
    await page.goto(BASE + 'schedule.html', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await new Promise(r => setTimeout(r, 1800));
    await page.evaluate(sz => { state.textSize = sz; applyTextSize(); saveState(); }, size);
    await page.goto(BASE + 'schedule.html', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await new Promise(r => setTimeout(r, 2000));
    return page.evaluate(() => {
      function info(sel) {
        const e = document.querySelector(sel);
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { w: Math.round(r.width), fs: getComputedStyle(e).fontSize, txt: (e.textContent || '').trim().slice(0, 24) };
      }
      return {
        root: document.documentElement.style.fontSize,
        brand: info('.hub-workspace-name'),
        link: info('.hub-workspace-link'),
        sidebar: info('.hub-sidebar'),
        wpText: info('#wpText'),
        wp: info('#weekProgress'),
        wpBar: info('.wp-bar'),
        navItem: info('.hub-sidebar-link, .snav-item'),
      };
    });
  };

  for (const s of ['medium', 'xlarge']) {
    console.log(s.padEnd(7), JSON.stringify(await probe(s)));
  }

  await browser.close();
})();
