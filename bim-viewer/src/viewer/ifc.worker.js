import {IfcAPI,IFCRELCONTAINEDINSPATIALSTRUCTURE,IFCBUILDINGSTOREY} from 'web-ifc';
import wasmUrl from 'web-ifc/web-ifc.wasm?url';
let api, model;
self.onmessage = async ({data}) => {
  try {
    if(data.type === 'open') {
      api = new IfcAPI();
      await api.Init(() => wasmUrl);
      model = api.OpenModel(new Uint8Array(data.buffer), {COORDINATE_TO_ORIGIN:false});
      if(model < 0) throw new Error('Não foi possível interpretar o IFC.');
      const storeys=new Map(),relations=api.GetLineIDsWithType(model,IFCRELCONTAINEDINSPATIALSTRUCTURE);for(let n=0;n<relations.size();n++){const r=api.GetLine(model,relations.get(n)),parent=api.GetLine(model,r.RelatingStructure.value);if(parent?.type===IFCBUILDINGSTOREY)for(const element of r.RelatedElements||[])storeys.set(element.value,parent.Name?.value||`Pavimento #${parent.expressID}`);}
      let count=0;
      api.StreamAllMeshes(model, (flat,index,total) => {
        const line=api.GetLine(model,flat.expressID);
        const meta={id:flat.expressID,storey:storeys.get(flat.expressID),name:line?.Name?.value || `Elemento #${flat.expressID}`,guid:line?.GlobalId?.value || '',category:api.GetNameFromTypeCode(line?.type)};
        const parts=[];const transfer=[];
        for(let i=0;i<flat.geometries.size();i++) {
          const placed=flat.geometries.get(i), geometry=api.GetGeometry(model,placed.geometryExpressID);
          const vertices=api.GetVertexArray(geometry.GetVertexData(),geometry.GetVertexDataSize()).slice();
          const indices=api.GetIndexArray(geometry.GetIndexData(),geometry.GetIndexDataSize()).slice();
          parts.push({vertices,indices,matrix:placed.flatTransformation,color:placed.color});
          transfer.push(vertices.buffer,indices.buffer);geometry.delete();
        }
        if(parts.length){count++;self.postMessage({type:'mesh',meta,parts},transfer);}
        if(index%100===0)self.postMessage({type:'progress',text:`Lendo geometria: ${index + 1} de ${total}`});
      });
      self.postMessage({type:'ready',count,schema:api.GetModelSchema(model)});
    }
    if(data.type==='properties') {
      const item=api.GetLine(model,data.id);
      const sets=await api.properties.getPropertySets(model,data.id,true);
      const materials=await api.properties.getMaterialsProperties(model,data.id,true);
      const types=await api.properties.getTypeProperties(model,data.id,true);
      self.postMessage({type:'properties',id:data.id,properties:{Elemento:item,'Conjuntos de propriedades':sets,Materiais:materials,Tipo:types}});
    }
  } catch(error) { self.postMessage({type:'error',request:data.type,message:error.message || String(error)}); }
};
