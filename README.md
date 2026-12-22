<p align="center">
  <img src="docs/logo.svg" alt="ANPDV — by ANovaStudio" height="78" />
</p>

<p align="center"><b>Gestão inteligente. Controle total.</b></p>

<p align="center">
  ERP, PDV e gestão comercial para mercados, mercearias, depósitos e pequenos negócios.
</p>

<p align="center">
  <a href="https://github.com/kamaitachiweb-ux/ANPDV/actions/workflows/ci.yml">
    <img alt="CI" src="https://github.com/kamaitachiweb-ux/ANPDV/actions/workflows/ci.yml/badge.svg?branch=main">
  </a>
  <a href="./LICENSE">
    <img alt="Licença" src="https://img.shields.io/badge/licen%C3%A7a-propriet%C3%A1ria-111827?style=flat-square&labelColor=047857">
  </a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-111827?style=flat-square&logo=nextdotjs&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-111827?style=flat-square&logo=react&logoColor=61DAFB">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-111827?style=flat-square&logo=typescript&logoColor=3178C6">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-16-111827?style=flat-square&logo=postgresql&logoColor=4169E1">
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-7-111827?style=flat-square&logo=prisma&logoColor=2D3748">
  <img alt="Testes" src="https://img.shields.io/badge/testes-46-passing-111827?style=flat-square&labelColor=047857">
</p>

> [!IMPORTANT]
> **ANPDV é software proprietário da ANovaStudio.** Este repositório existe para
> divulgar o projeto, documentar a arquitetura e rodar uma demonstração completa.
> **Não há licença open source** — ver [LICENSE](./LICENSE).

## O que é o ANPDV

O **ANPDV** é um ERP/PDV construído para quem vende no balcão: o operador bipa o código,
informa o pagamento e a venda fecha **estoque, caixa, conta a receber e auditoria na mesma
transação**. O gestor acompanha faturamento, lucro, estoque crítico e fiados em gráficos
calculados direto no banco.

Cada módulo foi desenhado para uso real: **nenhum número da tela é inventado** — tudo vem
de agregações no PostgreSQL filtradas por `company_id`.

- **Identidade:** ANPDV · ANovaStudio · ERP, PDV e gestão comercial
- **Público-alvo:** mercados, mercearias, depósitos, lojas de bairro e pequenos negócios
- **Destaques:** PDV com atalhos, venda dividida, troco exato, fiado com pagamento
  parcial e recibo, caixa com contagem de cédulas, dashboard com projeção e trilha de
  auditoria completa.

## Telas do sistema

| Dashboard | PDV |
| :---: | :---: |
| ![Dashboard com gráficos reais](docs/screenshots/01-dashboard.png) | ![PDV com total em destaque](docs/screenshots/02-pdv.png) |
| **Clientes** | **Contas a Prazo** |
| ![Tela de clientes com extrato](docs/screenshots/03-clientes.png) | ![Contas a prazo com saldo devedor](docs/screenshots/04-contas-a-prazo.png) |
| **Histórico de vendas** | **Estoque** |
| ![Histórico com filtros e resumo do período](docs/screenshots/05-vendas.png) | ![Visão de estoque e reposição](docs/screenshots/06-estoque.png) |

<details>
<summary>Ver o fluxo de entrada</summary>

![Tela de entrada do ANPDV](docs/screenshots/00-login.png)

</details>

> As imagens são geradas do próprio sistema com
> `node scripts/capture-screenshots.mjs` (Chrome headless), usando o seed de demonstração.

## Módulos

| Módulo | O que já funciona |
| --- | --- |
| **PDV / Vendas** | Tela cheia, barra de código fixa, `quantidade*código`, busca com F10, atalhos F5/F8, pagamento dividido, troco exato, desconto com limite por cargo, cancelamento com motivo e estorno |
| **Caixa** | Abertura com fundo de troco, sangria, reforço, calculadora de cédulas, fechamento por forma de pagamento e snapshot imutável |
| **Estoque** | Custo médio, entradas, baixas, inventário, valor da mercadoria, reposição e histórico de movimentações |
| **Compras** | Notas de compra em rascunho, confirmação, cancelamento com estorno, custo médio e status de pagamento |
| **Clientes** | Cadastro, limite de crédito, extrato, histórico de compras e saldo devedor |
| **Contas a Prazo** | Geração automática na venda a prazo, recebimento total/parcial, recibo numerado e extrato por cliente |
| **Dashboard** | KPIs e 7 gráficos (vendas, lucro, produtos, formas de pagamento, funcionários, categorias, projeção de 30 dias) |
| **Equipe e segurança** | JWT + refresh rotativo, 4 cargos, isolamento por empresa, assinatura verificada no servidor e auditoria |
| **Relatórios / Notas fiscais** | Módulos em construção (Etapas 3 e 4 do roadmap) |

## Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4,
  componentes no padrão shadcn/ui (Radix + CVA), SWR, Recharts, Sonner.
- **Backend:** Node.js, Express 5, TypeScript, Prisma 7, PostgreSQL, Zod, JWT + refresh
  token, bcrypt.
- **Banco:** PostgreSQL local embutido para desenvolvimento (baixado via
  `embedded-postgres`) ou qualquer PostgreSQL informado em `DATABASE_URL`.
- **Qualidade:** 46 testes automatizados (35 de integração com PostgreSQL real + 11
  unitários), lint, verificação de tipos, build e CI no GitHub Actions.

## Destaques técnicos

- **Atomicidade:** venda + itens + baixa de estoque + movimentações + caixa + conta a
  receber + auditoria em **uma única transação Prisma** — qualquer falha desfaz tudo.
- **Idempotência:** `clientRequestId` evita venda duplicada em duplo clique ou retry.
- **Dinheiro em centavos (inteiros)** e **quantidades em `NUMERIC(12,3)`**: nada de erro de
  ponto flutuante no caixa nem no peso.
- **Multi-tenant real:** toda query de negócio é filtrada por `company_id`, com testes que
  provam o isolamento entre empresas.
- **Permissões no servidor:** o menu esconde, mas quem decide é o backend — inclusive
  cancelamento de venda (só ADMIN/GERENTE) e limite de desconto por cargo.
- **Auditoria** em todas as ações sensíveis: venda, cancelamento, descarte de venda em
  andamento, caixa, estoque, compras, fiados, equipe e configurações.
- **Nada de mock em produção:** gráficos e indicadores são agregações no banco; a projeção
  dos próximos 30 dias mostra o método usado na própria tela.
- **Backup e restauração testáveis** (`db:backup` / `db:restore`) com conferência de
  contagem por tabela.

## Estrutura

```
backend/
  prisma/schema.prisma        # multi-tenant, produtos, estoque, caixa, vendas, auditoria
  prisma/migrations/          # migrations versionadas
  prisma/seed.ts              # empresa demo, usuários, produtos e clientes
  scripts/backup-db.ts        # backup lógico do banco (JSON)
  scripts/restore-db.ts       # restore conferido por contagem de registros
  src/modules/auth            # login, refresh token rotativo, registro
  src/modules/products        # catálogo, código de barras, ajuste de estoque e CSV
  src/modules/suppliers       # fornecedores (inativação sem apagar histórico)
  src/modules/purchases       # notas de compra, confirmação, cancelamento e pagamento
  src/modules/stock           # entradas avulsas, baixas, inventário e histórico
  src/modules/customers       # clientes, limite de crédito, estatísticas e histórico
  src/modules/receivables     # contas a receber / fiados
  src/modules/cash            # abertura, sangria, reforço, fechamento e histórico
  src/modules/sales           # venda transacional, pagamento misto, cancelamento
  src/modules/users           # equipe e permissões
  src/modules/dashboard       # resumo do dia e visão consolidada com gráficos
  src/services/stock.ts       # custo médio, arredondamento e conversão de quantidades
  src/middleware/auth.ts      # JWT, tenant, assinatura e cargos
  tests/                      # testes unitários + integração real com PostgreSQL
  frontend/
  src/app/(app)/pdv           # PDV com atalhos, carrinho, descontos e pagamento
  src/app/(app)/caixa         # caixa atual, movimentações e histórico
  src/app/(app)/vendas        # histórico, detalhe, cancelamento e cupom
  src/app/(app)/clientes      # cadastro, limite, histórico e fiados do cliente
  src/app/(app)/estoque       # visão de estoque, reposição e valor da mercadoria
  src/app/(app)/contas-a-prazo  # contas a prazo: clientes com saldo, extrato e recibos
  src/app/(app)/contas-a-receber # rota antiga (redireciona para /contas-a-prazo)
  src/app/(app)/contas-a-pagar  # contas a pagar (Etapa 2)
  src/app/(app)/notas-fiscais   # emissão fiscal (Etapa 4)
  src/app/(app)/relatorios      # relatórios e gráficos (Etapa 3)
  src/app/(app)/produtos      # catálogo, custo médio e ajuste de estoque
  src/app/(app)/produtos/importar # prévia e importação de produtos por CSV
  src/app/(app)/fornecedores  # cadastro e inativação de fornecedores
  src/app/(app)/compras       # notas, rascunhos, confirmação e cancelamento
  src/app/(app)/fiados        # contas a receber / vendas a prazo
  src/app/(app)/movimentacoes # histórico de estoque, entrada avulsa, baixa e inventário
  src/app/(app)/usuarios      # gestão da equipe (ADMIN)
  src/app/(app)/configuracoes # estoque negativo e limites de desconto
  src/app/(app)/sobre         # página institucional do ANPDV e da ANovaStudio
  src/app/cupom/[id]          # comprovante não fiscal para impressão
  src/app/cupom/fiado/[receiptNumber] # recibo de recebimento de fiado (80mm)
  src/components/brand        # marca, símbolo e assinatura ANPDV
docs/
  logo.svg                   # marca usada no README
  screenshots/               # telas reais geradas do sistema
scripts/
  capture-screenshots.mjs    # gera as imagens do README (Chrome headless)
```

