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
/** Use the deployment's Hyperdrive binding inside Workers. Never reuse a socket across requests. */
export function databaseOptions(url:string):readonly [string,{prepare:false,max:number,idle_timeout:number,connect_timeout:number,ssl?:"require"}]{
 const context=Reflect.get(globalThis,Symbol.for('__cloudflare-context__')) as {env?:{PLANNER_SQL?:{connectionString:string}}}|undefined;
 const binding=context?.env?.PLANNER_SQL;
 if(context&&!binding)throw Error('Planner SQL unavailable');
 const options={prepare:false,max:2,idle_timeout:5,connect_timeout:10} as const;
 return binding?[binding.connectionString,options] as const:[url,{...options,ssl:'require'}] as const;
}
