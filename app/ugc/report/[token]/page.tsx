import CreatorPortal from './portal';
export const metadata={title:'Creator reporting · Local Alike',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function Page({params}:{params:Promise<{token:string}>}){return <CreatorPortal token={(await params).token}/>;}
