import SharedProject from './shared-project';
export const metadata={title:'Shared project · Local Alike',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function Page({params}:{params:Promise<{token:string}>}){const {token}=await params;return <SharedProject token={token}/>;}
