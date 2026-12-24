'use client';
import {CalendarCheck,Flag,Plane,Ticket} from 'lucide-react';
import {dateLabel,type Entry} from '@/lib/studio/model';
import {todayInBangkok} from '@/lib/studio/actions';
import DateIconGlyph from './date-icon';
import './important-dates.css';
export default function MilestoneTags({entry,dates=false}:{entry:Entry;dates?:boolean}){const today=todayInBangkok();return <span className="studio-milestone-tags">{entry.milestones?.map(m=>{const Icon=m.field==='Departure Date'?Plane:/Deadline/.test(m.field)?Ticket:m.field==='End Date'?Flag:CalendarCheck;return <span className="studio-milestone-tag" data-color={m.color} key={m.field} title={m.label+': '+dateLabel(m.date)}>{m.icon?<DateIconGlyph icon={m.icon}/>:<Icon/>}{m.label}{dates?' · '+dateLabel(m.date):''}{m.date<today&&(/Deadline/.test(m.field)||m.field==='Departure Date')?<small>{m.field==='Departure Date'?'passed':'closed'}</small>:null}</span>;})}</span>;}
