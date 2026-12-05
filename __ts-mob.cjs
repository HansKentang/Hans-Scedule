const puppeteer = require('puppeteer');
const BASE = 'http://127.0.0.1:8321/';

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox', '--window-size=390,844'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  await page.goto(BASE + 'login.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    var uid = 'local_test_1';
    localStorage.setItem('haven-gsi-accounts', JSON.stringify([{ id: uid, name: 'Guest', createdAt: Date.now(), local: true }]));
    localStorage.setItem('haven-gsi-active', uid);
  });

  await page.goto(BASE + 'index.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2200));

  const openRes = await page.evaluate(() => {
    const b = document.getElementById('aiChatBtnSidebar');
    if (!b) return { err: 'no settings button', ids: [...document.querySelectorAll('button')].slice(0, 20).map(x => x.id || x.className).join(',') };
    b.click();
    const has = !!document.getElementById('settingsOverlay');
    if (has && typeof switchSettingsCategory === 'function') switchSettingsCategory('appearance');
    const seg = document.getElementById('setTextSizeSeg');
    return { opened: has, seg: !!seg, segHTML: seg ? seg.outerHTML.slice(0, 400) : '' };
  });
  console.log('mobile hub settings:', JSON.stringify(openRes, null, 2));

  if (openRes.seg) {
    await page.evaluate(() => document.querySelector('#setTextSizeSeg [data-text-size="xlarge"]').click());
    console.log('after click rootFont =', await page.evaluate(() => document.documentElement.style.fontSize));
  }

  for (const p of ['index.html', 'schedule.html', 'progress.html', 'goals.html', 'finance.html', 'gallery.html']) {
    await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await new Promise(r => setTimeout(r, 2200));
    const v = await page.evaluate(() => document.documentElement.style.fontSize || '(none)');
    console.log(p.padEnd(15), 'rootFont=' + v);
  }

  await browser.close();
})();
