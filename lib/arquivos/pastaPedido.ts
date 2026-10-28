import { diferemEmUmaLetra, palavrasDoNome, palavrasDoPedido, textoTemPalavras } from "./busca";
import { chaveDaPasta, PASTA_GERAL, PASTA_SEM_OBRA } from "./pastas";
import { rotuloDaArea, type AreaArquivo } from "./tipos";

/** Qual pasta (e, se houver, qual tipo/subpasta) o pedido quer. */
export type FiltroDePasta = { area: AreaArquivo; obraId: string | null; pasta: string | null; tipo: string | null };

export type ArquivoParaPasta = {
  id: string;
  area: AreaArquivo;
  obra_id: string | null;
  pasta: string | null;
  /** Nome da obra cadastrada, quando houver. */
  obraNome: string | null;
  tipo: string;
  tamanho_bytes: number | null;
};

export type PastaPedida = {
  /** Um arquivo qualquer da pasta: serve de "ponteiro" nos botoes (cabe nos 64 bytes do Telegram). */
  arquivoId: string;
  filtro: FiltroDePasta;
  /** Texto pra mostrar: "Villa Borghese" ou "Villa Borghese › Projetos". */
  nome: string;
  total: number;
  bytes: number;
  /** Palavras que identificam a pasta (nome + area + tipo), sem acento. */
  palavras: string[];
  /** So as do nome e do tipo (sem a area): servem pra medir se o pedido e exatamente o nome da pasta. */
  essenciais: string[];
};

/** Palavras que dizem "a pasta toda" e nao ajudam a achar a pasta. */
const PALAVRAS_DE_PASTA = new Set([
  "pasta", "pastas", "zip", "zipa", "zipar", "zipado", "zipada", "compacta", "compactar", "compactado", "compactada",
  "todos", "todas", "tudo", "toda", "todo", "inteira", "inteiro", "completa", "completo", "conteudo", "dentro",
]);

function nomeDoGrupo(a: ArquivoParaPasta): string {
  const chave = chaveDaPasta(a);
  if (chave === PASTA_SEM_OBRA || chave === PASTA_GERAL) return rotuloDaArea(a.area);
  return a.area === "obra" ? (a.obraNome ?? chave) : chave;
}

/** Todas as pastas (obra/licitacao/...) e subpastas (por tipo) que existem nos arquivos. */
export function pastasDosArquivos(arquivos: ArquivoParaPasta[]): PastaPedida[] {
  const grupos = new Map<string, PastaPedida>();
  const somar = (chave: string, a: ArquivoParaPasta, nome: string, tipo: string | null, essenciais: string) => {
    const atual = grupos.get(chave);
    if (atual) {
      atual.total += 1;
      atual.bytes += a.tamanho_bytes ?? 0;
      return;
    }
    grupos.set(chave, {
      arquivoId: a.id,
      filtro: { area: a.area, obraId: a.obra_id, pasta: a.pasta?.trim() || null, tipo },
      nome,
      total: 1,
      bytes: a.tamanho_bytes ?? 0,
      palavras: palavrasDoNome(`${essenciais} ${rotuloDaArea(a.area)}`),
      essenciais: palavrasDoNome(essenciais),
    });
  };
  for (const a of arquivos) {
    const chave = `${a.area}|${chaveDaPasta(a)}`;
    const nome = nomeDoGrupo(a);
    somar(chave, a, nome, null, nome);
    somar(`${chave}|${a.tipo}`, a, `${nome} › ${a.tipo}`, a.tipo, `${nome} ${a.tipo}`);
  }
  return [...grupos.values()];
}

/** O arquivo pertence a pasta descrita pelo filtro? */
export function arquivoEstaNaPasta(a: Pick<ArquivoParaPasta, "area" | "obra_id" | "pasta" | "tipo">, f: FiltroDePasta): boolean {
  if (a.area !== f.area) return false;
  if (f.tipo !== null && a.tipo !== f.tipo) return false;
  return chaveDaPasta(a) === chaveDaPasta({ area: f.area, obra_id: f.obraId, pasta: f.pasta });
}

