'use client';
export default function PageError({reset}:{error:Error;reset:()=>void}){return <section className="access-screen"><div><h1>Let’s reconnect your dashboard</h1><p>Your saved records are retained in the Local Alike database. Please try loading this view again.</p><button onClick={reset}>Try again</button><a href="/studio">Open Studio</a></div></section>;}