## Começar (4 passos)

Pré-requisitos: **Node.js 22+** (24 recomendado) e npm 10+. Na primeira execução o
PostgreSQL local é baixado automaticamente — é preciso internet só nessa vez.

```bash
# 1) dependências (raiz, backend e frontend)
npm install
npm run install:all

# 2) terminal 1 — sobe o PostgreSQL local na porta 5433
npm run db:start

# 3) terminal 2 — gera o client, aplica migrations e popula o demo
npm run db:setup

# 4) terminal 2 — sobe API (4000) e web (3000)
npm run dev
```

Acesse **http://localhost:3000**.

Se já existir um PostgreSQL seu, ajuste `backend/.env` (`DATABASE_URL`) e rode
`npm run db:setup` (ou `npm --prefix backend run db:deploy` + `db:seed`).

<details>
<summary>Outros comandos úteis</summary>

```bash
npm test                    # 46 testes (backend) com PostgreSQL real
npm run build               # build do backend e do frontend
npm --prefix backend run db:backup    # backup lógico em JSON
npm --prefix backend run db:restore -- backups/arquivo.json --yes
node scripts/capture-screenshots.mjs  # regenera as imagens do README
```

</details>

### Conta de demonstração

Empresa (código): `mercado-demo`

| Perfil | E-mail | Senha |
| --- | --- | --- |
| ADMIN | `admin@demo.com` | `admin123` |
| GERENTE | `gerente@demo.com` | `gerente123` |
| VENDEDOR | `vendedor@demo.com` | `vendedor123` |
| VENDEDOR | `marcos@demo.com` | `marcos123` |
| ESTOQUE | `estoque@demo.com` | `estoque123` |

O seed inclui o fornecedor demo **Distribuidora Central**, os clientes demo **Maria Souza**
e **João Lima** (com limite de crédito) e **6 vendas de demonstração** dos últimos 7 dias
(dinheiro, PIX, débito, crédito e venda a prazo, uma cancelada) para o dashboard já nascer
com gráficos. Ele **não abre caixa**: abra o caixa no sistema antes de vender.

## Navegação e temas

A sidebar (desktop) e o menu hambúrguer (mobile) trazem um item claro para cada módulo,
agrupados por seção:

| Seção | Itens | Perfis |
| --- | --- | --- |
| Operação | Dashboard, Vendas (PDV), Caixa | todos / ADMIN, GERENTE, VENDEDOR |
| Cadastros | Produtos, Estoque, Entrada de Mercadorias, Clientes, Fornecedores | todos (Clientes só na operação comercial) |
| Financeiro | Contas a Pagar, Contas a Receber, Notas Fiscais | gerência / operação comercial |
| Gestão | Relatórios, Funcionários, Configurações | gerência / apenas ADMIN |

- O menu é filtrado por cargo **e** o backend bloqueia as rotas correspondentes.
- No mobile, a barra inferior traz os 4 acessos mais usados e o hambúrguer lista todos os
  itens com o mesmo agrupamento.
