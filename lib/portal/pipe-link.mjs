export function pipeLinkAction(action,state,catalog){
 if(!Array.isArray(action.ids)||!action.ids.length||action.ids.length>5000)throw Error('Escolha os grupos de tubulações.');
 const ids=new Set(action.ids);if(ids.size!==action.ids.length)throw Error('Trechos repetidos.');
 const selected=catalog.rows.filter(r=>ids.has(r.expressId));if(selected.length!==ids.size)throw Error('Trecho fora da extração validada.');
 const existing=state.links[action.code];if(existing&&existing.kind!=='pipes')throw Error('O serviço já tem outro critério de vínculo.');
 const rows=new Map((existing?.rows||[]).map(r=>[r.id,r]));
 for(const r of selected){const id=`${catalog.modelId}:${r.expressId}`;rows.set(id,{id,modelId:catalog.modelId,guid:r.guid,name:`${r.type} · ${r.floor} · #${r.expressId}`,quantity:r.length,unit:'m',property:`${r.method} · Ø externo ${r.diameterMm} mm · ${r.system}`,raw:String(r.length)});}
 return {type:'link',kind:'pipes',code:action.code,rows:[...rows.values()],method:`Comprimento IFC conferido · ${catalog.sourceSha256} · diâmetro externo; serviço confirmado pela equipe`};
}
