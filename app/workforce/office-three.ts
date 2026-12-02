import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {STATIONS,MEETING_SEATS,floorRoute,stationApproach,type FloorPoint,type OfficeAgent} from './office-spatial';
export type SceneState={quiet:boolean;enabled:Partial<Record<OfficeAgent,boolean>>;review:OfficeAgent[];talking:OfficeAgent|null;meeting:OfficeAgent[]};
export type OfficeEngine={update:(state:SceneState)=>void;approach:(id:OfficeAgent)=>void;gather:()=>void;reset:()=>void;dispose:()=>void};
type Options={arrived:(id:OfficeAgent)=>void;floorMoved:()=>void;meeting:()=>void;locked:()=>boolean;ready:()=>void;failed:()=>void;stopped:()=>void};
const palette:Record<OfficeAgent,string>={coordinator:'#a58afb',social:'#f5ae6c',quality:'#80cfb0',research:'#7faafa',ads:'#ca8af0',join_tour:'#edabd4',marketing_project:'#efca72',fund_outreach:'#91b9e5',proposal_fund:'#9dc7a4'};
export function createOffice(host:HTMLDivElement,labels:HTMLDivElement,options:Options):OfficeEngine{
 const scene=new T.Scene();scene.background=new T.Color('#f3f2ef');
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;host.appendChild(renderer.domElement);
 renderer.domElement.setAttribute('aria-label','Interactive 3D office. Drag to orbit. Scroll to zoom.');
 const camera=new T.OrthographicCamera(-10,10,8,-8,.1,100);camera.position.set(16,18,22);camera.lookAt(0,1.4,0);
 const orbit=new OrbitControls(camera,renderer.domElement);orbit.target.set(0,1.4,0);orbit.enableDamping=true;orbit.dampingFactor=.09;orbit.enablePan=false;orbit.minPolarAngle=.48;orbit.maxPolarAngle=1.05;orbit.minAzimuthAngle=-.3;orbit.maxAzimuthAngle=1.1;orbit.minZoom=.75;orbit.maxZoom=1.75;orbit.saveState();orbit.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.ROTATE};
 scene.add(new T.HemisphereLight('#ffffff','#d0bfae',1.8));const sun=new T.DirectionalLight('#fff4df',3);sun.position.set(-8,14,6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:1,far:40});sun.shadow.normalBias=.025;sun.shadow.bias=-.0002;sun.shadow.radius=4;scene.add(sun);const fill=new T.DirectionalLight('#d9e7ff',1.2);fill.position.set(8,5,-6);scene.add(fill);
 const mats: T.Material[]=[],geos:T.BufferGeometry[]=[],textures:T.Texture[]=[];
 const material=(color:string,roughness=.6,metalness=0)=>{const m=new T.MeshStandardMaterial({color,roughness,metalness});mats.push(m);return m;};
 const ivory=material('#eee9df'),white=material('#fffdf8'),wood=material('#caa77d'),dark=material('#50545e'),silver=material('#aeb4bc',.3,.5),green=material('#659675'),glass=material('#bfcfd0',.22,.15);
 function mesh(g:T.BufferGeometry,m:T.Material,parent:T.Object3D,x:number,y:number,z:number){geos.push(g);const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
 function box(parent:T.Object3D,w:number,h:number,d:number,x:number,y:number,z:number,m=ivory,r=.08){return mesh(new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/3,h/3,d/3)),m,parent,x,y,z);}
 function sphere(parent:T.Object3D,r:number,x:number,y:number,z:number,m:T.Material,sx=1,sy=1,sz=1){const o=mesh(new T.SphereGeometry(r,24,18),m,parent,x,y,z);o.scale.set(sx,sy,sz);return o;}
 function cyl(parent:T.Object3D,rt:number,rb:number,h:number,x:number,y:number,z:number,m=wood){return mesh(new T.CylinderGeometry(rt,rb,h,32),m,parent,x,y,z);}
 function torus(parent:T.Object3D,r:number,tube:number,x:number,y:number,z:number,m:T.Material){return mesh(new T.TorusGeometry(r,tube,8,40),m,parent,x,y,z);}
 const room=new T.Group();scene.add(room);box(room,14.6,.32,11.8,0,-.18,0,ivory,.13);box(room,14.1,.08,11.3,0,.02,0,white,.04);
 // A cutaway architectural model. Front and right remain open at every camera angle.
 box(room,14.4,2.9,.16,0,1.45,-5.65,ivory);box(room,.16,2.9,11.2,-7.12,1.45,-.05,ivory);
 for(let i=0;i<5;i++){const x=-5.6+i*2.75;box(room,2.35,1.8,.045,x,1.8,-5.54,glass,.03);box(room,.05,1.85,.08,x,1.8,-5.48,white,.01);box(room,2.4,.08,.22,x,.89,-5.45,white,.02);}
 // Floor seams and joinery add depth without a photographic texture.
 for(let i=-6;i<=6;i++)box(room,.012,.008,11,i,.067,0,material('#ddd5c9'),.001);
 function plant(x:number,z:number,scale=1){const group=new T.Group();group.position.set(x,0,z);group.scale.setScalar(scale);room.add(group);cyl(group,.23,.18,.48,0,.24,0,white);cyl(group,.16,.18,.025,0,.49,0,material('#725d49'));cyl(group,.025,.035,.9,0,.92,0,green);for(let i=0;i<7;i++){const angle=i*2.4,y=.65+i*.14;const leaf=sphere(group,.3,Math.sin(angle)*.17,y,Math.cos(angle)*.17,green,.42,1,.65);leaf.rotation.set(.5*Math.cos(angle),angle,.5*Math.sin(angle));}}
 plant(-6.3,-4.7,1.8);plant(6.25,-4.75,1.6);plant(-6.6,4.9,.7);plant(6.6,4.9,.7);
 function books(parent:T.Object3D,x:number,y:number,z:number){['#a9bdac','#c9ac96','#b1abc9','#d6c8ae'].forEach((c,i)=>box(parent,.1,.35+(i%2)*.08,.28,x+i*.13,y,z,material(c),.015));}
 box(room,.75,.9,3.1,-6.55,.5,-1.8,wood);box(room,.78,.08,3.2,-6.55,1,-1.8,white);books(room,-6.5,1.21,-2.6);plant(-6.55,-1.6,.55);
 // Project whiteboard with physical markers and a subtle planning diagram.
 box(room,2.5,1.45,.1,3.7,1.9,-5.48,silver,.04);box(room,2.35,1.3,.03,3.7,1.9,-5.41,white,.02);
 for(let i=0;i<5;i++){box(room,.42,.24,.018,2.95+(i%3)*.65,2.13-Math.floor(i/3)*.5,-5.38,material(['#c5b5ec','#afc9b8','#e9c6a6'][i%3]),.025);}
 // Oval meeting table, rug and chairs are real meshes.
 const rug=cyl(room,3.05,3.05,.035,0,.09,0,material('#ded6ca'));rug.scale.z=.67;
 const table=new T.Group();room.add(table);const top=cyl(table,2.12,2.12,.16,0,1.02,0,wood);top.scale.z=.54;cyl(table,.38,.55,.92,-1,.52,0,ivory);cyl(table,.38,.55,.92,1,.52,0,ivory);plant(0,0,.45);
 // Lift the tiny centre plant onto the tabletop.
 const centre=room.children.at(-1)!;centre.position.y=1.11;
 function chair(x:number,z:number,rotation=0){const g=new T.Group();g.position.set(x,0,z);g.rotation.y=rotation;room.add(g);box(g,.7,.16,.67,0,.52,0,ivory,.12);box(g,.72,.65,.14,0,.87,-.3,ivory,.1);for(const a of [-.24,.24])for(const b of [-.22,.22])cyl(g,.025,.035,.48,a,.25,b,wood);}
 for(const p of MEETING_SEATS.slice(0,8))chair(p.x,p.z,p.z<0?Math.PI:p.z>0?0:p.x<0?Math.PI/2:-Math.PI/2);
 const pickables:T.Object3D[]=[];top.userData.meeting=true;pickables.push(top);
 function desk(p:FloorPoint,id:OfficeAgent){const g=new T.Group();g.position.set(p.x,0,p.z+.9);room.add(g);box(g,1.95,.12,.88,0,.88,0,white);for(const x of [-.77,.77])box(g,.09,.82,.64,x,.43,0,wood);box(g,.48,.56,.62,.62,.48,0,ivory);box(g,.72,.48,.055,-.25,1.27,-.03,silver,.035);box(g,.65,.4,.012,-.25,1.27,.005,material('#273f49'),.02);box(g,.22,.035,.24,-.25,.97,.02,silver);box(g,.04,.18,.05,-.25,1.05,-.05,silver);box(g,.65,.025,.21,-.25,.956,.25,silver,.02);for(let row=0;row<2;row++)for(let col=0;col<7;col++)box(g,.065,.008,.055,-.5+col*.083,.973,.19+row*.075,white,.008);cyl(g,.085,.07,.16,.65,1.02,.2,material(palette[id]));const paper=box(g,.25,.008,.32,.35,.95,.08,white);paper.rotation.y=.15;
  g.traverse(o=>{if(o instanceof T.Mesh){o.userData.agent=id;pickables.push(o);}});
 }
 type Actor={group:T.Group;body:T.Group;left:T.Mesh;right:T.Mesh;eyes:T.Mesh[];id:OfficeAgent|'bass';home:FloorPoint;target:FloorPoint;path:FloorPoint[];label:HTMLButtonElement;enabled:boolean;phase:number};
 const actors:Actor[]=[];
 function character(id:OfficeAgent|'bass',p:FloorPoint){const group=new T.Group(),body=new T.Group();group.position.set(p.x,0,p.z);group.add(body);room.add(group);const color=id==='bass'?'#b1a0df':palette[id],skin=material(color,.28,.08),trim=material('#f6f4ff',.27),accent=material('#5b5380',.35);
 sphere(body,.48,0,1.05,0,skin,1,1.04,.9);sphere(body,.31,0,.55,0,skin,1,.9,.8);const left=sphere(body,.13,-.42,.67,.12,skin,.7,1.4,.8),right=sphere(body,.13,.42,.67,.12,skin,.7,1.4,.8);sphere(body,.13,-.17,.23,.12,skin,1,.7,1.4);sphere(body,.13,.17,.23,.12,skin,1,.7,1.4);const eyes=[box(body,.055,.17,.04,-.14,1.08,.42,trim,.025),box(body,.055,.17,.04,.14,1.08,.42,trim,.025)];
 const headgear=new T.Group();body.add(headgear);
 if(id==='coordinator'){const cap=sphere(headgear,.5,0,1.35,0,accent,1,.42,1);cap.rotation.z=-.08;box(headgear,.61,.055,.34,0,1.34,.32,accent,.06);torus(headgear,.49,.045,0,1.12,0,trim);sphere(headgear,.16,-.49,1.06,0,accent,.5,1,1);sphere(headgear,.16,.49,1.06,0,accent,.5,1,1);box(headgear,.04,.045,.34,.49,.93,.18,accent,.02);sphere(headgear,.055,.47,.93,.35,trim);}
 if(id==='social'){const hat=sphere(headgear,.51,0,1.4,0,material('#df9652'),1,.42,1);hat.rotation.z=.07;for(const x of [-.23,.23])box(headgear,.35,.18,.09,x,1.51,.24,dark,.07);box(headgear,.36,.25,.15,.46,.55,.3,dark,.04);const lens=cyl(headgear,.09,.09,.07,.46,.55,.4,silver);lens.rotation.x=Math.PI/2;}
 if(id==='quality'){for(const x of [-.16,.16]){torus(headgear,.17,.025,x,1.12,.43,trim);}box(headgear,.12,.025,.02,0,1.12,.46,trim,.009);box(headgear,.28,.4,.045,.42,.6,.28,green,.025);for(let i=0;i<3;i++)box(headgear,.15,.018,.01,.43,.69-i*.09,.31,trim,.004);}
 if(id==='research'||id==='join_tour'){const hat=material(id==='research'?'#bb9e7b':'#e3b6a8');const brim=cyl(headgear,.65,.65,.055,0,1.43,0,hat);brim.rotation.z=-.05;cyl(headgear,.27,.4,.3,0,1.58,-.03,hat);box(headgear,.27,.42,.2,-.35,.66,-.24,wood,.07);if(id==='research')box(headgear,.35,.3,.045,.43,.65,.2,material('#c6e3f5'),.025);}
 if(id==='ads'){for(const x of [-.52,.52])sphere(headgear,.17,x,1.1,0,trim,.5,1,1);box(headgear,.69,.2,.1,0,1.39,.25,accent,.07);for(let i=0;i<3;i++)box(headgear,.06,.1+i*.08,.04,.36+i*.08,.65,.4,trim,.01);}
 if(id==='marketing_project'){for(const x of [-.51,.51])sphere(headgear,.15,x,1.09,0,trim,.5,1,1);box(headgear,.45,.3,.04,.4,.61,.26,silver,.03);}
 if(id==='fund_outreach'){box(headgear,.7,.08,.5,0,.75,0,trim,.03);const tie=box(headgear,.1,.28,.05,0,.57,.28,accent,.02);tie.rotation.z=.1;}
 if(id==='proposal_fund'){books(headgear,.28,.48,.27);box(headgear,.25,.34,.03,-.4,.61,.3,trim,.02);}
 if(id==='bass'){const crown=material('#d8bf75',.3,.45);for(let i=0;i<3;i++)cyl(headgear,.025,.06,.12,i*.13-.13,1.64,0,crown);torus(headgear,.2,.035,0,1.57,0,crown).rotation.x=Math.PI/2;}
 const label=document.createElement('button');label.className='office-3d-label';label.textContent=id==='bass'?'Bass · You':'';label.dataset.agent=id;label.style.setProperty('--character-color',color);labels.appendChild(label);if(id==='bass'){label.tabIndex=-1;label.style.pointerEvents='none';}else{label.onclick=()=>approach(id);group.traverse(o=>{if(o instanceof T.Mesh){o.userData.agent=id;pickables.push(o);}});}
 const actor={group,body,left,right,eyes,id,home:p,target:p,path:[] as FloorPoint[],label,enabled:true,phase:actors.length*.77};actors.push(actor);return actor;
 }
 (Object.entries(STATIONS) as [OfficeAgent,FloorPoint][]).forEach(([id,p])=>{desk(p,id);character(id,p);});const bass=character('bass',{x:-2.8,z:3.3});
 const ray=new T.Raycaster(),pointer=new T.Vector2(),floor=new T.Plane(new T.Vector3(0,1,0),0),hit=new T.Vector3();let state:SceneState={quiet:false,enabled:{},review:[],talking:null,meeting:[]},route:FloorPoint[]=[],destination:OfficeAgent|null=null,frame=0,last=0,time=0,disposed=false,paused=document.hidden,pointerStart={x:0,y:0};
 function move(to:FloorPoint,id:OfficeAgent|null){if(options.locked())return;route=floorRoute({x:bass.group.position.x,z:bass.group.position.z},to).slice(1);destination=id;options.floorMoved();}
 function approach(id:OfficeAgent){const actor=actors.find(a=>a.id===id)!;move(stationApproach(actor.target),id);}
 function pick(e:PointerEvent){const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);}
 function down(e:PointerEvent){pointerStart={x:e.clientX,y:e.clientY};}
 function up(e:PointerEvent){if(Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>6||options.locked())return;pick(e);const target=ray.intersectObjects(pickables,false)[0]?.object.userData;if(target?.agent){approach(target.agent);return;}if(target?.meeting){options.meeting();return;}if(ray.ray.intersectPlane(floor,hit)&&Math.abs(hit.x)<7&&Math.abs(hit.z)<5.5)move({x:hit.x,z:hit.z},null);}
 function key(e:KeyboardEvent){if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const p=bass.group.position;move({x:p.x+(e.key==='ArrowLeft'?-.6:e.key==='ArrowRight'?.6:0),z:p.z+(e.key==='ArrowUp'?-.6:e.key==='ArrowDown'?.6:0)},null);}
 renderer.domElement.tabIndex=0;renderer.domElement.addEventListener('pointerdown',down);renderer.domElement.addEventListener('pointerup',up);renderer.domElement.addEventListener('keydown',key);
 function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h);const aspect=w/h,extent=Math.max(6.5,10.2/aspect);camera.left=-extent*aspect;camera.right=extent*aspect;camera.top=extent;camera.bottom=-extent;camera.updateProjectionMatrix();}
 const observer=new ResizeObserver(resize);observer.observe(host);resize();
 function visibility(){paused=document.hidden;if(!paused){last=0;frame=requestAnimationFrame(tick);}}document.addEventListener('visibilitychange',visibility);
 function lost(e:Event){e.preventDefault();cancelAnimationFrame(frame);options.failed();}renderer.domElement.addEventListener('webglcontextlost',lost);
 function tick(now:number){if(disposed||paused)return;if(last&&now-last<(route.length?1000/60:1000/30)){frame=requestAnimationFrame(tick);return;}const dt=last?Math.min((now-last)/1000,.045):.016;last=now;time+=dt;const reduced=state.quiet||matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(route.length){const next=route[0],p=bass.group.position,d=Math.hypot(next.x-p.x,next.z-p.z),step=reduced?100:dt*3.3;if(d<=step){p.x=next.x;p.z=next.z;route.shift();}else{p.x+=(next.x-p.x)/d*step;p.z+=(next.z-p.z)/d*step;}const angle=Math.atan2(next.x-p.x,next.z-p.z);bass.group.rotation.y+=Math.atan2(Math.sin(angle-bass.group.rotation.y),Math.cos(angle-bass.group.rotation.y))*Math.min(1,dt*10);if(!route.length){options.stopped();if(destination){options.arrived(destination);destination=null;}}}
  for(const a of actors){const active=a.id==='bass'||!!state.enabled[a.id],talking=a.id===state.talking;
   if(a!==bass){if(a.path.length){const next=a.path[0],p=a.group.position,d=Math.hypot(next.x-p.x,next.z-p.z),step=reduced?100:dt*2.6;if(d<=step){p.x=next.x;p.z=next.z;a.path.shift();}else{p.x+=(next.x-p.x)/d*step;p.z+=(next.z-p.z)/d*step;}}const angle=talking?Math.atan2(bass.group.position.x-a.group.position.x,bass.group.position.z-a.group.position.z):.55;a.group.rotation.y+=Math.atan2(Math.sin(angle-a.group.rotation.y),Math.cos(angle-a.group.rotation.y))*Math.min(1,dt*5);}
   a.body.position.y=reduced?0:Math.sin(time*(route.length&&a===bass?11:2)+a.phase)*(a===bass&&route.length?.06:active?.025:.008);a.body.rotation.z=reduced?0:Math.sin(time*(talking?4:1.3)+a.phase)*(talking?.045:.012);a.left.rotation.x=reduced?0:Math.sin(time*5+a.phase)*(active?.15:.015);a.right.rotation.x=-a.left.rotation.x;a.eyes.forEach(eye=>eye.scale.y=active?(reduced?1:Math.sin(time*.9+a.phase)> .997?.12:1):.14);
   const projected=new T.Vector3().copy(a.group.position);projected.y=1.85;projected.project(camera);a.label.style.transform=`translate(${(projected.x*.5+.5)*host.clientWidth}px,${(-projected.y*.5+.5)*host.clientHeight}px) translate(-50%,-100%)`;a.label.dataset.enabled=String(active);a.label.dataset.talking=String(talking);a.label.dataset.review=String(a.id!=='bass'&&state.review.includes(a.id));
  }
  orbit.update();renderer.render(scene,camera);frame=requestAnimationFrame(tick);
 }
 frame=requestAnimationFrame(tick);options.ready();
 return {approach,gather:()=>move({x:0,z:2.3},null),reset:()=>{orbit.enableDamping=false;orbit.update();orbit.reset();orbit.enableDamping=true;resize();},update:s=>{state=s;actors.forEach(a=>{if(a.id==='bass')return;const i=s.meeting.indexOf(a.id),next=i>=0?MEETING_SEATS[i]:a.home;if(next.x!==a.target.x||next.z!==a.target.z){a.target=next;a.path=floorRoute({x:a.group.position.x,z:a.group.position.z},next).slice(1);}});},dispose:()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();document.removeEventListener('visibilitychange',visibility);renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointerup',up);renderer.domElement.removeEventListener('keydown',key);renderer.domElement.removeEventListener('webglcontextlost',lost);orbit.dispose();geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.dispose();renderer.domElement.remove();actors.forEach(a=>a.label.remove());}};
}