- Telas vazias têm mensagem amigável e botão de ação principal
  (ex.: "Cadastrar primeiro produto", "Registrar venda a prazo").
- **Três temas** de interface: **Claro**, **Escuro** e **Alto contraste**, com seletor no
  rodapé da sidebar. A preferência fica salva no navegador e é aplicada antes da
  hidratação, sem "flash" de tema.
- Atalhos de teclado do PDV: **F5** abre o pagamento, **F8** exclui a venda, **F10** busca
  produto, **+ / −** quantidade, **↑ ↓** seleção e **Esc** limpa o campo. Todos com
  `preventDefault`, sem executar a ação padrão do navegador.

## O que foi implementado

### Caixa
- Abertura com fundo de troco, **um caixa aberto por operador** (índice parcial único no
  PostgreSQL + verificação transacional).
- Sangria e reforço com motivo, validando saldo disponível para sangria.
- Fechamento com resumo por forma de pagamento, sangrias, reforços, estornos, dinheiro
  esperado, valor contado e diferença (sobra/falta).
- Caixa fechado é **somente leitura**; o resumo do fechamento é gravado como snapshot,
  então cancelamentos posteriores não alteram o histórico.
- Histórico com filtro por data, status e operador (ADMIN/GERENTE veem todos; VENDEDOR
  vê somente os seus).
- Venda bloqueada sem caixa aberto.

### Dashboard
- `GET /api/dashboard/overview?period=today|7d|30d|month|custom` — visão consolidada do
  negócio, com **todos os agregados calculados no banco** (SQL parametrizado e `groupBy`)
  e sempre filtrados por `company_id`.
- **Indicadores:** faturamento, lucro estimado (preço de venda − custo congelado na venda),
  ticket médio, itens vendidos, estoque crítico, sem estoque, a receber e a pagar.
- **Gráficos (Recharts):** vendas por dia (receita × lucro), produtos mais vendidos, vendas
  por forma de pagamento, por funcionário e por categoria, contas a pagar × a receber por
  mês e **projeção dos próximos 30 dias** (média por dia da semana dos últimos 56 dias,
  com o método descrito na própria tela).
- **Filtro de período:** hoje, 7 dias, 30 dias, mês atual ou personalizado (datas livres).
- Listas com dados reais: últimas vendas, estoque baixo, **alertas** (estoque crítico,
  fiados e contas a pagar atrasados, vendas canceladas) e **atividades recentes** (auditoria).
- Skeletons de carregamento, estados vazios com ação principal e layout responsivo.
- O seed cria **6 vendas de demonstração** dos últimos 7 dias (dinheiro, PIX, débito,
  crédito e venda a prazo, uma delas cancelada) para o dashboard nascer com gráficos reais.

### PDV
- Tela cheia, sem sidebar, com cabeçalho enxuto de operador, caixa e relógio.
- **Barra de código fixa no rodapé**, sempre com foco automático, para leitor USB e formato
  **quantidade\*código** (`5*789...`, `1,5*0045`). Quantidades decimais para peso.
- **F10** abre modal de busca por nome, código, código de barras ou categoria, com
  navegação por ↑ ↓ e Enter. O `preventDefault` impede o menu padrão do navegador.
- Cancelamento de venda finalizada (em **Vendas**) exige **ADMIN ou GERENTE** e motivo com
  **mínimo de 10 caracteres**: o estoque volta, o dinheiro é estornado, a venda permanece
  no histórico com status `CANCELADA`, motivo, autor e data/hora, e a conta a prazo
  vinculada é **estornada** (`CANCELADA`), nunca apagada.
- **F5** abre o pagamento (F4/F6 continuam funcionando), **F8** exclui a venda,
  **+/-** alteram a quantidade e **Esc** limpa o campo. Legenda fixa no rodapé.
- Painel lateral com **SUBTOTAL, DESCONTO e TOTAL A PAGAR em fonte grande**, mais as cinco
  formas de pagamento em botões grandes com a escolhida em destaque.
- No celular, o total e o botão de pagamento ficam fixos acima da barra de código.
- Carrinho com fonte e botões grandes, último item adicionado em destaque, seleção de
  item e confirmação antes de remover.
- Desconto por item e na venda, com limite por cargo validado no backend.
- Som curto opcional ao adicionar item, com botão para desligar.
- Aviso de estoque baixo ao adicionar produto que ficar no limite mínimo.
- **Venda em andamento guardada no navegador** por empresa e operador: sair do PDV e
  voltar não perde o carrinho.
