# Agentes, Desejos, Projetos, Integrações e login com Apple

## O que é
- **Agentes** (chat da Kallan › menu de três pontos › Agentes, tela cheia `/agentes`, com voz opcional do aparelho ao deslizar): Kallan, Analista, Planejador e Estrategista. Mesmo modelo OpenAI; muda só um bloco de instruções (`src/modules/intelligence/agents.ts`). A escolha fica em `user_settings.ai_agent` e é lida no servidor a cada pergunta. Regras de segurança e "só números do CONTEXTO" valem para todos.
- **Desejos** (`/desejos`) e **Projetos** (`/projetos`): tabelas `wishes`, `projects`, `project_steps`, com RLS por usuário. Metas continuam em `goals` (não foram alteradas). A IA recebe um resumo dos desejos abertos e projetos ativos do próprio usuário.
- **Integrações** (`/integracoes`): WhatsApp, Gmail, Google Calendar, Google Docs, Canva e Evernote aparecem como "Em breve". Nada é simulado; o catálogo está em `src/modules/connections/integrations.ts`.
- **Login com Apple**: botão ao lado do Google (entrar e criar conta).

## Banco
O SQL está em `docs/sql/0007_agents_wishes_projects.sql` (idempotente só na coluna; as tabelas são criadas uma vez). Ele **precisa estar aplicado no banco que o app usa** antes de publicar este código:
- Supabase próprio (`xplkarpcdjpaiwcctdbh`): já aplicado e testado (isolamento entre usuários, valores inválidos, anon sem acesso).
- Lovable Cloud (banco atual de produção): aplicar pelo Lovable (a regra do projeto é não editar `drizzle/` à mão).

## Login com Apple: o que falta configurar
- **Supabase próprio** (`VITE_AUTH_PROVIDER=supabase`): Authentication › Providers › Apple. Exige conta Apple Developer (paga), um Services ID, uma chave "Sign in with Apple" e a URL de retorno `https://xplkarpcdjpaiwcctdbh.supabase.co/auth/v1/callback`. A chave secreta da Apple expira em até 6 meses e precisa ser regenerada.
- **Lovable Cloud**: usa o login gerenciado do Lovable; confirmar nas configurações de autenticação do projeto que Apple está habilitado.
- Sem isso, o botão aparece mas mostra "Não foi possível entrar com a Apple".


## Onde fica cada coisa (atualizado em 21/12/2026)
- Chat da Kallan, menu de três pontos: Agentes, Conexões, Projetos, Desejos, Relatórios e análises, Conversas anteriores.
- Plano (navegação): abas Metas (criação em 4 passos), Desejos e Projetos.
- Relatórios e análises (`/inteligencia`): resumo do mês, categorias, hábitos, recorrentes e análises do plano (sem IA).
- Perfil: só dados da conta, preferências, privacidade e sair; nada do assistente.

## Pendências que dependem de terceiros
- Aplicar `docs/sql/0007_agents_wishes_projects.sql` no banco que o app usa (hoje o do Lovable Cloud, sem as tabelas). Sem isso, escolher agente e criar desejos/projetos mostra "em ativação".
- Login com Apple: configurar o provedor (Apple Developer: Services ID, chave, URL de retorno).
- Supabase Auth: proteção contra senhas vazadas (painel), Site URL e redirects.
- Dados legais da empresa para a política de privacidade.
