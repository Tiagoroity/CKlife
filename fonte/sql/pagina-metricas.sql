-- CK Life · Métricas das páginas de venda (cklife.com.br/vsl e /oferta) · 18/12/2026
-- O que mede (sem nome, e-mail, IP ou qualquer dado pessoal; só um código aleatório por visita):
--   view    = abriu a página            valor = 1 se for celular, 0 se computador
--   scroll  = rolou até X% da página     valor = 10, 20 … 100
--   play    = deu play no vídeo          valor = duração do vídeo em segundos
--   video   = assistiu até X% do vídeo   valor = 10, 20 … 100
--   tempo   = ficou X segundos na página valor = 5, 10, 20, 30, 60, 90, 120, 180, 300, 600
--   cta     = tocou num botão de compra  rotulo = qual botão
-- Pode rodar mais de uma vez. Só cria coisa nova; não mexe em nada que já existe.

create table if not exists public.pagina_eventos (
  id bigserial primary key,
  criado_em timestamptz not null default now(),
  pagina text not null,
  sessao text not null,
  tipo text not null check (tipo in ('view','scroll','play','video','tempo','cta')),
  valor int not null default 0,
  rotulo text not null default '',
  utm_source text,
  utm_campaign text,
  utm_content text
);
create unique index if not exists pagina_eventos_unico on public.pagina_eventos (sessao, tipo, valor, rotulo);
create index if not exists pagina_eventos_dia on public.pagina_eventos (pagina, criado_em);
alter table public.pagina_eventos enable row level security;
-- sem políticas: ninguém lê nem escreve direto na tabela, só pelas funções abaixo
revoke all on public.pagina_eventos from anon, authenticated;

-- a página grava os eventos por aqui (vários de uma vez)
create or replace function public.pagina_evento(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb; n int := 0;
begin
  if jsonb_typeof(p) <> 'array' then p := jsonb_build_array(p); end if;
  for e in select * from jsonb_array_elements(p) loop
    n := n + 1; exit when n > 40;
    if coalesce(e->>'tipo','') not in ('view','scroll','play','video','tempo','cta') then continue; end if;
    if length(coalesce(e->>'sessao','')) < 8 or length(e->>'sessao') > 40 then continue; end if;
    if coalesce(e->>'pagina','') !~ '^[a-z0-9_-]{1,30}$' then continue; end if;
    insert into pagina_eventos (pagina, sessao, tipo, valor, rotulo, utm_source, utm_campaign, utm_content)
    values (e->>'pagina', e->>'sessao', e->>'tipo',
            greatest(0, least(100000, coalesce((e->>'valor')::numeric, 0)::int)),
            left(coalesce(e->>'rotulo',''), 40),
            nullif(left(coalesce(e->>'utm_source',''), 120), ''),
            nullif(left(coalesce(e->>'utm_campaign',''), 120), ''),
            nullif(left(coalesce(e->>'utm_content',''), 120), ''))
    on conflict do nothing;
  end loop;
exception when others then
  return; -- uma medição com problema nunca atrapalha a página
end $$;
revoke all on function public.pagina_evento(jsonb) from public;
grant execute on function public.pagina_evento(jsonb) to anon, authenticated;

-- painel: números do período (datas no horário de Brasília)
create or replace function public.admin_pagina_metricas(p_ini date, p_fim date, p_pagina text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not admin_ve('monetizacao') then return null; end if;
  with ev as (
    select e.*, (e.criado_em at time zone 'America/Sao_Paulo')::date as dia
    from pagina_eventos e
    where e.pagina = p_pagina and (e.criado_em at time zone 'America/Sao_Paulo')::date between p_ini and p_fim
  ), ses as (
    select sessao,
      max(dia) filter (where tipo = 'view') as dia,
      bool_or(tipo = 'view' and valor = 1) as celular,
      max(utm_campaign) as campanha, max(utm_content) as anuncio,
      max(valor) filter (where tipo = 'scroll') as scroll,
      bool_or(tipo = 'play') as play,
      max(valor) filter (where tipo = 'video') as video,
      max(valor) filter (where tipo = 'tempo') as tempo,
      bool_or(tipo = 'cta') as cta
    from ev group by sessao having bool_or(tipo = 'view')
  )
  select jsonb_build_object(
    'visitas', (select count(*) from ses),
    'celular', (select count(*) from ses where celular),
    'plays', (select count(*) from ses where play),
    'duracao', (select max(valor) from ev where tipo = 'play'),
    'cliques', (select count(*) from ses where cta),
    'tempo_medio', (select round(avg(coalesce(tempo, 0))) from ses),
    'scroll', (select jsonb_agg(jsonb_build_object('p', p, 'n', (select count(*) from ses where coalesce(scroll, 0) >= p)) order by p) from generate_series(10, 100, 10) p),
    'video', (select jsonb_agg(jsonb_build_object('p', p, 'n', (select count(*) from ses where coalesce(video, 0) >= p)) order by p) from generate_series(10, 100, 10) p),
    'tempo', (select jsonb_agg(jsonb_build_object('s', s, 'n', (select count(*) from ses where coalesce(tempo, 0) >= s)) order by s) from unnest(array[5,10,20,30,60,90,120,180,300,600]) s),
    'botoes', (select coalesce(jsonb_agg(jsonb_build_object('botao', rotulo, 'n', n) order by n desc), '[]') from (
        select rotulo, count(distinct sessao) n from ev where tipo = 'cta' and sessao in (select sessao from ses) group by rotulo) b),
    'dias', (select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'visitas', v, 'plays', pl, 'cliques', c) order by dia desc), '[]') from (
        select dia, count(*) v, count(*) filter (where play) pl, count(*) filter (where cta) c from ses group by dia) d),
    'campanhas', (select coalesce(jsonb_agg(jsonb_build_object('campanha', campanha, 'anuncio', anuncio, 'visitas', v, 'plays', pl, 'cliques', c) order by v desc), '[]') from (
        select coalesce(campanha, '(sem campanha)') campanha, coalesce(anuncio, '') anuncio, count(*) v, count(*) filter (where play) pl, count(*) filter (where cta) c
        from ses group by 1, 2) k)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_pagina_metricas(date, date, text) from public, anon;
grant execute on function public.admin_pagina_metricas(date, date, text) to authenticated;

select 'ok' as pagina_metricas;