- Ao finalizar: carrinho limpo, aviso rápido com total e troco (com ação para imprimir) e
  foco já no campo de código para a próxima venda.
- **F8** em venda em andamento exige motivo (mínimo de 10 caracteres) e grava a auditoria
  `VENDA_DESCARTADA`; em venda já finalizada, exige **ADMIN** ou **GERENTE**, devolve o
  estoque e mantém o registro no histórico com status `CANCELADA` e motivo.
- Venda + itens + baixa de estoque + movimentações + caixa + conta a receber + auditoria
  na **mesma transação Prisma**. Qualquer falha desfaz tudo.
- Preço/custo do produto são congelados no item da venda; `clientRequestId` evita
  duplicidade em retry.
- Comprovante não fiscal em `/cupom/[id]`, com cliente, formas, parcelas, recebido e troco.

### Histórico de vendas
- Lista com número, data/hora, operador, cliente, forma de pagamento, itens, total e status.
- Filtros por **período**, **status**, **forma de pagamento** (dinheiro, PIX, débito, crédito,
  venda a prazo), **operador** e **cliente/nº da venda**.
- Cards com o resumo real do filtro: vendas concluídas, faturamento, ticket médio, lucro
  estimado e canceladas (calculados no banco, sempre por `company_id`).
- Etiqueta **“A PRAZO”** com o status da conta (em aberto, parcial, paga, atrasada,
  cancelada) na própria listagem.
- Detalhe com itens, custo congelado, pagamentos, troco, lucro e, quando cancelada, o
  **motivo**, o **autor** e a **data/hora** do cancelamento.
- **Reimpressão** do comprovante não fiscal (80 mm) em `/cupom/[id]`.

### Formas de pagamento e venda a prazo
- Formas: **DINHEIRO, PIX, DÉBITO, CRÉDITO e VENDA A PRAZO**.
- **F5** abre a escolha de forma em dois passos:
  1. **Forma** — 5 cartões grandes (Dinheiro, PIX, Débito, Crédito, A Prazo), navegáveis
     com **1 a 5** e setas, com atalho “+ forma” para dividir o pagamento;
  2. **Valor** — teclado grande, restante em destaque e campos específicos da forma
     (valor recebido e troco no dinheiro, ID do PIX, parcelas no crédito, cliente e
     vencimento na venda a prazo).
- Pagamento dividido com total, já pago, restante e troco grandes e sempre visíveis.
- Dinheiro: valor recebido, teclado grande, atalhos (exato, R$ 10, 20, 50, 100, 200) e
  troco calculado somente sobre a parte em dinheiro; nunca negativo.
- Débito/crédito/PIX exatos, com identificação opcional; crédito com 1 a 12 parcelas.
- Venda a prazo exige cliente (cadastro na hora), vencimento e parcelas opcionais.
- Limite de crédito do cliente validado transacionalmente no backend.
- `sale_payments` guarda forma, valor, valor recebido, troco, parcelas e identificação.
- **Ponto de encaixe do gateway**: `frontend/src/lib/payment-gateway.ts` define a interface
  `PaymentGateway`. Hoje a implementação é `manualGateway` (registro pelo operador, **sem
  chamada externa**); para integrar um adquirente real basta criar outra implementação e
  trocá-la em `setPaymentGateway`.
- Fiado **não entra no caixa** até ser recebido. A tela **Contas a Prazo** lista clientes
  com saldo devedor e todas as contas, com filtros por status, período, vencimento e
  cliente.
- **Status do fiado:** `EM_ABERTO`, `PARCIAL`, `PAGA`, `ATRASADA` e `CANCELADA`. O fiado
  cancelado por estorno de venda **continua no banco** (nunca é apagado) e some apenas das
  listas de contas em aberto.
- **Recebimento parcial ou total**: cada baixa vira um registro em `receivable_payments`
  com valor, forma de pagamento, usuário, caixa e **recibo numerado por empresa**. O
  dinheiro entra no caixa aberto; as demais formas ficam no histórico.
- **Extrato por cliente**: todas as compras a prazo, valores, vencimentos, pagamentos
  feitos e saldo restante.
- **Limite de crédito** validado no servidor a cada venda a prazo: o bloqueio considera
  apenas o **saldo devedor** em aberto (valor total menos o que já foi recebido).
