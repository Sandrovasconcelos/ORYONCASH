export type ArquivoBuscavel = {
  id: string;
  nome: string;
  tipo: string;
  area: string;
  pastaNome: string | null;
  descricao: string | null;
  nomeArquivo: string | null;
  /** Texto lido do conteudo do arquivo. */
  textoBusca?: string | null;
};

// "74.912" e "74912" sao o mesmo numero: tira o ponto de milhar.
const PONTO_DE_MILHAR = /(\d)\.(?=\d{3}(?!\d))/g;

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(PONTO_DE_MILHAR, "$1");
}

// Palavras do pedido que nao ajudam a achar o arquivo.
const PALAVRAS_VAZIAS = new Set([
  "manda", "mande", "mandar", "envia", "envie", "enviar", "me", "passa", "passe", "mostra", "mostre", "cade",
  "onde", "esta", "ta", "fica", "preciso", "quero", "ver", "pega", "busca", "procura", "traz", "abre",
  "o", "a", "os", "as", "um", "uma", "do", "da", "dos", "das", "de", "no", "na", "nos", "nas", "pra", "para",
  "por", "favor", "esse", "essa", "aquele", "aquela", "meu", "minha", "arquivo", "arquivos", "documento",
  "documentos", "pdf", "ai", "aqui", "agora", "e", "que", "com", "em", "tem", "tudo", "sobre", "algo", "alguma", "qual", "quais", "ele", "ela",
]);

export function palavrasDoPedido(pedido: string): string[] {
  return normalizar(pedido)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 1 && !PALAVRAS_VAZIAS.has(p));
}

/** Os dois textos diferem em no maximo uma letra (trocada, faltando ou sobrando)? */
export function diferemEmUmaLetra(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

type Campo = { texto: string; palavras: string[] };

function campoDe(texto: string): Campo {
  const t = normalizar(texto);
  return { texto: t, palavras: t.split(/[^a-z0-9]+/).filter(Boolean) };
}

function contem(campo: Campo, palavra: string): boolean {
  if (/^\d+$/.test(palavra)) return campo.palavras.includes(palavra);
  if (campo.texto.includes(palavra)) return true;
  // plural/singular: "certidoes" x "certidao", "licencas" x "licenca"
  if (palavra.length >= 5 && palavra.endsWith("s") && campo.texto.includes(palavra.slice(0, -1))) return true;
  if (palavra.length >= 5 && palavra.endsWith("oes") && campo.texto.includes(`${palavra.slice(0, -3)}ao`)) return true;
  // erro de digitacao: "protocolo" x "protocolp", "alvara" x "alvaras" (so em palavras de 5+ letras)
  if (palavra.length >= 5) return campo.palavras.some((p) => p.length >= 5 && diferemEmUmaLetra(p, palavra));
  return false;
}

/** Todas as palavras (ja sem as "vazias" do pedido) aparecem no texto? Mesma tolerancia da busca de arquivos. */
export function textoTemPalavras(texto: string, palavras: string[]): boolean {
  const campo = campoDe(texto);
  return palavras.length > 0 && palavras.every((p) => contem(campo, p));
}

/** Palavras que contam de um nome de pasta (sem acento, sem as vazias). */
export function palavrasDoNome(texto: string): string[] {
  return [...new Set(campoDe(texto).palavras.filter((p) => !PALAVRAS_VAZIAS.has(p)))];
}

export type ResultadoBusca = {
  /** Arquivos que casam com TODAS as palavras do pedido (os que casam no titulo/pasta primeiro). */
  exatos: ArquivoBuscavel[];
  /** Quando um so se destaca (casa tudo no titulo/pasta e os outros nao), ele. */
  melhor: ArquivoBuscavel | null;
  /** Os que casam com so parte das palavras (melhores primeiro). */
  parecidos: ArquivoBuscavel[];
  palavras: string[];
};

export function buscarArquivos(arquivos: ArquivoBuscavel[], pedido: string): ResultadoBusca {
  const palavras = palavrasDoPedido(pedido);
  if (palavras.length === 0) return { exatos: [], melhor: null, parecidos: [], palavras };

  const pontuados = arquivos
    .map((a) => {
      const titulo = campoDe([a.nome, a.tipo, a.pastaNome, a.nomeArquivo].filter(Boolean).join(" "));
      const tudo = campoDe([titulo.texto, a.descricao, a.textoBusca].filter(Boolean).join(" "));
      const area = campoDe(a.area);
      const pontos = palavras.filter((p) => contem(tudo, p) || contem(area, p)).length;
      const noTitulo = palavras.filter((p) => contem(titulo, p) || contem(area, p)).length;
      return { a, pontos, noTitulo };
    })
    .filter((x) => x.pontos > 0)
    .sort((x, y) => y.pontos - x.pontos || y.noTitulo - x.noTitulo);

  const todosOsExatos = pontuados.filter((x) => x.pontos === palavras.length);
  const exatos = todosOsExatos.map((x) => x.a);
  const [primeiro, segundo] = todosOsExatos;
  const melhor =
    primeiro && primeiro.noTitulo === palavras.length && (!segundo || segundo.noTitulo < palavras.length) ? primeiro.a : null;
  const parecidos = pontuados.filter((x) => x.pontos < palavras.length).map((x) => x.a);
  return { exatos, melhor, parecidos, palavras };
}
