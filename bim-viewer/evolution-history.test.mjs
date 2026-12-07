import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evolutionAt} from './src/viewer/evolution-history.js';
const record=(stage,date,percent,weight=1)=>({tipo:'evolucao',titulo:stage,atualizado_em:date+'T12:00:00Z',dados:{etapa_id:stage,etapa_nome:stage,data_evolucao:date,percentual:percent,peso:weight,elementos:[stage+':1'],inicio_previsto:'2026-10-01',fim_previsto:'2026-10-11'}});
test('evolution uses only checkpoints on or before the selected date',()=>{const rows=[record('estrutura','2026-10-01',0),record('estrutura','2026-10-11',100)];assert.equal(evolutionAt(rows,'2026-10-06').percent,0);assert.equal(evolutionAt(rows,'2026-10-11').percent,100);assert.equal(evolutionAt(rows,'2026-09-01').percent,0);});
test('physical weights avoid counting every component as equal',()=>{const s=evolutionAt([record('estrutura','2026-10-01',100,3),record('instalacao','2026-10-01',0,1)],'2026-10-06');assert.equal(s.percent,75);assert.equal(s.planned,50);});
test('missing schedule does not fabricate planned progress',()=>{const r=record('etapa','2026-10-01',10);r.dados.fim_previsto=null;assert.equal(evolutionAt([r],'2026-10-01').planned,null);assert.equal(evolutionAt([],'2026-10-01').percent,null);});
