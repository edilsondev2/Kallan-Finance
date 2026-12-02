# Atualização diária do Open Finance

A rota `POST /api/public/hooks/sync-open-finance` atualiza, para todas as conexões reais ativas, os dados que a Malvo já tem (contas, cartões, faturas, investimentos, movimentações). Ela só LÊ da Malvo; não cria conexões nem consentimentos, então não gera cobrança de novo consentimento. Conexões sincronizadas há menos de 20 h são puladas, então pode rodar mais de uma vez por dia sem custo extra.

Protegida por `Authorization: Bearer <LOVABLE_CRON_SECRET>` (segredo já gerado pelo projeto).

## Agendar (uma vez, no SQL Editor do Supabase)
Horário abaixo: 06:00 de Brasília = 09:00 UTC. Troque `SEU-DOMINIO` e `SEGREDO`.

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'kallan-sync-open-finance-diario',
  '0 9 * * *',
  $$ select net.http_post(
       url := 'https://SEU-DOMINIO/api/public/hooks/sync-open-finance',
       headers := jsonb_build_object('Authorization', 'Bearer SEGREDO', 'Content-Type', 'application/json'),
       body := '{}'::jsonb
     ); $$
);
```

Para mudar o horário: `select cron.unschedule('kallan-sync-open-finance-diario');` e agende de novo. Para ver execuções: `select * from cron.job_run_details order by start_time desc limit 10;`.

Cada chamada processa até 60 conexões (as mais antigas primeiro) em até ~50 s. Com mais clientes, agende de hora em hora (`0 * * * *`): as já atualizadas são puladas.
