export type DockEdge='left'|'right'|'top'|'bottom';
export type AgentDock={edge:DockEdge;fraction:number};
export type DockBounds={left:number;top:number;right:number;bottom:number};
export type DockPoint={x:number;y:number};
const clamp=(value:number,min:number,max:number)=>Math.min(Math.max(min,max),Math.max(min,value));
export function clampDockPoint(point:DockPoint,b:DockBounds):DockPoint{return {x:clamp(point.x,b.left,b.right),y:clamp(point.y,b.top,b.bottom)};}
export function dockPoint(dock:AgentDock,b:DockBounds):DockPoint{
 const fraction=clamp(dock.fraction,0,1),horizontal=dock.edge==='top'||dock.edge==='bottom';
 return {x:horizontal?b.left+Math.max(0,b.right-b.left)*fraction:dock.edge==='left'?b.left:b.right,y:horizontal?dock.edge==='top'?b.top:b.bottom:b.top+Math.max(0,b.bottom-b.top)*fraction};
}
export function nearestDock(point:DockPoint,b:DockBounds):AgentDock{
 const p=clampDockPoint(point,b),edges:Array<[DockEdge,number]>=[['left',p.x-b.left],['right',b.right-p.x],['top',p.y-b.top],['bottom',b.bottom-p.y]],edge=edges.reduce((a,c)=>c[1]<a[1]?c:a)[0],horizontal=edge==='top'||edge==='bottom';
 return {edge,fraction:clamp(horizontal?(p.x-b.left)/Math.max(1,b.right-b.left):(p.y-b.top)/Math.max(1,b.bottom-b.top),0,1)};
}
export function readAgentDock(value:unknown):AgentDock|null{if(!value||typeof value!=='object')return null;const d=value as AgentDock;return ['left','right','top','bottom'].includes(d.edge)&&typeof d.fraction==='number'&&Number.isFinite(d.fraction)?{edge:d.edge,fraction:clamp(d.fraction,0,1)}:null;}