function cobre(palavraDaPasta: string, palavraDoPedido: string): boolean {
  if (palavraDaPasta === palavraDoPedido) return true;
  if (/^\d+$/.test(palavraDaPasta) || /^\d+$/.test(palavraDoPedido)) return false;
  if (palavraDaPasta.length >= 4 && palavraDoPedido.length >= 4) {
    if (palavraDaPasta.startsWith(palavraDoPedido) || palavraDoPedido.startsWith(palavraDaPasta)) return true;
  }
  return palavraDaPasta.length >= 5 && palavraDoPedido.length >= 5 && diferemEmUmaLetra(palavraDaPasta, palavraDoPedido);
}

export type PastaCasada = PastaPedida & {
  /** Palavras da pasta que o pedido nao citou (0 = o pedido e exatamente o nome da pasta). */
  sobras: number;
};

/**
 * Pastas que o pedido descreve: todas as palavras do pedido (menos "pasta", "tudo", "zip"...) tem que
 * aparecer no nome da pasta. As mais "justas" (que sobram menos palavras) vem primeiro.
 */
export function acharPastas(pastas: PastaPedida[], pedido: string): PastaCasada[] {
  const palavras = palavrasDoPedido(pedido).filter((p) => !PALAVRAS_DE_PASTA.has(p));
  if (palavras.length === 0) return [];
  return pastas
    .filter((p) => textoTemPalavras(p.palavras.join(" "), palavras))
    .map((p) => ({ ...p, sobras: p.essenciais.filter((w) => !palavras.some((q) => cobre(w, q))).length }))
    .sort((x, y) => x.sobras - y.sobras || y.total - x.total || x.nome.localeCompare(y.nome, "pt-BR"));
}

/** As pastas mais justas ao pedido (todas empatadas na menor sobra). */
export function pastasMaisJustas(casadas: PastaCasada[]): PastaCasada[] {
  if (casadas.length === 0) return [];
  const menor = casadas[0].sobras;
  return casadas.filter((c) => c.sobras === menor);
}

export type ParteDoZip = { arquivos: string[]; bytes: number };

/**
 * Reparte os arquivos em ZIPs de ate `limite` bytes (o WhatsApp aceita ate 100 MB por documento).
 * Arquivo que sozinho passa do limite nao entra em ZIP nenhum: vai em `grandes` (o bot manda por link).
 * A ordem e fixa (tipo, nome, id) pra que a "parte 2" seja a mesma sempre que o link for aberto.
 */
export function repartirEmZips<T extends { id: string; nome: string; tipo: string; tamanho_bytes: number | null }>(
  arquivos: T[],
  limite: number
): { partes: T[][]; grandes: T[] } {
  const ordenados = [...arquivos].sort(
    (x, y) => x.tipo.localeCompare(y.tipo, "pt-BR") || x.nome.localeCompare(y.nome, "pt-BR") || x.id.localeCompare(y.id)
  );
  const partes: T[][] = [];
  const grandes: T[] = [];
  let atual: T[] = [];
  let bytes = 0;
  for (const a of ordenados) {
    const tamanho = a.tamanho_bytes ?? 0;
    if (tamanho > limite) {
      grandes.push(a);
      continue;
    }
    if (atual.length > 0 && bytes + tamanho > limite) {
      partes.push(atual);
      atual = [];
      bytes = 0;
    }
    atual.push(a);
    bytes += tamanho;
  }
  if (atual.length > 0) partes.push(atual);
  return { partes, grandes };
}

/** Nome de cada arquivo dentro do ZIP, sem repetir ("a.pdf", "a (2).pdf"). */
export function nomesUnicos(nomes: string[]): string[] {
  const usados = new Set<string>();
  return nomes.map((nome) => {
    let candidato = nome;
    let n = 2;
    while (usados.has(candidato.toLowerCase())) {
      const ponto = nome.lastIndexOf(".");
      candidato = ponto > 0 ? `${nome.slice(0, ponto)} (${n})${nome.slice(ponto)}` : `${nome} (${n})`;
      n += 1;
    }
    usados.add(candidato.toLowerCase());
    return candidato;
  });
}
