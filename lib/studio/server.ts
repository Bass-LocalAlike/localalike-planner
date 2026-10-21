export async function callStudio(body:Record<string,unknown>,attempts=2){
 const url=process.env.PLANNER_WRITE_URL,secret=process.env.PLANNER_WRITE_SECRET;
 if(!url||!secret)throw new Error('Studio connection is not configured');
 for(let attempt=0;attempt<attempts;attempt++){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,secret}),cache:'no-store'});
  let result:{ok?:boolean;error?:string};
  try{result=await response.json();}catch{
   if(attempt+1<attempts)continue;
   throw new Error('Google Sheets is temporarily unavailable. Please refresh and try again.');
  }
  if(!response.ok||!result.ok)throw new Error(result.error||'The source did not confirm this request');
  return result;
 }
 throw new Error('Google Sheets did not respond');
}
