import * as THREE from 'three';

import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

import {createSurvey} from './survey';
import {snapSurface,isClickGesture} from './picking';
import {createSectionHandles} from './section-handles';
import {clippingPlanes,defaultSection,sectionAround} from './view-state';

export function createScene(host,onSelect,onTools=()=>{}) {

 const scene=new THREE.Scene();scene.background=new THREE.Color('#edf4f8');

 const camera=new THREE.PerspectiveCamera(45,1,.01,100000);

 const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.localClippingEnabled=true;host.appendChild(renderer.domElement);

 const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.12;controls.rotateSpeed=.65;controls.zoomSpeed=.8;controls.zoomToCursor=true;controls.screenSpacePanning=true;

 scene.add(new THREE.HemisphereLight(0xffffff,0x929da7,2.1));const light=new THREE.DirectionalLight(0xffffff,1.2);light.position.set(10,30,15);scene.add(light);

 const root=new THREE.Group();scene.add(root);

 const groups=new Map(),converted=new Map();let meshes=[],highlight,selected=null,down,plane=null,planes=[],sectionState=defaultSection(),mode='orbit',travel=0,hoverEvent=null,lastHover=0,dirty=false,edgeEnabled=true,interacting=false,explosion=0;

 const colorOverrides=new Map(),progressOverrides=new Map();const undoStack=[],redoStack=[];let historyLock=false;
 const visuals=new Map(),edgeCache=new Map();const keys=new Set();let lastTime=performance.now(),lastStats=lastTime,frames=0;

 const survey=createSurvey(scene,host,camera,onTools);

 function disposeVisual(id){const g=visuals.get(id);if(g){g.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});g.removeFromParent();visuals.delete(id);}}

 function rebuild(){for(const id of groups.keys()){disposeVisual(id);const visual=new THREE.Group();group(id).add(visual);visuals.set(id,visual);const buckets=new Map(),edges=[];

 for(const m of meshes.filter(m=>m.userData.modelId===id&&m.visible)){m.updateMatrix();const material=Array.isArray(m.material)?m.material[0]:m.material;

 if(material.map||Array.isArray(m.material)){m.layers.set(0);m.layers.enable(1);continue;}m.layers.set(1);

 const progress=progressOverrides.get(m.userData.id),opacity=progress?.percent===0?.12:(material.opacity??1),key=opacity.toFixed(3);if(!buckets.has(key))buckets.set(key,[]);

 const source=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();source.applyMatrix4(m.matrix);if(!source.getAttribute('normal'))source.computeVertexNormals();const clean=new THREE.BufferGeometry();clean.setAttribute('position',source.getAttribute('position'));clean.setAttribute('normal',source.getAttribute('normal'));const colors=new Float32Array(clean.getAttribute('position').count*3),c=progress&&progress.percent>0&&progress.percent<100?new THREE.Color('#f6b500'):colorOverrides.has(m.userData.id)?new THREE.Color(colorOverrides.get(m.userData.id)):(material.color||new THREE.Color('white'));for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}clean.setAttribute('color',new THREE.BufferAttribute(colors,3));buckets.get(key).push(clean);

 if(!edgeCache.has(m.geometry))edgeCache.set(m.geometry,new THREE.EdgesGeometry(m.geometry,35));const edge=edgeCache.get(m.geometry).clone();edge.applyMatrix4(m.matrix);edges.push(edge);

 }

 for(const [opacity,parts] of buckets){if(!parts.length)continue;const geometry=mergeGeometries(parts);parts.forEach(g=>g.dispose());const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,opacity:+opacity,transparent:+opacity<1,clippingPlanes:planes,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});const batch=new THREE.Mesh(geometry,material);batch.matrixAutoUpdate=false;visual.add(batch);}

 if(edges.length){const geometry=mergeGeometries(edges);edges.forEach(g=>g.dispose());const lines=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0x37434a,transparent:true,opacity:.48,clippingPlanes:planes}));lines.userData.edges=true;lines.visible=edgeEnabled&&!interacting;visual.add(lines);}

 }dirty=false;}

 function bounds(){root.updateMatrixWorld(true);const box=new THREE.Box3();meshes.filter(visible).forEach(m=>box.expandByObject(m));return box;}

 function setMode(value){mode=value;onTools({navigationMode:value});survey.setMode(value);keys.clear();controls.enableRotate=value!=='walk';controls.mouseButtons.LEFT=value==='pan'?THREE.MOUSE.PAN:value==='zoom'?THREE.MOUSE.DOLLY:THREE.MOUSE.ROTATE;controls.enabled=value!=='walk';renderer.domElement.style.cursor=value==='pan'?'grab':value==='orbit'?'default':'crosshair';renderer.domElement.focus();}

 const keyDown=e=>{if(document.activeElement!==renderer.domElement)return;if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){keys.add(e.code);e.preventDefault();}};const keyUp=e=>keys.delete(e.code);const blur=()=>keys.clear();renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('aria-label','Modelo 3D interativo');renderer.domElement.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);renderer.domElement.addEventListener('blur',blur);

 controls.addEventListener('start',()=>{if(selected&&mode!=='walk')anchorSelection();interacting=true;visuals.forEach(v=>v.children.forEach(o=>{if(o.userData.edges)o.visible=false;}));});controls.addEventListener('end',()=>{interacting=false;visuals.forEach(v=>v.children.forEach(o=>{if(o.userData.edges)o.visible=edgeEnabled;}));});

 function group(id){if(!groups.has(id)){const g=new THREE.Group();groups.set(id,g);root.add(g);}return groups.get(id);}

 function visible(mesh){return mesh.visible&&groups.get(mesh.userData.modelId)?.visible;}

 const observer=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();});observer.observe(host);

 function fit(modelId){if(dirty)rebuild();root.updateMatrixWorld(true);const box=new THREE.Box3();meshes.filter(m=>visible(m)&&(!modelId||m.userData.modelId===modelId)).forEach(m=>box.expandByObject(m));if(box.isEmpty())return;const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),r=Math.max(size.length(),.1);controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(1,.7,1).normalize().multiplyScalar(r*1.25/Math.min(1,camera.aspect)));camera.near=Math.max(r/10000,.001);camera.far=Math.max(r*100,1000);camera.updateProjectionMatrix();controls.update();}

 function selectedBounds(){root.updateMatrixWorld(true);const box=new THREE.Box3();meshes.filter(m=>visible(m)&&m.userData.id===selected).forEach(m=>box.expandByObject(m));return box;}
 function anchorSelection(){root.updateMatrixWorld(true);const box=new THREE.Box3();meshes.filter(m=>m.userData.id===selected&&visible(m)).forEach(m=>box.expandByObject(m));if(box.isEmpty())return;controls.target.copy(box.getCenter(new THREE.Vector3()));controls.zoomToCursor=false;controls.update();}
 function clearHighlight(){if(!highlight)return;highlight.traverse(o=>{if(o.geometry&&!o.userData.sharedGeometry)o.geometry.dispose();o.material?.dispose();});scene.remove(highlight);highlight=null;}
 function select(id){clearHighlight();selected=id;root.updateMatrixWorld(true);const found=meshes.filter(m=>m.userData.id===id&&visible(m));if(found.length){highlight=new THREE.Group();for(const m of found){const fill=new THREE.Mesh(m.geometry,new THREE.MeshBasicMaterial({color:0x79b9ff,transparent:true,opacity:.78,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,clippingPlanes:planes}));fill.userData.sharedGeometry=true;fill.matrixAutoUpdate=false;fill.matrix.copy(m.matrixWorld);fill.renderOrder=8;highlight.add(fill);const edge=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry,30),new THREE.LineBasicMaterial({color:0xe7f6ff,depthWrite:false,clippingPlanes:planes}));edge.matrixAutoUpdate=false;edge.matrix.copy(m.matrixWorld);edge.renderOrder=9;highlight.add(edge);}scene.add(highlight);anchorSelection();onSelect(found[0].userData);}else{selected=null;controls.zoomToCursor=true;onSelect(null);}}

 function updateClip(){for(const m of meshes)for(const mat of Array.isArray(m.material)?m.material:[m.material]){mat.clippingPlanes=planes;mat.needsUpdate=true;}for(const g of visuals.values())g.traverse(o=>{if(o.material){o.material.clippingPlanes=planes;o.material.needsUpdate=true;}});if(selected)select(selected);}

 function register(mesh,meta){mesh.userData=meta;for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material])mat.clippingPlanes=planes;mesh.updateMatrix();mesh.matrixAutoUpdate=false;mesh.layers.set(1);mesh.userData.basePosition=mesh.position.clone();meshes.push(mesh);group(meta.modelId).add(mesh);dirty=true;}

 const point=new THREE.Vector2(),ray=new THREE.Raycaster();ray.layers.set(1);

 function hitAt(e){root.updateMatrixWorld(true);const rect=renderer.domElement.getBoundingClientRect();point.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(point,camera);return ray.intersectObjects(meshes,false).find(h=>visible(h.object)&&planes.every(p=>p.distanceToPoint(h.point)>=0));}

 const activePointers=new Set();let multiplePointers=false;
 const pointerDown=e=>{if(!activePointers.size)multiplePointers=false;activePointers.add(e.pointerId);if(activePointers.size>1)multiplePointers=true;onTools({contextMenu:null});renderer.domElement.focus();down=[e.clientX,e.clientY];travel=0;hoverEvent=null;survey.hover(null);};

 const pointerMove=e=>{if(down)travel=Math.max(travel,Math.hypot(e.clientX-down[0],e.clientY-down[1]));if(!e.buttons)hoverEvent={clientX:e.clientX,clientY:e.clientY};if(mode==='walk'&&down&&e.buttons===1){const dx=e.clientX-down[0],dy=e.clientY-down[1];const direction=controls.target.clone().sub(camera.position);const sphere=new THREE.Spherical().setFromVector3(direction);sphere.theta-=dx*.004;sphere.phi=Math.max(.05,Math.min(Math.PI-.05,sphere.phi+dy*.004));controls.target.copy(camera.position).add(new THREE.Vector3().setFromSpherical(sphere));camera.lookAt(controls.target);down=[e.clientX,e.clientY];}};

 const pointerUp=e=>{const click=!multiplePointers&&isClickGesture(down,[e.clientX,e.clientY],travel,0);activePointers.delete(e.pointerId);down=null;hoverEvent={clientX:e.clientX,clientY:e.clientY};if(click&&e.button===2){const hit=hitAt(e);select(hit?.object.userData.id??null);onTools({contextMenu:{x:e.clientX,y:e.clientY,hasSelection:!!hit}});return;}if(!click||e.button!==0||mode==='walk')return;let hit=hitAt(e);if(!hit){if(['orbit','pan','zoom'].includes(mode))select(null);return;}if(['distance','angle','coordinates','calibrate','mark','area','perimeter','level'].includes(mode))hit=snapSurface(hit,edgeCache.get(hit.object.geometry),camera,host.clientWidth,host.clientHeight);if(['distance','angle','coordinates','calibrate','mark','area','perimeter','level'].includes(mode))survey.pick(hit);else if(mode==='laser'){const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);let target;for(const sign of [1,-1]){ray.set(hit.point.clone().addScaledVector(normal,sign*.002),normal.clone().multiplyScalar(sign));const candidate=ray.intersectObjects(meshes,false).find(h=>visible(h.object)&&h.distance>.003&&planes.every(p=>p.distanceToPoint(h.point)>=0));if(candidate&&(!target||candidate.distance<target.distance))target=candidate;}if(target)survey.laser(hit.point,target.point);else onTools({notice:'Não foi encontrada outra superfície na direção perpendicular. Tente outra face.'});}else select(hit.object.userData.id);};

 const contextMenu=e=>e.preventDefault();renderer.domElement.addEventListener('contextmenu',contextMenu);
 const pointerLeave=()=>{hoverEvent=null;survey.hover(null);};const pointerCancel=e=>{activePointers.delete(e.pointerId);multiplePointers=true;down=null;travel=0;pointerLeave();};renderer.domElement.addEventListener('pointerleave',pointerLeave);renderer.domElement.addEventListener('pointercancel',pointerCancel);
 const doubleClick=e=>{if(!['orbit','pan','zoom'].includes(mode))return;const hit=hitAt(e);if(hit)select(hit.object.userData.id);};

 renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointermove',pointerMove);renderer.domElement.addEventListener('pointerup',pointerUp);renderer.domElement.addEventListener('dblclick',doubleClick);

 const handles=createSectionHandles(host,camera,()=>sectionState,bounds,state=>{planes=clippingPlanes(bounds(),state);plane=planes[0]||null;sectionState=structuredClone(state);updateClip();onTools({sectionState});},()=>api.applySection(sectionState),scene);
 let animation=requestAnimationFrame(draw);function draw(now){const dt=Math.min((now-lastTime)/1000,.05);lastTime=now;if(mode==='walk'&&keys.size){const forward=controls.target.clone().sub(camera.position);forward.y=0;forward.normalize();const right=forward.clone().cross(camera.up).normalize();const delta=new THREE.Vector3();if(keys.has('KeyW')||keys.has('ArrowUp'))delta.add(forward);if(keys.has('KeyS')||keys.has('ArrowDown'))delta.sub(forward);if(keys.has('KeyD')||keys.has('ArrowRight'))delta.add(right);if(keys.has('KeyA')||keys.has('ArrowLeft'))delta.sub(right);if(keys.has('KeyE'))delta.y+=1;if(keys.has('KeyQ'))delta.y-=1;delta.normalize().multiplyScalar(dt*3);camera.position.add(delta);controls.target.add(delta);}if(controls.enabled)controls.update();if(hoverEvent&&!down&&now-lastHover>65){lastHover=now;const e=hoverEvent;hoverEvent=null;if(['distance','angle','coordinates','calibrate','mark','laser','area','perimeter','level'].includes(mode)){let hit=hitAt(e);if(hit&&mode!=='laser')hit=snapSurface(hit,edgeCache.get(hit.object.geometry),camera,host.clientWidth,host.clientHeight);survey.hover(hit);}}survey.update();handles.update();renderer.render(scene,camera);frames++;if(now-lastStats>1000){onTools({fps:Math.round(frames*1000/(now-lastStats)),drawCalls:renderer.info.render.calls});frames=0;lastStats=now;}animation=requestAnimationFrame(draw);}

 const api={

  addConvertedGeometry(row,key){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(row.positions,3));g.setIndex(row.indices);g.computeVertexNormals();converted.set(`${key}:${row.id}`,g);},

  addConverted(row,meta,key){const geometry=converted.get(`${key}:${row.geometry}`);if(!geometry)throw new Error('Geometria referenciada ausente.');const material=new THREE.MeshLambertMaterial({color:new THREE.Color(...row.color),side:THREE.DoubleSide,opacity:row.opacity,transparent:row.opacity<1});const mesh=new THREE.Mesh(geometry,material);mesh.rotation.x=-Math.PI/2;mesh.position.set(row.translation[0],row.translation[2],-row.translation[1]);register(mesh,meta);},

  addIFC({meta,parts}){for(const part of parts){const g=new THREE.BufferGeometry(),v=new THREE.InterleavedBuffer(part.vertices,6);g.setAttribute('position',new THREE.InterleavedBufferAttribute(v,3,0));g.setAttribute('normal',new THREE.InterleavedBufferAttribute(v,3,3));g.setIndex(new THREE.BufferAttribute(part.indices,1));const c=part.color,material=new THREE.MeshLambertMaterial({color:new THREE.Color(c.x,c.y,c.z),opacity:c.w,transparent:c.w<1,side:THREE.DoubleSide}),mesh=new THREE.Mesh(g,material);mesh.applyMatrix4(new THREE.Matrix4().fromArray(part.matrix));register(mesh,meta);}},

  addObject(object,modelId,source){const found=[];object.updateMatrixWorld(true);object.traverse(m=>{if(m.isMesh)found.push(m);});const rows=[];let index=0;for(const m of found){const matrix=m.matrixWorld.clone(),meta={id:`${modelId}:object:${index++}`,modelId,source,name:m.name||'Objeto 3D',category:m.type};m.removeFromParent();m.matrix.copy(matrix);m.matrix.decompose(m.position,m.quaternion,m.scale);register(m,meta);rows.push(meta);}return rows;},

  setModelVisible(id,value){group(id).visible=value;if(selected)select(selected);},

  transform(id,t){const g=group(id);g.position.set(+t.x,+t.z,-t.y);g.rotation.y=THREE.MathUtils.degToRad(+t.rotation);g.scale.setScalar(+t.scale);if(selected)select(selected);},

  removeModel(id){const g=groups.get(id);if(!g)return;root.remove(g);const removed=meshes.filter(m=>m.userData.modelId===id);meshes=meshes.filter(m=>m.userData.modelId!==id);const retained=new Set(meshes.map(m=>m.geometry));for(const m of removed){if(!retained.has(m.geometry))m.geometry.dispose();for(const mat of Array.isArray(m.material)?m.material:[m.material]){Object.values(mat).forEach(v=>{if(v?.isTexture)v.dispose();});mat.dispose();}}groups.delete(id);disposeVisual(id);dirty=true;rebuild();if(selected)select(selected);},

  fit,select,setMode,survey,
  locateContext(ids){
   const keep=new Set(ids);this.showAll();
   meshes.forEach(m=>{if(!keep.has(m.userData.id))progressOverrides.set(m.userData.id,{percent:0});});
   ids.forEach((id,i)=>colorOverrides.set(id,i===0?'#0284c7':'#e25b29'));
   rebuild();
  },
  progress(entries){colorOverrides.clear();progressOverrides.clear();for(const [id,state] of entries)progressOverrides.set(id,state);rebuild();},
  colorize(entries){colorOverrides.clear();for(const [id,color] of entries)colorOverrides.set(id,color);rebuild();},
  inspect(modelId){root.updateMatrixWorld(true);const out=new Map();for(const m of meshes.filter(m=>!modelId||m.userData.modelId===modelId)){const meta=m.userData;let row=out.get(meta.id);if(!row){row={...meta,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],signature:2166136261};out.set(meta.id,row);}const b=new THREE.Box3().setFromObject(m);for(let k=0;k<3;k++){row.min[k]=Math.min(row.min[k],b.min.getComponent(k));row.max[k]=Math.max(row.max[k],b.max.getComponent(k));}const p=m.geometry.getAttribute('position'),v=new THREE.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);for(const n of v.toArray()){row.signature=Math.imul(row.signature^Math.round(n*100000),16777619)>>>0;}}const ix=m.geometry.index;if(ix)for(let i=0;i<ix.count;i++)row.signature=Math.imul(row.signature^ix.getX(i),16777619)>>>0;}return [...out.values()];},
  clearHistory(){undoStack.length=0;redoStack.length=0;onTools({undoCount:0,redoCount:0});},
  undo(){if(!undoStack.length)return;const state=undoStack.pop();redoStack.push(api.snapshot());historyLock=true;try{api.restore(state);}finally{historyLock=false;}onTools({undoCount:undoStack.length,redoCount:redoStack.length});},
  redo(){if(!redoStack.length)return;const state=redoStack.pop();undoStack.push(api.snapshot());historyLock=true;try{api.restore(state);}finally{historyLock=false;}onTools({undoCount:undoStack.length,redoCount:redoStack.length});},

  dismissContext(){onTools({contextMenu:null});},
  focusSelected(){const box=selectedBounds();if(box.isEmpty())return;const center=box.getCenter(new THREE.Vector3()),radius=Math.max(box.getSize(new THREE.Vector3()).length()/2,.05);const direction=camera.position.clone().sub(controls.target).normalize();const angle=Math.min(THREE.MathUtils.degToRad(camera.fov/2),Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect));const damping=controls.enableDamping;controls.enableDamping=false;controls.update();controls.target.copy(center);camera.position.copy(center).addScaledVector(direction,radius/Math.sin(angle)*1.2);camera.near=Math.max(radius/10000,.001);camera.updateProjectionMatrix();controls.update();controls.enableDamping=damping;},
  pivotSelected(){const box=selectedBounds();if(box.isEmpty())return;setMode('orbit');controls.target.copy(box.getCenter(new THREE.Vector3()));controls.update();},
  cutSelected(kind){const state=sectionAround(bounds(),selectedBounds(),kind);this.applySection(state);setMode('orbit');onTools({sectionOpened:Date.now()});},


  home(){setMode('orbit');fit();},

  view(axis){const box=bounds();if(box.isEmpty())return;const center=box.getCenter(new THREE.Vector3()),r=box.getSize(new THREE.Vector3()).length();const dirs={front:[0,0,1],right:[1,0,0],top:[0,1,.0001]};controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(...dirs[axis]).multiplyScalar(r));controls.update();},

  edges(value){edgeEnabled=value;visuals.forEach(v=>v.children.forEach(o=>{if(o.userData.edges)o.visible=value&&!interacting;}));},

  explode(value){explosion=value;survey.clear();for(const m of meshes){m.position.copy(m.userData.basePosition);m.updateMatrix();}const box=bounds(),center=box.getCenter(new THREE.Vector3());for(const [id,g] of groups){g.updateWorldMatrix(true,false);const local=g.worldToLocal(center.clone());for(const m of meshes.filter(m=>m.userData.modelId===id)){m.geometry.computeBoundingBox();const c=m.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrix);m.position.add(c.sub(local).multiplyScalar(value));m.updateMatrix();}}dirty=true;rebuild();if(selected)select(selected);},

  applySection(state){planes=clippingPlanes(bounds(),state);plane=planes[0]||null;sectionState=structuredClone(state);updateClip();onTools({sectionState});},
  snapshot(){if(explosion)throw Error('Reagrupe os elementos antes de salvar uma vista.');return {version:1,modelIds:[...groups.keys()],camera:{position:camera.position.toArray(),target:controls.target.toArray(),near:camera.near,far:camera.far,zoom:camera.zoom},groups:[...groups].map(([id,g])=>({id,visible:g.visible,position:g.position.toArray(),rotation:g.rotation.y,scale:g.scale.x})),hidden:[...new Set(meshes.filter(m=>!m.visible).map(m=>m.userData.id))],selected,planes:planes.map(p=>[...p.normal.toArray(),p.constant]),sectionState:structuredClone(sectionState)};},
  restore(snapshot){if(snapshot.version!==1||snapshot.modelIds.some(id=>!groups.has(id)))throw Error('Restaure os arquivos desta vista antes de abri-la.');if(explosion)this.explode(0);const hidden=new Set(snapshot.hidden);meshes.forEach(m=>m.visible=!hidden.has(m.userData.id));for(const [id,g] of groups)g.visible=snapshot.modelIds.includes(id);for(const row of snapshot.groups){const g=groups.get(row.id);g.position.fromArray(row.position);g.rotation.y=row.rotation;g.scale.setScalar(row.scale);g.visible=row.visible;}planes=snapshot.planes.map(p=>new THREE.Plane(new THREE.Vector3(...p.slice(0,3)),p[3]));plane=planes[0]||null;sectionState=snapshot.sectionState;rebuild();updateClip();setMode('orbit');const damping=controls.enableDamping;controls.enableDamping=false;controls.update();camera.position.fromArray(snapshot.camera.position);controls.target.fromArray(snapshot.camera.target);camera.near=snapshot.camera.near;camera.far=snapshot.camera.far;camera.zoom=snapshot.camera.zoom;camera.updateProjectionMatrix();controls.update();controls.enableDamping=damping;select(snapshot.selected);onTools({sectionState,restoredAt:Date.now(),modelVisibility:[...groups].map(([id,g])=>({id,visible:g.visible}))});},
  isolateIds(ids){const keep=new Set(ids);meshes.forEach(m=>m.visible=keep.has(m.userData.id));for(const m of meshes.filter(m=>keep.has(m.userData.id)))group(m.userData.modelId).visible=true;rebuild();if(selected)select(selected);},
  showIds(ids){const keep=new Set(ids);meshes.forEach(m=>{if(keep.has(m.userData.id)){m.visible=true;group(m.userData.modelId).visible=true;}});rebuild();},

  isolate(){if(selected!==null){meshes.forEach(m=>m.visible=m.userData.id===selected);rebuild();}},

  hide(){if(selected!==null){meshes.forEach(m=>{if(m.userData.id===selected)m.visible=false;});rebuild();select(null);}},

  cancelTool(){down=null;travel=0;hoverEvent=null;keys.clear();setMode('orbit');if(sectionState.enabled)this.applySection(defaultSection());if(explosion)this.explode(0);onTools({contextMenu:null,toolsReset:Date.now(),calibrateDistance:0,markReady:false,notice:''});},
  showAll(){colorOverrides.clear();progressOverrides.clear();meshes.forEach(m=>m.visible=true);groups.forEach(g=>g.visible=true);this.cancelTool();planes=[];plane=null;sectionState=defaultSection();rebuild();updateClip();select(null);fit();onTools({sectionState});},

  dispose(){handles.dispose();clearHighlight();renderer.domElement.removeEventListener('contextmenu',contextMenu);renderer.domElement.removeEventListener('pointerleave',pointerLeave);renderer.domElement.removeEventListener('pointercancel',pointerCancel);survey.dispose();edgeCache.forEach(g=>g.dispose());renderer.domElement.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);renderer.domElement.removeEventListener('blur',blur);renderer.domElement.removeEventListener('pointermove',pointerMove);renderer.domElement.removeEventListener('dblclick',doubleClick);cancelAnimationFrame(animation);observer.disconnect();controls.dispose();renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointerup',pointerUp);const geometries=new Set(converted.values()),materials=new Set(),textures=new Set();scene.traverse(m=>{if(m.geometry)geometries.add(m.geometry);for(const mat of m.material?(Array.isArray(m.material)?m.material:[m.material]):[]){materials.add(mat);Object.values(mat).forEach(v=>{if(v?.isTexture)textures.add(v);});}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.dispose();renderer.domElement.remove();}

 };
 for(const method of ['fit','home','view','focusSelected','pivotSelected','isolate','hide','showAll','isolateIds','showIds','setModelVisible','applySection']){const fn=api[method];api[method]=(...args)=>{const capture=!historyLock&&!explosion&&meshes.length;const before=capture?api.snapshot():null;const lock=historyLock;historyLock=true;try{return fn.apply(api,args);}finally{historyLock=lock;if(before){undoStack.push(before);if(undoStack.length>20)undoStack.shift();redoStack.length=0;onTools({undoCount:undoStack.length,redoCount:0});}}};}
 return api;

}




