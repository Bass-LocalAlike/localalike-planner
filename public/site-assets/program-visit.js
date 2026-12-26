(() => {
 const control=document.querySelector("#program-statistics");
 if(!control)return;
 if(navigator.globalPrivacyControl || navigator.doNotTrack==="1" || navigator.webdriver){
   control.parentElement.hidden=true;return;
 }
 const key="la-program-stats-v1";
 try{control.checked=localStorage.getItem(key)==="yes"}catch{}
 let active=0,start=null,sent=false,deep=false;
 function tick(){
   if(!control.checked||sent||document.hidden)return;
   const now=performance.now();
   if(start!==null)active+=Math.min(30000,now-start);
   start=now;
   if(scrollY>0 && (scrollY+innerHeight)>=document.documentElement.scrollHeight*.75)deep=true;
 }
 function flush(){
   if(!control.checked||sent||start===null)return;
   active+=Math.min(30000,performance.now()-start);
   sent=true;
   const body=JSON.stringify({optIn:true,slug:control.dataset.slug,seconds:Math.min(3600,Math.round(active/1000)),deep});
   navigator.sendBeacon?.("/api/site/program-visit",body);
 }
 control.addEventListener("change",()=>{
   try{localStorage.setItem(key,control.checked?"yes":"no")}catch{}
   start=null;active=0;deep=false;tick();
 });
 for(const event of ["scroll","pointerdown","keydown","touchstart"])window.addEventListener(event,tick,{passive:true});
 document.addEventListener("visibilitychange",()=>document.hidden?flush():tick());
 window.addEventListener("pagehide",flush);
 tick();
})();
