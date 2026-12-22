# Segurança do Kallan Finance — checklist de lançamento

## O que o código já faz
- Toda função de servidor exige login e valida o token no servidor; dados são filtrados por dono e protegidos por RLS no banco.
- Linhas importadas (`source = open_finance`) só são escritas pelo servidor (service role). Usuários só criam linhas `manual`.
- Credenciais da Malvo ficam só em segredos do servidor; o navegador nunca as vê.
- Entradas validadas com zod; ID de conexão precisa ser UUID; retorno do widget só para o próprio domínio.
- Limite de tentativas (por instância) nas funções do Open Finance que chamam a Malvo.
- Respostas de funções de servidor com `cache-control: no-store`.
- Cabeçalhos: nosniff, HSTS, referrer-policy, permissions-policy, COOP, e CSP de `frame-ancestors`/`object-src`/`base-uri`/`form-action`.

## Antes de abrir para o público (ações no painel, não no código)
1. **Remova o segredo `OPEN_FINANCE_SANDBOX`** do ambiente de produção. Com ele ligado, o app aceita conexões de teste.
2. Peça à Malvo a habilitação de produção e troque as credenciais para as de produção (segredos do Lovable).
3. No Supabase/Lovable Cloud Auth: ative confirmação de e-mail, proteção contra senhas vazadas, limite de tentativas de login e CAPTCHA no cadastro; defina um tamanho mínimo de senha de 10+.
4. Revise a URL do site e as URLs de redirecionamento permitidas no Auth (apenas o domínio de produção).
5. Gire qualquer segredo que já tenha sido colado em chat, print ou repositório.
6. Ative backups do banco e alertas de erro.
7. Considere uma CSP completa (scripts, conexões) depois de testar em modo "somente relatório" com a Malvo, o Supabase e as fontes.

## Pendências conhecidas
- O limite de tentativas é em memória por instância; um limite global precisa de armazenamento compartilhado.
- Sem CSP de scripts/conexões ainda (risco de quebrar widget/analytics se escrita sem teste).

## Revisão de 28/11 — pontos que dependem do painel/decisão

- `profiles` (nome, cidade, bio, segmento, avatar) é legível por qualquer usuário logado que não esteja bloqueado (migração 0003). Se não houver recurso de comunidade em produção, restringir a `id = auth.uid()` em nova migração.
- Todas as 31 tabelas têm RLS ligado (migração 0000); servidor usa service role apenas em Open Finance.
- Permissions-Policy agora libera só `microphone=(self)` (voz da IA); câmera, geolocalização e pagamento seguem bloqueados.
- Pendentes no Supabase Auth: confirmação de e-mail, proteção de senha vazada, senha mínima 10+, limites de tentativas e CAPTCHA.
- Remover `OPEN_FINANCE_SANDBOX` em produção; rotacionar chaves se algum dia vazarem em chat/log.

## LGPD (implementado)
- Configurações → "Baixar meus dados": exporta em JSON tudo que pertence à pessoa (sem tokens/identificadores do provedor).
- Configurações → "Excluir minha conta": revoga consentimentos na Malvo, apaga arquivos do bucket `media`, todas as linhas por usuário e o login (`auth.admin.deleteUser`). Exige digitar EXCLUIR; limitado a 3 tentativas/10 min.
- `profiles` segue legível a usuários logados porque a Comunidade existe (bloqueios respeitados pela migração 0003).
- Senha nova: mínimo de 10 caracteres no app (reforçar também no painel do Supabase Auth).
- Falta: política de privacidade e termos (texto jurídico, a definir com vocês).

## Kallan Intelligence (OpenAI)
- Segredo no servidor: `OPENAI_API_KEY` (nunca no código/chat). Opcionais: `OPENAI_CHAT_MODEL` (padrão `gpt-4.1-mini`). O modo de conversa por voz foi removido (sem custo de TTS).
- A chave só é lida em funções de servidor autenticadas; o navegador nunca a vê. Limites: 20 perguntas/min e 300/dia por usuário (voz: 40/min e 600/dia).
- O servidor monta o contexto a partir dos dados do próprio usuário (RLS), nunca de números enviados pelo cliente. Textos de terceiros (descrições de transações) são tratados como dados, com instrução anti-injeção no prompt.
- Privacidade (LGPD): resumo das finanças e a pergunta são enviados à OpenAI para gerar a resposta. Isso precisa constar na política de privacidade e nos termos. Com "ocultar valores" ligado, a IA é instruída a não citar valores.
- Aviso exigido pela OpenAI: a voz é gerada por IA; o app mostra "Voz gerada por IA".
- Prazo: `gpt-4.1-mini` será desligado em 14/01/2027 (página de depreciações da OpenAI). Trocar o nome em `OPENAI_CHAT_MODEL` antes disso.

## Revisão de 02/12
- Perfil: o app deixou de pedir cidade, "sobre você" e área de atuação (minimização de dados, LGPD). As colunas continuam no banco com dados antigos; decidir sobre limpeza.
- Histórico da IA fica em `ai_conversations`/`ai_messages` (RLS por usuário); entra na exportação e na exclusão de conta. O registro de uso/custo fica em `ai_messages.payload` (sem texto das conversas nos logs).
- `ai_conversations.agent` tem CHECK; o chat usa `financeiro`.
- Pendentes de decisão: restringir `profiles` (hoje legível por qualquer usuário logado, por causa da Comunidade); CSP de scripts/conexões; limite de tentativas global (hoje em memória por instância); revisão de Auth no painel.

## Pagamentos (Asaas) — adicionado em 21/12/2026
- Chave da API e `ASAAS_WEBHOOK_TOKEN` só em segredos do servidor. O webhook responde 503 sem o token, compara com `timingSafeEqual`, limita o corpo a 50 KB e **relê o pagamento na API do Asaas** antes de liberar qualquer plano (um aviso forjado não libera nada). Só libera se o valor pago for o preço do plano; idempotente por pagamento.
- CPF/CNPJ fica em `app_metadata` do Supabase Auth (somente o servidor escreve; o usuário não edita pelo navegador), é pedido uma vez, mostrado mascarado e bloqueado contra uso em outra conta. Troca só pelo suporte.
- Excluir a conta cancela antes a assinatura no Asaas; se o cancelamento falhar, a exclusão para e pede nova tentativa (ninguém é cobrado depois de sair).
- Limite de tentativas: contratar 5/10 min, reembolso 3/h, cancelar 5/10 min, pesquisa na web da IA 15/h.
- Pendente no painel: domínio próprio estável para a URL do webhook; ativar a fila do Asaas e alertas de falha.
