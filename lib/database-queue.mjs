// Supavisor transaction pooling must not receive overlapping protocol pipelines.
// Hold the permit for the entire transaction, including commit/rollback; individual
// journal reads also use this queue. No detached query or automatic write retry.
/** @template {(...args:any[])=>any} T @param {T} raw @returns {T} */
export function queuedDatabase(raw){
 let tail=Promise.resolve();
 function schedule(work){const result=tail.then(work);tail=result.then(()=>{},()=>{});return result;}
 return new Proxy(raw,{
  apply(target,thisArg,args){return Array.isArray(args[0])&&'raw'in args[0]?schedule(()=>Reflect.apply(target,thisArg,args)):Reflect.apply(target,thisArg,args);},
  get(target,key){if(key==='begin'||key==='unsafe')return (...args)=>schedule(()=>Reflect.apply(target[key],target,args));return Reflect.get(target,key);}
 });
}
