// Local-only visual preview entry: the real application shell with synthetic data. Mirrors app/layout.tsx.
import {createRoot} from 'react-dom/client';
import {AppearanceProvider} from '@/app/appearance';
import {SidebarProvider} from '@/app/navigation/sidebar-state';
import SaveQueueProvider from '@/app/save-queue/provider';
import CoordinatorChatProvider from '@/app/workforce/coordinator-chat-provider';
import Home from '@/app/page';
import ManageAccess from '@/app/studio/manage-access';
import ScopedStudio from '@/app/studio/project/page';
import ProgramPreview from './program-record';

document.body.classList.add('antialiased');
// Extra screens: the tour program popup (/preview/program), and two for per-function project access: the owner's Manage Access popup and a collaborator's project page.
const screen=location.pathname==='/preview/manage-access'?'access':location.pathname==='/preview/project-editor'?'editor':location.pathname==='/preview/program'?'program':'home';
if(screen==='editor'){
 // The collaborator is an external account with one project grant (scripts/preview-fixtures/project-access.cjs).
 const real=window.fetch.bind(window);
 window.fetch=(input,init)=>String(input).startsWith('/api/me')?Promise.resolve(Response.json({user:{email:'ari.creator@example.test'},role:'custom',permissions:{},ownedProjects:[],editorProjects:['PV-P001'],editorProjectNames:{'PV-P001':'Preview · Chiang Rai Homestay Launch'},editorAccess:{'PV-P001':{preset:'content_publisher',levels:{},authority:{approve:true,publish:true},expiresAt:null}}})):real(input,init);
 if(!location.search)history.replaceState(null,'','?project=PV-P001');
}
createRoot(document.getElementById('root')!).render(
 <AppearanceProvider><SidebarProvider>
  <SaveQueueProvider email="mali.preview@example.test">
   <CoordinatorChatProvider>
    {screen==='access'?<ManageAccess project="PV-P001" onClose={()=>{}}/>:screen==='editor'?<ScopedStudio/>:screen==='program'?<ProgramPreview/>:<Home/>}
   </CoordinatorChatProvider>
  </SaveQueueProvider>
 </SidebarProvider></AppearanceProvider>
);
