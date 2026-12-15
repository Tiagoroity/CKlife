-- =====================================================================
-- CK Life · Painel financeiro por país (15/12/2026)
-- Só ACRESCENTA: 3 tabelas novas + funções novas. Não muda kiwify_processa,
-- não mexe em assinaturas nem em vendas do Brasil. Pode rodar de novo.
--  fin_vendas      : 1 linha por pedido Kiwify, com valor ORIGINAL (moeda da venda),
--                    taxas e líquido que a Kiwify informar, país e UTMs. Sem nome/e-mail/CPF.
--  fin_cambio      : cotação digitada no painel (é ESTIMATIVA até o saque).
--  fin_gastos_ads  : gasto com anúncios digitado à mão (marcado como manual).
-- =====================================================================
create table if not exists public.fin_vendas (
  order_id text primary key,
  produto text,
  mercado text,                 -- BR, LATAM, EUA, EUROPA (pelo produto)
  pais text,                    -- país informado pela Kiwify, quando vier
  moeda text,                   -- moeda cobrada da cliente
  bruto numeric(12,2),          -- valor cobrado, na moeda acima
  taxa_kiwify numeric(12,2),    -- taxa informada pela Kiwify (moeda em moeda_taxa)
  moeda_taxa text,
  liquido numeric(12,2),        -- valor que fica para você (settlement / my_commission)
  moeda_liquido text,
  metodo text,
  status text not null default 'aprovada' check (status in ('aprovada','reembolsada','chargeback')),
  utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text,
  aprovada_em timestamptz,
  atualizado timestamptz not null default now()
);
create index if not exists fin_vendas_dia_idx on public.fin_vendas (aprovada_em);
alter table public.fin_vendas enable row level security;
drop policy if exists fv_ler on public.fin_vendas;
create policy fv_ler on public.fin_vendas for select to authenticated using (admin_ve('monetizacao'));

create table if not exists public.fin_cambio (
  dia date not null,
  moeda text not null check (moeda in ('USD','EUR')),
  brl numeric(10,4) not null check (brl > 0),
  fonte text,
  criado_por uuid default auth.uid(),
  primary key (dia, moeda)
);
alter table public.fin_cambio enable row level security;
drop policy if exists fc_ler on public.fin_cambio;
create policy fc_ler on public.fin_cambio for select to authenticated using (admin_ve('monetizacao'));
drop policy if exists fc_esc on public.fin_cambio;
create policy fc_esc on public.fin_cambio for all to authenticated using (admin_pode('monetizacao')) with check (admin_pode('monetizacao'));

create table if not exists public.fin_gastos_ads (
  id bigserial primary key,
  mercado text not null check (mercado in ('BR','LATAM','EUA','EUROPA')),
  inicio date not null,
  fim date not null,
  valor_brl numeric(12,2) not null check (valor_brl >= 0),
  cobrado boolean not null default false,   -- true = valor da fatura real da Meta; false = orçamento/estimativa
  obs text,
  criado_por uuid default auth.uid(),
  criado timestamptz not null default now()
);
alter table public.fin_gastos_ads enable row level security;
drop policy if exists fg_ler on public.fin_gastos_ads;
create policy fg_ler on public.fin_gastos_ads for select to authenticated using (admin_ve('monetizacao'));
drop policy if exists fg_esc on public.fin_gastos_ads;
create policy fg_esc on public.fin_gastos_ads for all to authenticated using (admin_pode('monetizacao')) with check (admin_pode('monetizacao'));

-- mercado pelo produto da Kiwify
create or replace function public._fin_mercado(prod text) returns text language sql immutable as $$
  select case prod when 'ac90db60-f82c-11f1-990c-fbafe0166ad1' then 'LATAM' when '761b57c0-f833-11f1-bac7-bbcb6cb906c2' then 'EUA'
    when 'd8a1ae00-f82c-11f1-80f2-9949a3492304' then 'EUROPA' else 'BR' end $$;

