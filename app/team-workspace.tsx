"use client";
import {useState} from 'react';
import RolesAccessPage from './roles-access-page';
import DatabaseModulePage,{type DatabaseModule} from './marketing/database-module-page';
export default function TeamWorkspace({module,canEdit,canTeam,canAccess,initialAccess,currentUser,currentRole}:{module:DatabaseModule;canEdit:boolean;canTeam:boolean;canAccess:boolean;initialAccess:boolean;currentUser:{email:string;displayName:string}|null;currentRole:string}){
 const [tab,setTab]=useState(initialAccess?'access':'directory');
 return <><nav className="module-source-tabs" aria-label="Team workspace">{canTeam&&<button className={tab==='directory'?'active':''} onClick={()=>setTab('directory')}>Directory</button>}{canAccess&&<button className={tab==='access'?'active':''} onClick={()=>setTab('access')}>Access</button>}</nav>{tab==='access'&&canAccess?<RolesAccessPage currentUser={currentUser} currentRole={currentRole}/>:canTeam?<DatabaseModulePage module={module} canEdit={canEdit}/>:null}</>;
}
