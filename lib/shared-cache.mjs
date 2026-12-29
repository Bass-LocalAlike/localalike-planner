// What one running copy of the app may keep in memory between requests, so a busy moment does not repeat the
// same database read. Two rules: ages differ a little each time, so copies never all expire together, and when
// several requests want the same missing thing, one reads it and the others wait for that one.
// Never put a person's rights, a payment or seats left in here.

/** A length of time, up to a fifth shorter or longer, different on each call. */
export const spread=ms=>Math.round(ms*(0.8+Math.random()*0.4));

const flights=new Map();
const requestContext=()=>Reflect.get(globalThis,Symbol.for('__cloudflare-context__'))?.ctx;
const LATE=Symbol('late');
/**
 * One run of `read` per key at a time. The others wait for it, at most `patience`: a request can be cut off by its
 * visitor before it answers, and nobody else may hang on it, so after that they read for themselves.
 */
export async function oneRead(key,read,patience=4000){
 const running=flights.get(key);
 if(running){
  let timer;const late=new Promise(resolve=>{timer=setTimeout(()=>resolve(LATE),patience);});
  try{const value=await Promise.race([running,late]);if(value!==LATE)return value;}
  finally{clearTimeout(timer);}
  if(flights.get(key)===running)flights.delete(key);
  return read();
 }
 const run=Promise.resolve().then(read);
 flights.set(key,run);
 const done=run.then(()=>{},()=>{}).then(()=>{if(flights.get(key)===run)flights.delete(key);});
 // Finish for the others even when the visitor who started it leaves.
 try{requestContext()?.waitUntil?.(done);}catch{/* the request has already ended */}
 return run;
}

/** Keeps the latest few values. `version` must match, so a value is never served after what it was read from changed. */
export function versionedCache({entries=4,age=300000}={}){
 const kept=new Map();
 return {
  get(key,version){const hit=kept.get(key);if(!hit)return;if(hit.version!==version||Date.now()>=hit.until){kept.delete(key);return;}kept.delete(key);kept.set(key,hit);return hit.value;},
  set(key,version,value){kept.delete(key);kept.set(key,{version,value,until:Date.now()+spread(age)});while(kept.size>entries)kept.delete(kept.keys().next().value);},
  clear(){kept.clear();},
 };
}
