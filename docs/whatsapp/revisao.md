# Revisão de notas pelo WhatsApp

Após escolher a obra de uma nota com vários produtos, confira as sugestões agrupadas. No lote com duas notas e um comprovante, confira fornecedores, obra e conta antes dos grupos. Os números dos itens seguem a ordem das notas e os dos grupos podem mudar a cada revisão.

- Envie áudio ou texto, por exemplo “Deixe os três últimos itens na hidráulica e os demais na elétrica”. Confira sempre a resposta. A interpretação pode errar.
- Use **Ver itens**, **itens 2**, **pendentes**, **resumo** ou **corrigir**. Para corrigir sem IA use **opções** e os códigos exibidos. Por exemplo, **G1 C2 E3**, **I1,3 C2 E3**, **pendentes C2 E3** ou **todos C2 E3**.
- Para trocar de obra, solicite somente a troca e revise as etapas novamente. A origem é opcional na nota individual. A escolha de conta não comprova um pagamento.
- **manual** reinicia a classificação individual. **cancelar** descarta o rascunho.
- Só confirme no botão mais recente. O lote ainda exige a conferência do pagamento e justificativa de diferenças quando aplicável.
- **site** gera um link pessoal de 15 minutos. Quem o possuir pode consultar os itens e sugerir alterações. Não compartilhe. Alterar o rascunho invalida o link. A revisão web não cria despesas.

## Ativação e homologação

Use uma conta de teste separada com o webhook assinado, a fila, as credenciais do WhatsApp e o Gemini já configurados. Não direcione o número de produção a um ambiente de teste. A revisão usa a sessão existente. Não é necessária migração.

Para o formulário nativo, crie um Flow no WhatsApp Manager da conta correspondente e importe revisao.json. Valide e teste o formulário no editor da Meta, incluindo os catálogos mais longos. Ele usa uma tela terminal com dados enviados na abertura, sem servidor de troca de dados. Após publicação autorizada, configure WHATSAPP_REVISAO_FLOW_ID no ambiente correspondente e gere uma nova versão. Sem esse ID ou se o envio falhar, o chat oferece códigos e áudio.

Teste com documento fictício, grupos, áudio, resposta de formulário, repetição de botão antigo, cancelamento, expiração de link e divergência de pagamento. Confira valores, conta, anexos e atividades. Os itens de nota simples são inseridos em bloco. Os anexos e o histórico são gravados depois. Se houver aviso de falha, confira os registros antes de reenviar.

Para desativar a revisão em novas notas, defina WHATSAPP_REVISAO=0. Rascunhos em andamento continuam acessíveis.
