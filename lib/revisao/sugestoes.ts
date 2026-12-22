import {
  aplicar,
  indice,
  pendente,
  type Revisao,
  type Opcao,
  type Plano,
} from "./modelo";

export const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
export function unico(a: Opcao[], re: RegExp) {
  const candidatos = a.flatMap((x, i) =>
    re.test(normal(x.nome)) ? [i + 1] : [],
  );
  return candidatos.length === 1 ? candidatos[0] : 0;
}
const material = /^MATERIA(IS|L)$/;
const canteiro = /^CANTEIRO( DE OBRA[S]?)?$/;
const hidraulica = /^(INSTALACOES )?HIDRAULICAS?$|^AGUA FRIA$/;
// Só sugere etapas existentes e inequívocas. Nunca deduz a etapa de insumos multiuso.
const regras: [RegExp, RegExp, RegExp?][] = [
  [/\bESGOTO\b/, /^(INSTALACOES (DE )?)?(ESGOTO|SANITARIAS?)$/],
  [/\b(ACABAMENTO P REGISTRO|TORNEIRA|BACIA SANITARIA)\b/, /^LOUCAS E METAIS$/],
  [
    /\b(VEDA ROSCA|SOLD (TUBO|LUVA|JOELHO|TE|CAP)|REGISTRO ESF|ROSC CAP|TUBO SOLDAVEL)\b/,
    hidraulica,
  ],
  [
    /\b(TOMADA|PLUG FEMEA|FITA ISOLANTE|CABO FLEX|FIO CABO FLEXIVEL|DISJUNTOR|ELETRODUTO)\b/,
    /^(INSTALACOES )?ELETRICAS?$/,
  ],
  [
    /\b(BOTINA|BOTA BIDENSIDADE|PROTETOR AUDITIVO|MASCARA PFF2|MASCARA DESCART|OCULOS PROT|LUVA (ALGODAO|MALHA|HELANCA))\b/,
    /^EPI( S|S)?$/,
  ],
  [
    /\b(SERRA MARMORE|FURADEIRA|PARAFUSADEIRA)\b/,
    canteiro,
    /^COMPRA DE EQUIPAMENTOS$/,
  ],
  [
    /\b(LAPIS CARPINTEIRO|LINHA PEDREIRO|ESTILETE|COLHER PEDREIRO|BALDE CONCRETO|TRENA|TALHADEIRA|CHAVE COMBINADA|TORQUES ARMADOR|SERRA MANUAL|BROCA|DISCO (SERRA|MADEIRA|DIAM)|BROXA)\b/,
    canteiro,
    /^FERRAMENTAS?$/,
  ],
  [
    /\b(VASSOURA|CABO DE VASSOURAO|DETERGENTE|SACO ALVEJADO)\b/,
    /^LIMPEZA( DE OBRA)?$/,
  ],
  [/\b(CADEADO|PILHA ALCALINA|OLEO MULTIUSO)\b/, canteiro],
  [/\bARGAMASSA PORC/, /^PISOS E REVESTIMENTOS$/],
  [/\bPARAFUSO TELHEIRO\b/, /^COBERTURA$/],
  [/\bCHAPIX BLANCO\b/, /^REVESTIMENTO DE PAREDE$/],
];
export function sugerirLocal(r: Revisao): Revisao {
  const mat = unico(r.categorias, material);
  return {
    ...r,
    itens: r.itens.map((i) => {
      if (i.categoria || i.etapa) return i;
      const nome = normal(i.descricao);
      const regra = regras.find(([re]) => re.test(nome));
      if (!regra) {
        if (
          mat &&
          /^(ADITIVO PLASTIFICANTE|VEDA ROSCA|ARAME RECOZIDO|PREGO |BRITA |CIMENTO |ADESIVO |PORCA |BARRA ROSCADA|ARRUELA |PROTETOR VERGALHAO)/.test(
            nome,
          ) &&
          r.categorias[mat - 1].usa_etapa !== false
        )
          return { ...i, categoria: mat };
        return i;
      }
      const categoria = unico(r.categorias, regra[2] ?? material);
      return categoria
        ? {
            ...i,
            categoria,
            etapa:
              r.categorias[categoria - 1].usa_etapa === false
                ? 0
                : unico(r.etapas, regra[1]),
          }
        : i;
    }),
  };
}
// Na leitura inicial um índice ruim não deve descartar as outras sugestões.
// Correções do usuário continuam sendo validadas como um todo por aplicar().
export function combinar(r: Revisao, plano: Plano) {
  if (!Array.isArray(plano?.mudancas)) return r;
  const repetidos = new Set<number>(),
    vistos = new Set<number>();
  for (const m of plano.mudancas)
    if (Array.isArray(m?.itens))
      for (const p of m.itens) {
        if (vistos.has(p)) repetidos.add(p);
        vistos.add(p);
      }
  const mudancas = plano.mudancas.flatMap((m) => {
    if (!Array.isArray(m?.itens) || !indice(m.categoria, r.categorias))
      return [];
    const itens = m.itens.filter(
      (p) =>
        indice(p, r.itens) &&
        !repetidos.has(p) &&
        pendente(r, r.itens[p - 1]) &&
        !r.itens[p - 1].etapa &&
        (!r.itens[p - 1].categoria || r.itens[p - 1].categoria === m.categoria),
    );
    return itens.length
      ? [
          {
            itens,
            categoria: m.categoria,
            etapa: indice(m.etapa, r.etapas) ? m.etapa : undefined,
          },
        ]
      : [];
  });
  return aplicar(r, { mudancas });
}
