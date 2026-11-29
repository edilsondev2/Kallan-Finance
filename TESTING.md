# Roteiro de testes — Kallan Finance

Marque cada item em celular real (iPhone/Android, PWA instalado e navegador) e em desktop. Anote: aparelho, passo, o que esperava, o que aconteceu, print.

## 1. Acesso
- [ ] Abrir app deslogado: capa com 3 histórias avança sozinha, toque troca, segurar pausa.
- [ ] Criar conta → onboarding → Home. E-mail inválido / senha fraca mostram erro claro.
- [ ] Sair e entrar de novo: sem tela "Acessar conta" repetida após o K.
- [ ] Recuperar senha.
- [ ] Voltar ao app já logado: capa de retorno → K → Home direto.

## 2. Navegação e animações
- [ ] Home → Metas / Conectar / Carteira / Extrato / Perfil: sem recarregar a Home, sem travar, barra roxa fina aparece se demorar.
- [ ] Botão voltar do navegador/celular em cada tela.
- [ ] "Reduzir movimento" ligado: sem animações.

## 3. Open Finance (sandbox)
- [ ] Conectar uma instituição: sheet abre, escolher banco, ir ao sandbox, voltar ao app SEM loop.
- [ ] Contas, cartões, faturas, transações e investimentos aparecem; logos corretos.
- [ ] Conferir dados (inspetor) bate com o que o sandbox mostra (valores em reais, datas).
- [ ] Atualizar conexão; revogar conexão; reconectar.
- [ ] Sem dados demo misturados.

## 4. Telas financeiras
- [ ] Home: saldo, ocultar valores, insights, hero (fundo roxo), horários do dia.
- [ ] Extrato: busca, filtros, detalhe, logos de lojas, transferências neutras.
- [ ] Carteira, Cartões/Faturas, Metas (criar/editar/excluir/celebração), Investimentos.
- [ ] Lançamento manual: despesa, receita, transferência; editar e excluir.

## 5. Kallan Intelligence
- [ ] Pergunta por texto: etapas de consulta → resposta correta (conferir números com o Extrato).
- [ ] Microfone: pede permissão, orbe roxo enquanto ouve, para e envia; negar permissão mostra aviso; iPhone PWA pode não suportar (esperado cair no texto).
- [ ] Histórico, nova conversa, fechar com Esc/botão.

## 6. Segurança (antes de abrir ao público)
- [ ] Usuário A não vê dados do B (criar duas contas e comparar).
- [ ] Supabase Auth: confirmação de e-mail, proteção de senha vazada, limites, senha mínima 10+.
- [ ] Remover `OPEN_FINANCE_SANDBOX` e usar credenciais de produção da Malvo.
- [ ] Ver SECURITY.md.

## 7. Qualidade geral
- [ ] Sem erro no console; textos em PT-BR; nada cortado em telas pequenas (iPhone SE) e grandes.
- [ ] Modo escuro/claro; offline mostra erro amigável; sessão expirada volta ao login.
- [ ] Desempenho: abrir telas em rede 4G lenta.
