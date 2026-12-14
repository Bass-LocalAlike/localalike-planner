'use client';
import type {ComponentProps} from 'react';

/** Shared task surface for an expanded linked task and a standalone task. */
export function TaskCard({className='',...props}:ComponentProps<'article'>){
 return <article {...props} className={'task-timeline-card '+className}/>;
}

export function TaskSectionTabs({value,onChange,standalone=false}:{value:string;onChange:(value:string)=>void;standalone?:boolean}){
 return <nav className="studio-detail-tabs task-section-tabs popup-nav popup-nav-secondary popup-nav-local" aria-label="Task sections">{['Linked tasks','My follow-up'].map(section=><button type="button" key={section} aria-current={value===section?'page':undefined} onClick={()=>onChange(section)}>{standalone&&section==='Linked tasks'?'Task details':section}</button>)}</nav>;
}
