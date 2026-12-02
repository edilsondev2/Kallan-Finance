# Passos que só você consegue fazer (precisam do seu login)

## Supabase / Lovable Cloud → Authentication
1. Providers → Email: ligar **Confirm email**.
2. Password: mínimo **10** caracteres e **Leaked password protection** (proteção contra senha vazada).
3. Rate limits: reduzir tentativas de login e de envio de e-mail.
4. Attack Protection: ligar **CAPTCHA** no cadastro (Turnstile ou hCaptcha).
5. URL Configuration: *Site URL* = domínio de produção; em *Redirect URLs* deixar só esse domínio.

## Segredos (Lovable → Cloud → Secrets)
- Remover `OPEN_FINANCE_SANDBOX` em produção.
- Trocar as credenciais da Malvo para as de produção; corrigir o nome `MALO_API_KEY_CLIENTID` se o código esperar outro (conferir em `malvo.server.ts`).
- Definir `OPENAI_API_KEY`, `OPENAI_CHAT_MODEL`, `USD_BRL_RATE`.
- Girar (gerar de novo) qualquer chave que já apareceu em chat, print ou repositório.

## Banco
- Ativar backups automáticos.
- Rodar `01_limpar_dados_de_perfil.sql` (apaga cidade/bio/segmento antigos) e, se for o caso, `02_restringir_perfis_ao_dono.sql`.

## Jurídico
- Advogado de proteção de dados revisar Termos, Política de Privacidade e contratos (Malvo, OpenAI, Supabase/Lovable). A Kallan é controladora dos dados que recebe.
