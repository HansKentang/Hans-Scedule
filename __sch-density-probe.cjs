const puppeteer = require('puppeteer');
const fs = require('fs');
const exe = ['C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].filter(p=>fs.existsSync(p))[0];
const OUT = 'C:/Users/ASUS/AppData/Local/Temp/';
let fails = 0;
const ok = m => console.log('ok   ' + m);
const bad = m => { console.log('FAIL ' + m); fails++; };

(async()=>{
  const b = await puppeteer.launch({headless:'new', executablePath:exe, args:['--no-sandbox']});
  const p = await b.newPage();
  await p.setViewport({width:1440,height:900, deviceScaleFactor:2});
  await p.evaluateOnNewDocument(()=>{
    try { sessionStorage.setItem('haven-guest','1'); } catch(e){}
    try {
      var d = new Date(); var iso = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      localStorage.setItem('haven-schedule-tasks', JSON.stringify([
        {id:'t1', title:'Deep work block', date:iso, startTime:'09:00', endTime:'11:00', tag:'deep-work', completed:false},
        {id:'t2', title:'Quick call', date:iso, startTime:'14:00', endTime:'14:30', tag:'meeting', completed:false},
        {id:'t3', title:'Lunch', date:iso, startTime:'12:00', endTime:'13:00', tag:'daily', completed:false, notes:'Roadmap and launch date.'},
        {id:'t4', title:'Overlap', date:iso, startTime:'10:00', endTime:'10:30', tag:'study', completed:false},
        {id:'t5', title:'No end time', date:iso, startTime:'16:00', tag:'hobby', completed:false},
        {id:'t6', title:'Forty five min review', date:iso, startTime:'17:00', endTime:'17:45', tag:'study', completed:false}
      ]));
    } catch(e){}
  });
  await p.goto('http://127.0.0.1:8321/schedule.html',{waitUntil:'networkidle2'});
  await p.waitForFunction('typeof renderCalendar === "function"', {timeout:20000});
  await new Promise(r=>setTimeout(r,1200));
  await p.evaluate(()=>{ if (!document.documentElement.classList.contains('light')) toggleTheme(); });
  await new Promise(r=>setTimeout(r,600));

  const snap = () => p.evaluate(()=>{
    const slot = document.querySelector('.day-column');
    return {
      density: (document.documentElement.className.match(/sch-density-\w+/)||['none'])[0],
      hourPx: slot ? Math.round(slot.getBoundingClientRect().height) : null,
      assets: [...document.querySelectorAll('link[rel=stylesheet],script[src]')].map(n=>n.getAttribute('href')||n.getAttribute('src')).filter(u=>/style\.css|schedule\.js/.test(u)),
      cards: [...document.querySelectorAll('.calendar-task')].map(c=>{
        const meta = c.querySelector('.task-meta');
        return {
          t: (c.querySelector('.task-title')||{}).textContent.trim().slice(0,14),
          h: Math.round(c.getBoundingClientRect().height),
          slot: Math.round(parseFloat(c.style.minHeight)||0),
          clipped: c.scrollHeight - c.clientHeight,
          metaShown: meta ? getComputedStyle(meta).display !== 'none' : false
        };
      })
    };
  });

  async function clickMode(mode){
    await p.evaluate(()=>{ const btn=document.getElementById('schOptionsBtn'); const pop=document.getElementById('schOptionsPopup'); if(pop.classList.contains('hidden')) btn.click(); });
    await new Promise(r=>setTimeout(r,200));
    await p.click(`#schOptDensity [data-density="${mode}"]`);
    await new Promise(r=>setTimeout(r,500));
    await p.evaluate(()=>{ document.getElementById('schOptionsPopup').classList.add('hidden'); });
  }

  const R = {};
  for (const m of ['compact','normal','roomy']) {
    await clickMode(m);
    R[m] = await snap();
    console.log(m.padEnd(8), 'hour=' + R[m].hourPx, JSON.stringify(R[m].cards.map(c=>c.t+' h'+c.h+' clip'+c.clipped)));
    const grid = await p.$('#calendarContainer');
    if (grid) await grid.screenshot({path: OUT + 'sch3-' + m + '.png'});
  }

  console.log('\nassets: ' + R.normal.assets.join('  '));

  const expect = { compact: 44/60, normal: 1, roomy: 80/60 };
  const names = R.normal.cards.map(c=>c.t);
  for (const name of names) {
    const n = R.normal.cards.find(c=>c.t===name);
    for (const m of ['compact','roomy']) {
      const x = R[m].cards.find(c=>c.t===name);
      if (!x) { bad(name + ' missing in ' + m); continue; }
      const got = x.h / n.h;
      if (Math.abs(got - expect[m]) < 0.08) ok(name + ': ' + m + ' is ' + got.toFixed(2) + 'x normal (expected ' + expect[m].toFixed(2) + ')');
      else bad(name + ': ' + m + ' is ' + got.toFixed(2) + 'x normal, expected ' + expect[m].toFixed(2));
    }
  }
  const deep = R.normal.cards.find(c=>c.t.startsWith('Deep'));
  if (Math.abs(deep.h - R.normal.hourPx*2) <= 2) ok('2h card covers exactly 2 hour rows');
  else bad('2h card = ' + deep.h + 'px vs ' + R.normal.hourPx*2 + 'px for two rows');

  const c30 = R.compact.cards.find(c=>c.t.startsWith('Quick'));
  if (c30.h <= c30.slot + 1) ok('compact: 30m card fits its ' + c30.slot + 'px slot');
  else bad('compact: 30m card ' + c30.h + 'px in a ' + c30.slot + 'px slot');
  if (!c30.metaShown) ok('compact: meta row hidden'); else bad('compact: meta row still visible');
  if (R.normal.cards.find(c=>c.t.startsWith('Lunch')).metaShown) ok('normal: 1h card keeps its meta row'); else bad('normal: 1h card lost its meta row');

  await p.reload({waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,1400));
  const after = await snap();
  if (after.density === 'sch-density-roomy' && Math.abs(after.hourPx-80) < 1) ok('roomy survives reload');
  else bad('after reload density=' + after.density + ' hour=' + after.hourPx);

  console.log(fails ? '\n' + fails + ' FAILED' : '\nall green');
  await b.close();
  process.exitCode = fails ? 1 : 0;
})();
