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

  // set xlarge through the real control on the hub
  await page.goto(BASE + 'index.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2000));
  await page.evaluate(() => {
    document.getElementById('aiChatBtnSidebar').click();
    switchSettingsCategory('appearance');
    document.querySelector('#setTextSizeSeg [data-text-size="xlarge"]').click();
  });
  console.log('set on hub ->', await page.evaluate(() => document.documentElement.style.fontSize));

  const pages = ['index.html', 'schedule.html', 'progress.html', 'goals.html', 'finance.html', 'gallery.html'];
  for (const p of pages) {
    await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 15000 });
    const samples = [];
    for (const t of [200, 800, 2000, 4000]) {
      await new Promise(r => setTimeout(r, t === 200 ? 200 : t - samples[samples.length - 1].t));
      samples.push({ t, v: await page.evaluate(() => document.documentElement.style.fontSize || '(none)') });
    }
    console.log(p.padEnd(15), samples.map(s => `${s.t}ms=${s.v}`).join('  '));
  }

  await browser.close();
})();
