# Portal de obras — entrega de 19/10/2026

### Catálogos privados do BIM em builds de produção

O checkout não contém orçamentos detalhados nem medições extraídas dos modelos.
Quando esse recurso for necessário, forneça os JSONs privados autorizados por um
canal de implantação interno **antes do build**, em
`lib/portal/iluminar-budget.json` e `lib/portal/iluminar-pipes.json`.
São arquivos ignorados pelo Git e lidos somente no servidor, em rotas autenticadas.
Sem eles o aplicativo compila, mas a obra não tem orçamento importado e as
medições BIM ficam indisponíveis; nenhum valor simulado é apresentado ou salvo.
Não publique esses arquivos, links de acesso ou tokens no GitHub.

## Fluxo disponível
1. Em Clientes e projetos, selecionar ou cadastrar uma obra.
2. Cadastrar cliente e e-mail; vincular o cliente à obra.
3. No cadastro do cliente, criar acesso com senha inicial. A senha não é enviada automaticamente. A conta não recebe função de operadora. O cliente entra em /login e é encaminhado a /portal. Pode alterar sua senha em Minha conta.
4. Adicionar os arquivos na biblioteca da obra. Os arquivos de obra exigem Drive conectado. Envio direto ao Drive, limite configurado de 1 GB. Arrastar mostra percentual; não existe retomada automática após fechar a página.
5. Registrar documento e revisões. O original fica preservado, e a revisão é inicialmente interna.
6. Para formato sem leitura direta, enviar a cópia convertida e vinculá-la à revisão original.
7. Abrir o visualizador, adicionar disciplinas, ajustar alinhamento e vincular pranchas ao elemento selecionado. Alinhamento e vínculos ficam no banco por obra.
8. Publicar cada revisão que o cliente pode ver. Retirar publicação, remover vínculo ou suspender cliente revoga imediatamente as próximas consultas. Downloads já feitos não podem ser revogados.
9. Publicar resumo, evolução percentual e valores conferidos. Campos vazios são ocultos. Os valores são uma fotografia manual publicada, sem sincronização automática com o financeiro.

## Visualização
IFC, ORYON v2, GLB, GLTF com recursos incorporados, OBJ sem materiais externos, STL e PLY têm leitores. PDFs e imagens usam o visualizador do navegador. NWD, NWC, DWG, RVT e RTE não têm leitor nativo integrado; precisam de conversão. Não há promessa de compatibilidade com todos os formatos do Autodesk Viewer.

O modelo de validação foi convertido anteriormente pelo Navisworks instalado no computador do proprietário. Essa conversão não roda na Vercel e depende de software/licença disponível na máquina. O sistema não contrata serviços Autodesk.

Medidas e marcas são da sessão e não são publicadas como comentários. Vistas salvas do antigo protótipo permanecem somente naquele navegador; não foram migradas para o portal online. Abertura de modelos muito grandes depende da memória/GPU do dispositivo. O limite de upload não é uma garantia de renderizar 1 GB no navegador.

## Proteção de acesso
RLS restritiva nas tabelas internas e Storage exige portal_eh_operador. Somente a conta operadora existente manteve acesso; a migração não cadastrou novos operadores. Proxy, layout e ações internas conferem função. Rotas de documentos verificam usuário, cliente ativo, vínculo à obra, publicação e origem do arquivo antes de usar credenciais do servidor.
As tabelas de contas, publicações, alinhamentos e vínculos têm RLS sem concessões a anon/authenticated; acesso apenas pelo servidor com verificação explícita. Avisos INFO do advisor sobre essas tabelas sem políticas permissivas são esperados. O advisor também apontou a proteção contra senhas vazadas desativada na configuração Auth existente; não houve alteração de plano ou contratação.

## Verificações realizadas
- 337 testes do aplicativo passaram.
- Compilação Next e compilação do visualizador passaram localmente e na Vercel.
- PostgreSQL local: bloqueio de autoelevação, revisões sequenciais, isolamento, proteção de originais e conversões, rejeição de vínculo com outra obra.
- Produção: conta temporária validou login, RLS do financeiro, bloqueio de rotas internas, publicação seletiva, ausência da observação interna, revogação e suspensão. Conta e dados temporários removidos, nenhum e-mail enviado.
- Visualizador integrado: modelo real com 4.305 elementos, estrutura e instalações, busca P4 (20x40), GUID e material Concreto armado.

## Manutenção
A fonte está em bim-viewer. npm run build recompila o visualizador antes do Next; não depende da pasta de protótipo. Os modelos não são incluídos nos arquivos públicos da aplicação.
Os scripts da migração nova foram aplicados individualmente ao banco existente. Não executar cegamente todas as migrações antigas: o histórico legado não foi reconciliado por este trabalho.

