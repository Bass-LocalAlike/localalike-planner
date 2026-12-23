import {Bell,CalendarCheck,Camera,Flag,Gift,MapPin,Megaphone,Plane,Star,Ticket,Trophy,Users} from 'lucide-react';
import type {DateIcon} from '@/lib/projects/important-dates';
const ICONS={calendar:CalendarCheck,plane:Plane,ticket:Ticket,flag:Flag,star:Star,megaphone:Megaphone,users:Users,'map-pin':MapPin,bell:Bell,gift:Gift,camera:Camera,trophy:Trophy} as const;
/** The icon a team chose for an important date. */
export default function DateIconGlyph({icon,size}:{icon?:string;size?:number}){const Icon=ICONS[(icon||'calendar') as DateIcon]||CalendarCheck;return <Icon size={size} aria-hidden/>;}
