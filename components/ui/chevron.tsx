import * as React from 'react';
import type {LucideProps} from 'lucide-react';
/** Compact, rounded chevron from the supplied shape; colour always follows the host CI. */
function makeChevron(direction:'right'|'left'|'down'|'up',rotation:number){
 const Chevron=React.forwardRef<SVGSVGElement,LucideProps>(({size=24,color='currentColor',strokeWidth=2,absoluteStrokeWidth,className='',children,...props},ref)=><svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={absoluteStrokeWidth&&Number(size)?Number(strokeWidth)*24/Number(size):strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden={props['aria-label']||props['aria-labelledby']?undefined:true} className={'lucide lucide-chevron-'+direction+' site-chevron '+className} {...props}><g transform={rotation?'rotate('+rotation+' 12 12)':undefined}><path d="m8 5 8 7-8 7" strokeWidth={absoluteStrokeWidth&&Number(size)?Number(strokeWidth)*24/Number(size):strokeWidth}/></g>{children}</svg>);
 Chevron.displayName='SiteChevron'+direction;return Chevron;
}
export const ChevronRight=makeChevron('right',0),ChevronLeft=makeChevron('left',180),ChevronDown=makeChevron('down',90),ChevronUp=makeChevron('up',-90);
export {ChevronRight as ChevronRightIcon,ChevronLeft as ChevronLeftIcon,ChevronDown as ChevronDownIcon,ChevronUp as ChevronUpIcon};
