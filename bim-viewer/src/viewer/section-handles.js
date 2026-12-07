import * as THREE from 'three';
const indices={x:0,y:2,z:1};
export function sectionVolume(box,s){
 const result=box.clone(),span=box.getSize(new THREE.Vector3());
 for(const axis of ['x','y','z']){const i=indices[axis],pair=s.box[axis];result.min.setComponent(i,box.min.getComponent(i)+span.getComponent(i)*(axis==='y'?1-pair[1]:pair[0]));result.max.setComponent(i,box.min.getComponent(i)+span.getComponent(i)*(axis==='y'?1-pair[0]:pair[1]));}return result;
}
export function shiftSection(state,axis,delta){const s=structuredClone(state),pair=s.box[axis],d=Math.max(-pair[0],Math.min(1-pair[1],delta));s.box[axis]=pair.map(v=>v+d);return s;}
export function createSectionHandles(host,camera,read,bounds,apply,checkpoint,scene){
 const handles=[];let drag=null,lastBounds=0,cachedBox=null,active=null;
 const helper=new THREE.Group();helper.name='Caixa de corte';scene.add(helper);
 const geometry=new THREE.BoxGeometry(1,1,1),edges=new THREE.EdgesGeometry(geometry);
 const fill=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0x71b5ef,transparent:true,opacity:.055,side:THREE.DoubleSide,depthWrite:false}));
 const outline=new THREE.LineSegments(edges,new THREE.LineBasicMaterial({color:0x344e62,transparent:true,opacity:.85,depthTest:false,depthWrite:false}));outline.renderOrder=20;helper.add(fill,outline);
 const face=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0x58a7ed,transparent:true,opacity:.2,side:THREE.DoubleSide,depthWrite:false}));face.renderOrder=19;helper.add(face);
 function add(axis,side,translate=false){
  const el=document.createElement('button');el.type='button';el.className='section-handle section-arrow'+(translate?' section-translate':'');el.innerHTML='<span class="section-arrow-line">➜</span><span class="section-axis">'+axis.toUpperCase()+(translate?'':side?' +':' −')+'</span>';el.title=translate?'Arraste para deslocar a caixa inteira neste eixo':'Arraste para mover esta face da caixa';el.setAttribute('aria-label',translate?`Mover caixa ${axis.toUpperCase()}`:`Arrastar corte ${axis.toUpperCase()} ${side?'máximo':'mínimo'}`);el.style.setProperty('--axis-color',translate?{x:'#df3535',y:'#25a34a',z:'#326be5'}[axis]:'#ffffff');host.appendChild(el);const h={axis,side,el,translate};handles.push(h);
  el.onpointerenter=()=>{active=h;};el.onpointerleave=()=>{if(!drag)active=null;};
  el.onpointerdown=e=>{e.stopPropagation();e.preventDefault();const state=structuredClone(read()),box=bounds(),index=indices[axis];const a=box.getCenter(new THREE.Vector3()),b=a.clone();b.setComponent(index,b.getComponent(index)+box.getSize(new THREE.Vector3()).getComponent(index)*(axis==='y'?-1:1));a.project(camera);b.project(camera);const dx=(b.x-a.x)*host.clientWidth/2,dy=-(b.y-a.y)*host.clientHeight/2;if(Math.hypot(dx,dy)<8)return;checkpoint();drag={h,state,x:e.clientX,y:e.clientY,dx,dy};active=h;el.setPointerCapture(e.pointerId);};
  el.onpointermove=e=>{if(!drag||drag.h!==h)return;e.stopPropagation();const d=((e.clientX-drag.x)*drag.dx+(e.clientY-drag.y)*drag.dy)/(drag.dx**2+drag.dy**2);let s=structuredClone(drag.state);if(translate)s=shiftSection(s,axis,d);else if(s.kind==='plane')s.position=Math.max(0,Math.min(1,s.position+d));else{const pair=s.box[axis];pair[side]=Math.max(side?pair[0]+.001:0,Math.min(side?1:pair[1]-.001,pair[side]+d));}apply(s);};
  el.onpointerup=e=>{if(drag?.h===h){drag=null;active=null;el.releasePointerCapture(e.pointerId);}};el.onpointercancel=()=>{drag=null;active=null;};
 }
 for(const axis of ['x','y','z']){for(const side of [0,1])add(axis,side);add(axis,1,true);}
 return {update(){
  const s=read();if(!s.enabled){helper.visible=false;handles.forEach(h=>h.el.hidden=true);drag=null;return;}
  if(!cachedBox||performance.now()-lastBounds>500){cachedBox=bounds();lastBounds=performance.now();}
  const box=cachedBox,volume=sectionVolume(box,s),center=volume.getCenter(new THREE.Vector3()),size=volume.getSize(new THREE.Vector3());helper.visible=s.kind==='box'&&!box.isEmpty();
  if(helper.visible){fill.position.copy(center);fill.scale.copy(size);outline.position.copy(center);outline.scale.copy(size);
   const h=active&&!active.translate?active:{axis:'z',side:1},i=indices[h.axis],positive=h.axis==='y'?!h.side:!!h.side;face.position.copy(center);face.position.setComponent(i,positive?volume.max.getComponent(i):volume.min.getComponent(i));face.rotation.set(0,0,0);if(i===0){face.rotation.y=Math.PI/2;face.scale.set(size.z,size.y,1);}else if(i===1){face.rotation.x=-Math.PI/2;face.scale.set(size.x,size.z,1);}else face.scale.set(size.x,size.y,1);
  }
  for(const h of handles){const enabled=!box.isEmpty()&&(s.kind==='box'||(!h.translate&&s.axis===h.axis&&h.side===0));h.el.hidden=!enabled;if(!enabled)continue;
   const i=indices[h.axis],p=(s.kind==='box'?center:box.getCenter(new THREE.Vector3())).clone(),direction=new THREE.Vector3();direction.setComponent(i,h.axis==='y'?-1:1);
   if(!h.translate){const t=s.kind==='plane'?s.position:s.box[h.axis][h.side];p.setComponent(i,box.min.getComponent(i)+box.getSize(new THREE.Vector3()).getComponent(i)*(h.axis==='y'?1-t:t));}
   const a=p.clone().project(camera),b=p.clone().add(direction).project(camera);let dx=(b.x-a.x)*host.clientWidth/2,dy=-(b.y-a.y)*host.clientHeight/2;const length=Math.hypot(dx,dy)||1;dx/=length;dy/=length;const sign=h.translate||h.side?1:-1;
   h.el.hidden=Math.abs(a.z)>1;h.el.style.left=`${(a.x+1)*host.clientWidth/2+dx*(h.translate?46:26)*sign}px`;h.el.style.top=`${(1-a.y)*host.clientHeight/2+dy*(h.translate?46:26)*sign}px`;h.el.style.setProperty('--arrow-angle',`${Math.atan2(dy*sign,dx*sign)}rad`);
  }
 },dispose(){handles.forEach(h=>h.el.remove());helper.removeFromParent();helper.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});}};
}
