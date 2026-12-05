const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8907;
const OUT = path.join(ROOT, 'shots');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/') u = '/index.html';
      const f = path.join(ROOT, u);
      fs.readFile(f, (err, buf) => {
        if (err) { res.writeHead(404); res.end('nope'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    server.listen(PORT, () => resolve(server));
  });
}

const WIDGETS = [
  ['clock', 'clock', ['digital', 'analog', 'minimal', 'flip', 'split', 'orbit']],
  ['weather', 'weather', ['compact', 'hero', 'minimal', 'forecast', 'card', 'dial']],
  ['sleep-score', 'sleep', ['default', 'detailed', 'minimal', 'timeline', 'week', 'split']],
  ['calendar', 'calendar', ['default', 'compact', 'list', 'week', 'agenda', 'hero']],
  ['todos', 'todos', ['list', 'split', 'meter', 'timeline', 'chips', 'board']],
  ['today', 'today', ['list', 'split', 'meter', 'timeline', 'chips', 'board']],
  ['habits', 'habits', ['today', 'week', 'heatmap', 'ring', 'board', 'compact']],
  ['progress', 'progress', ['hero', 'ring', 'bars', 'stats', 'heatmap', 'compact']],
  ['streak', 'streak', ['hero', 'ring', 'heatmap', 'bars', 'stats', 'compact']],
  ['budget', 'budget', ['default', 'breakdown', 'minimal', 'gauge', 'days', 'split']]
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const chromePath = process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: chromePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1500, height: 1100, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('haven-guest', '1'); } catch (e) {} });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto('http://localhost:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise(r => setTimeout(r, 1200));

  const seeded = await page.evaluate(() => {
    if (typeof renderHubBento !== 'function' || typeof hubContent === 'undefined' || !hubContent) return 'no hub';
    const pad = n => String(n).padStart(2, '0');
    const key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const now = new Date();
    const day = off => { const d = new Date(now); d.setDate(now.getDate() + off); return d; };

    window.state = window.state || {};
    state.tasks = [];
    for (let i = -2; i < 9; i++) {
      const d = day(i);
      state.tasks.push({ id: 't' + i + 'a', title: i === 0 ? 'Design review' : 'Focus block ' + (i + 3), date: key(d), tag: 'deep-work', startTime: '09:00', duration: 90, completed: (i + 13) % 3 !== 0 });
      if (i % 2 === 0) state.tasks.push({ id: 't' + i + 'b', title: 'Gym', date: key(d), tag: 'exercise', startTime: '18:00', duration: 60, completed: true });
    }
    try { saveTasks(); } catch (e) {}

    const logs = [];
    for (let i = 0; i < 16; i++) {
      const d = day(-i);
      logs.push({
        id: 's' + i, date: key(d),
        bedtime: i % 3 === 0 ? '23:40' : '22:50',
        wakeTime: i % 4 === 0 ? '06:30' : '07:10',
        quality: 2 + (i % 4), notes: '', mood: [], env: []
      });
    }
    try { saveSleepLogs(logs); } catch (e) {}

    hubContent.todos = [
      { text: 'Ship landing page', done: true },
      { text: 'Write API docs', done: false },
      { text: 'Review pull requests', done: false },
      { text: 'Plan next sprint', done: false }
    ];
    hubContent.todayTodos = { date: _hubTodayKey(), items: [
      { text: 'Morning pages', done: true },
      { text: 'Deep work block', done: true },
      { text: 'Reply to Maya', done: false },
      { text: 'Read 20 pages', done: false }
    ] };
    hubContent.habits = ['Read 20 min', 'Walk 8k', 'No phone AM', 'Stretch'];
    hubContent.habitData = {};
    const hk = _hubTodayKey();
    hubContent.habitData[hk] = { 0: true, 1: true, 3: true };
    hubContent.budget = { monthly: 1200 };
    hubContent.expense = { entries: [
      { id: 'e1', type: 'expense', amount: 240, category: 'Groceries', date: key(day(-2)) },
      { id: 'e2', type: 'expense', amount: 120, category: 'Transport', date: key(day(-4)) },
      { id: 'e3', type: 'expense', amount: 310, category: 'Rent', date: key(day(-7)) },
      { id: 'e4', type: 'expense', amount: 90, category: 'Fun', date: key(day(-9)) }
    ] };
    const layout = [];
    const DH = { clock: 160, weather: 260, 'sleep-score': 280, calendar: 300, todos: 320, today: 320, habits: 240, progress: 240, streak: 260, budget: 300 };
    const types = Object.keys(DH);
    types.forEach((t, i) => layout.push({ t, x: (i % 4) * 340, y: Math.floor(i / 4) * 380, w: 280, h: DH[t], uid: 'w-' + t, hidden: false }));
    hubContent.bentoLayout = layout;
    try { saveHubContent(); } catch (e) {}
    renderHubBento();
    return 'ok';
  });
  console.log('seed:', seeded);

  const setStyle = async (type, style) => {
    await page.evaluate((type, style) => {
      const uid = 'w-' + type;
      const map = {
        clock: _setClockStyle, weather: _setWeatherStyle, 'sleep-score': _setSleepStyle,
        calendar: _setCalStyle, todos: _setTodosStyle, today: _setTodayStyle,
        habits: _setHabitsStyle, progress: _setProgStyle, streak: _setStreakStyle,
        budget: _setBudgetStyle
      };
      map[type](uid, style);
      renderHubBento();
      if (type === 'weather') {
        const el = document.querySelector('.weather-widget[data-weather-uid="' + uid + '"]');
        if (el && typeof updateWeatherWidget === 'function') {
          updateWeatherWidget(el, {
            temp: 18.4, code: 3, wind: 12, feels: 17.2, hi: 24, lo: 11,
            locName: 'Lisbon', isDay: true,
            hourly: [
              { t: new Date().toISOString(), temp: 18, code: 3, day: true },
              { t: new Date().toISOString(), temp: 20, code: 2, day: true },
              { t: new Date().toISOString(), temp: 23, code: 0, day: true },
              { t: new Date().toISOString(), temp: 22, code: 1, day: true },
              { t: new Date().toISOString(), temp: 19, code: 3, day: false },
              { t: new Date().toISOString(), temp: 16, code: 61, day: false }
            ]
          });
        }
      }
    }, type, style);
    await new Promise(r => setTimeout(r, 220));
  };

  const SIG = {
    weather: { dial: '.wh-dial' },
    'sleep-score': { week: '.ss-week', split: '.ss-split' },
    calendar: { week: '.cal-week', agenda: '.cal-agenda', hero: '.cal-hero' },
    budget: { gauge: '.w-bg-gauge', days: '.w-bg-days', split: '.w-bg-split' }
  };

  for (const [type, slug, styles] of WIDGETS) {
    for (const style of styles) {
      await setStyle(type, style);
      if (SIG[type] && SIG[type][style]) {
        const ok = await page.evaluate((t, sel) => {
          const b = document.querySelector('[data-widget-type="' + t + '"]');
          return !!(b && b.querySelector(sel));
        }, type, SIG[type][style]);
        if (!ok) console.log('STYLE NOT RENDERED', type, style, SIG[type][style]);
      }
      const el = await page.$('[data-widget-type="' + type + '"]');
      if (!el) {
        const st = await page.evaluate(() => ({ n: document.querySelectorAll('.bento-bubble').length, url: location.href, layout: (typeof hubContent !== 'undefined' && hubContent.bentoLayout || []).length }));
        console.log('MISSING BUBBLE', type, style, JSON.stringify(st));
        continue;
      }
      const overflow = await page.evaluate(sel => {
        const b = document.querySelector(sel);
        if (!b) return null;
        const body = b.querySelector('.bento-scroll');
        return {
          scrollH: body ? body.scrollHeight : 0,
          clientH: body ? body.clientHeight : 0,
          scrollW: body ? body.scrollWidth : 0,
          clientW: body ? body.clientWidth : 0
        };
      }, '[data-widget-type="' + type + '"]');
      const bad = overflow && (overflow.scrollH > overflow.clientH + 2 || overflow.scrollW > overflow.clientW + 2);
      if (bad) console.log('OVERFLOW', type, style, JSON.stringify(overflow));
      await el.screenshot({ path: path.join(OUT, slug + '-' + style + '.png') });
    }
  }

  // picker hover preview: start on clock/digital, hover "analog"
  const hover = await page.evaluate(async () => {
    const reg = WIDGET_STYLES['clock'];
    const uid = 'w-clock';
    const anchor = document.querySelector('[data-clock-style-toggle]') || document.querySelector('[data-widget-type="clock"] .w-head');
    if (!anchor) return 'no anchor';
    openStylePicker(uid, 'clock', anchor);
    const item = document.querySelector('#hubStylePop [data-style-pick="analog"]');
    if (!item) return 'no item';
    item.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await new Promise(r => setTimeout(r, 400));
    return { previewStyle: reg.get(uid) };
  });
  console.log('hover preview:', JSON.stringify(hover));
  await page.screenshot({ path: path.join(OUT, '_picker-hover.png') });

  const restored = await page.evaluate(async () => {
    const reg = WIDGET_STYLES['clock'];
    const uid = 'w-clock';
    closeStylePicker();
    await new Promise(r => setTimeout(r, 250));
    return { afterClose: reg.get(uid) };
  });
  console.log('hover restore:', JSON.stringify(restored));

  // hover then click keeps the picked style (the preview must not be reverted)
  const picked = await page.evaluate(async () => {
    const reg = WIDGET_STYLES['clock'];
    const uid = 'w-clock';
    _setClockStyle(uid, 'orbit');
    renderHubBento();
    const anchor = document.querySelector('[data-clock-style-toggle]') || document.querySelector('[data-widget-type="clock"] .w-head');
    openStylePicker(uid, 'clock', anchor);
    const item = document.querySelector('#hubStylePop [data-style-pick="flip"]');
    item.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await new Promise(r => setTimeout(r, 250));
    item.click();
    await new Promise(r => setTimeout(r, 250));
    return { style: reg.get(uid), pickerOpen: !!document.getElementById('hubStylePop') };
  });
  console.log('hover+click:', JSON.stringify(picked));

  console.log('errors:', errors.slice(0, 12));
  await browser.close();
  server.close();
})();
