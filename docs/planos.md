# Planos e assinatura

| | Free | Start | Pro |
|---|---|---|---|
| Preço | R$ 0 | R$ 49,90/mês | R$ 99,90/mês |
| Respostas de IA/mês | 5 | 30 | 100 |
| Open Finance | completo em todos os planos; **por enquanto, limite temporário de 3 instituições ativas por conta** (decisão do dono na fase de testes, não é regra de plano; está em `src/modules/open-finance/limits.ts`) | | |

## Onde está cada regra
- Regras puras (planos, limites, ciclo, cota): `src/modules/plans/plans.ts` (testadas em `src/test/plans.test.ts`).
- Leitura/gravação no servidor: `src/modules/plans/plans.server.ts`. O navegador **nunca** grava plano nem consumo (RLS só dá leitura).
- Análises dos planos: `src/modules/plans/reports.ts` (sem IA, só dados do usuário). Cada função de servidor chama `requireFeature` antes de calcular (`plans.functions.ts`).
- IA: `askKallan` usa `withAiQuota`: reserva atômica no banco (`reserve_ai_usage`), conta só se a resposta foi entregue, libera a reserva em qualquer erro. Histórico e telas não consomem.
- Tabelas (migração `0006_plans_and_ai_usage.sql`): `subscriptions`, `ai_usage`, `billing_events`. Sem linha em `subscriptions` = Free.

## Ciclo
Free: renova no dia 1º (horário de Brasília). Plano pago: renova junto com o período de cobrança (`current_period_start/end`).

## Ativar assinatura no futuro (webhook)
Rota pronta: `POST /api/public/hooks/billing`. Fica **desligada (503)** até existir `BILLING_WEBHOOK_SECRET` (mín. 16 caracteres). Exige o cabeçalho `x-signature` = HMAC-SHA256 hex do corpo bruto.
Corpo: `{ provider, eventId, type, userId, plan, periodStart, periodEnd, providerRef }` com `type` em `subscription.activated | renewed | canceled | past_due`.
- Idempotente por `(provider, eventId)`.
- Plano pago só é gravado em ativação/renovação com plano `start`/`pro` e fim do período no futuro.
- Cancelado/inadimplente/expirado volta a Free sem tocar no Open Finance.
Quando escolher o provedor (Asaas, lojas), basta um adaptador que traduza o payload dele para esse formato e assine com o segredo.

## Para aplicar
1. Rodar `drizzle/migrations/0006_plans_and_ai_usage.sql` no Supabase (SQL Editor) se não for aplicada automaticamente.
2. Nada mais é necessário para o Free funcionar. Para testar planos pagos antes da cobrança real, é preciso inserir/atualizar a linha em `subscriptions` pelo painel do Supabase (service role); o app não oferece isso.
