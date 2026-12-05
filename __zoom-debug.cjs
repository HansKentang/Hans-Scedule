const puppeteer=require('puppeteer');
(async()=>{
  const exe='C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
  const b=await puppeteer.launch({headless:'new',executablePath:exe,args:['--no-sandbox']});
  const p=await b.newPage();
  await p.evaluateOnNewDocument(()=>{try{sessionStorage.setItem('haven-guest','1')}catch(e){}});
  await p.goto('http://127.0.0.1:8321/index.html?dev=true',{waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,900));
  console.log(JSON.stringify(await p.evaluate(()=>{
    const px='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="red"/></svg>');
    setImage('zoom-probe',px);
    hubContent.bentoLayout=[{x:0,y:0,w:300,h:240,t:'images',uid:'img-1',imageId:'zoom-probe'}];
    renderHubBento();
    const el=document.querySelector('[data-bubble="img-1"] .bento-img-wrap');
    const ev=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:100,clientY:100});
    el.dispatchEvent(ev);
    return {hubEditMode:typeof hubEditMode==='undefined'?'undef':hubEditMode,wired:!!window._havenImgZoomWired,prevented:ev.defaultPrevented,overlay:!!document.querySelector('.bento-image-zoom'),bubbleFound:!!el.closest('.bento-bubble[data-bubble]'),item:hubContent.bentoLayout.find(i=>i.uid==='img-1')};
  })));
  await b.close();
})();
