# Kallan Compra Inteligente

Busca de ofertas dentro do chat da Kallan IA. Sem tela nova, sem credencial nova.

## Como funciona
1. `detectShoppingIntent` (puro) decide se a mensagem é um pedido real de busca de produto. Perguntas sobre as finanças do próprio usuário ("cabe no orçamento?") **não** disparam busca.
2. No servidor, `product-search.server.ts` chama a **Responses API** da OpenAI com a ferramenta `web_search` (mesma `OPENAI_API_KEY` e mesmo modelo `OPENAI_CHAT_MODEL` do chat). Só o texto da pergunta atual sai do servidor: nenhum dado financeiro é enviado.
3. `sanitizeOffers` só aceita oferta cujo link (https) esteja em uma página que a busca realmente consultou, com preço numérico positivo. Frete, prazo, parcelas e imagem ficam "não verificado" se a página não confirmou.
4. O texto de análise é montado por regra (`buildAnalysis`), sem novo modelo: nunca aponta "menor custo total" se o frete não estiver confirmado em todas as ofertas.
5. Resultado salvo em `ai_messages.payload.products` (sem tabela nova); reaparece ao reabrir a conversa.

## Segurança e custo
- Só no servidor; autenticação e RLS existentes; cache por usuário (10 min) e deduplicação de buscas simultâneas.
- Cada busca conta como 1 resposta de IA do plano; se falhar, a cota é devolvida e o usuário recebe a mensagem `BUSCA_INDISPONIVEL`.
- Registro de uso em `payload` e no log `[ai-usage]`: tokens, nº de chamadas de busca, custo.
- Preço oficial (OpenAI, verificado em 2026-12): **US$ 10 por 1.000 chamadas de busca** (US$ 0,01 cada) **mais** os tokens do conteúdo buscado nas tarifas do modelo (gpt-6.2-sol: US$ 2,00 entrada / US$ 10,00 saída por 1M). Cada busca faz de 1 a 4 chamadas, então o custo é US$ 0,01–0,04 em ferramenta + tokens. O total real aparece em `cost_usd` do payload.
- Desligar: `OPENAI_WEB_SEARCH=off`.

## Limitações
- Depende de a conta OpenAI ter acesso ao `web_search` com o modelo configurado. Não foi testado com a API real.
- Imagens: lidas do `og:image` da própria página da loja e só mantidas se o endereço responder como imagem; senão o card fica sem foto.
