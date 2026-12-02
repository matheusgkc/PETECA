# PETECA — Sistema Financeiro Pessoal

Aplicativo PWA de finanças pessoais desenvolvido com Next.js 14, TypeScript, Tailwind CSS e Supabase, com isolamento por usuário (`matheus` e `julia`) e aba compartilhada **Casal**.

## Banco de dados (Supabase)

- Para instalação inicial do zero: execute [supabase/schema.sql](supabase/schema.sql).
- Para bancos existentes: execute [supabase/migration_v2.sql](supabase/migration_v2.sql) e [supabase/migration_v3.sql](supabase/migration_v3.sql) no SQL Editor do Supabase.

## Variáveis de ambiente

Configure em `.env.local` (local) e nas Environment Variables da Vercel (produção):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `API_SECRET_KEY` (chave usada para autenticar automações internas como Apple Pay)

---

## Integração interna Apple Pay (Atalhos do iOS)

A integração com a Carteira / Apple Pay funciona de forma interna via webhook sem exibição nas configurações do app.

- **Endpoint:** `POST https://<seu-dominio>/api/apple-pay`
- **Headers:**
  - `Content-Type: application/json`
  - `x-api-key: <valor de API_SECRET_KEY>` (ou envie no campo `api_key` do JSON)

### Corpo JSON esperado

```json
{
  "amount": 49.90,
  "merchant": "Padaria Central",
  "api_key": "<valor de API_SECRET_KEY>",
  "user": "matheus"
}
```

- `user`: `"matheus"` (padrão) ou `"julia"` — também pode ser passado via query string (`/api/apple-pay?user=julia`).
- `date` (`YYYY-MM-DD`) e `time` (`HH:mm:ss`) são opcionais; se omitidos, usam o fuso `America/Sao_Paulo`.
- O endpoint categoriza automaticamente com base no histórico em `merchant_categories`. Quando um estabelecimento aparece pela primeira vez, a transação é marcada com `needs_review = true` para revisão rápida na tela inicial.

### Passo a passo no iPhone (app Atalhos)

1. Abra o app **Atalhos** no iPhone → aba **Automação** → **+**.
2. Selecione **Transação** (Carteira e Apple Pay) → **Executar imediatamente** sem confirmação.
3. Adicione a ação **Obter conteúdo de URL**:
   - **URL:** `https://petecaa.vercel.app/api/apple-pay`
   - **Método:** `POST`
   - **Corpo da solicitação:** `JSON` com `amount` (Valor da transação), `merchant` (Estabelecimento), `api_key` e `user` (`matheus` ou `julia`).
