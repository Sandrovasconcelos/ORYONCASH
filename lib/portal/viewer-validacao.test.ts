import {describe,it,expect} from 'vitest';
import {validarRegistro} from './viewer-validacao';
const model='arquivo::estrutura';const base={tipo:'ocorrencia',titulo:'Conferir pilar',modelos:[model],publicado:false,dados:{elementos:[model+':42'],descricao:'Conferir',responsavel:'Equipe',prazo:'2026-11-10',status:'aberta',anexo:''}};
describe('registros do visualizador',()=>{
 it('aceita uma vista com a escala escalar exportada pelo visualizador',()=>{
 const dados={version:1,modelIds:[model],camera:{position:[1,2,3],target:[0,0,0],near:.1,far:1000,zoom:1},groups:[{id:model,visible:true,position:[0,0,0],rotation:0,scale:1}],hidden:[],selected:null,planes:[],sectionState:{enabled:false,kind:'plane',axis:'z',position:.5,inverted:false,box:{x:[0,1],y:[0,1],z:[0,1]}}};
 expect(validarRegistro({...base,tipo:'vista',dados},()=>true).dados).toEqual(dados);
 });
 it('aceita acompanhamento com escopo explícito',()=>expect(validarRegistro(base,m=>m===model).publicado).toBe(false));
 it('recusa modelo de outra obra',()=>expect(()=>validarRegistro(base,()=>false)).toThrow());
 it('recusa elemento de outro modelo',()=>expect(()=>validarRegistro({...base,dados:{...base.dados,elementos:['outro::modelo:42']}},()=>true)).toThrow());
 it('exige publicação booleana',()=>expect(()=>validarRegistro({...base,publicado:'false'},()=>true)).toThrow());
 it('recusa medidas não finitas',()=>expect(()=>validarRegistro({...base,tipo:'medidas',dados:{records:[{type:'distance',points:[[0,0,0],[Infinity,0,0]]}],factor:1,unit:'m',digits:3}},()=>true)).toThrow());
});

it('aceita estrutura federada e limita o tamanho do vínculo',()=>{
 const row={...base,tipo:'evolucao',dados:{...base.dados,etapa_id:'11111111-1111-4111-8111-111111111111',data_evolucao:'2026-11-17',percentual:0,peso:1,elementos:Array.from({length:2302},(_,i)=>model+':'+i)}};
 expect(validarRegistro(row,()=>true).tipo).toBe('evolucao');
 expect(()=>validarRegistro({...row,dados:{...row.dados,elementos:Array.from({length:5001},(_,i)=>model+':'+i)}},()=>true)).toThrow();
 expect(()=>validarRegistro({...row,dados:{...row.dados,elementos:['outra::obra:1']}},()=>true)).toThrow();
});
