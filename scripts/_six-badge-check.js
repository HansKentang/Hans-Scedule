const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer');
const ROOT=path.resolve(__dirname,'..'),PORT=8916;
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
const srv=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,b)=>{if(e){res.writeHead(404);res.end('nope');return}res.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream'});res.end(b)})});
srv.listen(PORT,async()=>{
const b=await puppeteer.launch({headless:'new',executablePath:'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();await p.setViewport({width:1500,height:1100});
await p.evaluateOnNewDocument(()=>{try{sessionStorage.setItem('haven-guest','1')}catch(e){}});
const errs=[];p.on('pageerror',e=>errs.push('pageerror: '+e.message));
p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
await p.goto('http://localhost:'+PORT+'/index.html',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,900));
await p.evaluate(()=>{ hubContent.bentoLayout=[]; renderHubBento(); toggleHubEdit(true); });
await new Promise(r=>setTimeout(r,600));
const r=await p.evaluate(async()=>{
  const dock=document.querySelector('[data-bubble-dock]');
  if(!dock) return {err:'no dock'};
  const all=dock.querySelector('[data-dock-catbox="all"]');
  if(all) all.click();
  await new Promise(res=>setTimeout(res,150));
  const items=[...dock.querySelectorAll('[data-dock-item-type]')];
  const registered=Object.keys(WIDGET_STYLES).filter(t=>_widgetHasSixStyles(t));
  const tinted=items.filter(i=>i.classList.contains('six-done')).map(i=>i.dataset.dockItemType);
  const missing=registered.filter(t=>!tinted.includes(t));
  const extra=tinted.filter(t=>!registered.includes(t));
  const goneChip=items.filter(i=>i.querySelector('.bdi-six')).length;
  const goneHint=dock.querySelector('.bds-six-hint');
  const six=tinted[0], plain=items.find(i=>!i.classList.contains('six-done')).dataset.dockItemType;
  const bg=t=>getComputedStyle(dock.querySelector('[data-dock-item-type="'+t+'"]')).backgroundColor;
  const chips=[six,plain].map(t=>({t,bg:bg(t)}));
  const chipsHover=await (async()=>{
    const el=dock.querySelector('[data-dock-item-type="'+six+'"]');
    el.dispatchEvent(new MouseEvent('mouseenter',{bubbles:true}));
    const hov=new MouseEvent('mouseover',{bubbles:true});el.dispatchEvent(hov);
    await new Promise(res=>setTimeout(res,260));
    return getComputedStyle(el).backgroundColor;
  })();
  return {dockItems:items.length,registered:registered.length,tinted:tinted.length,missing,extra,
    leftoverChips:goneChip,hintRemoved:!goneHint,samples:chips,sixHoverBg:chipsHover};
});
console.log(JSON.stringify(r,null,1));
await p.screenshot({path:'shots/_dock-six-badge.png',clip:await p.evaluate(()=>{const d=document.querySelector('[data-bubble-dock]').getBoundingClientRect();return{x:Math.max(0,d.x-6),y:Math.max(0,d.y-6),width:Math.min(600,d.width+12),height:Math.min(420,d.height+12)}})});
console.log('errors:',errs.length?errs.slice(0,5):'none');
await b.close();srv.close();
});