- Recibo imprimível em `/cupom/fiado/[recibo]` (80 mm).

### Calculadora de caixa
- Abertura, fechamento, sangria e reforço usam o mesmo componente:
  teclado monetário grande (0-9, vírgula, apagar e limpar) e contagem de cédulas/moedas
  (R$ 200, 100, 50, 20, 10, 5, 2, 1, 0,50, 0,25, 0,10 e 0,05).
- A soma das cédulas e moedas preenche automaticamente o valor; o teclado físico também
  funciona nos campos de dinheiro.
- O fechamento mostra o resumo por forma de pagamento, recebimentos de fiado em dinheiro,
  sangrias, reforços, estornos, esperado, contado e diferença.
- Caixa fechado é **somente leitura** e guarda snapshot imutável do fechamento.

### Fornecedores
- Cadastro com nome, CNPJ/CPF, telefone, e-mail e observações.
- Busca, edição, inativação e reativação.
- Fornecedores **nunca são apagados**; notas vinculadas permanecem no histórico.
- Documento normalizado e único por empresa.

### Entrada de notas / compras
- Nota com fornecedor, número, série, datas de emissão/entrada/vencimento, frete,
  desconto, observações e itens (produto, quantidade e custo unitário).
- Total calculado no backend (`produtos + frete - desconto`), valores em centavos.
- Salvar como **RASCUNHO** e confirmar depois. Rascunho não movimenta estoque.
- Confirmação transacional: soma estoque, cria movimentação `ENTRADA` com custo e
  operador, grava **último custo** e recalcula o **custo médio ponderado**.
- Bloqueio de nota duplicada por fornecedor + número + série.
- Cancelamento somente ADMIN/GERENTE, com motivo; estorna estoque e é bloqueado se
  algum produto não tiver saldo para devolver.
- Contas a pagar simples: vencimento, status pendente/pago/cancelado e botão de
  marcação de pagamento.
- Exclusão apenas de rascunhos.

### Estoque e consultas
- Entrada avulsa de mercadoria sem nota, com custo e motivo; atualiza custo médio.
- Baixa manual (perda, quebra, vencimento, uso interno, devolução ao fornecedor) com
  motivo obrigatório.
- Inventário: informa a contagem real e gera a diferença como movimentação `AJUSTE`.
- Histórico de movimentações por período, tipo, produto e usuário, com custo unitário,
  custo total, saldo anterior/posterior e origem (nota, venda etc.).
- Listagem de notas com filtros por fornecedor, período, status e busca.
- Importação de produtos por CSV com pré-visualização, validação de colunas,
  duplicidades e relatório de erros por linha.
- Cada movimentação guarda `user_id`, tipo, quantidade, custo unitário, custo total,
  saldo anterior/posterior e data.
- `GET /api/stock/overview`: resumo real do estoque (produtos ativos, unidades, valor em
  custo, valor de venda, margem potencial, itens abaixo do mínimo, sem estoque e
  movimentações do dia), filtrado por `company_id` e com agregação em SQL parametrizado.

### Permissões
- **VENDEDOR:** abre/fecha o próprio caixa, vende, vê apenas seus caixas e suas vendas;
  consulta o histórico de movimentações e produtos em modo leitura; pode cadastrar clientes
  e receber fiados no próprio caixa.
- **ESTOQUE:** fornecedores, notas de compra, entradas, baixas, inventário, importação
  de produtos e configuração de custos. Não vende nem opera caixa.
- **GERENTE:** tudo do estoque e do PDV, vê todos os caixas/vendas e pode cancelar vendas
  e notas de compra.
- **ADMIN:** tudo, incluindo equipe e configurações.
- Cada venda/movimentação grava `user_id`; o cargo é recarregado do banco a cada
  requisição.

### Multi-tenant e segurança
- Todas as consultas de negócio filtram `company_id` no backend.
- JWT de acesso curto + refresh token rotativo em cookie `httpOnly`.
- Assinatura verificada no backend (`ACTIVE` ou `TRIAL` válido) em todas as rotas de
  negócio.
- Senhas com bcrypt; usuário desativado perde acesso imediatamente.
- Auditoria (`audit_logs`) de login, caixa, sangria, reforço, venda, cancelamento,
  fornecedores, notas de compra, estoque, clientes, fiados, importação, equipe e
  configurações.
