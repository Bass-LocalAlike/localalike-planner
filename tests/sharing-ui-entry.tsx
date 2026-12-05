import React from 'react';
import {useTaskNotices} from '../app/notifications/task-notifications';
function NoticeProbe(){const inbox=useTaskNotices('issuer@example.test',true,false);return <main><h1>Review notice probe</h1>{inbox.notices.map(n=><article key={n.id} data-read={n.read?'yes':'no'}><h2>{n.title}</h2><button disabled={!inbox.syncAvailable} onClick={()=>void inbox.update(n,'read')}>Read review notice</button></article>)}{inbox.error&&<p>{inbox.error}</p>}</main>;}
import {createRoot} from 'react-dom/client';
import ShareButton from '../app/sharing/share-button';
import GuestClient from '../app/share/guest-client';
import '../app/design-system.css';
declare global {interface Window {fixtureReference:{type:string;id:string}}}
const internal=location.pathname==='/internal';
createRoot(document.getElementById('root')!).render(location.pathname==='/inbox-fixture'?<NoticeProbe/>:internal?<main style={{maxWidth:1000,margin:'60px auto',padding:24,fontFamily:'system-ui'}}><span style={{fontSize:12,color:'var(--muted-foreground)'}}>ISOLATED SECURITY TEST · SYNTHETIC RECORDS</span><h1 style={{fontSize:30,margin:'12px 0'}}>Community-led journeys</h1><p style={{color:'var(--muted-foreground)'}}>A saved record in the Local Alike workspace.</p><ShareButton records={[window.fixtureReference]}/></main>:<GuestClient/>);
