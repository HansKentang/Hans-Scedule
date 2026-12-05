const http=require('http'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer');
const ROOT=path.resolve(__dirname,'..'),PORT=8911;
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
const srv=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,b)=>{if(e){res.writeHead(404);res.end('nope');return}res.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream'});res.end(b)})});

srv.listen(PORT,async()=>{
const b=await puppeteer.launch({headless:'new',executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();await p.setViewport({width:1500,height:1100});
await p.evaluateOnNewDocument(()=>{try{sessionStorage.setItem('haven-guest','1')}catch(e){}});
const errs=[];p.on('pageerror',e=>errs.push('pageerror: '+e.message));
p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
await p.goto('http://localhost:'+PORT+'/index.html',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1000));

await p.evaluate(()=>{
  const pad=n=>String(n).padStart(2,'0');const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const now=new Date();const day=o=>{const d=new Date(now);d.setDate(now.getDate()+o);return d};
  state.tasks=[];
  for(let i=-13;i<9;i++){const d=day(i);const done=(i+13)%3!==0;
    state.tasks.push({id:'t'+i+'a',title:i===0?'Design review':'Focus block '+(i+3),date:key(d),tag:'deep-work',startTime:'09:00',duration:90,completed:done});
    if(i%2===0)state.tasks.push({id:'t'+i+'b',title:'Gym',date:key(d),tag:'exercise',startTime:'18:00',duration:60,completed:true});
  }
  try{saveTasks()}catch(e){}
  const logs=[];for(let i=0;i<16;i++){const d=day(-i);logs.push({id:'s'+i,date:key(d),bedtime:i%3===0?'23:40':'22:50',wakeTime:i%4===0?'06:30':'07:10',quality:2+(i%4),notes:'',mood:[],env:[]});}
  try{saveSleepLogs(logs)}catch(e){}
  hubContent.todos=[{text:'Ship landing page',done:true},{text:'Write API docs',done:false},{text:'Review pull requests',done:false},{text:'Plan next sprint',done:false}];
  hubContent.todayTodos={date:_hubTodayKey(),items:[{text:'Morning pages',done:true},{text:'Deep work block',done:true},{text:'Reply to Maya',done:false},{text:'Read 20 pages',done:false}]};
  hubContent.goals=['Ship the launch','Run a half marathon','Read 20 books'];
  hubContent.priorities=[{text:'Fix the auth bug',pri:'high',done:true},{text:'Write the spec',pri:'mid',done:false},{text:'Reply to Sam',pri:'low',done:false}];
  hubContent.homework=[{subject:'Math',title:'Pset 4',done:true},{subject:'History',title:'Essay',done:false},{subject:'Science',title:'Lab report',done:false},{subject:'English',title:'Reading',done:false}];
  hubContent.exams=[{subject:'Math',title:'Midterm',date:key(day(6))},{subject:'History',title:'Final',date:key(day(14))}];
  hubContent.upcoming=[{title:'Dentist',date:key(day(2))},{title:'Flight',date:key(day(5))}];
  hubContent.countdown=[{title:'Conference',date:key(day(9))},{title:'Birthday',date:key(day(21))}];
  hubContent.weekplan={days:{}};
  hubContent.budget={monthly:1200};
  hubContent.expense={entries:[{id:'e1',type:'expense',amount:240,category:'Groceries',date:key(day(-2))},{id:'e2',type:'expense',amount:120,category:'Transport',date:key(day(-4))},{id:'e3',type:'expense',amount:310,category:'Rent',date:key(day(-7))},{id:'e4',type:'expense',amount:90,category:'Fun',date:key(day(-9))}]};
  try{saveHubContent()}catch(e){}
});

/* The widget set, its style lists and the default tile height all come from the
   app itself, so a widget added or removed upstream cannot silently skew the
   result the way a hard-coded list did. */
const plan=await p.evaluate(()=>{
  const DH={clock:160,weather:260,'sleep-score':280,calendar:300,todos:320,today:320,habits:240,progress:240,streak:260,budget:300,pomodoro:180,timer:180,countdown:280,goals:420,priorities:320,upcoming:320,homework:320,focuslog:300,exams:380};
  hubContent.bentoLayout=Object.keys(WIDGET_STYLES).map((t,i)=>({t,x:(i%4)*340,y:Math.floor(i/4)*300,w:280,h:DH[t]||280,uid:'w-'+t,hidden:false}));
  try{saveHubContent()}catch(e){}
  renderHubBento();
  return Object.keys(WIDGET_STYLES).map(t=>({type:t,styles:WIDGET_STYLES[t].list.slice(),h:DH[t]||280}));
});
console.log('widgets from registry: '+plan.length+' — '+plan.map(w=>w.type+'/'+w.styles.length).join(' '));

const problems=[];const skipped=[];
for(const {type,styles} of plan){
  const sigs={};
  for(const style of styles){
    const r=await p.evaluate((type,style,uid)=>{
      /* the registry hands us the real setter; a missing one is a real defect */
      const reg=WIDGET_STYLES[type];
      if(!reg||typeof reg.set!=='function'||typeof reg.get!=='function') return{noSetter:true};
      reg.set(uid,style);renderHubBento();
      if(type==='weather'){const el=document.querySelector('.weather-widget[data-weather-uid="'+uid+'"]');if(el&&typeof updateWeatherWidget==='function')updateWeatherWidget(el,{temp:18.4,code:3,wind:12,feels:17.2,hi:24,lo:11,locName:'Lisbon',isDay:true,hourly:[0,1,2,3,4,5].map(i=>({t:new Date(Date.now()+i*3600000).toISOString(),temp:18+i,code:i%3,day:i<4}))});}
      const bub=document.querySelector('[data-widget-type="'+type+'"]');
      if(!bub)return{missing:true};
      const body=bub.querySelector('.bento-scroll');
      if(!body)return{missing:true};
      const html=body.innerHTML;
      let h=0;for(let i=0;i<html.length;i++){h=(h*31+html.charCodeAt(i))|0;}
      const br=bub.getBoundingClientRect();
      const kids=[...body.children];
      const boxes=kids.filter(k=>{const r2=k.getBoundingClientRect();return r2.height>1&&r2.width>1;}).map(k=>{const r2=k.getBoundingClientRect();return{t:+(r2.top-br.top).toFixed(1),b:+(br.bottom-r2.bottom).toFixed(1),l:+(r2.left-br.left).toFixed(1),r:+(br.right-r2.right).toFixed(1)};});
      const neg=boxes.filter(x=>x.r< -1||x.l< -1||x.b< -1||x.t< -1);
      return{sig:h,overflow:{sh:body.scrollHeight,ch:body.clientHeight,sw:body.scrollWidth,cw:body.clientWidth},neg:neg.length,empty:body.textContent.trim().length};
    },type,style,'w-'+type);
    if(r.noSetter){skipped.push(type+' (no setter/getter in registry)');break;}
    if(r.missing){problems.push('MISSING '+type+'/'+style);continue;}
    if(r.overflow.sh>r.overflow.ch+2||r.overflow.sw>r.overflow.cw+2)problems.push('OVERFLOW '+type+'/'+style+' '+JSON.stringify(r.overflow));
    if(r.neg)problems.push('OUTSIDE '+type+'/'+style+' kids='+r.neg);
    if(r.empty===0)problems.push('EMPTY '+type+'/'+style);
    sigs[style]=r.sig;
  }
  const vals=Object.values(sigs);
  if(vals.length&&!Object.values(sigs).length){continue;}
  const uniq=new Set(vals);
  if(vals.length&&uniq.size<vals.length)problems.push('DUP-STYLES '+type+' only '+uniq.size+'/'+vals.length+' distinct');
  console.log('DISTINCT '+type+': '+uniq.size+'/'+vals.length);
}
if(skipped.length)console.log('SKIPPED:\n  '+skipped.join('\n  '));
console.log('\nPROBLEMS: '+(problems.length?('\n  '+problems.join('\n  ')):'none'));

const hover=await p.evaluate(async()=>{
  closeStylePicker();
  const clock=WIDGET_STYLES.clock;
  if(!clock)return{err:'no clock registry'};
  toggleHubEdit(true);
  await new Promise(r=>setTimeout(r,150));
  const bub=document.querySelector('[data-widget-type="clock"]');
  if(!bub)return{err:'no clock bubble'};
  bub.scrollIntoView({block:'center'});
  await new Promise(r=>setTimeout(r,120));
  const toolBtn=bub.querySelector('.bento-tool-style');
  if(!toolBtn)return{err:'no style button'};
  openStylePicker('w-clock','clock',toolBtn);
  const pop=document.getElementById('hubStylePop');
  if(!pop)return{err:'popup did not open'};
  const before=clock.get('w-clock');
  const target=clock.list.find(s=>s!==before);
  const item=pop.querySelector('[data-style-pick="'+target+'"]');
  if(!item)return{err:'no picker item for '+target};
  item.dispatchEvent(new MouseEvent('mouseenter',{bubbles:false}));
  await new Promise(r=>setTimeout(r,220));
  const afterHover=clock.get('w-clock');
  pop.querySelector('.style-pop-list').dispatchEvent(new MouseEvent('mouseleave',{bubbles:false}));
  await new Promise(r=>setTimeout(r,220));
  const afterLeave=clock.get('w-clock');
  const last=clock.list[clock.list.length-1];
  pop.querySelector('[data-style-pick="'+last+'"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,220));
  const afterClick=clock.get('w-clock');
  const popGone=!document.getElementById('hubStylePop');
  return{before,previewed:target,afterHover,afterLeave,picked:last,afterClick,popGone,restoredOk:afterHover===target&&afterLeave===before,pickedOk:afterClick===last&&popGone};
});
console.log('\nHOVER PREVIEW: '+JSON.stringify(hover));
if(errs.length)console.log('\nPAGE ERRORS:\n  '+errs.slice(0,10).join('\n  '));else console.log('\nPAGE ERRORS: none');
await b.close();srv.close();
});