-- chamada pela função da Vercel DEPOIS de kiwify_processa (só chave de serviço). Falhar aqui não afeta a venda.
create or replace function public.fin_registra(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ev text := p ->> 'webhook_event_type'; oid text := p ->> 'order_id'; c jsonb := coalesce(p -> 'Commissions', '{}'); t jsonb := coalesce(p -> 'TrackingParameters', '{}');
  prod text := coalesce(p -> 'Product' ->> 'product_id', p -> 'Product' ->> 'id', p -> 'product' ->> 'id'); st text;
begin
  if oid is null then return jsonb_build_object('ok', false); end if;
  st := case ev when 'order_approved' then 'aprovada' when 'subscription_renewed' then 'aprovada' when 'order_refunded' then 'reembolsada' when 'chargeback' then 'chargeback' end;
  if st is null then return jsonb_build_object('ok', true, 'ignorado', ev); end if;
  insert into fin_vendas as f (order_id, produto, mercado, pais, moeda, bruto, taxa_kiwify, moeda_taxa, liquido, moeda_liquido, metodo, status,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term, aprovada_em)
    values (oid, prod, _fin_mercado(prod),
      upper(nullif(coalesce(p -> 'Customer' ->> 'country', p -> 'Customer' ->> 'country_code', p ->> 'country'), '')),
      upper(coalesce(c ->> 'product_base_price_currency', c ->> 'currency', case when _fin_mercado(prod) = 'BR' then 'BRL' end)),
      _valor_kiwify(c ->> 'charge_amount'), _valor_kiwify(c ->> 'kiwify_fee'), upper(c ->> 'kiwify_fee_currency'),
      coalesce(_valor_kiwify(c ->> 'settlement_amount'), _valor_kiwify(c ->> 'my_commission')), upper(coalesce(c ->> 'settlement_amount_currency', c ->> 'currency')),
      p ->> 'payment_method', st,
      left(t ->> 'utm_source', 80), left(t ->> 'utm_medium', 80), left(t ->> 'utm_campaign', 120), left(t ->> 'utm_content', 120), left(t ->> 'utm_term', 120),
      coalesce((p ->> 'approved_date')::timestamptz, now()))
  on conflict (order_id) do update set
    status = case when excluded.status = 'aprovada' then f.status else excluded.status end,
    bruto = coalesce(f.bruto, excluded.bruto), taxa_kiwify = coalesce(f.taxa_kiwify, excluded.taxa_kiwify), liquido = coalesce(f.liquido, excluded.liquido),
    moeda = coalesce(f.moeda, excluded.moeda), moeda_taxa = coalesce(f.moeda_taxa, excluded.moeda_taxa), moeda_liquido = coalesce(f.moeda_liquido, excluded.moeda_liquido),
    pais = coalesce(f.pais, excluded.pais), utm_campaign = coalesce(f.utm_campaign, excluded.utm_campaign), atualizado = now();
  return jsonb_build_object('ok', true);
exception when others then return jsonb_build_object('ok', false, 'erro', left(sqlerrm, 200));
end $$;
revoke all on function public.fin_registra(jsonb) from public, anon, authenticated;
grant execute on function public.fin_registra(jsonb) to service_role;

-- vendas que já existiam (antes deste painel): entram com o que foi gravado; taxa/líquido ficam vazios (não inventa)
insert into public.fin_vendas (order_id, produto, mercado, moeda, bruto, status, aprovada_em)
select w.order_id, w.payload -> 'Product' ->> 'product_id', _fin_mercado(w.payload -> 'Product' ->> 'product_id'),
  case when _fin_mercado(w.payload -> 'Product' ->> 'product_id') = 'BR' then 'BRL' end, w.valor, 'aprovada', w.criado
from public.webhook_eventos w
where w.provider = 'kiwify' and w.evento in ('order_approved','subscription_renewed') and w.status = 'processado'
on conflict (order_id) do nothing;
update public.fin_vendas f set status = case w.evento when 'order_refunded' then 'reembolsada' else 'chargeback' end
from public.webhook_eventos w where w.provider = 'kiwify' and w.order_id = f.order_id and w.evento in ('order_refunded','chargeback');

-- resumo para o painel: vendas, cadastros e Pro por mercado no período
create or replace function public.admin_fin_paises(p_ini date, p_fim date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not admin_ve('monetizacao') then return null; end if;
  return jsonb_build_object(
    'vendas', (select coalesce(jsonb_agg(to_jsonb(f) order by f.aprovada_em desc), '[]') from fin_vendas f where f.aprovada_em::date between p_ini and p_fim),
    'cambio', (select coalesce(jsonb_agg(to_jsonb(x) - 'criado_por' order by x.dia desc), '[]') from fin_cambio x),
    'gastos', (select coalesce(jsonb_agg(to_jsonb(g) - 'criado_por' order by g.inicio desc), '[]') from fin_gastos_ads g where g.fim >= p_ini and g.inicio <= p_fim),
    'contas', (select coalesce(jsonb_object_agg(m, jsonb_build_object('cadastros', cad, 'pro', pro)), '{}') from (
       select case coalesce(u.raw_user_meta_data ->> 'idioma', 'pt') when 'es-la' then 'LATAM' when 'en' then 'EUA' when 'es' then 'EUROPA' else 'BR' end m,
         count(*) filter (where u.created_at::date between p_ini and p_fim) cad,
         count(*) filter (where u.created_at::date between p_ini and p_fim and exists (select 1 from assinaturas a where a.user_id = u.id and a.provider = 'kiwify' and a.status in ('active','canceled','grace_period','past_due'))) pro
       from auth.users u group by 1) z));
end $$;
revoke all on function public.admin_fin_paises(date, date) from public, anon;
grant execute on function public.admin_fin_paises(date, date) to authenticated;

select 'ok' as financeiro_paises, (select count(*) from public.fin_vendas) as vendas_importadas;
