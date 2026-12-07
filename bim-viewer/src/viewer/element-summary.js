const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const clean=value=>String(value??'').replace(/^(?:Double(?:Length|Area|Volume|Angle)?|Int32|Boolean|String):/,'').trim();
const useful=value=>value&&!/^(?:IFC Surface Style|Solid$|Mesh$|Objeto 3D$|Elemento #|NOTDEFINED$|undefined$)/i.test(value);

// Read both native IFC property sets and the flattened Navisworks export.
export function summarizeElement(meta={},properties=meta.properties){
 const entries=[];
 function visit(value,path=[],depth=0){
  if(value==null||depth>12)return;
  if(typeof value!=='object'){entries.push({key:normalize(path.at(-1)),path:path.join(' / '),value:clean(value)});return;}
  if('value' in value){if(typeof value.value!=='object')visit(value.value,path,depth+1);return;}
  const name=value.Name?.value??value.Name;
  const nominal=value.NominalValue??value.LengthValue??value.AreaValue??value.VolumeValue??value.CountValue;
  if(typeof name==='string'&&nominal!==undefined){visit(nominal,[...path,name],depth+1);return;}
  for(const [key,item] of Object.entries(value))if(!['expressID','type','OwnerHistory','ObjectPlacement','Representation'].includes(key))visit(item,[...path,key],depth+1);
 }
 visit(properties);
 function pick(keys,filter=()=>true){for(const key of keys){const entry=entries.find(e=>e.key===key&&useful(e.value)&&filter(e));if(entry)return entry;}return null;}
 const identity=e=>!/(?:material|geometry|transform|timeliner)/i.test(e.path);
 const description=pick(['ifcdescription','allmodeldescription','description','descricao'],identity);
 const name=pick(['ifcname','nome','name'],identity);
 const type=pick(['objecttypeoverride','objecttype','familyandtype','familiaetipo','typename'],identity);
 const title=description?.value||name?.value||type?.value||(useful(meta.name)?meta.name:null)||'Elemento sem identificação descritiva';
 const fields=[];
 const add=(label,entry)=>{if(entry&&entry.value!==title&&!fields.some(f=>f.value===entry.value))fields.push({label,...entry});};
 add('Nome',name);add('Tipo / família',type);
 add('Diâmetro',pick(['nominaldiameter','diameternominal','diametronominal','diameter','diametro','outsidediameter']));
 add('Dimensões',pick(['dimensions','dimensoes','size','tamanho']));
 add('Comprimento',pick(['length','comprimento']));
 add('Largura',pick(['width','largura']));add('Altura',pick(['height','altura']));
 add('Material',pick(['ifcmaterial','material'],e=>!/^Material\s*\//i.test(e.path))||pick(['name'],e=>/^(?:IFC Material|Materiais)\s*\//i.test(e.path)));
 add('Sistema',pick(['systemname','system','sistema','nomedosistema']));
 add('Pavimento',pick(['ifcspatialcontainer','storey','pavimento','level','layer'])||(meta.storey?{value:meta.storey,path:'Pavimento do modelo'}:null));
 add('Referência',pick(['reference','referencia','tag']));
 return {title,identified:title!=='Elemento sem identificação descritiva',fields:fields.slice(0,10)};
}
