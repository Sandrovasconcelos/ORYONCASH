This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Duas notas no WhatsApp e exclusão em lote

Envie a primeira nota, a segunda nota e o comprovante na mesma conversa.
O rascunho não entra nas despesas enquanto não for confirmado. O botão
**Só esta nota** mantém disponível o fluxo avulso. Um pagamento conjunto tem
seu próprio valor e data; o relatório mantém os itens e os anexos separados
por nota. Uma diferença entre o pago e o total exige justificativa, sem rateio
automático pelos itens.

No painel de lançamentos, a caixa da nota inclui todos os seus itens, mesmo
fora da página atual. **Excluir selecionados** mostra a quantidade e a soma
dos lançamentos; a operação envia apenas essa seleção para a **Lixeira**.
É possível restaurar os lançamentos por lá sem reenviar os documentos.

### Ativação e verificação

Antes de servir esta versão, aplique no ambiente de homologação, em ordem,
as migrações `20261208203315` (notas/pagamento), `20261208203428` (fila de
mensagens) e `20261208204152` (lixeira com auditoria). Dependem das migrações
anteriores do projeto. O envio para a branch de edição **não** executa migrações
nem autoriza publicação em produção.

Use apenas arquivos fictícios para testar: duas notas de R$ 2.018 e R$ 982 e um
Pix de R$ 3.000. Reenvie os arquivos e repita a confirmação: deve existir um
pagamento. Repita com outro conjunto e um valor pago diferente e confira a
justificativa. Depois envie um único item para a lixeira, abra o comprovante
no item restante e restaure o item excluído. Testes automatizados: `npm test`;
testes SQL: execute os cenários de lote, fila e lixeira em PostgreSQL **descartável**.

A fila não repete cegamente um atendimento se o processo caiu depois de começar
uma operação. Em caso de estado `incerta`, confira a conversa, o rascunho e os
lançamentos já registrados antes de orientar um reenvio. Não apague o histórico
de mensagens processadas para forçar uma nova tentativa.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
