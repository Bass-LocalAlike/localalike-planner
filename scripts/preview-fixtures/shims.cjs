// Browser stand-ins for framework modules that only work inside a running Next.js server.
// Each value is the source of a virtual module served by the esbuild plugin in preview-app.cjs.
module.exports={
 'next-auth/react':`
  import React from 'react';
  const session={user:{name:'Mali Preview',email:'mali.preview@example.test'},expires:'2099-01-01T00:00:00.000Z'};
  export const signOut=async()=>{console.info('[preview] signOut ignored');};
  export const signIn=async()=>{console.info('[preview] signIn ignored');};
  export const useSession=()=>({data:session,status:'authenticated',update:async()=>session});
  export const getSession=async()=>session;
  export const SessionProvider=({children})=>React.createElement(React.Fragment,null,children);
 `,
 'next/navigation':`
  const go=href=>{window.history.pushState({},'',href);window.dispatchEvent(new PopStateEvent('popstate'));};
  const router={push:go,replace:href=>{window.history.replaceState({},'',href);window.dispatchEvent(new PopStateEvent('popstate'));},back:()=>window.history.back(),forward:()=>window.history.forward(),refresh:()=>window.location.reload(),prefetch:()=>{}};
  export const useRouter=()=>router;
  export const usePathname=()=>window.location.pathname;
  export const useSearchParams=()=>new URLSearchParams(window.location.search);
  export const useParams=()=>({});
  export const redirect=href=>{window.location.assign(href);};
  export const permanentRedirect=redirect;
  export const notFound=()=>{throw new Error('Preview: notFound()');};
 `,
 'next/link':`
  import React from 'react';
  const Link=React.forwardRef(function Link({href,prefetch,replace,scroll,shallow,passHref,legacyBehavior,locale,...rest},ref){return React.createElement('a',{ref,href:typeof href==='string'?href:(href&&href.pathname)||'#',...rest});});
  export default Link;
 `,
 'next/image':`
  import React from 'react';
  const Image=React.forwardRef(function Image({src,alt,fill,priority,quality,placeholder,blurDataURL,loader,unoptimized,sizes,style,...rest},ref){return React.createElement('img',{ref,alt:alt||'',src:typeof src==='string'?src:(src&&src.src)||'',style:fill?{position:'absolute',inset:0,width:'100%',height:'100%',...style}:style,...rest});});
  export default Image;
 `,
 'next/dynamic':`
  import React from 'react';
  export default function dynamic(loader,options){const Lazy=React.lazy(()=>Promise.resolve(loader()).then(mod=>mod&&mod.default?mod:{default:mod}));const Loading=options&&options.loading;return function Dynamic(props){return React.createElement(React.Suspense,{fallback:Loading?React.createElement(Loading,null):null},React.createElement(Lazy,props));};}
 `,
 'next/script':`export default function Script(){return null;}`,
 'next/headers':`export const headers=async()=>new Headers();export const cookies=async()=>({get:()=>undefined,getAll:()=>[],has:()=>false});`,
 'next/server':`export const NextResponse={json:(body,init)=>new Response(JSON.stringify(body),init)};export class NextRequest extends Request{}`,
 'next/cache':`export const revalidatePath=()=>{};export const revalidateTag=()=>{};export const unstable_cache=fn=>fn;`,
 'server-only':`export {};`,
};
