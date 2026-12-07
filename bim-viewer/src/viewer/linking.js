export const identityTransform = () => ({x:0,y:0,z:0,rotation:0,scale:1});
export function validTransform(t) {return ['x','y','z','rotation','scale'].every(k=>Number.isFinite(Number(t[k]))) && Number(t.scale)>0;}
export function elementKey(meta) {return `${meta.modelId}::${meta.guid || meta.expressId || meta.id}`;}
export function linkedDocuments(docs,modelId,element) {return docs.filter(d=>d.scope==='project'||(d.scope==='model'&&d.modelId===modelId)||(d.scope==='element'&&element&&d.elementKey===elementKey(element)));}
export function discipline(source) {if(/estrutur/i.test(source))return 'Estrutural';if(/arquitet/i.test(source))return 'Arquitetura';if(/hidr/i.test(source))return 'Hidrossanitário';if(/eletr|elétr/i.test(source))return 'Elétrica';return 'Complementares';}
export function modelKey(packageId,source) {return `${packageId}::${source}`;}