- Valores monetários em **centavos inteiros** no banco; quantidades de estoque são
  gravadas em **NUMERIC(12,3)** e convertidas para `number` na API, com até 3 casas
  decimais (peso/litro).
- Custo médio ponderado e último custo gravados na mesma transação da confirmação da nota.
- Estoque negativo configurável por empresa; quando bloqueado, o `UPDATE` condicional
  impede saldo negativo mesmo com concorrência. Cancelamento de compra sempre exige saldo.
- Datas de relatório tratadas em `America/Sao_Paulo`.

## Backup e restauração

O projeto inclui backup lógico em JSON e restore com conferência de contagens:

```bash
# Gera backend/backups/anpdv-<data>.json
npm --prefix backend run db:backup

# Restaura no banco atual (operação destrutiva; exige --yes)
npm --prefix backend run db:restore -- backups/anpdv-<data>.json --yes

# Restaura em um banco separado, útil para testar o backup
npm --prefix backend run db:restore -- backups/anpdv-<data>.json --yes \
  --target-url="postgresql://postgres:postgres@127.0.0.1:5433/erp_restore?schema=public"
```

Para produção, use `pg_dump` ou o backup automático do PostgreSQL gerenciado. O script
JSON é adequado ao ambiente local e a volumes pequenos.

## Como testar passo a passo

1. Entre como **vendedor@demo.com**.
2. Abra o caixa com R$ 100,00 usando o teclado ou a contagem de cédulas e moedas.
3. No PDV, digite `2*7891000100010` e Enter; ou `F10` e busque “Arroz”. O último item
   fica destacado e o carrinho pode ser alterado com `+ / −` e `F8`.
4. Teste quantidade decimal: `1,5*BAN001` (use uma venda separada) e confira o subtotal.
5. Pressione **F5**. Faça pagamento misto: parte em dinheiro, parte PIX e parte
   crédito em 3x. Informe um valor recebido maior que a parte em dinheiro e confira o troco.
6. Finalize e imprima o comprovante; confira parcelas/identificação e o troco no cupom.
7. No PDV, aplique um desconto de **10%** na venda: o sistema bloqueia (limite do
   vendedor = 5%). Com 5% a venda é aceita.
8. Venda a prazo: adicione um produto, abra o pagamento, escolha **A Prazo**,
   cadastre/selecione um cliente, informe vencimento e finalize.
9. Vá em **Contas a Prazo**: veja o cliente com saldo devedor, abra o **extrato** e
   registre um **recebimento parcial** (menor que o saldo). O status vira `PARCIAL` e
   aparece o **recibo** gerado; use o link de impressão.
10. Receba o resto (ou em dinheiro) e veja o valor entrar no caixa. Formas não-dinheiro
    ficam registradas no histórico, mas não aumentam o dinheiro esperado.
10. Vá em **Caixa**: registre um reforço e uma sangria com motivo usando a calculadora.
11. Feche o caixa contando as cédulas/moedas ou digitando o valor; confira o resumo por
    forma de pagamento, recebimentos de fiado e a diferença. Depois fica somente leitura.
12. Saia e entre como **gerente@demo.com**:
    - veja os caixas de todos os operadores no histórico;
    - abra **Vendas**, visualize o detalhe, imprima o cupom e cancele uma venda;
    - tente cancelar uma venda cujo fiado já foi recebido: o sistema bloqueia.
13. Entre como **admin@demo.com** para testar equipe e configurações.
14. Entre como **estoque@demo.com** para testar a fase de compras:
    - fornecedores, nota em rascunho, confirmação, custo médio e cancelamento;
    - entrada avulsa, baixa, inventário e importação CSV.

## Testes automatizados

```bash
npm test
```

Os testes sobem um PostgreSQL embutido separado (porta 55432), aplicam todas as
migrations em um banco novo, criam duas empresas e exercitam via HTTP. Atualmente são
**46 testes** (35 de integração + 11 unitários).

- login, refresh token e isolamento entre empresas;
- bloqueio de venda sem caixa;
- caixa único, reforço, sangria e limite de sangria;
- venda em dinheiro com troco, baixa de estoque e lançamento no caixa;
- limite de desconto por cargo;
- atomicidade em pagamento divergente e estoque insuficiente;
- idempotência;
- fechamento com diferença e somente leitura;
- cancelamento por gestor, estorno de estoque/caixa e snapshot do caixa fechado;
- histórico por cargo e auditoria;
- CRUD/inativação de fornecedores e isolamento por empresa;
- nota: rascunho sem estoque, confirmação com custo médio ponderado, último custo,
  movimentação com custo e nota duplicada;
