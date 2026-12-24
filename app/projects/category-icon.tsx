import {Folder,Target,Megaphone,Store,TicketsPlane,Map as MapIcon,Mountain,Leaf,Users,Handshake,Heart,GraduationCap,Building2,Landmark,Camera,CalendarDays,Globe,Gift,Utensils,BriefcaseBusiness,Sparkles,Flag,type LucideIcon} from 'lucide-react';
import {CATEGORY_ICONS,type CategoryIcon as IconName} from '@/lib/projects/category-catalog';

/** The drawing for each stored category icon name. */
export const CATEGORY_ICON_DRAWINGS:Record<IconName,LucideIcon>={folder:Folder,target:Target,megaphone:Megaphone,store:Store,ticket:TicketsPlane,map:MapIcon,mountain:Mountain,leaf:Leaf,users:Users,handshake:Handshake,heart:Heart,graduation:GraduationCap,building:Building2,landmark:Landmark,camera:Camera,calendar:CalendarDays,globe:Globe,gift:Gift,utensils:Utensils,briefcase:BriefcaseBusiness,sparkles:Sparkles,flag:Flag};
export const CATEGORY_ICON_NAMES=CATEGORY_ICONS;
export function categoryDrawing(icon?:string):LucideIcon{return CATEGORY_ICON_DRAWINGS[(icon||'folder') as IconName]||Folder;}
export function CategoryIcon({icon,className}:{icon?:string;className?:string}){const Drawing=categoryDrawing(icon);return <Drawing aria-hidden="true" className={className}/>;}
