export function dadosCliente(form: FormData) {
  const nome = String(form.get('nome') ?? '').trim().replace(/\s+/g, ' ');
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const telefone = String(form.get('telefone') ?? '').trim();
  if (nome.length < 2 || nome.length > 120) throw new Error('Informe um nome entre 2 e 120 caracteres.');
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error('Confira o e-mail.');
  if (telefone.length > 30) throw new Error('Confira o telefone.');
  return {nome, email: email || null, telefone: telefone || null};
}
export function idValido(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function mensagemRegistro(code?: string) {
  if (code === '23505') return 'Este arquivo já foi registrado como revisão.';
  if (code === '23503') return 'O registro está vinculado a outros dados e deve ser preservado.';
  return 'Não foi possível salvar. Confira a obra, o arquivo e sua permissão.';
}