- edição/exclusão de rascunho e cancelamento por cargo;
- bloqueio de cancelamento quando o estoque ficaria negativo;
- entrada avulsa, baixa manual, inventário e histórico com filtros;
- importação CSV com relatório de erros e isolamento multi-tenant;
- quantidade decimal, pagamento dividido (dinheiro + PIX + crédito) e troco em dinheiro;
- histórico do cliente com estatísticas, compras, fiados e isolamento por empresa;
- conversão de quantidades `Decimal` do Prisma para `number` na API;
- venda a prazo, criação de conta a receber, limite de crédito e recebimento no caixa;
- recebimento parcial com recibo numerado, status `PARCIAL`, extrato por cliente e
  isolamento do recibo entre empresas;
- fechamento somando cada forma de pagamento e o dinheiro líquido;
- filtro do histórico por forma de pagamento e totais do período no resumo.

Também há testes unitários de descontos, totais, arredondamento, custo médio ponderado
e fusos.

## Build

```bash
npm run build
```

Builda o backend (`tsc`) e o frontend (`next build`).

## Variáveis de ambiente

`backend/.env` (veja `.env.example`):

```
PORT=4000
FRONTEND_URL=http://localhost:3000
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/erp_pos?schema=public
JWT_ACCESS_SECRET=...
JWT_REFRESH_SECRET=...
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=7
```

`frontend/.env.local` (opcional):

```
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

Em produção use um PostgreSQL gerenciado, segredos fortes, HTTPS e
`prisma migrate deploy` (nunca `migrate dev`).

## Roadmap

| Etapa | Status |
| --- | --- |
| Identidade ANPDV, navegação por módulo e telas de estoque | ✅ concluído |
| PDV profissional (layout, atalhos, pagamento dividido, cancelamento, venda a prazo, histórico) | ✅ concluído |
| Dashboard premium com gráficos reais, filtro de período e projeção | ✅ concluído |
| Contas a Pagar (crud, parcelas, baixa parcial, conciliação) | 🔜 próxima |
| Notas fiscais (NFC-e/NF-e via provedor, contingência, DANFE) | 🔜 em breve |
| Acabamento (exportação PDF/Excel, acessibilidade, 3 temas em todas as telas) | 🔜 em breve |

### Pendências técnicas conhecidas

- Recebimento parcial de fiado já existe; falta **parcelas individuais** de contas a
  receber e cobrança por boleto/WhatsApp.
- Análise de crédito mais completa; hoje o limite é validado pelo **saldo devedor** em
  aberto no momento da venda.
- Integração fiscal real (NF-e/NFC-e) e importação de XML da nota; o cupom atual é
  **não fiscal**.
- Rateio de frete/desconto no custo unitário dos itens da nota (hoje o custo médio usa o
  custo unitário informado).
- TEF/pinpad para cartão, conciliação automática de adquirente e captura de parcelas.
- Modo offline do PDV e sincronização.
- Recuperação de senha por e-mail e convite de usuários.
- Cobrança/assinatura integrada (hoje o status é verificado, mas não há gateway).
- Devolução parcial de venda/compra e troca de mercadoria.
- Relatórios exportáveis (PDF/Excel), sangria com aprovação e turnos.
- Rate limiting/login lockout e política de senha mais rígida.
- Testes E2E de navegador (Playwright).

## Licença e direitos

**ANPDV é software proprietário da ANovaStudio. Todos os direitos reservados.**

Este repositório existe para exibir o trabalho, recibir contribuições controladas e
manter o histórico de versões. Não há licença open source: é proibido copiar, revender,
modificar ou redistribuir o código sem autorização por escrito da ANovaStudio. Os dados
de demonstração (empresa `mercado-demo` e usuários `admin@demo.com`, `gerente@demo.com`,
`vendedor@demo.com` e `estoque@demo.com`) existem apenas para Ambiente local e devem ser
trocados em qualquer instalação real.

## Estrutura do repositório

- `backend/` — API (Express + Prisma + PostgreSQL), migrations, seed e testes.
- `frontend/` — interface (Next.js + React + Tailwind), componentes e telas.
- `README.md` — documentação completa de instalação, recursos e testes.
