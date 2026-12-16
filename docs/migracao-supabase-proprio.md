# Migração para o Supabase próprio

O banco novo (projeto `xplkarpcdjpaiwcctdbh`, região us-east-1) **já está pronto**, com o mesmo esquema do app, mas o app **ainda usa o banco do Lovable Cloud**. Nada muda para os clientes até você fazer a troca abaixo.

## O que já foi feito no banco novo
- Migrações 0000–0006 aplicadas (tabelas, RLS, gatilhos, funções, categorias padrão, planos e cota de IA).
- Bucket privado `media` (limite 8 MB; JPEG, PNG, WebP, GIF) com as políticas de leitura/escrita por dono.
- Endurecimento extra: funções internas sem acesso pela API, funções de papel/bloqueio só para usuário logado e só sobre si mesmo, `auth.uid()` otimizado em todas as políticas, índices nas chaves estrangeiras, `billing_events` fechada ao cliente.
- Teste de isolamento no banco (2 usuários de teste, revertido): um não vê, não altera e não escreve em nome do outro; ninguém muda o próprio plano nem chama as funções de servidor.

## O que falta (depende de você)
1. **Chaves do projeto** (Supabase → Project Settings → API): URL, chave publicável (`sb_publishable_...`) e chave secreta de servidor (`sb_secret_...`). A secreta vai só em *Secrets* do ambiente do app, nunca no repositório nem no chat.
2. **Variáveis do app**: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` e `VITE_AUTH_PROVIDER=supabase`.
3. **Supabase Auth** (Authentication → URL Configuration): Site URL = endereço do app; Redirect URLs = `<endereço>/auth` e `<endereço>/reset-password`. Em Providers: e-mail ligado; Google com **seu** Client ID/Secret (o login do Lovable não funciona fora do Lovable Cloud). Ligue "Leaked password protection" e confirmação de e-mail.
4. **E-mails de confirmação**: o Supabase gratuito limita o envio. Configure SMTP próprio (Resend, por exemplo) antes de lançar.
5. **Rotina diária de sincronização**: `LOVABLE_CRON_SECRET` vem do Lovable. No Supabase próprio, agendar com `pg_cron` + `pg_net` chamando `/api/public/hooks/sync-open-finance` com `Authorization: Bearer <segredo>` e definir o mesmo segredo no app.
6. **Dados atuais** (10 usuários, ~4,3 mil lançamentos, 9 conexões bancárias): contas e senhas **não** podem ser copiadas por aqui com segurança. Opções: (a) recomeçar com contas novas (as conexões do Open Finance são amarradas ao usuário antigo e precisam ser refeitas); (b) migração completa por `pg_dump` feita por você, com o banco antigo exportado. Decida antes de trocar.

## Ordem sugerida
Fazer 1–5 → testar com uma conta nova (cadastro, e-mail, login, lançamento, foto, IA) → decidir 6 → trocar as variáveis em horário calmo → avisar clientes se for recomeço.
