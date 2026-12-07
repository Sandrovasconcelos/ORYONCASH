import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {PLYLoader} from 'three/addons/loaders/PLYLoader.js';
import {support} from './formats';
import {modelKey,discipline,identityTransform} from './linking';

export async function fingerprint(file){const bytes=await file.arrayBuffer();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');}
export async function loadModel(engine,file,packageId,signal,callbacks,previous=[]) {
  const route=support(file.name);if(!route.ready)throw Error(route.message);
  if(['pdf','png','jpg','jpeg','webp'].includes(route.ext))throw Error('Use Vincular documento para pranchas e imagens.');
  const models=new Map(),rows=[];let worker;
  const check=()=>{if(signal.aborted)throw new DOMException('Cancelado','AbortError');};
  function config(source){const id=modelKey(packageId,source);if(!models.has(id)){const old=previous.find(m=>m.id===id);models.set(id,old||{id,packageId,source,discipline:discipline(source),visible:true,transform:identityTransform()});}return id;}
  try {
    const buffer=await file.arrayBuffer();check();
    if(route.ext==='oryon'){
      const sourceFingerprint=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(n=>n.toString(16).padStart(2,'0')).join('');
      const lines=new TextDecoder().decode(buffer).trim().split(/\r?\n/),header=JSON.parse(lines[0]),summary=JSON.parse(lines.at(-1));
      if(header.kind!=='header'||header.version!==2||header.up!=='Z'||summary.kind!=='summary'||header.units!=='Meters')throw Error('Cópia convertida incompatível ou incompleta.');
      for(let i=1;i<lines.length-1;i++){
        check();const r=JSON.parse(lines[i]);
        if(r.kind==='geometry'){
          if(!Array.isArray(r.positions)||r.positions.length%3||!r.positions.every(Number.isFinite)||!Array.isArray(r.indices)||r.indices.length%3||!r.indices.every(n=>Number.isInteger(n)&&n>=0&&n<r.positions.length/3))throw Error('Geometria inválida.');
          engine.addConvertedGeometry(r,packageId);
        }else {
          if(r.kind!=='mesh'||!Array.isArray(r.translation)||r.translation.length!==3||!r.translation.every(Number.isFinite))throw Error('Elemento inválido.');
          const modelId=config(r.source||header.source),meta={id:`${modelId}:${r.id}`,expressId:r.id,modelId,source:r.source||header.source,name:r.name||`Elemento #${r.id}`,guid:r.guid,category:r.category,sourceFingerprint,properties:r.properties};
          engine.addConverted(r,meta,packageId);rows.push(meta);
        }
        if(i%100===0){callbacks.progress(`Preparando ${file.name}: ${rows.length} elementos…`);await new Promise(resolve=>setTimeout(resolve,0));}
      }
      if(rows.length!==summary.count)throw Error('Contagem incompleta.');
    }else if(route.ext==='ifc'){
      const modelId=config(file.name);worker=new Worker(new URL('./ifc.worker.js',import.meta.url),{type:'module'});
      await new Promise((resolve,reject)=>{
        const abort=()=>{worker.terminate();reject(new DOMException('Cancelado','AbortError'));};signal.addEventListener('abort',abort,{once:true});
        const end=fn=>{signal.removeEventListener('abort',abort);fn();};
        worker.onerror=()=>end(()=>reject(Error('Falha no leitor IFC.')));
        worker.onmessage=({data})=>{
          if(data.type==='properties'){callbacks.properties(`${modelId}:${data.id}`,data.properties);return;}
          if(data.type==='error'){if(data.request==='properties')callbacks.error(data.message);else end(()=>reject(Error(data.message)));return;}
          if(signal.aborted)return;
          if(data.type==='mesh'){const meta={...data.meta,id:`${modelId}:${data.meta.id}`,expressId:data.meta.id,modelId,source:file.name};engine.addIFC({...data,meta});rows.push(meta);}
          if(data.type==='progress')callbacks.progress(data.text);
          if(data.type==='ready')end(resolve);
        };
        worker.postMessage({type:'open',buffer},[buffer]);
      });
    }else {
      const modelId=config(file.name);let object;
      if(route.ext==='fbx')object=new FBXLoader().parse(buffer,'');
      else if(['glb','gltf'].includes(route.ext)){const manager=new THREE.LoadingManager();manager.setURLModifier(url=>{if(url.startsWith('blob:')||url.startsWith('data:'))return url;throw Error('Exporte GLB com recursos incorporados.');});object=(await new GLTFLoader(manager).parseAsync(buffer,'')).scene;}
      else if(route.ext==='obj')object=new OBJLoader().parse(new TextDecoder().decode(buffer));
      else {const geometry=route.ext==='ply'?new PLYLoader().parse(buffer):new STLLoader().parse(buffer);geometry.computeVertexNormals();object=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x9faeb9,side:THREE.DoubleSide,vertexColors:geometry.hasAttribute('color')}));}
      check();rows.push(...engine.addObject(object,modelId,file.name));
    }
    check();if(!rows.length)throw Error('Nenhuma geometria encontrada.');
    const configs=[...models.values()].map(m=>({...m,count:rows.filter(r=>r.modelId===m.id).length}));
    configs.forEach(m=>{engine.transform(m.id,m.transform);engine.setModelVisible(m.id,m.visible);});
    return {rows,models:configs,worker};
  }catch(e){worker?.terminate();models.forEach(m=>engine.removeModel(m.id));throw e;}
}
