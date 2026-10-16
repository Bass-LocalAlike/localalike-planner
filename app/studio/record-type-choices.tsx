'use client';
import {Plus} from 'lucide-react';
import {CATEGORIES,type Category} from '@/lib/studio/model';
import type {StudioData} from './use-studio';
import type {EditTarget} from './record-editor';
export function creationTarget(type:Category,data?:StudioData|null):EditTarget{return {source:type==='Content'?'Planner':type==='Tasks'?'Tracker':type==='Exhibitions'?'Exhibition':'Project',defaults:type==='Join-Tour'?{'Project Type':'Join Tour'}:type==='Projects'?{'Project Type':'Project'}:type==='Tasks'&&data?.assigneeNames?.length===1?{'Assigned To':data.assigneeNames[0]}:undefined};}
export default function RecordTypeChoices({data,onSelect,allowed}:{data?:StudioData|null;onSelect:(type:Category)=>void;allowed?:Category[]}){return <div className="studio-create-types">{CATEGORIES.filter(type=>allowed?allowed.includes(type):data?.permissions[creationTarget(type).source]?.edit).map(type=><button key={type} onClick={()=>onSelect(type)}><span className={'studio-category-dot category-'+type.toLowerCase()}/><span><strong>{type}</strong><small>{type==='Content'?'Caption, brief, artwork and publishing':type==='Tasks'?'A task linked to an existing record':type==='Exhibitions'?'Events, booths and supporting teams':type==='Join-Tour'?'Tour details, dates and promotion':'Objectives, activities and campaigns'}</small></span><Plus/></button>)}</div>;}
