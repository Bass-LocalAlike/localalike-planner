/**
 * Keeps one instance per request on Cloudflare Workers and one per process elsewhere.
 * A Worker may not reuse a socket (or a promise chain) that an earlier request opened: doing so
 * hangs the later request. On Node hosts the instance is shared so connections are pooled as before.
 */
const perRequest=new WeakMap<object,Map<string,unknown>>(),shared=new Map<string,unknown>();
function requestKey():object|undefined{
 const context=(globalThis as unknown as Record<symbol,{ctx?:object}|undefined>)[Symbol.for('__cloudflare-context__')];
 return context?.ctx;
}
export function scoped<T>(name:string,make:()=>T):T{
 const key=requestKey();let store=shared;
 if(key){store=perRequest.get(key)??new Map();perRequest.set(key,store);}
 if(!store.has(name))store.set(name,make());
 return store.get(name) as T;
}