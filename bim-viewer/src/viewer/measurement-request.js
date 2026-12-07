export async function measurementRequest(url,options={},fetcher=fetch){
 const readOnly=!options.method||options.method==='GET';
 for(let attempt=0;attempt<(readOnly?2:1);attempt++){
  try{
   const r=await fetcher(url,{...options,cache:'no-store',signal:options.signal||AbortSignal.timeout(30000)});
   if(r.redirected||r.status===401)throw Object.assign(Error('Sua sessão expirou. Entre novamente no OryonCash e abra as medições.'),{retry:false});
   const raw=await r.text();let data;
   try{data=JSON.parse(raw)}catch{throw Object.assign(Error(readOnly?'A resposta das medições chegou incompleta. Tente novamente.':'Não foi possível confirmar o salvamento. Clique em Atualizar antes de reenviar.'),{retry:readOnly})}
   if(!r.ok)throw Object.assign(Error(data.erro||'Não foi possível consultar as medições.'),{retry:r.status>=500});
   if(!data?.state?.links||!Array.isArray(data.state.measurements)||!Array.isArray(data.budget?.items)||!Array.isArray(data.budget?.stages)||!Number.isInteger(data.version))throw Object.assign(Error('Os dados das medições chegaram incompletos. Tente novamente.'),{retry:readOnly});
   return data;
  }catch(e){
   if(readOnly&&attempt===0&&e.retry!==false){await new Promise(resolve=>setTimeout(resolve,500));continue;}
   if(e.retry!==undefined)throw e;
   throw Error(readOnly?'Não foi possível carregar as medições. Confira a conexão e tente novamente.':'Não foi possível confirmar o salvamento. Clique em Atualizar antes de reenviar.');
  }
 }
}
