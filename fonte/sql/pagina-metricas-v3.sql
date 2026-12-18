-- CK Life · Métricas das páginas de venda · parte 3 (18/12/2026)
-- novo: carregamento do vídeo próprio (carrega = ms até o vídeo andar; travou = parou pra carregar; erro_video)
-- 1) novo evento 'libera' = a oferta travada apareceu (a pessoa assistiu até o tempo da trava)
-- 2) o painel filtra tudo por campanha / anúncio (clicar na linha da tabela)
-- 3) tempo da trava guardado em app_config (chave 'vsl'); o painel muda, a página lê
-- Pode rodar mais de uma vez.

alter table public.pagina_eventos drop constraint if exists pagina_eventos_tipo_check;
alter table public.pagina_eventos add constraint pagina_eventos_tipo_check check (tipo in ('view','scroll','play','video','tempo','cta','libera','carrega','travou','erro_video'));

insert into public.app_config (chave, valor) values ('vsl', '{"trava_seg": 100}'::jsonb) on conflict (chave) do nothing;
grant select on public.app_config to anon;

-- a página grava os eventos por aqui (vários de uma vez)
create or replace function public.pagina_evento(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb; n int := 0;
begin
  if jsonb_typeof(p) <> 'array' then p := jsonb_build_array(p); end if;
  for e in select * from jsonb_array_elements(p) loop
    n := n + 1; exit when n > 40;
    if coalesce(e->>'tipo','') not in ('view','scroll','play','video','tempo','cta','libera','carrega','travou','erro_video') then continue; end if;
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
drop function if exists public.admin_pagina_metricas(date, date, text);
create or replace function public.admin_pagina_metricas(p_ini date, p_fim date, p_pagina text, p_campanha text default null, p_anuncio text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not admin_ve('monetizacao') then return null; end if;
  with ev as (
    select e.*, (e.criado_em at time zone 'America/Sao_Paulo')::date as dia
    from pagina_eventos e
    where e.pagina = p_pagina and (e.criado_em at time zone 'America/Sao_Paulo')::date between p_ini and p_fim
  ), ses0 as (
    select sessao,
      max(dia) filter (where tipo = 'view') as dia,
      bool_or(tipo = 'view' and valor = 1) as celular,
      max(utm_campaign) as campanha, max(utm_content) as anuncio,
      max(valor) filter (where tipo = 'scroll') as scroll,
      bool_or(tipo = 'play') as play,
      max(valor) filter (where tipo = 'video') as video,
      max(valor) filter (where tipo = 'tempo') as tempo,
      bool_or(tipo = 'cta') as cta,
      bool_or(tipo = 'libera') as libera,
      max(valor) filter (where tipo = 'carrega') as carrega,
      bool_or(tipo = 'travou') as travou,
      bool_or(tipo = 'erro_video') as erro_video
    from ev group by sessao having bool_or(tipo = 'view')
  ), ses as (
    select * from ses0
    where (p_campanha is null or coalesce(campanha, '(sem campanha)') = p_campanha)
      and (p_anuncio is null or coalesce(anuncio, '') = p_anuncio)
  ), todas as (
    select coalesce(campanha, '(sem campanha)') campanha, coalesce(anuncio, '') anuncio, count(*) v, count(*) filter (where play) pl, count(*) filter (where cta) c, count(*) filter (where libera) lb
    from ses0 group by 1, 2
  )
  select jsonb_build_object(
    'visitas', (select count(*) from ses),
    'celular', (select count(*) from ses where celular),
    'plays', (select count(*) from ses where play),
    'duracao', (select max(valor) from ev where tipo = 'play' and sessao in (select sessao from ses)),
    'cliques', (select count(*) from ses where cta),
    'liberou', (select count(*) from ses where libera),
    'carrega_n', (select count(*) from ses where carrega is not null),
    'carrega_med', (select percentile_cont(0.5) within group (order by carrega) from ses where carrega is not null),
    'carrega_ate2', (select count(*) from ses where carrega <= 2000),
    'carrega_ate5', (select count(*) from ses where carrega <= 5000),
    'travaram', (select count(*) from ses where travou and carrega is not null),
    'erros_video', (select count(*) from ses where erro_video),
    'tempo_medio', (select round(avg(coalesce(tempo, 0))) from ses),
    'scroll', (select jsonb_agg(jsonb_build_object('p', p, 'n', (select count(*) from ses where coalesce(scroll, 0) >= p)) order by p) from generate_series(10, 100, 10) p),
    'video', (select jsonb_agg(jsonb_build_object('p', p, 'n', (select count(*) from ses where coalesce(video, 0) >= p)) order by p) from generate_series(10, 100, 10) p),
    'tempo', (select jsonb_agg(jsonb_build_object('s', s, 'n', (select count(*) from ses where coalesce(tempo, 0) >= s)) order by s) from unnest(array[5,10,20,30,60,90,120,180,300,600]) s),
    'botoes', (select coalesce(jsonb_agg(jsonb_build_object('botao', rotulo, 'n', n) order by n desc), '[]') from (
        select rotulo, count(distinct sessao) n from ev where tipo = 'cta' and sessao in (select sessao from ses) group by rotulo) b),
    'dias', (select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'visitas', v, 'plays', pl, 'cliques', c) order by dia desc), '[]') from (
        select dia, count(*) v, count(*) filter (where play) pl, count(*) filter (where cta) c from ses group by dia) d),
    'campanhas', (select coalesce(jsonb_agg(jsonb_build_object('campanha', campanha, 'anuncio', anuncio, 'visitas', v, 'plays', pl, 'cliques', c, 'liberou', lb) order by v desc), '[]') from todas)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_pagina_metricas(date, date, text, text, text) from public, anon;
grant execute on function public.admin_pagina_metricas(date, date, text, text, text) to authenticated;

select 'ok' as pagina_metricas_v3;
