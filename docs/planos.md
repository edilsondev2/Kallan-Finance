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

## Auditoria: promessa x entrega (05/12/2026)
| Promessa | Onde é entregue |
|---|---|
| Open Finance completo (todos os planos) | Conexões; limite temporário de 3 instituições na fase de testes (`limits.ts`), não é regra de plano |
| Recursos atuais (patrimônio, contas, cartões, movimentações, categorias, a vencer, metas) | Telas existentes, liberadas a todos |
| 5 / 30 / 100 respostas de IA | `withAiQuota` + `reserve_ai_usage` |
| Comparação de gastos entre meses | Inteligência > "Comparação entre meses" (`compareMonths`) |
| Relatório mensal por categorias | Inteligência > `categoryReport` |
| Variações de despesas | `expenseVariations` |
| Recomendações personalizadas | `recommendations` (regras sobre dados reais) |
| Evolução das metas | `goalEvolution`: progresso, valor mensal necessário, histórico de aportes (`goal_contributions`), ritmo real e prazo estimado |
| Diagnóstico completo | `fullDiagnosis` |
| Plano de ação | `actionPlan` |
| Projeção de gastos e fluxo | `projection` |
| Simulações | `simulate` + tela "Simulações com seus dados" |
| Padrões e recorrentes | `patterns` |
| Relatório avançado | `advancedReport` (6 meses, taxa de poupança, tendência por categoria) |

Todas as análises são verificadas no servidor (`requireFeature`) antes de calcular.

## Cobrança nas lojas (importante)
A política de pagamentos da Google Play exige que **assinaturas de serviços digitais dentro do app usem o sistema de cobrança da própria Play** (Google Play Billing), salvo programas específicos de cobrança alternativa/link externo por país, que exigem inscrição e têm regras próprias. Por isso o Asaas **não** deve ser usado para cobrar dentro do app publicado na Play (a mesma lógica vale para a App Store). Fonte: https://support.google.com/googleplay/android-developer/answer/9858738
Caminho recomendado:
- App na Play: Google Play Billing (no pacote TWA, via Digital Goods API) e o servidor recebe/valida as compras pela API do Google (notificações em tempo real do Play). Um adaptador traduz isso para o evento genérico de `/api/public/hooks/billing` (`provider: "google_play"`).
- Cobrança fora das lojas (site): outro provedor pode ser usado, desde que o app das lojas não direcione o usuário para ele sem estar inscrito no programa correspondente.
- Os termos já dizem que, nas lojas, a cobrança e o cancelamento são feitos pelo sistema da loja.
- Confirme as regras vigentes e as taxas na Play Console antes de publicar; elas mudam.

## Dados que você precisa informar antes de publicar (não inventei)
Razão social/CNPJ do responsável pelo app, e-mail do encarregado (DPO) e canal de atendimento: a Política de privacidade da LGPD deve trazê-los. Peça revisão jurídica dos textos em `src/components/kallan/legal.tsx`.


## Asaas (cobrança no site/PWA) — implementado em 21/12/2026
- **Assinar**: Perfil > Planos > Assinar. Pede CPF/CNPJ (validado, enviado só ao Asaas, não gravado), cria cliente + assinatura mensal (`billingType: UNDEFINED`: o cliente escolhe Pix, boleto ou cartão) e abre o link de pagamento do Asaas. `externalReference` = `userId|plano`.
- **Webhook**: `POST /api/public/hooks/asaas`. Exige o cabeçalho `asaas-access-token` igual ao segredo `ASAAS_WEBHOOK_TOKEN` (mín. 16 caracteres); sem ele responde 503. O pagamento é relido na API do Asaas antes de qualquer mudança; só libera o plano se o valor bater com o preço do plano. `PAYMENT_CONFIRMED`/`PAYMENT_RECEIVED` ativam por 1 mês (idempotente por pagamento); `PAYMENT_OVERDUE` volta ao Free; `PAYMENT_REFUNDED` e chargeback cancelam.
- **Reembolso automático**: até 7 dias após o pagamento (CDC art. 49), botão no app chama `POST /payments/{id}/refund`, cancela a assinatura e volta ao Free. Depois de 7 dias: suporte.
- **Cancelar**: para as próximas cobranças; o acesso continua até o fim do período pago.
- **Segredos (Lovable > Secrets)**: `ASAAS_API_KEY` (chave; sandbox se contiver `_hmlg_`, senão produção) e `ASAAS_WEBHOOK_TOKEN` (qualquer texto longo e aleatório; o mesmo valor vai no painel do Asaas).
- **No painel do Asaas** (Integrações > Webhooks): URL `https://kallanfinance.lovable.app/api/public/hooks/asaas`, token igual ao `ASAAS_WEBHOOK_TOKEN`, versão de API v3, fila ativada e eventos de cobrança (PAYMENT_CONFIRMED, PAYMENT_RECEIVED, PAYMENT_OVERDUE, PAYMENT_REFUNDED, PAYMENT_CHARGEBACK_REQUESTED).
- **Não use dentro de app publicado em loja** (Play/App Store): vale só para o site/PWA. Ver a seção "Cobrança nas lojas" acima.
- Código: `src/modules/billing/` (regras puras testadas em `src/test/asaas.test.ts`).

### CPF/CNPJ da cobrança (anti-fraude)
- Pedido só na primeira contratação, com declaração de que o documento é do titular da conta. Depois de gerado o pagamento, fica **vinculado à conta** (`app_metadata.billing_doc` no Supabase Auth: só o servidor escreve, o usuário não edita pelo navegador) e nunca mais é pedido nem pode ser trocado pelo app. A tela mostra só o miolo (`***.982.247-**`).
- Antes de vincular, o servidor consulta o Asaas: se o documento já pertence a cliente de **outra** conta Kallan, bloqueia.
- Troca só pelo suporte (editar `app_metadata.billing_doc` e o cliente no Asaas).
- Limite conhecido: não dá para provar que o CPF é da pessoa. Cartão e Pix já passam pela verificação do banco/emissor; estorno e chargeback voltam a conta ao Free pelo webhook. Para validar nome x CPF na Receita seria preciso um serviço pago de consulta.
