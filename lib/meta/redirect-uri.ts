/** Never derive an OAuth callback from caller-supplied Host/forwarded headers. */
export function metaRedirectUri(){
 if(process.env.PLANNER_RUNTIME!=='vercel'&&process.env.VERCEL!=='1')return 'https://planner.localalike.com/api/meta/callback';
 const origin=process.env.AUTH_URL;
 if(!origin)throw Error('Configure the candidate sign-in origin before connecting Meta.');
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.origin!==origin||url.username||url.password)throw Error('Invalid candidate sign-in origin.');
 return new URL('/api/meta/callback',origin).href;
}
