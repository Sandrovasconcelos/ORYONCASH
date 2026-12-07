# OryonCash — Funcionalidades Pendentes

Lista do que falta para o app ficar redondo, organizada por prioridade.
Atualizada em 2026-07-30 — desde a última revisão (2026-07-27), foram
implementados: dedup de fornecedor por CNPJ/CPF/nome normalizado (com
backfill), captura de chave Pix/CPF/conta do fornecedor a partir do
comprovante, número do documento/nota rastreável e buscável na lista de
despesas, e o bug do campo Material ficar em branco em despesas lançadas
por foto/áudio.

## Alta prioridade

- **Conciliação semanal de extrato bancário x lançamentos** — o usuário
  quer subir o extrato do banco uma vez por semana e o app comparar
  automaticamente o que foi lançado com o que não foi (transações no
  extrato sem despesa correspondente). É um recurso novo e grande:
  precisa de tabelas próprias (extrato + transações), extração de várias
  transações por IA a partir do extrato (PDF/imagem), lógica de casamento
  por valor+data+descrição, e uma tela de revisão mostrando o que bateu e
  o que não bateu. Combinado com o usuário para planejar numa rodada
  separada, ainda não iniciado.
- **Concluir a Verificação da Empresa no Meta** (Etapa 3 do onboarding do
  WhatsApp) — sem isso o envio de mensagens pode continuar
  instável/bloqueado esporadicamente.
- **`entidade_id` na tabela `atividades`** — o log de auditoria guarda só
  um texto-resumo, sem o id do registro alterado. Sem isso não dá para
  linkar cada atividade direto pro lançamento/obra/etc. específico (só dá
  pra filtrar por tipo/entidade, não abrir o item exato).
- **Deduplicar materiais cadastrados pelo WhatsApp com nomes quase iguais**
  — `findOrCreateMaterial` já dedupe por nome idêntico (case-insensitive),
  mas dois nomes parecidos-mas-diferentes (ex.: "Cimento CPII" vs "Cimento
  CP-II 50kg") ainda viram cadastros separados. Fornecedor já foi
  resolvido (dedup por CNPJ/CPF/nome normalizado + backfill).

## Média prioridade

- **Comando de resumo mais rico pelo WhatsApp** — hoje "Ver Resumo" manda
  só um texto fixo. Seria útil responder perguntas tipo "quanto gastei em
  material esse mês" ou "lista de compras da obra X".
- **Alerta ativo de orçamento estourado** — hoje só existe indicação
  visual (badge) quando você está olhando o dashboard; não existe aviso
  proativo (WhatsApp ou e-mail) no momento em que o orçamento estoura.
- **Cronograma real por obra** — "Etapas" tem `valor_orcado` mas não datas
  de início/fim previstas nem indicador de atraso (a obra em si tem
  `data_inicio`, mas nada por etapa).
- **Exportar relatório em Excel (.xlsx) de verdade** — hoje o relatório
  visual tem impressão/PDF e um CSV simples; não existe uma planilha
  formatada (várias abas, fórmulas, etc.) pra levar ao contador.
- **Recuperação de senha pelo próprio app** — hoje só dá para trocar senha
  direto no painel do Supabase.

## Baixa prioridade / polimento

- **Cancelar/editar uma despesa direto pelo WhatsApp** ("apagar o último
  lançamento", "mudar o valor da última despesa") — hoje precisa passar
  pelo fluxo guiado "Corrigir Lançamento".
- **Múltiplos usuários por obra** com papéis diferentes (ex.: um mestre de
  obras só registra despesa, não vê financeiro completo) — hoje todo
  número autorizado tem acesso igual.
- **Notificações push/e-mail** de resumo semanal automático.
- **Testes automatizados** (unitários para o motor de conversas do bot,
  E2E para o dashboard) — hoje a validação é só manual.
- **Onboarding do bot** — mensagem de boas-vindas explicando os comandos
  na primeira conversa de um número novo.
- **Acessibilidade e responsividade mobile** do dashboard — já funciona e
  foi ajustado várias vezes (cabeçalho, tabelas), mas não passou por uma
  auditoria formal de acessibilidade.

## Pendência da conciliação — filtro de data em Lançamentos

- Permitir digitar a data do lançamento em DD/MM/AAAA diretamente na listagem.
  Com apenas a data inicial, filtrar aquele dia. Com data inicial e final,
  incluir ambos os dias. Gerar o relatório com o mesmo período e os demais
  filtros da lista, sem precisar navegar pelo calendário ou usar “Ver dia”.

## Fora de escopo por enquanto (decisão já tomada)

- Multi-tenant / cobrança por plano (uso é pessoal, não produto vendido).
- Interpretação por IA de texto livre no bot (fluxo é guiado por
  listas/botões, por escolha do usuário).
- Integração com o "Oryon ERP" (Firebase) maior — adiada explicitamente.
