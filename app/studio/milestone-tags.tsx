'use client';
import {CalendarCheck,Flag,Plane,Ticket} from 'lucide-react';
import {dateLabel,type Entry} from '@/lib/studio/model';
import {todayInBangkok} from '@/lib/studio/actions';
export default function MilestoneTags({entry,dates=false}:{entry:Entry;dates?:boolean}){const today=todayInBangkok();return <span className="studio-milestone-tags">{entry.milestones?.map(m=>{const Icon=m.field==='Departure Date'?Plane:/Deadline/.test(m.field)?Ticket:m.field==='End Date'?Flag:CalendarCheck;return <span className="studio-milestone-tag" key={m.field} title={m.label+': '+dateLabel(m.date)}><Icon/>{m.label}{dates?' · '+dateLabel(m.date):''}{m.date<today&&(/Deadline/.test(m.field)||m.field==='Departure Date')?<small>{m.field==='Departure Date'?'passed':'closed'}</small>:null}</span>;})}</span>;}