## Cadastros reais
Nenhum cliente real foi criado: não foram fornecidos nomes/e-mails. A obra Validação BIM · Iluminar é separada das obras reais para testar o modelo fornecido; não possui cliente vinculado nem lançamento financeiro.

## Prova do fluxo real pelo Drive
O NWD de 3.346.951 bytes e a conversão ORYON de 24.982.001 bytes foram enviados pela interface do OryonCash ao Drive privado e registrados na obra de validação. A revisão R01 preserva o NWD e aponta para a cópia visualizável. O site carregou os 4.305 elementos pela rota autenticada de arquivo. O alinhamento original do estrutural foi salvo via interface e conferido no banco. A revisão permanece interna, sem publicação para clientes.

Abrir: https://oryoncash.vercel.app/portal/modelo?obra=e7c70b33-eb9f-456b-9bd1-52427600e98b&revisao=0c7f3d12-f29e-468f-9694-2de1dfb748f5

Deploy final: dpl_7x55hMqfm89gNG4ZcCBuwdwtTbt6 (READY).

Referências do advisor: [RLS sem política permissiva](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) e [proteção contra senhas vazadas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## Navegação dentro da obra (20/10/2026)
- A lista de Obras abre `/dashboard/obras/[id]` pelo nome ou pelo botão Projetos e documentos.
- A obra contém abas Projetos e documentos, Cliente e acesso e Atualizações, além do acesso ao financeiro filtrado.
- Envio por seleção ou arrastar arquivos usa o fluxo existente do Drive com destino fixo na obra aberta. Registrar revisões continua uma ação explícita após o envio.
- O antigo endereço `/dashboard/central-obras?obra=...` redireciona para a obra. Sem obra, volta à lista. Obras inexistentes não selecionam outra obra automaticamente.
- O menu separado Clientes e projetos foi removido. Nenhuma obra ou dado financeiro foi criado ou alterado nesta reorganização.
- Validação local: compilação de produção aprovada; 337 testes existentes passaram.

## Menu do visualizador (20/10/2026)
- Clique direito sem arraste seleciona o elemento e abre ações: propriedades, isolar, ocultar, mostrar todos, foco, giro, limpar seleção e cortes.
- Arrastes acima da tolerância de clique não abrem menu. Corte oferece caixa nos limites do elemento e plano horizontal no centro, com ajustes no painel Seção e remoção do corte.
- Testes: `node --test bim-viewer/context-menu.test.mjs` (3 aprovados); validação visual no federado real de 4.305 elementos, incluindo foco, isolar, ocultar, restaurar, limpar seleção, propriedades e cortes.
- Publicação: dpl_BUYLyxKeYpyp173uNuLJUJ1U5Lhc.

### Correção de restauração e Esc
Mostrar todos agora restaura visibilidade dos modelos e elementos, remove cortes, reagrupa explosão, limpa seleção e enquadra o conjunto. Esc encerra ferramenta/menu, cancela pontos pendentes, remove cortes ativos e retorna à órbita; medidas já concluídas são preservadas ao sair da medição. Verificado visualmente no federado real: caixa de corte → Mostrar todos; caixa de corte → Esc; Medir → Esc; isolar → Mostrar todos pelo menu.

## Ferramentas da obra (20/10/2026)
- Painel no visualizador: filtros por disciplina/pavimento, vistas e medições salvas, comentários e evolução por elemento, comparação de revisões, triagem de interferências e quantitativos disponíveis nas propriedades.
- Área/perímetro de polígonos planos, desnível, corte por alças arrastáveis, desfazer/refazer vistas, progresso do download e documento PDF/imagem ao lado do modelo. Restaurar/desfazer vistas preserva as anotações concluídas.
- Registros em portal_viewer_registros; migração 20261020190821 aplicada. RLS e ausência de privilégios para anon/authenticated; rotas autenticadas verificam obra, perfil, publicação e revisão autorizada. Clientes só leem registros publicados com modelos/anexos ainda disponíveis.
- Comparação usa GUID único e geometria/nome/categoria; não compara todas as propriedades. Interferências usam caixas envolventes, com tolerância e limite de 1000: são candidatos para conferência visual, não diagnóstico geométrico definitivo. Quantitativos dependem das propriedades e unidades do arquivo. Polígonos devem ser planos e não cruzados.
- Validação: suíte de 342 testes passou, seguido de teste adicional de escala escalar (6 testes do validador aprovados); 6 testes de geometria/interação passaram; compilação aprovada. Teste integrado com conta e obras descartáveis confirmou isolamento, ausência de escrita de cliente, revisão revogada, arquivamento e proteção financeira; fixtures removidas.
- Modelo real de 4305 elementos: filtros, vista restaurada, corte arrastado de 50% para 30%, Esc e coordenadas verificados na interface. Vista interna Visão geral · estrutura e instalações salva pela interface online na obra de validação.

Publicação das ferramentas: dpl_FBwbhUBQ8r61cCLNpUyr5RTsFWw7 (READY). Verificação adicional: coordenada permaneceu após Frente → Desfazer vista, com 1 anotação preservada.

## Evolução virtual e visita protegida (20/10/2026)
- Evolução vinculada às etapas existentes do cronograma: registros por data, percentual físico, peso, observação e anexo. Seleção por elemento ou por modelo/pavimento (até 1.000 elementos por registro). Novos registros preservam o histórico. A vinculação de uma etapa na data escolhida usa a seleção do respectivo registro; manter a seleção ao atualizar.
- Linha do tempo com reprodução dos registros; zero transparente, execução amarela e conclusão com aparência original. Média ponderada apenas das etapas vinculadas. Planejado é uma distribuição linear entre datas capturadas do cronograma, explicitamente identificada na interface. Valores financeiros não participam do cálculo.
- Compartilhar no painel do visualizador: revisões explicitamente publicadas, senha obrigatória de 12 a 128 caracteres, validade 1–30 dias, evolução opcional e botão de download opcional. Token aleatório de 256 bits no fragmento do link; apenas seu hash fica no banco. Senha com scrypt e sal aleatório. Link exibido uma vez; não fica recuperável na lista.
- Visita usa sessão HttpOnly/SameSite Strict por até 1 hora, Secure em HTTPS. Cada solicitação consulta expiração, revogação e revisões atualmente publicadas. Cinco tentativas de entrada por minuto por link, contadas atomicamente no banco. Sessões não concedem acesso às rotas internas, financeiro ou comentários. Registros de entrada não identificam pessoas: destinatários podem repassar link e senha; login é necessário para identidade individual.
- Revogação impede novas solicitações imediatamente. A página aberta verifica acesso a cada 15 segundos e remove a visualização quando não autorizado ou quando sua lista de revisões muda. Conteúdo já recebido não pode ser recuperado do dispositivo do visitante; não há promessa de DRM ou bloqueio de capturas. O original/endereços do Drive não são compartilhados; só a representação autorizada é servida.
- Migração remota 20261020193615_compartilhamento_protegido. Tabelas com RLS e sem acesso anon/authenticated; função de limitação invoker restrita ao service_role. Advisor informa ausência de políticas de leitura nessas tabelas, intencional para acesso exclusivo do servidor: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy . Alerta preexistente no Auth: proteção contra senhas vazadas desativada, https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection . Não foi alterada nesta entrega.
- Validação: 345 testes da aplicação e 9 testes de geometria/histórico aprovados. Teste integrado com conta, obras e links descartáveis: senha incorreta, cookie protegido, ausência de escrita por visitante, limitação de tentativas, revisão retirada, link expirado/revogado, bloqueio de download e isolamento financeiro passaram. Dados de teste removidos, sem envio de e-mail.

Teste visual adicional: seleção de data histórica, registro em 01/10/2026 e reprodução automática até 20/10/2026 (0% → 50%) confirmados no modelo local. Nenhum percentual de teste foi cadastrado nas obras reais.

Publicação final confirmada: dpl_ADmyLZBiGvQj7m4Xrs126G53sK8C (READY), alias https://oryoncash.vercel.app. Rotas de visita excluídas da telemetria de diagnóstico. Interface online conferida: nova aba Compartilhar disponível, criação bloqueada enquanto a revisão é interna. Nenhum link de acesso real foi criado automaticamente.

## Compartilhamento sem senha — 20/10/2026
Por solicitação do proprietário, os links de visita passam a abrir diretamente, inclusive links existentes. O segredo aleatório do link é a credencial de acesso; quem o receber pode encaminhá-lo. Mantidos: revisões publicadas explicitamente autorizadas, validade, revogação, sessão HttpOnly, restrição de downloads e isolamento do financeiro/comentários internos. A coluna legada senha_hash permanece por compatibilidade e novos registros recebem string vazia; não é consultada na autenticação. Não há alteração de permissões/RLS. Ao recarregar a página, uma sessão válida é reaproveitada. O limite existente de cinco entradas por minuto por link permanece.

## Caixa de corte visível — 20/10/2026
Caixa 3D com arestas, faces translúcidas e destaque da face sob o controle. Seis setas ajustam limites individuais; três setas coloridas deslocam a caixa inteira nos eixos do projeto, preservando seu tamanho e respeitando a extensão do modelo. Mantidos desfazer, restauração e Esc. Validado no modelo federado de 4.305 elementos: face Z 100% → 54%; deslocamento conjunto Z [0%,54%] → [20%,74%]; Esc remove corte e controles. Teste matemático confere correspondência da caixa aos seis planos (incluindo eixo Y invertido) e deslocamento com limites.
