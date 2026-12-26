(() => {
 const control=document.querySelector("#program-statistics");
 if(!control)return;
 if(navigator.globalPrivacyControl || navigator.doNotTrack==="1" || navigator.webdriver){
   control.parentElement.hidden=true;return;
 }

 // Classify locally. Never transmit a referrer URL, search string or campaign value.
 function source(){
   const tag=(new URLSearchParams(location.search).get("utm_source")||"").trim().toLowerCase();
   const labels=new Map([["fb","Facebook"],["facebook","Facebook"],["ig","Instagram"],["instagram","Instagram"],["google","Google"],["line","LINE"],["tiktok","TikTok"],["bing","Other search"]]);
   if(tag)return labels.get(tag)||"Other campaign";
   if(!document.referrer)return "Direct / unknown";
   try{
     const host=new URL(document.referrer).hostname;
     const matches=domain=>host===domain||host.endsWith("."+domain);
     if(matches("localalike.com")||host===location.hostname)return "Internal";
     if(matches("google.com")||matches("google.co.th")||matches("google.co.uk")||matches("google.co.jp"))return "Google";
     if(matches("facebook.com")||matches("fb.com")||matches("fb.me"))return "Facebook";
     if(matches("instagram.com"))return "Instagram";
     if(matches("line.me")||matches("line-apps.com"))return "LINE";
     if(matches("tiktok.com"))return "TikTok";
     if(["bing.com","duckduckgo.com","yahoo.com","baidu.com"].some(matches))return "Other search";
     return "Other referral";
   }catch{return "Direct / unknown"}
 }
 // Keep the source on this form only. Existing same-site UTM tags take priority.
 const channel=source();
 for(const form of document.querySelectorAll("form.book-form")){
   if(form.method!=="post"||new URL(form.action).origin!==location.origin)continue;
   const field=document.createElement("input");
   field.type="hidden";field.name="traffic_source";
   field.value=channel.toLowerCase().replace(/[^a-z]+/g,"_");
   form.append(field);
 }
 function send(payload){
   fetch("/api/site/program-visit",{method:"POST",mode:"same-origin",credentials:"omit",referrerPolicy:"origin",
     keepalive:true,body:JSON.stringify(payload)}).catch(()=>{});
 }
 let counted=false;
 function view(){
   if(counted||document.visibilityState!=="visible"||document.prerendering)return;
   counted=true;
   send({event:"view",slug:control.dataset.slug,source:channel});
 }
 document.addEventListener("visibilitychange",view);
 document.addEventListener("prerenderingchange",view);
 view();
 control.checked=false;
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
   send({optIn:true,slug:control.dataset.slug,seconds:Math.min(3600,Math.round(active/1000)),deep});

 }
 control.addEventListener("change",()=>{

   start=null;active=0;deep=false;tick();
 });
 for(const event of ["scroll","pointerdown","keydown","touchstart"])window.addEventListener(event,tick,{passive:true});
 document.addEventListener("visibilitychange",()=>document.hidden?flush():tick());
 window.addEventListener("pagehide",flush);
 tick();
})();
