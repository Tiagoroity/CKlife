-- =====================================================================
-- CK Life · Painel financeiro por país — versão 2 (16/12/2026)
-- Só ACRESCENTA (coluna nova, 2 tabelas novas, função nova versão). Pode rodar de novo.
--  * país REAL da cliente: o que a Kiwify informa na venda; se não vier, o país que a
--    cliente escolheu no cadastro (contas do Brasil têm cidade brasileira). Idioma NÃO é usado.
--  * fin_gastos_ads.encargos_brl : impostos/IOF cobrados pela Meta sobre a mídia
--  * fin_saques   : saques reais da Kiwify (valor, taxa de saque e quanto caiu em R$)
--  * fin_ajustes  : impostos, reembolsos/chargebacks extras e outros custos, digitados à mão
-- =====================================================================
alter table public.fin_gastos_ads add column if not exists encargos_brl numeric(12,2) not null default 0;

create table if not exists public.fin_saques (
  id bigserial primary key,
  dia date not null,
  moeda text not null check (moeda in ('USD','EUR','BRL')),
  valor numeric(12,2) not null check (valor > 0),          -- quanto saiu do saldo, na moeda
  taxa numeric(12,2) not null default 0 check (taxa >= 0), -- taxa de saque (ex.: US$ 1)
  recebido_brl numeric(12,2),                              -- quanto caiu na conta, em R$ (confirma o câmbio)
  obs text,
  criado_por uuid default auth.uid(),
  criado timestamptz not null default now()
);
alter table public.fin_saques enable row level security;
drop policy if exists fs_ler on public.fin_saques;
create policy fs_ler on public.fin_saques for select to authenticated using (admin_ve('monetizacao'));
drop policy if exists fs_esc on public.fin_saques;
create policy fs_esc on public.fin_saques for all to authenticated using (admin_pode('monetizacao')) with check (admin_pode('monetizacao'));

create table if not exists public.fin_ajustes (
  id bigserial primary key,
  mercado text not null check (mercado in ('BR','LATAM','EUA','EUROPA')),
  inicio date not null,
  fim date not null,
  tipo text not null check (tipo in ('imposto','reembolso','outro')),
  valor_brl numeric(12,2) not null check (valor_brl >= 0),
  obs text,
  criado_por uuid default auth.uid(),
  criado timestamptz not null default now()
);
alter table public.fin_ajustes enable row level security;
drop policy if exists fa_ler on public.fin_ajustes;
create policy fa_ler on public.fin_ajustes for select to authenticated using (admin_ve('monetizacao'));
drop policy if exists fa_esc on public.fin_ajustes;
create policy fa_esc on public.fin_ajustes for all to authenticated using (admin_pode('monetizacao')) with check (admin_pode('monetizacao'));

-- país escolhido no cadastro (contas de fora: cidadeInfo.uf = código do país; contas do Brasil: cidade brasileira)
create or replace function public._fin_pais_conta(p_uid uuid) returns text language sql stable security definer set search_path = public as $$
  select case when a.cidade is not null then 'BR' else nullif(upper(a.dados -> 'cidadeInfo' ->> 'uf'), '') end from alunas a where a.id = p_uid $$;
revoke all on function public._fin_pais_conta(uuid) from public, anon, authenticated;

create or replace function public.admin_fin_paises(p_ini date, p_fim date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not admin_ve('monetizacao') then return null; end if;
  return jsonb_build_object(
    'vendas', (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('pais_conta', (select _fin_pais_conta(s.user_id) from assinaturas s where s.provider = 'kiwify' and s.external_id = f.order_id and s.user_id is not null limit 1)) order by f.aprovada_em desc), '[]')
               from fin_vendas f where f.aprovada_em::date between p_ini and p_fim),
    'cambio', (select coalesce(jsonb_agg(to_jsonb(x) - 'criado_por' order by x.dia desc), '[]') from fin_cambio x),
    'gastos', (select coalesce(jsonb_agg(to_jsonb(g) - 'criado_por' order by g.inicio desc), '[]') from fin_gastos_ads g where g.fim >= p_ini and g.inicio <= p_fim),
    'saques', (select coalesce(jsonb_agg(to_jsonb(q) - 'criado_por' order by q.dia desc), '[]') from fin_saques q where q.dia between p_ini and p_fim),
    'saques_todos', (select coalesce(jsonb_agg(jsonb_build_object('moeda', q.moeda, 'valor', q.valor, 'taxa', q.taxa, 'recebido_brl', q.recebido_brl)), '[]') from fin_saques q where q.recebido_brl is not null),
    'ajustes', (select coalesce(jsonb_agg(to_jsonb(j) - 'criado_por' order by j.inicio desc), '[]') from fin_ajustes j where j.fim >= p_ini and j.inicio <= p_fim),
    'contas', (select coalesce(jsonb_object_agg(pais, jsonb_build_object('cadastros', cad, 'pro', pro)), '{}') from (
       select coalesce(case when a.cidade is not null then 'BR' else nullif(upper(a.dados -> 'cidadeInfo' ->> 'uf'), '') end, '??') pais,
         count(*) cad,
         count(*) filter (where exists (select 1 from assinaturas s where s.user_id = a.id and s.provider = 'kiwify' and s.status in ('active','canceled','grace_period','past_due'))) pro
       from alunas a join auth.users u on u.id = a.id
       where u.created_at::date between p_ini and p_fim group by 1) z));
end $$;
revoke all on function public.admin_fin_paises(date, date) from public, anon;
grant execute on function public.admin_fin_paises(date, date) to authenticated;

select 'ok' as financeiro_paises_v2;
