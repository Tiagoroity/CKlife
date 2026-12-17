-- 17/12/2026: o produto "30 Dias de Transformação" (avulso ou order bump) não mexe no PRO.
CREATE OR REPLACE FUNCTION public.kiwify_processa(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ev text := p ->> 'webhook_event_type'; oid text := p ->> 'order_id'; sid text := coalesce(p ->> 'subscription_id', p -> 'Subscription' ->> 'id');
  em text := lower(coalesce(p -> 'Customer' ->> 'email', p -> 'customer' ->> 'email', p ->> 'email'));
  prod text := coalesce(p -> 'Product' ->> 'product_id', p -> 'Product' ->> 'id', p -> 'product' ->> 'id');
  freq text := p -> 'Subscription' -> 'plan' ->> 'frequency';
  ate timestamptz := coalesce((p -> 'Subscription' -> 'customer_access' ->> 'access_until')::timestamptz, (p -> 'Subscription' ->> 'next_payment')::timestamptz);
  tem_acesso boolean := coalesce((p -> 'Subscription' -> 'customer_access' ->> 'has_access')::boolean, true);
  pl text; camp text; uid uuid; novo_status text; we_id bigint; v_valor numeric;
begin
  if ev is null or oid is null then return jsonb_build_object('ok', false, 'erro', 'payload sem webhook_event_type/order_id'); end if;
  -- 17/12/2026: produto que não é o CK Life PRO (ex.: "30 Dias de Transformação", vendido avulso ou como order bump)
  -- não mexe em assinatura nenhuma: só fica registrado como ignorado, com order_id próprio para não colidir com o pedido do PRO.
  if prod = '1555ecf0-f89e-11f1-806b-8f3163078839' then
    insert into webhook_eventos (provider, evento, order_id, external_id, email, payload, status, processado)
      values ('kiwify', ev, oid || ':' || prod, sid, em, p - 'Customer' - 'customer' - 'TrackingParameters' - 'Commissions', 'ignorado', now())
      on conflict (provider, order_id, evento) do nothing;
    return jsonb_build_object('ok', true, 'ignorado', '30 Dias (fora do PRO)');
  end if;
  v_valor := coalesce(_valor_kiwify(p -> 'Subscription' -> 'charges' -> 'completed' -> -1 ->> 'amount'), _valor_kiwify(p -> 'Commissions' ->> 'charge_amount'), _valor_kiwify(p -> 'Commissions' ->> 'product_base_price'));
  insert into webhook_eventos (provider, evento, order_id, external_id, email, payload)
    values ('kiwify', ev, oid, sid, em, p - 'Customer' - 'customer' - 'TrackingParameters' - 'Commissions')
    on conflict (provider, order_id, evento) do nothing returning id into we_id;
  if we_id is null then return jsonb_build_object('ok', true, 'duplicado', true); end if;
  if ev in ('billet_created','pix_created','order_rejected') then
    update webhook_eventos set status = 'ignorado', processado = now() where id = we_id; return jsonb_build_object('ok', true, 'ignorado', ev);
  end if;
  select id into pl from planos where prod is not null and (product_id = prod or prod = any(product_ids_extra)) limit 1;
  if pl is null then select id, case when product_anual = prod then 'pro_anual' else 'pro_mensal' end into camp, pl from campanhas_oferta where prod is not null and prod in (product_mensal, product_anual) limit 1; end if;
  if pl is null then pl := case when freq in ('annually','yearly','annual') then 'pro_anual' when v_valor >= 100 then 'pro_anual' else 'pro_mensal' end; end if;
  if v_valor is null and ev in ('order_approved','subscription_renewed') then v_valor := (select preco from planos where id = pl); end if;
  if prod in ('ac90db60-f82c-11f1-990c-fbafe0166ad1','d8a1ae00-f82c-11f1-80f2-9949a3492304','761b57c0-f833-11f1-bac7-bbcb6cb906c2') then v_valor := null; end if;
  if em is not null then select id into uid from alunas where lower(email) = em limit 1; end if;
  novo_status := case ev when 'order_approved' then 'active' when 'subscription_renewed' then 'active' when 'subscription_late' then case when tem_acesso then 'grace_period' else 'past_due' end
    when 'subscription_canceled' then case when tem_acesso and ate > now() then 'canceled' else 'expired' end when 'order_refunded' then 'refunded' when 'chargeback' then 'chargeback' end;
  update webhook_eventos set valor = v_valor where id = we_id;
  if novo_status is null then update webhook_eventos set status = 'ignorado', processado = now() where id = we_id; return jsonb_build_object('ok', true, 'ignorado', ev); end if;
  if ate is null then ate := case when novo_status = 'active' then now() + case when pl = 'pro_anual' then interval '366 days' else interval '32 days' end else now() end; end if;
  if novo_status in ('refunded','chargeback') then ate := now(); end if;
  if sid is not null and exists (select 1 from assinaturas where provider = 'kiwify' and external_id = sid) then
    update assinaturas set status = novo_status, fim = ate, renova_em = case when novo_status = 'active' then ate else renova_em end, plano = coalesce(pl, plano),
      preco = coalesce(v_valor, preco), user_id = coalesce(user_id, uid), email = coalesce(email, em), atualizado = now() where provider = 'kiwify' and external_id = sid;
  elsif novo_status = 'active' then
    insert into assinaturas (user_id, email, plano, provider, status, inicio, fim, renova_em, campanha, external_id, preco)
      values (uid, em, pl, 'kiwify', 'active', now(), ate, ate, camp, coalesce(sid, oid), v_valor);
  else
    update assinaturas set status = novo_status, fim = least(coalesce(fim, ate), ate), atualizado = now()
      where provider = 'kiwify' and (external_id = oid or (user_id = uid and uid is not null and status in ('active','past_due','grace_period')
        and not exists (select 1 from assinaturas x where x.provider = 'kiwify' and x.external_id = oid)));
  end if;
  if uid is not null then
    update ofertas_usuario set convertida = true where user_id = uid and novo_status = 'active' and expira > now() - interval '3 days';
    if novo_status = 'active' then update ofertas_usuario set expira = least(expira, now()) where user_id = uid and expira > now(); end if;
    insert into eventos_app (nome, user_id, props) values (case ev when 'subscription_renewed' then 'subscription_renewed' when 'order_approved' then 'subscription_started'
      when 'subscription_canceled' then 'subscription_canceled' else 'subscription_expired' end, uid, jsonb_build_object('provider', 'kiwify', 'plano', pl, 'status', novo_status));
  end if;
  update webhook_eventos set status = 'processado', processado = now(), erro = case when uid is null then 'usuária ainda sem conta com este e-mail (liga no cadastro)' end where id = we_id;
  return jsonb_build_object('ok', true, 'status', novo_status, 'plano', pl, 'usuaria', uid is not null);
exception when others then
  update webhook_eventos set status = 'erro', erro = left(sqlerrm, 300) where id = we_id;
  return jsonb_build_object('ok', false, 'erro', sqlerrm);
end $function$;
