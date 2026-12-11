'use client';
import {useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
/** Reserve real space for expanded timeline groups without moving the day's date label. */
export default function CalendarWeek({children,className,initialHeight}:{children:ReactNode;className:string;initialHeight:number}){
 const ref=useRef<HTMLElement>(null),[height,setHeight]=useState(initialHeight);
 useLayoutEffect(()=>{const spans=ref.current?.querySelector('.studio-week-spans');if(!spans)return;const observer=new ResizeObserver(([entry])=>setHeight(Math.ceil(entry.borderBoxSize?.[0]?.blockSize??entry.contentRect.height)));observer.observe(spans);return()=>observer.disconnect();},[]);
 return <section ref={ref} className={className} style={{'--studio-span-height':height+'px'} as CSSProperties}>{children}</section>;
}
