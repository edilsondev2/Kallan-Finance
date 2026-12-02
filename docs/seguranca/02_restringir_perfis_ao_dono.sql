-- Hoje qualquer usuário logado lê nome e foto de qualquer perfil (por causa da Comunidade).
-- Se a Comunidade NÃO for usada em produção, rode isto para cada pessoa ver só o próprio perfil.
-- Se for usada, NÃO rode: a Comunidade deixaria de mostrar nomes e fotos.
-- Reversível: para voltar, recrie a política "Profiles visible unless blocked" (migração 0003).

-- drop policy if exists "Profiles visible unless blocked" on public.profiles;
-- create policy "Profiles visible to owner only" on public.profiles
--   for select to authenticated using (id = auth.uid());
