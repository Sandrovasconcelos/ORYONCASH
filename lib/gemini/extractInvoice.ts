import { chamarGemini } from "@/lib/gemini/chamarGemini";

// Orcamento total de tempo pra leitura (a cadeia de modelos fica em
// chamarGemini) - precisa somar menos que o teto de 60s do webhook. 30s cobre
// com folga o caso normal (medido: leituras de 3 a 18s); se nao bastar, a
// leitura vai pra fila de tentativas em segundo plano (leiturasPendentes.ts)
// em vez de o usuario cair no preenchimento manual.
const GEMINI_ORCAMENTO_MS = 30_000;

export type InvoiceItem = {
  descricao: string;
  quantidade: number;
  valorUnitario: number | null;
  valorTotal: number;
};

export type TipoDocumentoExtraido =
  | "documento_cobranca"
  | "comprovante_pagamento"
  | "outro";

export type InvoiceData = {
  tipoDocumento: TipoDocumentoExtraido;
  fornecedorNome: string;
  fornecedorCnpj: string | null;
  fornecedorCpf: string | null;
  fornecedorChavePix: string | null;
  fornecedorContaBanco: string | null;
  fornecedorContaAgencia: string | null;
  fornecedorContaNumero: string | null;
  contaOrigemBanco: string | null;
  contaOrigemTitular: string | null;
  contaOrigemDocumento: string | null;
  contaOrigemAgencia: string | null;
  contaOrigemNumero: string | null;
  metodoPagamento: string | null;
  numeroDocumento: string | null;
  dataVencimento: string | null;
  /** Comprovante de pagamento: dia em que o pagamento foi efetuado. Nota/boleto: emissao. AAAA-MM-DD. */
  dataDocumento?: string | null;
  itens: InvoiceItem[];
  /** Valor final do documento, ja com desconto/frete aplicados (o que de fato foi/sera pago). */
  valorTotalNota: number | null;
  /** Soma dos itens antes de desconto/frete, quando o documento discrimina isso separado. Null se nao houver essa quebra. */
  valorProdutos: number | null;
  /** Desconto dado pelo fornecedor sobre o total, se o documento mostrar essa linha. Null se nao houver. */
  valorDesconto: number | null;
  /** Frete cobrado a mais, se o documento mostrar essa linha. Null se nao houver. */
  valorFrete: number | null;
};

