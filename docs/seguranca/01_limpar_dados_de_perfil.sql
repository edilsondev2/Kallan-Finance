-- LGPD: o app não pede mais cidade, "sobre você" e área de atuação.
-- Este script APAGA esses três campos de quem já preencheu (o nome e a foto ficam).
-- Rode no SQL Editor do Supabase, uma vez, depois de conferir a contagem abaixo.

-- 1) Quantos perfis têm algum desses dados (só leitura):
select count(*) as perfis_com_dado
from public.profiles
where city is not null or bio is not null or segment is not null;

-- 2) Limpeza (descomente para executar):
-- update public.profiles set city = null, bio = null, segment = null
-- where city is not null or bio is not null or segment is not null;

-- 3) Opcional, mais tarde: remover as colunas de vez (irreversível; o código atual já não usa).
-- alter table public.profiles drop column city, drop column bio, drop column segment;
