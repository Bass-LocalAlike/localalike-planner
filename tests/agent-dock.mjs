import assert from 'node:assert/strict';
import {clampDockPoint,dockPoint,nearestDock,readAgentDock} from '../lib/agent-dock';
const bounds={left:12,top:30,right:900,bottom:700};
for(const [point,edge]of [[{x:13,y:300},'left'],[{x:899,y:300},'right'],[{x:400,y:31},'top'],[{x:400,y:699},'bottom']]){const dock=nearestDock(point,bounds);assert.equal(dock.edge,edge);const snapped=dockPoint(dock,bounds);assert(snapped.x>=bounds.left&&snapped.x<=bounds.right&&snapped.y>=bounds.top&&snapped.y<=bounds.bottom);}
assert.deepEqual(clampDockPoint({x:-100,y:3000},bounds),{x:12,y:700});
const bottom=nearestDock({x:456,y:700},bounds);assert.deepEqual(dockPoint(bottom,{left:12,top:12,right:300,bottom:400}),{x:156,y:400},'resizing keeps the selected edge and relative position');
assert.equal(readAgentDock({edge:'outside',fraction:.5}),null);assert.equal(readAgentDock({edge:'left',fraction:NaN}),null);assert.deepEqual(readAgentDock({edge:'top',fraction:2}),{edge:'top',fraction:1});
assert.deepEqual(clampDockPoint({x:900,y:900},{left:12,top:12,right:0,bottom:0}),{x:12,y:12},'tiny viewports remain finite');
console.log('PASS agent docking on all four edges, safe bounds, resize position and invalid preference recovery.');
