import {describe,it,expect} from 'vitest';
import {dadosCliente,idValido,mensagemRegistro} from './validacao';
const form=(nome:string,email='')=>{const f=new FormData();f.set('nome',nome);f.set('email',email);return f;};
describe('cadastro de clientes',()=>{
  it('normaliza contato sem exigir email para cadastrar',()=>{
    expect(dadosCliente(form('  Maria   Silva  '))).toEqual({nome:'Maria Silva',email:null,telefone:null});
    expect(dadosCliente(form('Maria','  MARIA@example.com ')).email).toBe('maria@example.com');
  });
  it('recusa campos invalidos sem truncar silenciosamente',()=>{
    expect(()=>dadosCliente(form(' '))).toThrow();
    expect(()=>dadosCliente(form('x'.repeat(121)))).toThrow();
    expect(()=>dadosCliente(form('Maria','sem-arroba'))).toThrow();
  });
  it('valida identificadores recebidos dos formularios',()=>{
    expect(idValido('12345678-1234-1234-1234-123456789abc')).toBe(true);
    for(const id of ['',null,'123','../obra']) expect(idValido(id)).toBe(false);
  });
  it('explica duplicidade de revisao sem expor detalhes SQL',()=>{
    expect(mensagemRegistro('23505')).toContain('já foi registrado');
    expect(mensagemRegistro('23503')).toContain('preservado');
  });
});
