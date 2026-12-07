import * as THREE from 'three';
// Only snap to actual feature edges near the frontmost surface hit.
export function snapSurface(hit,edges,camera,width,height,radius=12){
 const raw=hit.point.clone(),screen=raw.clone().project(camera),pixel=p=>new THREE.Vector2((p.x+1)*width/2,(1-p.y)*height/2),cursor=pixel(screen);
 const tolerance=2*raw.distanceTo(camera.position)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*radius/height;
 let vertex=null,edge=null,vd=radius,ed=radius;const pos=edges?.getAttribute('position');
 if(pos)for(let i=0;i<pos.count;i+=2){const a=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(hit.object.matrixWorld),b=new THREE.Vector3().fromBufferAttribute(pos,i+1).applyMatrix4(hit.object.matrixWorld);
 for(const p of [a,b]){const d=pixel(p.clone().project(camera)).distanceTo(cursor);if(d<vd&&p.distanceTo(raw)<tolerance*1.5){vertex=p;vd=d;}}
 const p=new THREE.Line3(a,b).closestPointToPoint(raw,true,new THREE.Vector3()),d=pixel(p.clone().project(camera)).distanceTo(cursor);if(d<ed&&p.distanceTo(raw)<tolerance*1.5){edge=p;ed=d;}}
 return {...hit,point:vertex||edge||raw,snap:vertex?'Vértice':edge?'Aresta':'Superfície'};
}
export function isClickGesture(start,end,maxTravel,button){return !!start&&button===0&&maxTravel<5&&Math.hypot(start[0]-end[0],start[1]-end[1])<5;}