const PROMPT = `Você recebeu a imagem/PDF de um documento financeiro de uma obra.
Para notas com produtos, leia TODAS as páginas. Retorne uma linha por produto impresso, inclusive repetidos. Nunca resuma em "materiais diversos" nem use subtotais como produtos.

Classifique primeiro o documento:
- "documento_cobranca": nota fiscal, DANFE, fatura, boleto, conta de luz/água,
  recibo/conta que representa algo a pagar ou uma despesa a registrar.
- "comprovante_pagamento": comprovante Pix, TED, transferência, pagamento de
  boleto/conta, recibo bancário, tela com autenticação/transação concluída,
  documento que prova que o pagamento já foi realizado.
- "outro": quando não for possível identificar com segurança.

Depois extraia os dados em JSON.

Regras:
- "fornecedorNome": nome de quem recebeu o pagamento ou emitiu a cobrança
  (vendedor, prestador, empresa ou pessoa recebedora). Nunca use o nome do
  pagador como fornecedor. Se não encontrar, use "Não identificado".
- "fornecedorCnpj": CNPJ do emissor/recebedor (empresa), apenas dígitos. Use
  null se não encontrar.
- "fornecedorCpf": CPF do recebedor (quando pessoa física, ex: Pix pra
  autônomo/prestador), apenas dígitos. Use null se não encontrar ou se o
  recebedor for empresa (CNPJ). NUNCA confunda com "contaOrigemDocumento"
  abaixo, que é do PAGADOR, não do recebedor.
- "fornecedorChavePix": a chave Pix usada para pagar o recebedor (telefone,
  e-mail, CPF/CNPJ ou chave aleatória), quando o documento mostrar isso.
  Use null se não encontrar.
- "fornecedorContaBanco" / "fornecedorContaAgencia" / "fornecedorContaNumero":
  dados bancários do RECEBEDOR (banco, agência e número da conta de destino),
  quando aparecerem (ex: comprovante de TED/transferência mostrando pra onde
  o dinheiro foi). Use null se não encontrar. NUNCA confunda com os campos
  "contaOrigem*" abaixo, que são da conta de onde o dinheiro SAIU.
- Para comprovantes de pagamento, extraia também a conta de origem do dinheiro
  (a conta de quem PAGOU, não de quem recebeu):
  "contaOrigemBanco" é o banco/instituição de onde saiu o pagamento
  (ex: Caixa, Nubank, Itaú, Bradesco).
  "contaOrigemTitular" é o nome do pagador/titular/debitado/remetente.
  "contaOrigemDocumento" é CPF/CNPJ do pagador/titular, apenas dígitos.
  "contaOrigemAgencia" é a agência de origem, quando aparecer.
  "contaOrigemNumero" é o número da conta de origem, quando aparecer.
  "metodoPagamento" é Pix, TED, boleto, cartão, dinheiro, transferência ou outro.
  Use null nos campos que não aparecerem. Não confunda recebedor com conta de origem.
- "numeroDocumento": número da nota fiscal, fatura, boleto ou identificador/
  autenticação da transação/comprovante, quando aparecer no documento. Use
  null se não encontrar.
- "itens": se for nota/conta com vários produtos/serviços, retorne um item por
  produto/serviço. Se for um comprovante de pagamento único, retorne um único
  item com quantidade 1 e uma descrição clara do pagamento.
  "valorUnitario": o valor unitário do item (coluna "V. UNIT" ou equivalente),
  quando aparecer no documento. Se não aparecer explicitamente mas quantidade
  e valorTotal estiverem claros, calcule valorTotal / quantidade. Use null só
  se não for possível determinar (ex: comprovante de pagamento único sem
  discriminação de item).
- "valorTotalNota": valor FINAL do documento - o que de fato foi/será pago,
  já com desconto e frete aplicados (ex: campo "VALOR TOTAL DA NOTA", "Total
  a pagar", "Valor da fatura"). NUNCA use aqui a soma bruta dos produtos se o
  documento mostrar um total final diferente. Use null se não conseguir
  identificar.
- "valorProdutos": soma dos itens ANTES de desconto/frete, só quando o
  documento mostrar essa linha separada (ex: "VALOR TOTAL DOS PRODUTOS").
  Use null se o documento não discriminar isso (nesse caso valorProdutos e
  valorTotalNota são a mesma coisa).
- "valorDesconto": valor do desconto dado pelo fornecedor sobre o total
  (campo "DESCONTO"), se existir essa linha no documento. Use null se não
  houver desconto ou a linha não aparecer.
- "valorFrete": valor do frete cobrado a mais (campo "FRETE" ou "VALOR DO
  FRETE"), se existir e for maior que zero. Use null se não houver frete ou
  a linha não aparecer/for zero.
- "dataVencimento": data de vencimento no formato AAAA-MM-DD, quando o
  documento for um boleto/conta/fatura ainda não paga (ex: conta de luz,
  boleto de aluguel). Use null se não houver data de vencimento visível ou
  se o documento já for um comprovante de pagamento concluído.
- "dataDocumento": no formato AAAA-MM-DD. Em COMPROVANTE DE PAGAMENTO, o dia em
  que o pagamento foi efetuado (ex: "Pix enviado 18/09/2026, 18:21:50" =
  2026-09-18). Em nota fiscal/boleto/conta, a data de emissão. Use null se
  não estiver visível.
- Responda APENAS com o JSON, sem texto adicional.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    tipoDocumento: {
      type: "string",
      enum: ["documento_cobranca", "comprovante_pagamento", "outro"],
    },
    fornecedorNome: { type: "string" },
    fornecedorCnpj: { type: "string", nullable: true },
    fornecedorCpf: { type: "string", nullable: true },
    fornecedorChavePix: { type: "string", nullable: true },
    fornecedorContaBanco: { type: "string", nullable: true },
    fornecedorContaAgencia: { type: "string", nullable: true },
    fornecedorContaNumero: { type: "string", nullable: true },
    contaOrigemBanco: { type: "string", nullable: true },
    contaOrigemTitular: { type: "string", nullable: true },
    contaOrigemDocumento: { type: "string", nullable: true },
    contaOrigemAgencia: { type: "string", nullable: true },
    contaOrigemNumero: { type: "string", nullable: true },
    metodoPagamento: { type: "string", nullable: true },
    numeroDocumento: { type: "string", nullable: true },
    itens: {
      type: "array",
      items: {
        type: "object",
        properties: {
          descricao: { type: "string" },
          quantidade: { type: "number" },
          valorUnitario: { type: "number", nullable: true },
          valorTotal: { type: "number" },
        },
        required: ["descricao", "quantidade", "valorUnitario", "valorTotal"],
      },
    },
    valorTotalNota: { type: "number", nullable: true },
    valorProdutos: { type: "number", nullable: true },
    valorDesconto: { type: "number", nullable: true },
    valorFrete: { type: "number", nullable: true },
    dataVencimento: { type: "string", nullable: true },
    dataDocumento: { type: "string", nullable: true },
  },
  required: [
    "tipoDocumento",
    "fornecedorNome",
    "fornecedorCpf",
    "fornecedorChavePix",
    "fornecedorContaBanco",
    "fornecedorContaAgencia",
    "fornecedorContaNumero",
    "contaOrigemBanco",
    "contaOrigemTitular",
    "contaOrigemDocumento",
    "contaOrigemAgencia",
    "contaOrigemNumero",
    "metodoPagamento",
    "numeroDocumento",
    "itens",
    "dataVencimento",
  ],
};

export async function extractInvoiceData(
  fileBuffer: Buffer,
  mimeType: string,
  opcoes: { orcamentoMs?: number; reler?: boolean } = {}
): Promise<InvoiceData | null> {
  const res = await chamarGemini(
    {
      contents: [
        {
          parts: [
            { text: opcoes.reler ? PROMPT + "\nReleitura detalhada obrigatória. Percorra as tabelas página por página na ordem original. Confira a soma bruta, descontos, frete e total líquido. Nunca invente itens para fechar o total." : PROMPT },
            { inline_data: { mime_type: mimeType, data: fileBuffer.toString("base64") } },
          ],
        },
      ],
      generationConfig: { responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA },
    },
    { orcamentoMs: opcoes.orcamentoMs ?? GEMINI_ORCAMENTO_MS, contexto: `ler documento (mimeType=${mimeType})` }
  );

  const data = await res.json();
  const candidato = data?.candidates?.[0];
  const text: string | undefined = candidato?.content?.parts?.[0]?.text;

  if (!text) {
    // Sem texto pode ser bloqueio de safety, corte por MAX_TOKENS, ou
    // resposta vazia mesmo - loga o motivo pra dar pra diagnosticar quando
    // acontecer de novo (extractInvoiceData falha silenciosamente sem isso).
    console.error(
      `Gemini nao retornou texto pro documento (mimeType=${mimeType}). finishReason=${candidato?.finishReason} promptFeedback=${JSON.stringify(data?.promptFeedback)}`
    );
    return null;
  }

  try {
    return JSON.parse(text) as InvoiceData;
  } catch (error) {
    console.error(`Falha ao parsear JSON do Gemini (mimeType=${mimeType}):`, text.slice(0, 800), error);
    return null;
  }
}
