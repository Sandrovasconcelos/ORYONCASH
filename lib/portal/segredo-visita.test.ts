import {it,expect} from 'vitest';
import {segredo,hash,senhaHash,senhaValida} from './segredo-visita';
it('gera tokens não sequenciais com 256 bits',()=>{const a=segredo(),b=segredo();expect(a).toMatch(/^[-_A-Za-z0-9]{43}$/);expect(a).not.toBe(b);expect(hash(a)).toHaveLength(64);});
it('usa sal distinto e compara a senha sem armazenar texto original',async()=>{const senha='Teste seguro 123456';const a=await senhaHash(senha),b=await senhaHash(senha);expect(a).not.toBe(b);expect(a).not.toContain(senha);expect(await senhaValida(senha,a)).toBe(true);expect(await senhaValida('incorreta',a)).toBe(false);expect(await senhaValida(senha,'invalid')).toBe(false);});
