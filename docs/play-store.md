# Publicar na Play Store (PWA → Android)

O app já tem `manifest.webmanifest` e ícones, então pode ser empacotado como **TWA** (Trusted Web Activity): um app Android que abre o Kallan em tela cheia.

## Caminho mais simples: PWABuilder
1. Acesse pwabuilder.com, informe a URL publicada do app e escolha **Android**.
2. Baixe o pacote (`.aab` + chave de assinatura). **Guarde a chave e a senha em local seguro: sem elas não dá para atualizar o app depois.**
3. Na Play Console: crie o app, envie o `.aab` na trilha de **teste fechado** (contas pessoais novas exigem 12 testadores por 14 dias antes de produção).
4. Digital Asset Links: publique o `assetlinks.json` em `https://SEU-DOMINIO/.well-known/assetlinks.json` com o SHA-256 da chave (o PWABuilder gera o conteúdo). Sem isso aparece a barra do navegador.

## Itens exigidos pela Play Store
- Política de privacidade com URL pública (LGPD) e formulário de "Segurança dos dados".
- Declaração de app financeiro (a Play pede informações extras para apps de finanças).
- Capturas de tela, ícone 512x512 e gráfico de recurso 1024x500.

## Atualizações
Mudanças no site chegam ao app sem nova publicação. Só gere novo `.aab` ao mudar nome, ícone ou configurações do pacote (incrementar versionCode).
