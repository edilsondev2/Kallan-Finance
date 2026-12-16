# Migração para o Supabase próprio

O banco novo (projeto `xplkarpcdjpaiwcctdbh`, região us-east-1) **já está pronto**, com o mesmo esquema do app, mas o app **ainda usa o banco do Lovable Cloud**. Nada muda para os clientes até você fazer a troca abaixo.

## O que já foi feito no banco novo
- Migrações 0000–0006 aplicadas (tabelas, RLS, gatilhos, funções, categorias padrão, planos e cota de IA).
- Bucket privado `media` (limite 8 MB; JPEG, PNG, WebP, GIF) com as políticas de leitura/escrita por dono.
- Endurecimento extra: funções internas sem acesso pela API, funções de papel/bloqueio só para usuário logado e só sobre si mesmo, `auth.uid()` otimizado em todas as políticas, índices nas chaves estrangeiras, `billing_events` fechada ao cliente.
- Teste de isolamento no banco (2 usuários de teste, revertido): um não vê, não altera e não escreve em nome do outro; ninguém muda o próprio plano nem chama as funções de servidor.

## Dados já trazidos do Lovable para o banco novo
- **10 usuários** com os **mesmos IDs**, e-mails, nomes e identidades (5 e-mail, 5 Google), perfis e preferências. Os IDs iguais mantêm as conexões bancárias válidas.
- **7 conexões do Open Finance** (as 2 de teste sandbox eram de um usuário já apagado e ficaram de fora). Elas entram com `last_sync_at` vazio, então a primeira sincronização depois da troca importa tudo: contas, cartões, faturas, investimentos e os ~4,3 mil lançamentos vêm do provedor, sem cópia manual.
- **Senhas não foram copiadas** (hash de senha não deve passar por aqui). Os 5 usuários de e-mail entram por "Esqueci a senha". Os 5 do Google entram pelo Google, quando o Google estiver configurado no Supabase.
- **Não copiados:** 7 conversas da IA (22 mensagens), 1 lançamento manual e 5 fotos de perfil (arquivos no armazenamento do Lovable). As fotos precisam ser enviadas de novo; o perfil já está sem foto para não ficar link quebrado.

## Valores para a troca (públicos, podem ir no app)
- `SUPABASE_URL` / `VITE_SUPABASE_URL`: `https://xplkarpcdjpaiwcctdbh.supabase.co`
- `VITE_SUPABASE_PROJECT_ID`: `xplkarpcdjpaiwcctdbh`
- `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY`: `sb_publishable_Ws641r_wJ2ATrIMThMBdUQ_GnTWhJGp`
- `VITE_AUTH_PROVIDER`: `supabase`
- `SUPABASE_SERVICE_ROLE_KEY`: a chave **secreta** (Project Settings → API). Só em Secrets.

## O que falta (depende de você)
1. **Chaves do projeto** (Supabase → Project Settings → API): URL, chave publicável (`sb_publishable_...`) e chave secreta de servidor (`sb_secret_...`). A secreta vai só em *Secrets* do ambiente do app, nunca no repositório nem no chat.
2. **Variáveis do app**: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` e `VITE_AUTH_PROVIDER=supabase`.
3. **Supabase Auth** (Authentication → URL Configuration): Site URL = endereço do app; Redirect URLs = `<endereço>/auth` e `<endereço>/reset-password`. Em Providers: e-mail ligado; Google com **seu** Client ID/Secret (o login do Lovable não funciona fora do Lovable Cloud). Ligue "Leaked password protection" e confirmação de e-mail.
4. **E-mails de confirmação**: o Supabase gratuito limita o envio. Configure SMTP próprio (Resend, por exemplo) antes de lançar.
5. **Rotina diária de sincronização**: `LOVABLE_CRON_SECRET` vem do Lovable. No Supabase próprio, agendar com `pg_cron` + `pg_net` chamando `/api/public/hooks/sync-open-finance` com `Authorization: Bearer <segredo>` e definir o mesmo segredo no app.
6. **Dados atuais** (10 usuários, ~4,3 mil lançamentos, 9 conexões bancárias): contas e senhas **não** podem ser copiadas por aqui com segurança. Opções: (a) recomeçar com contas novas (as conexões do Open Finance são amarradas ao usuário antigo e precisam ser refeitas); (b) migração completa por `pg_dump` feita por você, com o banco antigo exportado. Decida antes de trocar.

## Ordem sugerida
Fazer 1–5 → testar com uma conta nova (cadastro, e-mail, login, lançamento, foto, IA) → decidir 6 → trocar as variáveis em horário calmo → avisar clientes se for recomeço.
