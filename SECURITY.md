# Política de Segurança

**ANPDV** é um sistema de gestão comercial com dados de vendas, clientes,
financeiro e credenciais de acesso. Encontrar uma falha de segurança é algo
que levamos a sério.

## Como reportar

Não abra uma issue pública para problemas de segurança.

Envie o relato para **seguranca@anovastudio.com** com:

- descrição do problema e impacto esperado;
- passos para reproduzir;
- versão/commit afetado, ambiente (local, homologação ou produção) e navegador;
- capturas de tela ou logs, sempre removendo dados sensíveis.

Confirmamos o recebimento em até **3 dias úteis** e informamos o prazo de
correção assim que a triagem terminar.

## O que já é aplicado no ANPDV

- Senhas com **bcrypt** e nunca retornadas pela API.
- **JWT de acesso curto** (15 min) + **refresh token rotativo** revogável.
- **Isolamento por empresa (`company_id`)** em todas as consultas de negócio.
- **Validação de entrada no backend** com Zod (a interface nunca é a autoridade).
- **Assinatura/plano verificada no servidor** em todas as rotas de negócio.
- **Auditoria** das ações sensíveis (venda, cancelamento, caixa, estoque,
  compras, fiados, equipe e configurações).
- **Transações atômicas** para venda, baixa de estoque, caixa e baixa de fiado.
- **Idempotência** nas vendas para impedir duplicidade em retentativas.
- **Quantidades decimais** gravadas em `NUMERIC(12,3)` e valores em centavos
  (inteiros), evitando erro de ponto flutuante no dinheiro.
- Backup e restauração testáveis (`npm run db:backup` / `db:restore`).

## Fora do escopo da aplicação

- O **PostgreSQL** usado em produção deve ser gerenciado, com criptografia em
  repouso, autenticação forte e backup automático.
- **HTTPS/TLS** deve ser terminado no proxy ou na hospedagem.
- Segredos (`.env`, tokens de integração fiscal, certificado A1) **nunca**
  entram no Git; use um cofre de segredos ou variáveis de ambiente do host.
