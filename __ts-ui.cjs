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
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));

  await page.goto(BASE + 'login.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    var uid = 'local_test_1';
    localStorage.setItem('haven-gsi-accounts', JSON.stringify([{ id: uid, name: 'Guest', createdAt: Date.now(), local: true }]));
    localStorage.setItem('haven-gsi-active', uid);
    localStorage.setItem(uid + ':haven-schedule-settings', JSON.stringify({ textSize: 'medium' }));
  });

  // reset to medium first
  await page.goto(BASE + 'index.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2000));
  await page.evaluate(() => { state.textSize = 'medium'; applyTextSize(); saveState(); });

  const pages = ['index.html', 'schedule.html', 'progress.html', 'goals.html', 'finance.html', 'gallery.html'];

  for (const p of pages) {
    await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await new Promise(r => setTimeout(r, 2200));

    const r = await page.evaluate(() => {
      const before = document.documentElement.style.fontSize || '(none)';
      const btn = document.getElementById('aiChatBtnSidebar');
      let opened = 'no-aiChatBtn';
      if (btn) { btn.click(); opened = document.getElementById('settingsOverlay') ? 'opened' : 'click-no-effect'; }
      let segFound = false, clicked = false, after = '';
      if (opened === 'opened') {
        if (typeof switchSettingsCategory === 'function') switchSettingsCategory('appearance');
        const seg = document.getElementById('setTextSizeSeg');
        segFound = !!seg;
        if (seg) {
          const xl = seg.querySelector('[data-text-size="xlarge"]');
          if (xl) { xl.click(); clicked = true; }
          after = document.documentElement.style.fontSize || '(none)';
        }
      }
      return { before, opened, segFound, clicked, after, textSize: state && state.textSize };
    });

    // now navigate somewhere else and read it back cold
    await page.goto(BASE + 'goals.html', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await new Promise(r => setTimeout(r, 2000));
    const back = await page.evaluate(() => ({
      rootFont: document.documentElement.style.fontSize || '(none)',
      textSize: state && state.textSize,
      saved: (localStorage.getItem('local_test_1:haven-schedule-settings') || '').slice(0, 80),
    }));

    console.log(`${p.padEnd(15)} btn=${r.opened.padEnd(14)} seg=${String(r.segFound).padEnd(5)} click=${String(r.clicked).padEnd(5)} ${r.before} -> ${r.after}  |  next page: ${back.rootFont} (${back.textSize})`);
  }

  console.log('\npageerrors:', errs.length ? errs.slice(0, 5) : 'none');
  await browser.close();
})();
