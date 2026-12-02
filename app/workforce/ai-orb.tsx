'use client';
import {useId,type SVGProps} from 'react';
import './ai-orb.css';
type Props=SVGProps<SVGSVGElement>&{size?:number|string;busy?:boolean};
/** Shared AI identity. Idle is static; busy means an actual command save is in progress. */
export default function AIOrb({size=24,busy=false,className='',...props}:Props){
 const id='ai-orb-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 return <svg {...props} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false" className={`ai-orb-icon ${busy?'is-saving':''} ${className}`}>
 <defs><radialGradient id={id+'-body'} cx="0" cy="0" r="1" gradientTransform="translate(23 15) rotate(65) scale(46 42)" gradientUnits="userSpaceOnUse"><stop stopColor="#e9ddff"/><stop offset=".28" stopColor="#ad8eff"/><stop offset=".62" stopColor="#7455f4"/><stop offset="1" stopColor="#9fa6ff"/></radialGradient><radialGradient id={id+'-light'} cx="0" cy="0" r="1" gradientTransform="translate(19 12) rotate(60) scale(25 31)" gradientUnits="userSpaceOnUse"><stop stopColor="white" stopOpacity=".8"/><stop offset="1" stopColor="white" stopOpacity="0"/></radialGradient><linearGradient id={id+'-cyan'} x1="32" y1="31" x2="32" y2="56" gradientUnits="userSpaceOnUse"><stop stopColor="#8defff" stopOpacity="0"/><stop offset="1" stopColor="#79e7ff" stopOpacity=".95"/></linearGradient><filter id={id+'-blur'} x="0" y="0" width="64" height="64" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="2.2"/></filter></defs>
 <ellipse cx="32" cy="57" rx="17" ry="3" fill="#8c9ef2" opacity=".24" filter={`url(#${id}-blur)`}/><g className="ai-orb-face"><circle cx="32" cy="29" r="25" fill={`url(#${id}-body)`}/><circle cx="32" cy="29" r="25" fill={`url(#${id}-cyan)`}/><circle cx="32" cy="29" r="25" fill={`url(#${id}-light)`}/><circle cx="32" cy="29" r="24.5" stroke="white" strokeOpacity=".2"/><rect x="20" y="20" width="4" height="9" rx="2" fill="#fff" opacity=".93"/><rect x="34" y="20" width="4" height="9" rx="2" fill="#fff" opacity=".93"/></g></svg>;
}
