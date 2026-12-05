const puppeteer = require('puppeteer');
const BASE = 'http://127.0.0.1:8321/';
const T = 'C:/Users/ASUS/AppData/Local/Temp/';

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage();

  await page.goto(BASE + 'login.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    var uid = 'local_test_1';
    localStorage.setItem('haven-gsi-accounts', JSON.stringify([{ id: uid, name: 'Guest', createdAt: Date.now(), local: true }]));
    localStorage.setItem('haven-gsi-active', uid);
    localStorage.setItem(uid + ':haven-schedule-settings', JSON.stringify({ textSize: 'xlarge' }));
  });

  const pages = ['index.html', 'schedule.html', 'progress.html', 'goals.html', 'finance.html', 'gallery.html'];

  for (const vp of [{ w: 1280, h: 900, tag: 'desk' }, { w: 390, h: 844, tag: 'mob' }]) {
    await page.setViewport({ width: vp.w, height: vp.h });
    for (const p of pages) {
      await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await new Promise(r => setTimeout(r, 2400));
      const info = await page.evaluate(() => {
        // find elements whose text is clipped or that overflow their container
        const bad = [];
        document.querySelectorAll('*').forEach(el => {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return;
          if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') {
            bad.push({ t: (el.textContent || '').trim().slice(0, 28), sw: el.scrollWidth, cw: el.clientWidth, cls: (el.className || '').toString().slice(0, 40) });
          }
        });
        return {
          root: document.documentElement.style.fontSize,
          clipped: bad.slice(0, 8),
          docScrollW: document.documentElement.scrollWidth,
          winW: window.innerWidth,
        };
      });
      await page.screenshot({ path: `${T}big-${vp.tag}-${p.replace('.html', '')}.png`, fullPage: false });
      console.log(`${vp.tag} ${p.padEnd(15)} root=${info.root} hOverflow=${info.docScrollW > info.winW ? info.docScrollW + '>' + info.winW : 'no'} clipped=${info.clipped.length ? JSON.stringify(info.clipped.slice(0, 3)) : 'none'}`);
    }
  }

  await browser.close();
})();
