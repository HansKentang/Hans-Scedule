const path=require('path'), fs=require('fs');
const ROOT='C://Users//ASUS//AI Apps\\(1)Hav\u00ebn Schedule';
const seed=`<script>(function(){try{
var UID='cd2';
localStorage.setItem('haven-gsi-accounts',JSON.stringify([{id:UID,name:'C',color:'#7f77dd'}]));
localStorage.setItem('haven-gsi-active',UID);
try{sessionStorage.setItem('haven-guest','1');}catch(e){}
var p=function(k,v){localStorage.setItem(UID+':'+k,v);};
p('haven-hub-content',JSON.stringify({bentoLayout:[{t:'countdown',x:24,y:24,w:280,h:180,uid:'probe-cd',hidden:false}]}));
p('haven-cd-styles','{}');
}catch(e){window.__SEED_ERR=String(e&&e.message);}})();</script>`;
let h=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
fs.writeFileSync(path.join(ROOT,'__cd2.html'),h.replace('<head>','<head>\n'+seed),'utf8');
(async()=>{const pp=require('puppeteer');
const b=await pp.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('file:///'+path.join(ROOT,'__cd2.html').replace(/\\/g,'/')+'?dev=true',{waitUntil:'domcontentloaded'});
await pg.waitForFunction('!!document.querySelector(".bento-bubble")',{timeout:25000});
await new Promise(r=>setTimeout(r,1000));
await pg.evaluate(()=>{_setCdStyle('probe-cd','ring');renderHubBento();});
await new Promise(r=>setTimeout(r,300));
var m=await pg.evaluate(()=>{
 const bubble=document.querySelector('.bento-bubble[data-bubble="probe-cd"]');
 const br=bubble.getBoundingClientRect();
 const cs=getComputedStyle(bubble);
 const padB=parseFloat(cs.paddingBottom)||0;
 const contentBottom=br.bottom-padB;
 const scope=bubble.querySelector('.bento-scroll')||bubble;
 let maxB=-Infinity,counted=0;
 scope.querySelectorAll('*').forEach(function(el){
   if(el.classList.contains('bento-scroll'))return;
   const r=el.getBoundingClientRect();
   if(!r.width||!r.height)return;
   const visible=s=>s.display!=='none'&&s.visibility!=='hidden'&&parseFloat(s.opacity)!==0;
   const paintedLeaf=el=>{
     if(!visible(getComputedStyle(el)))return false;
     const tag=el.tagName.toUpperCase();
     return el.children.length===0||tag==='SVG'||tag==='BUTTON';
   };
   const hasPaint=el=>{
     const s=getComputedStyle(el);
     const bg=s.backgroundColor;
     const bgOn=!!bg&&bg!=='transparent'&&bg!=='rgba(0, 0, 0, 0)';
     const imgOn=!!s.backgroundImage&&s.backgroundImage!=='none';
     const bw=parseFloat(s.borderTopWidth)||0;
     const tag=el.tagName.toUpperCase();
     const media=['IMG','CANVAS','VIDEO','SVG','INPUT','TEXTAREA','SELECT','BUTTON','PROGRESS'].indexOf(tag)!==-1;
     const text=(el.textContent||'').trim().length>0;
     return bgOn||imgOn||bw>0||media||text;
   };
   if(!paintedLeaf(el)||!hasPaint(el))return;
   counted++;
   if(r.bottom>maxB)maxB=r.bottom;
 });
 return {contentBottom,padB,maxB,counted,delta:Math.round(contentBottom-maxB)};
});
console.log(JSON.stringify(m,null,1));
await b.close();})();
