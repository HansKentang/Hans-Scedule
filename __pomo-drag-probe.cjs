const puppeteer = require('puppeteer');
(async () => {
  const exe = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
  const b = await puppeteer.launch({ headless:'new', executablePath:exe, args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width:1500, height:1000 });
  await p.evaluateOnNewDocument(() => { try { sessionStorage.setItem('haven-guest','1'); } catch(e){} });
  const errs=[]; p.on('pageerror', e=>errs.push(e.message));
  await p.goto('http://127.0.0.1:8321/index.html?dev=true', { waitUntil:'networkidle2' });
  await new Promise(r=>setTimeout(r,900));
  const seed = await p.evaluate(() => {
    toggleHubEdit(true);
    _setPomoStyle('pp','ring');
    hubContent.bentoLayout=[{x:0,y:0,w:280,h:180,t:'pomodoro',uid:'pp'}];
    renderHubBento();
    const bub=document.querySelector('[data-bubble="pp"]'), ring=bub.querySelector('.pomo-ring');
    const br=bub.getBoundingClientRect(), rr=ring.getBoundingClientRect(), h=bub.querySelector('[data-resize-axis="se"]').getBoundingClientRect();
    return { bubble:[Math.round(br.width),Math.round(br.height)], ring:Math.round(rr.width),
             headDisplay:getComputedStyle(bub.querySelector('.pw-ring-head')).display,
             handle:[Math.round(h.left+h.width/2),Math.round(h.top+h.height/2)] };
  });
  await p.mouse.move(seed.handle[0], seed.handle[1]);
  await p.mouse.down();
  await p.mouse.move(seed.handle[0]+140, seed.handle[1]+120, { steps:12 });
  await p.mouse.up();
  await new Promise(r=>setTimeout(r,400));
  const after = await p.evaluate(() => {
    const bub=document.querySelector('[data-bubble="pp"]'), ring=bub.querySelector('.pomo-ring');
    const br=bub.getBoundingClientRect(), rr=ring.getBoundingClientRect(), sc=bub.querySelector('.bento-scroll');
    const saved=hubContent.bentoLayout.find(i=>i.uid==='pp');
    return { bubble:[Math.round(br.width),Math.round(br.height)], ring:Math.round(rr.width),
             headDisplay:getComputedStyle(bub.querySelector('.pw-ring-head')).display,
             saved:[saved.w,saved.h], overX:sc.scrollWidth-sc.clientWidth, overY:sc.scrollHeight-sc.clientHeight };
  });
  console.log('before:', JSON.stringify(seed));
  console.log('after :', JSON.stringify(after));
  console.log('errors:', errs.length?errs.slice(0,4):'none');
  await b.close();
})();
