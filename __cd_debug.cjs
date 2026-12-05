const path=require('path'), fs=require('fs');
const ROOT='C://Users//ASUS//AI Apps\\(1)Hav\u00ebn Schedule';
const seed=`<script>(function(){try{
var UID='cd1';
localStorage.setItem('haven-gsi-accounts',JSON.stringify([{id:UID,name:'C',color:'#7f77dd'}]));
localStorage.setItem('haven-gsi-active',UID);
try{sessionStorage.setItem('haven-guest','1');}catch(e){}
var p=function(k,v){localStorage.setItem(UID+':'+k,v);};
p('haven-hub-content',JSON.stringify({bentoLayout:[{t:'countdown',x:24,y:24,w:280,h:180,uid:'probe-cd',hidden:false}]}));
p('haven-cd-styles','{}');
}catch(e){window.__SEED_ERR=String(e&&e.message);}})();</script>`;
let h=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
fs.writeFileSync(path.join(ROOT,'__cd1.html'),h.replace('<head>','<head>\n'+seed),'utf8');
(async()=>{const pp=require('puppeteer');
const b=await pp.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('file:///'+path.join(ROOT,'__cd1.html').replace(/\\/g,'/')+'?dev=true',{waitUntil:'domcontentloaded'});
await pg.waitForFunction('!!document.querySelector(".bento-bubble")',{timeout:25000});
await new Promise(r=>setTimeout(r,1000));
await pg.evaluate(()=>{_setCdStyle('probe-cd','ring');renderHubBento();});
await new Promise(r=>setTimeout(r,300));
var m=await pg.evaluate(()=>{
 var bub=document.querySelector('.bento-bubble[data-bubble="probe-cd"]');
 var scroll=bub.querySelector('.bento-scroll');
 var wrap=scroll.querySelector('.w-cd-wrap');
 return {
   bubH:bub.getBoundingClientRect().height,
   scrollH:scroll.getBoundingClientRect().height,
   scrollClientH:scroll.clientHeight,
   scrollScrollH:scroll.scrollHeight,
   wrapH:wrap?wrap.getBoundingClientRect().height:0,
   wrapClientH:wrap?wrap.clientHeight:0,
   wrapScrollH:wrap?wrap.scrollHeight:0,
   children:Array.from(scroll.children).map(c=>({cls:c.className,h:c.getBoundingClientRect().height}))
 };
});
console.log(JSON.stringify(m,null,1));
await b.close();})();
