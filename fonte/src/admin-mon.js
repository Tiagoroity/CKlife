
/* ===================== Painel · MONETIZAÇÃO, VERIFICAÇÕES, EXERCÍCIOS (voz), CIDADES ===================== */
AIC.monetizacao = '<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>';
AIC.verificacoes = '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>';
SECOES.push(["monetizacao", "Monetização"], ["verificacoes", "Verificações"]);
GRUPOS.splice(1, 0, ["Monetização", ["monetizacao"]]);
GRUPOS.forEach(g => { if(g[0] === "Social e moderação" && !g[1].includes("verificacoes")) g[1].push("verificacoes"); });
const MON_SUB = [["geral","Visão geral"],["planos","Planos"],["assinaturas","Assinaturas"],["trials","Trials"],["ofertas","Ofertas"],["recursos","Recursos Free/Pro"],["receitas","Receitas Free/Pro"],["paises","Vendas por país"],["pagina","Página de vendas"],["webhooks","Pagamentos/Webhooks"],["config","Configurações"]];
let MONA = "geral";
const ST_ASS = { trialing: "Teste", active: "Ativa", past_due: "Pagamento pendente", grace_period: "Carência", canceled: "Cancelada (até o fim)", expired: "Expirada", refunded: "Reembolsada", chargeback: "Chargeback" };
const PROV = { trial: "Teste", kiwify: "Kiwify", apple: "Apple", google: "Google", manual: "Manual", promocao: "Promoção", legado: "Legado" };
const brlA = v => "R$ " + Number(v || 0).toFixed(2).replace(".", ",");
function vMonetizacao(){
  $("adm-main").innerHTML = `<div class="head"><div><h1>Monetização</h1><p class="muted">CK Life Free, teste de 7 dias e CK Life Pro. O acesso Pro é decidido no servidor (nunca pelo app).</p></div></div>
    <div class="chips scroll seg-sub">${MON_SUB.map(([k, n]) => `<button class="chip" data-mo="${k}" aria-pressed="${MONA === k}">${n}</button>`).join("")}</div><div id="mo-b"><div class="card">Carregando…</div></div>`;
  $("adm-main").querySelectorAll("[data-mo]").forEach(b => b.onclick = () => { MONA = b.dataset.mo; vMonetizacao(); });
  if(!SB2()) return $("mo-b").innerHTML = `<div class="card">Funciona no app oficial, com o banco conectado.</div>`;
  ({ geral: moGeral, planos: moPlanos, assinaturas: moAssin, trials: moTrials, ofertas: moOfertas, recursos: moRecursos, receitas: moReceitas, paises: moPaises, pagina: moPagina, webhooks: moWebhooks, config: moConfig })[MONA]().catch(e => { const b = $("mo-b"); if(b) b.innerHTML = semBanco(e).replace("seguranca.sql", "monetizacao.sql"); });
}
const MB = () => $("mo-b");
async function moGeral(){
  const r = await sq(SB2().rpc("admin_monetizacao_resumo")); if(!r) return MB().innerHTML = `<div class="card">Seu acesso não inclui Monetização.</div>`;
  /* contas de teste (nome com "teste") saem destes números também */
  try{ if(!PLU) await (async () => { const a = await SB2().rpc("admin_planos_usuarias"); if(!a.error && a.data) PLU = a.data; })();
    DB().users.filter(u => ehTeste(u) && !u.admin && !u.soAdmin).forEach(u => { const c = catPlano(u); if(c === "gratis" && r.free > 0) r.free--; else if(c === "teste" && r.trial > 0) r.trial--; else if((c === "pago" || c === "cortesia") && r.pro > 0) r.pro--; });
  }catch(e){}
  const conv = r.trials_30d ? Math.round(100 * r.trial_convertidos / Math.max(1, r.trials_30d + r.trial_convertidos)) : 0;
  MB().innerHTML = `<div class="grid g4">${kpi("Free", int(r.free), "", "alunos", 1)}${kpi("Em teste", int(r.trial), `${int(r.trial_termina_hoje)} terminam hoje · ${int(r.trial_termina_48h)} em 48h`)}${kpi("Pro", int(r.pro), `${int(r.mensais)} mensais · ${int(r.anuais)} anuais`)}${kpi("Teste → Pro", conv + "%", `${int(r.trial_convertidos)} converteram`)}</div>
    <div class="grid g4">${kpi("Receita bruta (30 dias)", brlA(r.receita_bruta_30d), "valor cobrado pela Kiwify, antes de taxas (não é lucro)", "financeiro")}${kpi("Cancelamentos (30d)", int(r.cancelamentos_30d))}${kpi("Pagamento pendente", int(r.past_due))}${kpi("Reembolsos · chargebacks", `${int(r.reembolsos_30d)} · ${int(r.chargebacks_30d)}`)}</div>
    <div class="grid g2"><div class="card"><h3>Ofertas</h3><div class="tbl"><table><thead><tr><th>Campanha</th><th>Ofertas</th><th>Impressões</th><th>Cliques</th><th>Checkout</th><th>Conversões</th></tr></thead><tbody>${(r.ofertas || []).map(o => `<tr><td>${esc(o.campanha)}</td><td class="num">${int(o.ofertas)}</td><td class="num">${int(o.impressoes)}</td><td class="num">${int(o.cliques)}</td><td class="num">${int(o.checkouts)}</td><td class="num">${int(o.conversoes)}</td></tr>`).join("") || `<tr><td colspan="6" class="empty">Sem ofertas ainda.</td></tr>`}</tbody></table></div></div>
    <div class="card"><h3>Pro por cidade</h3>${Object.entries(r.pro_por_cidade || {}).map(([c, n]) => `<p style="margin:4px 0">${esc((DB().cidades.find(x => String(x.id) === c) || {}).nome || "Sem cidade")} · <b>${int(n)}</b></p>`).join("") || `<p class="muted">Sem assinantes ainda.</p>`}</div></div>`;
}
async function moPlanos(){
  const L = await sq(SB2().from("planos").select("*").order("ordem"));
  MB().innerHTML = `<p class="muted" style="font-size:13px">Preço, produto e link de checkout num lugar só. O "12x" só aparece quando você marcar que o checkout realmente permite o parcelamento sem mudar o valor.</p>
    <div class="tbl"><table><thead><tr><th>Plano</th><th>Preço</th><th>Parcelas</th><th>Provider</th><th>Produto</th><th>Checkout</th><th>Ativo</th><th></th></tr></thead><tbody>${L.map(p => `<tr><td><b>${esc(p.nome)}</b><br><small class="muted">${esc(p.id)}</small></td><td class="num">${brlA(p.preco)}${p.periodo === "ano" ? "/ano" : p.periodo === "mes" ? "/mês" : ""}</td><td>${p.parcelas ? `${p.parcelas}x ${brlA(p.parcela_valor)} ${p.parcelamento ? "✓" : "(oculto)"}` : "-"}</td><td>${esc(PROV[p.provider] || p.provider)}</td><td><small>${esc(p.product_id || "—")}</small></td><td>${p.checkout_url ? `<span class="st ok">configurado</span>` : p.periodo === "gratis" ? "-" : `<span class="st warn">falta</span>`}</td><td>${p.ativo ? "sim" : "não"}</td><td><button class="btn btn-line btn-sm needs-edit" data-pp="${p.id}">Editar</button></td></tr>`).join("")}</tbody></table></div>`;
  MB().querySelectorAll("[data-pp]").forEach(b => b.onclick = () => { const p = L.find(x => x.id === b.dataset.pp);
    modal("Plano · " + p.nome, `<div class="formgrid"><div class="field"><label for="pp-n">Nome</label><input class="input" id="pp-n" value="${esc(p.nome)}"></div><div class="field"><label for="pp-v">Preço (R$)</label><input class="input num" id="pp-v" value="${esc(p.preco)}"></div>
      <div class="field"><label for="pp-pa">Parcelas</label><input class="input num" id="pp-pa" value="${esc(p.parcelas || "")}"></div><div class="field"><label for="pp-pv">Valor da parcela</label><input class="input num" id="pp-pv" value="${esc(p.parcela_valor || "")}"></div>
      <label class="field xf-chk"><input type="checkbox" id="pp-pc" ${p.parcelamento ? "checked" : ""}> O checkout permite esse parcelamento</label><label class="field xf-chk"><input type="checkbox" id="pp-at" ${p.ativo ? "checked" : ""}> Ativo</label>
      <div class="field"><label for="pp-pr">Provider</label><select class="input" id="pp-pr">${Object.entries(PROV).filter(([k]) => ["kiwify","apple","google","manual"].includes(k)).map(([k, n]) => `<option value="${k}" ${p.provider === k ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      <div class="field"><label for="pp-id">ID do produto no provider</label><input class="input" id="pp-id" value="${esc(p.product_id || "")}"></div>
      <div class="field full"><label for="pp-u">Link do checkout</label><input class="input" id="pp-u" value="${esc(p.checkout_url || "")}" placeholder="https://pay.kiwify.com.br/..."></div>
      <div class="field full"><label for="pp-b">Benefícios (um por linha)</label><textarea class="input" id="pp-b">${esc((p.beneficios || []).join("\n"))}</textarea></div></div><button class="btn btn-accent" id="pp-ok">Salvar</button>`);
    $("pp-ok").onclick = async () => { const n = s => s === "" ? null : +String(s).replace(",", ".");
      const d = { nome: val("pp-n"), preco: n(val("pp-v")) || 0, parcelas: n(val("pp-pa")), parcela_valor: n(val("pp-pv")), parcelamento: $("pp-pc").checked, ativo: $("pp-at").checked, provider: val("pp-pr"), product_id: val("pp-id") || null, checkout_url: val("pp-u") || null, beneficios: val("pp-b").split("\n").map(x => x.trim()).filter(Boolean), atualizado: new Date().toISOString() };
      if(d.checkout_url && !/^https:\/\//.test(d.checkout_url)) return toast("O checkout precisa começar com https://");
      try{ await sq(SB2().from("planos").update(d).eq("id", p.id)); fechar(); toast("Plano salvo (registrado na auditoria)"); moPlanos(); }catch(e){ toast("Sem permissão"); } }; });
}
let MOQ = "";
async function moAssin(){
  const L = await sq(SB2().from("assinaturas").select("*").order("atualizado", { ascending: false }).limit(300));
  const nomes = {}; DB().users.forEach(u => nomes[u.id] = u);
  const V = MOQ ? L.filter(a => ((nomes[a.user_id] || {}).nome + " " + (a.email || "") + " " + (a.external_id || "")).toLowerCase().includes(MOQ.toLowerCase())) : L;
  MB().innerHTML = `<div class="toolbar"><input class="input" id="ma-q" placeholder="Buscar nome, e-mail ou ID externo" value="${esc(MOQ)}" style="max-width:320px"><button class="btn btn-accent btn-sm needs-edit" id="ma-dar">+ Conceder Pro</button></div>
    <div class="tbl"><table><thead><tr><th>Usuária</th><th>Plano</th><th>Status</th><th>Provider</th><th>Início</th><th>Fim / renovação</th><th>Campanha</th><th>ID externo</th><th></th></tr></thead><tbody>
    ${V.map(a => `<tr><td><b>${esc((nomes[a.user_id] || {}).nome || "—")}</b><br><small class="muted">${esc(a.email || "")}</small></td><td>${esc(a.plano)}</td><td><span class="st ${["active","trialing"].includes(a.status) ? "ok" : "warn"}">${ST_ASS[a.status] || a.status}</span></td><td>${PROV[a.provider] || a.provider}</td><td>${brD(String(a.inicio).slice(0, 10))}</td><td>${a.fim ? brD(String(a.fim).slice(0, 10)) : "-"}</td><td><small>${esc(a.campanha || "")}</small></td><td><small>${esc(a.external_id || "")}</small></td><td>${new Date(a.fim) > new Date() && a.status !== "trialing" ? `<button class="btn btn-line btn-sm needs-edit" data-rm="${a.id}">Remover</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="9" class="empty">Nenhuma assinatura.</td></tr>`}</tbody></table></div>`;
  let tq; $("ma-q").oninput = e => { clearTimeout(tq); tq = setTimeout(() => { MOQ = e.target.value; moAssin(); }, 350); };
  const dar = $("ma-dar"); if(dar) dar.onclick = () => {
    modal("Conceder CK Life Pro", `<div class="formgrid"><div class="field full"><label for="cp-u">Usuária (e-mail)</label><input class="input" id="cp-u" list="cp-ul"><datalist id="cp-ul">${DB().users.filter(u => !u.exemplo).map(u => `<option value="${esc(u.email)}">${esc(u.nome)}</option>`).join("")}</datalist></div>
      <div class="field"><label for="cp-d">Período</label><select class="input" id="cp-d">${[[7,"7 dias"],[30,"30 dias"],[90,"90 dias"],[365,"1 ano"],[0,"Personalizado"]].map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select></div><div class="field"><label for="cp-x">Dias (personalizado)</label><input class="input num" id="cp-x"></div>
      <div class="field full"><label for="cp-m">Motivo (obrigatório, fica na auditoria)</label><input class="input" id="cp-m" maxlength="200"></div></div><button class="btn btn-accent" id="cp-ok">Conceder</button>`);
    $("cp-ok").onclick = async () => { const u = DB().users.find(x => (x.email || "").toLowerCase() === val("cp-u").toLowerCase()); if(!u) return toast("Usuária não encontrada"); const dias = +val("cp-d") || +val("cp-x"); if(!dias) return toast("Informe o período"); if(!val("cp-m")) return toast("Informe o motivo");
      try{ await sq(SB2().rpc("admin_conceder_pro", { p_user: u.id, p_dias: dias, p_motivo: val("cp-m") })); fechar(); toast(`Pro concedido por ${dias} dias`); moAssin(); }catch(e){ toast(e.message || "Sem permissão"); } }; };
  MB().querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { const m = prompt("Motivo para remover o Pro (fica na auditoria):"); if(!m) return; try{ await sq(SB2().rpc("admin_remover_pro", { p_assinatura: b.dataset.rm, p_motivo: m })); toast("Pro removido"); moAssin(); }catch(e){ toast("Sem permissão"); } });
}
async function moTrials(){
  const L = await sq(SB2().from("assinaturas").select("*").in("provider", ["trial","promocao"]).order("fim", { ascending: true }).limit(300));
  const nomes = {}; DB().users.forEach(u => nomes[u.id] = u), ag = Date.now();
  MB().innerHTML = `<div class="card"><b>Teste automático: 7 dias de Pro para toda NOVA usuária</b><p class="muted" style="margin:6px 0 0;font-size:13px">Sem cartão. Controlado pelo servidor. Usuárias antigas não ganham teste automático; para uma campanha, use o botão abaixo.</p>
    <button class="btn btn-line btn-sm needs-edit" id="mt-ex" style="margin-top:10px">Conceder 7 dias Pro para usuárias existentes…</button></div>
    <div class="tbl"><table><thead><tr><th>Usuária</th><th>Tipo</th><th>Começou</th><th>Termina</th><th>Situação</th></tr></thead><tbody>${L.map(a => { const f = new Date(a.fim).getTime(); return `<tr><td>${esc((nomes[a.user_id] || {}).nome || a.email || "")}</td><td>${PROV[a.provider]}</td><td>${brD(String(a.inicio).slice(0, 10))}</td><td>${brD(String(a.fim).slice(0, 10))}</td><td>${f < ag ? `<span class="st off">terminou</span>` : f - ag < 864e5 ? `<span class="st warn">termina hoje</span>` : f - ag < 1728e5 ? `<span class="st warn">termina em 48h</span>` : `<span class="st ok">ativo</span>`}</td></tr>`; }).join("") || `<tr><td colspan="5" class="empty">Nenhum teste ainda.</td></tr>`}</tbody></table></div>`;
  const ex = $("mt-ex"); if(ex) ex.onclick = async () => { const m = prompt("Motivo da campanha (fica na auditoria):"); if(!m) return; if(!confirm("Dar 7 dias de Pro para todas as usuárias que hoje não têm Pro?")) return;
    try{ const n = await sq(SB2().rpc("admin_trial_existentes", { p_dias: 7, p_motivo: m })); toast(`${n} usuárias receberam 7 dias de Pro`); moTrials(); }catch(e){ toast("Sem permissão"); } };
}
async function moOfertas(){
  const L = await sq(SB2().from("campanhas_oferta").select("*").order("prioridade", { ascending: false }));
  MB().innerHTML = `<div class="toolbar"><button class="btn btn-accent btn-sm needs-edit" id="mf-novo">+ Nova campanha</button></div><p class="muted" style="font-size:13px">Teste: oferta no dia 5, por 48 horas reais. Free: oferta só em momentos naturais (treino concluído, recurso Pro…), com intervalo de ${esc("15")} dias e limite por período (Configurações). Campanhas se alternam para não parecer promoção eterna.</p>
    <div class="tbl"><table><thead><tr><th>Campanha</th><th>Público</th><th>Mensal promo</th><th>Anual promo</th><th>Duração</th><th>Checkout</th><th>Ativa</th><th></th></tr></thead><tbody>${L.map(c => `<tr><td><b>${esc(c.titulo)}</b><br><small class="muted">${esc(c.id)}</small></td><td>${c.publico}</td><td>${c.preco_mensal_promo ? brlA(c.preco_mensal_promo) + ` × ${c.meses_promo || 12} meses` : "-"}</td><td>${c.preco_anual_promo ? brlA(c.preco_anual_promo) : "-"}</td><td>${c.duracao_horas}h</td><td>${c.checkout_mensal_url && c.checkout_anual_url ? `<span class="st ok">ok</span>` : `<span class="st warn">falta</span>`}</td><td>${c.ativo ? "sim" : "não"}</td><td><button class="btn btn-line btn-sm needs-edit" data-mf="${esc(c.id)}">Editar</button></td></tr>`).join("")}</tbody></table></div>`;
  const form = c => { const x = c || { publico: "free", duracao_horas: 48, ativo: true, prioridade: 10, max_impressoes: 6, provider: "kiwify", meses_promo: 12 };
    const F2 = [["titulo","Título"],["subtitulo","Subtítulo"],["mensagem","Mensagem"],["preco_mensal_promo","Mensal promocional (R$)"],["meses_promo","Meses no preço promocional"],["preco_anual_promo","Anual promocional (R$)"],["parcelas_anual","Parcelas do anual"],["parcela_anual_valor","Valor da parcela anual"],["duracao_horas","Duração (horas)"],["prioridade","Prioridade"],["max_impressoes","Máximo de impressões"],["product_mensal","Produto mensal (provider)"],["product_anual","Produto anual (provider)"],["checkout_mensal_url","Checkout mensal"],["checkout_anual_url","Checkout anual"]];
    modal(c ? "Editar campanha" : "Nova campanha", `<div class="formgrid">${c ? "" : `<div class="field"><label for="mf-id">ID (sem espaço)</label><input class="input" id="mf-id"></div>`}<div class="field"><label for="mf-pub">Público</label><select class="input" id="mf-pub">${[["trial","Em teste (dia 5)"],["free","Free"],["todos","Todos sem Pro"]].map(([k, n]) => `<option value="${k}" ${x.publico === k ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      ${F2.map(([k, n]) => `<div class="field ${/url|mensagem|titulo/.test(k) ? "full" : ""}"><label for="mf-${k}">${n}</label><input class="input" id="mf-${k}" value="${esc(x[k] == null ? "" : x[k])}"></div>`).join("")}
      <label class="field xf-chk"><input type="checkbox" id="mf-at" ${x.ativo ? "checked" : ""}> Ativa</label></div><button class="btn btn-accent" id="mf-ok">Salvar</button>`);
    $("mf-ok").onclick = async () => { const d = { publico: val("mf-pub"), ativo: $("mf-at").checked, provider: "kiwify" }; F2.forEach(([k]) => { const v = val("mf-" + k); d[k] = v === "" ? null : /preco|valor/.test(k) ? +v.replace(",", ".") : /meses|parcelas|horas|prioridade|impressoes/.test(k) ? parseInt(v) : v; });
      if(!d.titulo) return toast("Informe o título"); if(!d.duracao_horas) d.duracao_horas = 48;
      try{ if(c) await sq(SB2().from("campanhas_oferta").update(d).eq("id", c.id)); else { const id = val("mf-id").toLowerCase().replace(/[^a-z0-9-]+/g, "-"); if(!id) return toast("Informe o ID"); await sq(SB2().from("campanhas_oferta").insert({ id, nome: d.titulo, ...d })); } fechar(); toast("Campanha salva"); moOfertas(); }catch(e){ toast("Sem permissão ou dados inválidos"); } }; };
  const nv = $("mf-novo"); if(nv) nv.onclick = () => form();
  MB().querySelectorAll("[data-mf]").forEach(b => b.onclick = () => form(L.find(c => c.id === b.dataset.mf)));
}
async function moRecursos(){
  const L = await sq(SB2().from("recursos").select("*").order("ordem"));
  MB().innerHTML = `<p class="muted" style="font-size:13px">Defina o que é Free e o que é Pro. O app e o banco usam esta mesma tabela. Nunca são bloqueados: privacidade, termos, exportar dados, excluir conta, denunciar, bloquear, segurança e sair.</p>
    <div class="tbl"><table><thead><tr><th>Recurso</th><th>Free</th><th>Teste</th><th>Pro</th><th>Limite Free</th><th>Limite Pro</th><th>Ativo</th></tr></thead><tbody>${L.map(r => `<tr><td><b>${esc(r.nome)}</b><br><small class="muted">${esc(r.descricao || r.id)}</small></td>${["free","trial","pro"].map(k => `<td><input type="checkbox" class="needs-edit" data-rc="${r.id}" data-k="${k}" ${r[k] ? "checked" : ""}></td>`).join("")}<td><input class="input num needs-edit" style="width:70px" data-rl="${r.id}" data-k="limite_free" value="${r.limite_free ?? ""}"></td><td><input class="input num needs-edit" style="width:70px" data-rl="${r.id}" data-k="limite_pro" value="${r.limite_pro ?? ""}"></td><td><input type="checkbox" class="needs-edit" data-rc="${r.id}" data-k="ativo" ${r.ativo ? "checked" : ""}></td></tr>`).join("")}</tbody></table></div>`;
  MB().querySelectorAll("[data-rc]").forEach(c => c.onchange = async () => { try{ await sq(SB2().from("recursos").update({ [c.dataset.k]: c.checked }).eq("id", c.dataset.rc)); toast("Salvo"); }catch(e){ c.checked = !c.checked; toast("Sem permissão"); } });
  MB().querySelectorAll("[data-rl]").forEach(c => c.onchange = async () => { try{ await sq(SB2().from("recursos").update({ [c.dataset.k]: c.value === "" ? null : parseInt(c.value) }).eq("id", c.dataset.rl)); toast("Salvo"); }catch(e){ toast("Sem permissão"); } });
}
let MRQ = "";
async function moReceitas(){
  const R = F.receitas(), pl = DB().receitasPlano || (DB().receitasPlano = {});
  const efetivo = (r, i) => pl[r.id] || (i % 3 === 0 ? "free" : "pro");
  const V = R.map((r, i) => ({ r, i })).filter(x => !MRQ || x.r.nome.toLowerCase().includes(MRQ.toLowerCase()));
  MB().innerHTML = `<div class="toolbar"><input class="input" id="mr-q" placeholder="Buscar receita" value="${esc(MRQ)}" style="max-width:260px"><span class="muted" style="font-size:13px">${R.filter((r, i) => efetivo(r, i) === "free").length} grátis · ${R.filter((r, i) => efetivo(r, i) === "pro").length} Pro</span></div>
    <div class="tbl"><table><thead><tr><th>Receita</th><th>Plano</th></tr></thead><tbody>${V.slice(0, 250).map(({ r, i }) => `<tr><td>${esc(r.nome)}</td><td><select class="input needs-edit" data-rp="${esc(r.id)}" style="max-width:120px"><option value="free" ${efetivo(r, i) === "free" ? "selected" : ""}>Free</option><option value="pro" ${efetivo(r, i) === "pro" ? "selected" : ""}>Pro</option></select></td></tr>`).join("")}</tbody></table></div>`;
  let tq; $("mr-q").oninput = e => { clearTimeout(tq); tq = setTimeout(() => { MRQ = e.target.value; moReceitas(); }, 300); };
  MB().querySelectorAll("[data-rp]").forEach(s => s.onchange = () => { pl[s.dataset.rp] = s.value; save(); toast("Salvo"); });
}
/* ---------- Vendas por país (painel financeiro internacional) · v2 16/12/2026 ----------
   País = o que a Kiwify informa na venda; se não vier, o país escolhido no cadastro. Idioma não conta.
   Câmbio: "confirmado" quando há saque com valor recebido em R$; senão "estimado" pela cotação digitada.
   Mídia, encargos, impostos, reembolsos e saques são digitados à mão (marcados como manuais). */
let FP = { dias: 30, mercado: "todos" };
const FP_M = { BR: "🇧🇷 Brasil (R$)", LATAM: "🇵🇾 Paraguai/LatAm (US$)", EUA: "🇺🇸 EUA (US$)", EUROPA: "🇪🇺 Europa (€)" };
const FP_P = { BR: "Brasil", PY: "Paraguai", US: "EUA", ES: "Espanha", AR: "Argentina", UY: "Uruguai", BO: "Bolívia", CL: "Chile", PE: "Peru", CO: "Colômbia", EC: "Equador", VE: "Venezuela", MX: "México", CA: "Canadá", GB: "Reino Unido", AU: "Austrália", IE: "Irlanda", NZ: "Nova Zelândia", PT: "Portugal", XX: "Outro país", "??": "Sem país informado" };
const fpMo = (v, m) => v == null || v === "" || isNaN(v) ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: m || "BRL" });
const fpX = v => v == null || !isFinite(v) ? "—" : v.toFixed(2).replace(".", ",") + "x";
async function moPaises(){
  const fim = today(), ini = addD(fim, -(FP.dias - 1));
  const r = await sq(SB2().rpc("admin_fin_paises", { p_ini: ini, p_fim: fim })); if(!r) return MB().innerHTML = `<div class="card">Seu acesso não inclui Monetização.</div>`;
  /* câmbio: confirmado pelos saques (recebido em R$ ÷ valor líquido sacado) ou estimado pela cotação */
  const cot = m => { if(m === "BRL" || !m) return { v: 1, ok: true };
    const S = (r.saques_todos || []).filter(s => s.moeda === m && +s.recebido_brl > 0), base = S.reduce((a, s) => a + (+s.valor - +s.taxa), 0);
    if(base > 0) return { v: S.reduce((a, s) => a + +s.recebido_brl, 0) / base, ok: true };
    const c = (r.cambio || []).find(x => x.moeda === m); return c ? { v: +c.brl, ok: false } : { v: null, ok: false }; };
  const V = (r.vendas || []), okV = v => v.status === "aprovada";
  /* custo de saque em R$, repartido entre os mercados da mesma moeda pelo líquido de cada um */
  const saqueBRL = m => (r.saques || []).filter(s => s.moeda === m).reduce((a, s) => a + +s.taxa * (cot(m).v || 0), 0);
  const lin = Object.keys(FP_M).filter(m => FP.mercado === "todos" || FP.mercado === m).map(m => {
    const L = V.filter(v => v.mercado === m), ok = L.filter(okV), moeda = (ok[0] || L[0] || {}).moeda || (m === "BR" ? "BRL" : m === "EUROPA" ? "EUR" : "USD");
    const soma = k => ok.reduce((s, v) => s + (+v[k] || 0), 0), semTaxa = ok.some(v => v.liquido == null), c = cot(moeda);
    const bruto = soma("bruto"), liq = soma("liquido"), brutoBRL = !ok.length ? 0 : c.v ? bruto * c.v : null, liqBRL = ok.length && !semTaxa && c.v ? liq * c.v : (ok.length ? null : 0);
    const mesmaMoeda = V.filter(v => okV(v) && (v.moeda_liquido || v.moeda) === moeda).reduce((s, v) => s + (+v.liquido || 0), 0);
    const saque = moeda === "BRL" ? 0 : (mesmaMoeda ? saqueBRL(moeda) * (liq / mesmaMoeda) : 0);
    const G = (r.gastos || []).filter(g => g.mercado === m), midia = G.reduce((s, g) => s + +g.valor_brl, 0), enc = G.reduce((s, g) => s + (+g.encargos_brl || 0), 0);
    const A = (r.ajustes || []).filter(j => j.mercado === m), aj = t => A.filter(j => j.tipo === t).reduce((s, j) => s + +j.valor_brl, 0);
    const imp = aj("imposto"), reemb = aj("reembolso"), outro = aj("outro"), custoMidia = midia + enc;
    const margem = liqBRL == null ? null : liqBRL - saque - imp - reemb - outro - custoMidia;
    return { m, moeda, n: ok.length, reembN: L.length - ok.length, bruto, liq, semTaxa, c, brutoBRL, liqBRL, saque, midia, enc, imp, reemb, outro, custoMidia, margem, gReal: G.length && G.every(g => g.cobrado) };
  });
  const T = lin.reduce((a, l) => ({ n: a.n + l.n, midia: a.midia + l.midia, enc: a.enc + l.enc, bruto: a.bruto == null || l.brutoBRL == null ? null : a.bruto + l.brutoBRL, liq: a.liq == null || l.liqBRL == null ? null : a.liq + l.liqBRL, margem: a.margem == null || l.margem == null ? null : a.margem + l.margem }), { n: 0, midia: 0, enc: 0, bruto: 0, liq: 0, margem: 0 });
  const tc = T.midia + T.enc;
  /* clientes por país real */
  const paisV = v => v.pais || v.pais_conta || "??";
  const P = {}; Object.entries(r.contas || {}).forEach(([p, c]) => P[p] = { cad: +c.cadastros, pro: +c.pro, vendas: 0 });
  V.filter(okV).forEach(v => { const p = paisV(v); (P[p] = P[p] || { cad: 0, pro: 0, vendas: 0 }).vendas++; });
  const est = l => l.c.ok ? "" : ` <small title="câmbio estimado">est.</small>`;
  MB().innerHTML = `<div class="toolbar">${[7, 30, 90, 365].map(d => `<button class="chip" data-fpd="${d}" aria-pressed="${FP.dias === d}">${d} dias</button>`).join("")}
      <select class="input" id="fp-m" style="max-width:220px"><option value="todos">Todas as ofertas</option>${Object.entries(FP_M).map(([k, t]) => `<option value="${k}" ${FP.mercado === k ? "selected" : ""}>${t}</option>`).join("")}</select></div>
    <div class="grid g4">${kpi("Vendas aprovadas", int(T.n), `${brD(ini)} a hoje`)}${kpi("Receita bruta em R$", T.bruto == null ? "—" : money(T.bruto), "antes das taxas")}${kpi("Líquido Kiwify em R$", T.liq == null ? "—" : money(T.liq), "depois das taxas da Kiwify")}${kpi("Margem de contribuição", T.margem == null ? "—" : money(T.margem), "líquido − saques − impostos − reembolsos − mídia com encargos")}</div>
    <div class="grid g4">${kpi("Mídia", money(T.midia), "valor dos anúncios (manual)")}${kpi("Mídia com encargos", money(tc), "mídia + impostos/IOF da Meta")}${kpi("ROAS bruto", fpX(tc && T.bruto != null ? T.bruto / tc : null), "receita bruta ÷ mídia com encargos")}${kpi("Retorno após taxas", fpX(tc && T.liq != null ? T.liq / tc : null), "líquido Kiwify ÷ mídia com encargos")}</div>
    <h3 style="margin:14px 0 6px">Por oferta (moeda da venda)</h3>
    <div class="tbl"><table><thead><tr><th>Oferta</th><th>Vendas</th><th>Reemb./CB</th><th>Bruto (moeda)</th><th>Líquido (moeda)</th><th>Bruto R$</th><th>Líquido R$</th><th>Saques R$</th><th>Impostos</th><th>Reembolsos</th><th>Mídia</th><th>Encargos</th><th>CPA mídia</th><th>CPA c/ encargos</th><th>ROAS bruto</th><th>Retorno após taxas</th><th>Margem</th></tr></thead><tbody>
    ${lin.map(l => `<tr><td><b>${FP_M[l.m]}</b></td><td class="num">${int(l.n)}</td><td class="num">${int(l.reembN)}</td><td class="num">${fpMo(l.bruto, l.moeda)}</td><td class="num">${l.semTaxa ? "—" : fpMo(l.liq, l.moeda)}</td>
      <td class="num">${l.brutoBRL == null ? (l.n ? "<small>sem cotação</small>" : "—") : money(l.brutoBRL) + est(l)}</td><td class="num">${l.liqBRL == null ? "—" : money(l.liqBRL) + est(l)}</td><td class="num">${l.saque ? money(l.saque) : "—"}</td><td class="num">${l.imp ? money(l.imp) : "—"}</td><td class="num">${l.reemb ? money(l.reemb) : "—"}</td>
      <td class="num">${l.midia ? money(l.midia) + (l.gReal ? "" : " <small>(orç.)</small>") : "—"}</td><td class="num">${l.enc ? money(l.enc) : "—"}</td><td class="num">${l.midia && l.n ? money(l.midia / l.n) : "—"}</td><td class="num">${l.custoMidia && l.n ? money(l.custoMidia / l.n) : "—"}</td>
      <td class="num">${fpX(l.custoMidia && l.brutoBRL != null ? l.brutoBRL / l.custoMidia : null)}</td><td class="num">${fpX(l.custoMidia && l.liqBRL != null ? l.liqBRL / l.custoMidia : null)}</td><td class="num">${l.margem == null ? "—" : money(l.margem)}</td></tr>`).join("")}
    </tbody></table></div>
    <h3 style="margin:14px 0 6px">Clientes por país (país real)</h3>
    <div class="tbl"><table><thead><tr><th>País</th><th>Cadastros no período</th><th>Viraram Pro</th><th>Cadastro → Pro</th><th>Vendas no período</th></tr></thead><tbody>
    ${Object.entries(P).sort((a, b) => (b[1].vendas - a[1].vendas) || (b[1].cad - a[1].cad)).map(([p, x]) => `<tr><td>${esc(FP_P[p] || p)}</td><td class="num">${int(x.cad)}</td><td class="num">${int(x.pro)}</td><td class="num">${x.cad ? ngPct(x.pro, x.cad) + "%" : "—"}</td><td class="num">${int(x.vendas)}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">Sem cadastros ou vendas no período.</td></tr>`}
    </tbody></table></div>
    <p class="hint">"—" = dado que ainda não existe (ex.: vendas antigas sem taxa informada). "est." = convertido pela cotação digitada; vira confirmado quando você lança um saque com o valor recebido em R$. País: o da venda (Kiwify) ou, se não vier, o escolhido no cadastro; contas de teste entram na contagem.</p>
    <div class="grid g2">
    <div class="card"><h3>Gasto com anúncios (manual)</h3><p class="muted" style="font-size:13px">Mídia = valor dos anúncios. Encargos = impostos/IOF que a Meta soma na fatura. Marque "fatura" só para valores cobrados de verdade.</p>
      <div class="toolbar needs-edit" style="flex-wrap:wrap"><select class="input" id="fg-m">${Object.entries(FP_M).map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select><input class="input" type="date" id="fg-i" title="início"><input class="input" type="date" id="fg-f" title="fim"><input class="input num" id="fg-v" placeholder="mídia R$" inputmode="decimal" style="max-width:100px"><input class="input num" id="fg-e" placeholder="encargos R$" inputmode="decimal" style="max-width:110px"><label style="font-size:13px"><input type="checkbox" id="fg-c"> fatura</label><input class="input" id="fg-o" placeholder="obs." style="max-width:140px"><button class="btn btn-accent btn-sm" id="fg-s">Lançar</button></div>
      ${(r.gastos || []).map(g => `<p style="margin:4px 0">${FP_M[g.mercado]} · ${brD(g.inicio)}–${brD(g.fim)} · <b>${money(g.valor_brl)}</b>${+g.encargos_brl ? ` + ${money(g.encargos_brl)} encargos` : ""} <span class="st ${g.cobrado ? "ok" : "warn"}">${g.cobrado ? "fatura" : "orçamento"}</span> <small class="muted">${esc(g.obs || "")}</small> <button class="btn btn-line btn-sm needs-edit" data-fgx="${g.id}">apagar</button></p>`).join("") || `<p class="muted">Nenhum gasto lançado neste período.</p>`}</div>
    <div class="card"><h3>Impostos, reembolsos e outros (manual)</h3><p class="muted" style="font-size:13px">Reembolsos feitos na Kiwify já saem das vendas sozinhos; use aqui só custos extras (ex.: tarifa de chargeback).</p>
      <div class="toolbar needs-edit" style="flex-wrap:wrap"><select class="input" id="fa-m">${Object.entries(FP_M).map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select><select class="input" id="fa-t"><option value="imposto">Imposto</option><option value="reembolso">Reembolso/chargeback</option><option value="outro">Outro custo</option></select><input class="input" type="date" id="fa-i"><input class="input" type="date" id="fa-f"><input class="input num" id="fa-v" placeholder="R$" inputmode="decimal" style="max-width:100px"><input class="input" id="fa-o" placeholder="obs." style="max-width:140px"><button class="btn btn-accent btn-sm" id="fa-s">Lançar</button></div>
      ${(r.ajustes || []).map(j => `<p style="margin:4px 0">${FP_M[j.mercado]} · ${j.tipo} · ${brD(j.inicio)}–${brD(j.fim)} · <b>${money(j.valor_brl)}</b> <small class="muted">${esc(j.obs || "")}</small> <button class="btn btn-line btn-sm needs-edit" data-fax="${j.id}">apagar</button></p>`).join("") || `<p class="muted">Nada lançado neste período.</p>`}</div>
    <div class="card"><h3>Saques da Kiwify</h3><p class="muted" style="font-size:13px">Lance cada saque: valor sacado, taxa (internacional: US$ 1) e quanto caiu em R$. Isso confirma o câmbio real.</p>
      <div class="toolbar needs-edit" style="flex-wrap:wrap"><input class="input" type="date" id="fs-d" value="${today()}"><select class="input" id="fs-m"><option>USD</option><option>EUR</option><option>BRL</option></select><input class="input num" id="fs-v" placeholder="valor sacado" inputmode="decimal" style="max-width:110px"><input class="input num" id="fs-t" placeholder="taxa" value="1" inputmode="decimal" style="max-width:70px"><input class="input num" id="fs-r" placeholder="recebido R$" inputmode="decimal" style="max-width:110px"><button class="btn btn-accent btn-sm" id="fs-s">Lançar</button></div>
      ${(r.saques || []).map(q => `<p style="margin:4px 0">${brD(q.dia)} · ${fpMo(q.valor, q.moeda)} (taxa ${fpMo(q.taxa, q.moeda)}) → <b>${q.recebido_brl ? money(q.recebido_brl) : "—"}</b> <button class="btn btn-line btn-sm needs-edit" data-fsx="${q.id}">apagar</button></p>`).join("") || `<p class="muted">Nenhum saque lançado neste período.</p>`}</div>
    <div class="card"><h3>Cotação (estimativa)</h3><p class="muted" style="font-size:13px">Usada só enquanto não houver saque com valor recebido.</p>
      <div class="toolbar needs-edit"><input class="input" type="date" id="fc-d" value="${today()}"><select class="input" id="fc-m"><option>USD</option><option>EUR</option></select><input class="input num" id="fc-v" placeholder="R$ por 1" inputmode="decimal" style="max-width:110px"><input class="input" id="fc-f" placeholder="fonte (ex.: BCB)" style="max-width:150px"><button class="btn btn-accent btn-sm" id="fc-s">Salvar</button></div>
      ${(r.cambio || []).slice(0, 6).map(c => `<p style="margin:4px 0">${brD(c.dia)} · 1 ${c.moeda} = <b>${money(c.brl)}</b> <small class="muted">${esc(c.fonte || "")}</small></p>`).join("") || `<p class="muted">Nenhuma cotação lançada.</p>`}</div></div>
    <div class="card"><h3>Vendas do período</h3><div class="tbl"><table><thead><tr><th>Quando</th><th>Oferta</th><th>País</th><th>Valor</th><th>Taxa Kiwify</th><th>Líquido</th><th>Status</th><th>Campanha · anúncio</th></tr></thead><tbody>
      ${V.filter(v => FP.mercado === "todos" || v.mercado === FP.mercado).map(v => `<tr><td class="num">${new Date(v.aprovada_em).toLocaleString("pt-BR")}</td><td>${FP_M[v.mercado] || v.mercado}</td><td>${esc(FP_P[paisV(v)] || paisV(v))}${v.pais ? "" : v.pais_conta ? ` <small>(cadastro)</small>` : ""}</td><td class="num">${fpMo(v.bruto, v.moeda)}</td><td class="num">${fpMo(v.taxa_kiwify, v.moeda_taxa || v.moeda)}</td><td class="num">${fpMo(v.liquido, v.moeda_liquido || v.moeda)}</td><td><span class="st ${v.status === "aprovada" ? "ok" : "bad"}">${v.status}</span></td><td><small>${esc([v.utm_campaign, v.utm_content].filter(Boolean).join(" · ") || "—")}</small></td></tr>`).join("") || `<tr><td colspan="8" class="empty">Nenhuma venda no período.</td></tr>`}
    </tbody></table></div></div>`;
  MB().querySelectorAll("[data-fpd]").forEach(b => b.onclick = () => { FP.dias = +b.dataset.fpd; moPaises(); });
  $("fp-m").onchange = e => { FP.mercado = e.target.value; moPaises(); };
  const num = id => { const t = String(val(id)).trim(); return t === "" ? NaN : +t.replace(/\./g, t.includes(",") ? "" : ".").replace(",", "."); };
  const grava = async (p, msg) => { try{ await sq(p); toast(msg); moPaises(); }catch(e){ toast("Sem permissão"); } };
  $("fc-s").onclick = () => { const v = num("fc-v"); if(!(v > 0)) return toast("Digite a cotação"); grava(SB2().from("fin_cambio").upsert({ dia: val("fc-d"), moeda: val("fc-m"), brl: v, fonte: val("fc-f") || null }), "Cotação salva"); };
  $("fg-s").onclick = () => { const v = num("fg-v"), e = num("fg-e"); if(!(v >= 0) || !val("fg-i") || !val("fg-f")) return toast("Preencha datas e valor"); grava(SB2().from("fin_gastos_ads").insert({ mercado: val("fg-m"), inicio: val("fg-i"), fim: val("fg-f"), valor_brl: v, encargos_brl: e >= 0 ? e : 0, cobrado: $("fg-c").checked, obs: val("fg-o") || null }), "Gasto lançado"); };
  $("fa-s").onclick = () => { const v = num("fa-v"); if(!(v >= 0) || !val("fa-i") || !val("fa-f")) return toast("Preencha datas e valor"); grava(SB2().from("fin_ajustes").insert({ mercado: val("fa-m"), tipo: val("fa-t"), inicio: val("fa-i"), fim: val("fa-f"), valor_brl: v, obs: val("fa-o") || null }), "Lançado"); };
  $("fs-s").onclick = () => { const v = num("fs-v"), t = num("fs-t"), rb = num("fs-r"); if(!(v > 0)) return toast("Digite o valor sacado"); grava(SB2().from("fin_saques").insert({ dia: val("fs-d"), moeda: val("fs-m"), valor: v, taxa: t >= 0 ? t : 0, recebido_brl: rb > 0 ? rb : null }), "Saque lançado"); };
  const apaga = (sel, tab) => MB().querySelectorAll(`[${sel}]`).forEach(b => b.onclick = async () => { if(!confirm("Apagar este lançamento?")) return; grava(SB2().from(tab).delete().eq("id", b.getAttribute(sel)), "Apagado"); });
  apaga("data-fgx", "fin_gastos_ads"); apaga("data-fax", "fin_ajustes"); apaga("data-fsx", "fin_saques");
}
async function moWebhooks(){
  const L = await sq(SB2().from("webhook_eventos").select("id,provider,evento,order_id,external_id,email,status,erro,valor,criado,processado").order("criado", { ascending: false }).limit(150));
  let cfg = null; try{ cfg = await (await fetch("/api/kiwify-webhook")).json(); }catch(e){}
  MB().innerHTML = `<div class="card"><b>Endpoint Kiwify:</b> <code>${esc(location.origin)}/api/kiwify-webhook</code> · ${cfg ? (cfg.configurado ? `<span class="st ok">configurado</span>` : `<span class="st warn">faltam variáveis na Vercel (KIWIFY_TOKEN e SUPABASE_SERVICE_ROLE_KEY)</span>`) : "-"}
    <p class="muted" style="font-size:13px;margin:6px 0 0">Assinatura HMAC-SHA1 conferida em cada evento; eventos repetidos são ignorados (idempotência). Nenhum segredo é mostrado aqui. Para conferir uma venda, use o painel da Kiwify (Ver logs → reenviar).</p></div>
    <div class="tbl"><table><thead><tr><th>Quando</th><th>Provider</th><th>Evento</th><th>Pedido</th><th>Assinatura</th><th>Valor</th><th>Status</th><th>Erro</th></tr></thead><tbody>${L.map(w => `<tr><td class="num">${new Date(w.criado).toLocaleString("pt-BR")}</td><td>${esc(w.provider)}</td><td><b>${esc(w.evento)}</b></td><td><small>${esc(w.order_id)}</small></td><td><small>${esc(w.external_id || "")}</small></td><td>${w.valor ? brlA(w.valor) : "-"}</td><td><span class="st ${w.status === "processado" ? "ok" : w.status === "erro" ? "bad" : "off"}">${w.status}</span></td><td class="wrapcell"><small>${esc(w.erro || "")}</small></td></tr>`).join("") || `<tr><td colspan="8" class="empty">Nenhum evento recebido ainda.</td></tr>`}</tbody></table></div>`;
}
async function moConfig(){
  const L = await sq(SB2().from("app_config").select("*").order("chave"));
  const ff = DB().config.filtrosFree || ["original", "natural", "glow", "vivo"];
  const mon = (L.find(x => x.chave === "monetizacao") || {}).valor || {}, adDias = mon.ads_free_days ?? 30;
  MB().innerHTML = `<div class="card ad-cfg"><h3>📣 Anúncios para alunas gratuitas</h3>
    <p class="muted" style="font-size:13px;margin:0 0 10px">Quem está no teste grátis ou no Pro <b>nunca</b> vê anúncio. Para quem é gratuita, escolha depois de quantos dias do cadastro os anúncios começam (0 = na hora).</p>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><input class="input" id="ad-dias" type="number" min="0" max="365" value="${esc(String(adDias))}" style="max-width:110px"><span class="muted">dias depois do cadastro</span><button class="btn btn-accent btn-sm" id="ad-dias-ok">Salvar</button></div>
    <p class="hint" style="margin:10px 0 0">Frequência: no máximo 1 anúncio por tela, nos lugares escolhidos em cada anúncio (Início, Feed ou Explorar), revezando entre os anúncios ativos. Nunca no treino, no chat ou em telas de segurança. A aluna vê a mudança ao abrir o app de novo.</p></div>
    <div class="tbl"><table><thead><tr><th>Configuração</th><th>Valor</th><th></th></tr></thead><tbody>${L.map(c => `<tr><td><b>${esc(c.chave)}</b><br><small class="muted">${{ monetizacao: "Teste, anúncios, ofertas", treino_voz: "Explicação por voz dos exercícios", video: "Limites de vídeo" }[c.chave] || ""}</small></td><td><code style="white-space:pre-wrap;font-size:12px">${esc(JSON.stringify(c.valor, null, 1))}</code></td><td><button class="btn btn-line btn-sm needs-edit" data-ac="${esc(c.chave)}">Editar</button></td></tr>`).join("")}</tbody></table></div>
    <div class="card"><h3>Programas grátis</h3><p class="muted" style="font-size:13px">Os demais programas ficam no Pro. Quem estava num programa Pro e voltou ao Free usa o programa grátis do seu objetivo; o progresso fica guardado.</p><div class="chips">${F.PLANOS.map(p => `<label class="chip"><input type="checkbox" data-pg="${p.id}" ${(DB().config.programasFree || ["comecando","hiit","gluteos","mobilidade"]).includes(p.id) ? "checked" : ""}> ${esc(p.nome)}</label>`).join("")}</div></div>
    <div class="card"><h3>Filtros grátis</h3><p class="muted" style="font-size:13px">Os outros filtros e a maquiagem ficam no Pro.</p><div class="chips">${["original","natural","glow","rosado","dourado","suave","vivo","pb"].map(k => `<label class="chip"><input type="checkbox" data-ff="${k}" ${ff.includes(k) ? "checked" : ""}> ${k}</label>`).join("")}</div></div>`;
  const adOk = $("ad-dias-ok"); if(adOk) adOk.onclick = async () => { const n = Math.max(0, Math.min(365, parseInt(val("ad-dias"), 10) || 0)); const row = L.find(x => x.chave === "monetizacao"); if(!row) return toast("Configuração de monetização não encontrada");
    try{ await sq(SB2().from("app_config").update({ valor: Object.assign({}, row.valor, { ads_free_days: n }), atualizado: new Date().toISOString() }).eq("chave", "monetizacao")); toast(n ? `Salvo: anúncios a partir de ${n} dia(s) do cadastro` : "Salvo: anúncios logo depois do teste grátis"); moConfig(); }catch(e){ toast("Sem permissão"); } };
  MB().querySelectorAll("[data-pg]").forEach(c => c.onchange = () => { const s = new Set(DB().config.programasFree || ["comecando","hiit","gluteos","mobilidade"]); c.checked ? s.add(c.dataset.pg) : s.delete(c.dataset.pg); DB().config.programasFree = [...s]; save(); toast("Salvo"); });
  MB().querySelectorAll("[data-ff]").forEach(c => c.onchange = () => { const s = new Set(DB().config.filtrosFree || ff); c.checked ? s.add(c.dataset.ff) : s.delete(c.dataset.ff); DB().config.filtrosFree = [...s]; save(); toast("Salvo"); });
  MB().querySelectorAll("[data-ac]").forEach(b => b.onclick = () => { const c = L.find(x => x.chave === b.dataset.ac);
    modal("Configuração · " + c.chave, `<textarea class="input" id="ac-v" style="font-family:monospace;min-height:220px">${esc(JSON.stringify(c.valor, null, 2))}</textarea><button class="btn btn-accent" id="ac-ok" style="margin-top:10px">Salvar</button>`);
    $("ac-ok").onclick = async () => { let v; try{ v = JSON.parse(val("ac-v")); }catch(e){ return toast("JSON inválido"); } try{ await sq(SB2().from("app_config").update({ valor: v, atualizado: new Date().toISOString() }).eq("chave", c.chave)); if(c.chave === "treino_voz"){ DB().config.treinoVoz = v; save(); } fechar(); toast("Salvo e registrado"); moConfig(); }catch(e){ toast("Sem permissão"); } }; });
}

/* ---------- Verificações (selo azul) ---------- */
let VFA = "pending";
async function vVerificacoes(){
  $("adm-main").innerHTML = `<div class="head"><div><h1>Verificações</h1><p class="muted">Selo azul = pessoa real verificada. Pagamento NÃO dá selo. A selfie é privada e nunca aparece no perfil.</p></div></div>
    <div class="chips">${[["pending","Pendentes"],["needs_review","Nova análise"],["verified","Aprovadas"],["rejected","Recusadas"],["revoked","Revogadas"]].map(([k, n]) => `<button class="chip" data-vf="${k}" aria-pressed="${VFA === k}">${n}</button>`).join("")}</div><div id="vf-b"><div class="card">Carregando…</div></div>`;
  $("adm-main").querySelectorAll("[data-vf]").forEach(b => b.onclick = () => { VFA = b.dataset.vf; vVerificacoes(); });
  if(!SB2()) return;
  let L; try{ L = await sq(SB2().from("verificacoes").select("*").eq("status", VFA).order("criado", { ascending: false }).limit(200)); }catch(e){ return $("vf-b").innerHTML = semBanco(e).replace("seguranca.sql", "monetizacao.sql"); }
  const nomes = {}; DB().users.forEach(u => nomes[u.id] = u);
  const urls = await Promise.all(L.map(v => v.selfie ? SB2().storage.from("social").createSignedUrl(v.selfie, 300).then(r => r.data && r.data.signedUrl, () => null) : null));
  $("vf-b").innerHTML = L.length ? `<div class="vf-grade">${L.map((v, i) => `<div class="card vf-it"><div class="vf-foto">${urls[i] ? `<img src="${esc(urls[i])}" alt="Selfie de verificação">` : `<span class="muted">Sem selfie ainda</span>`}</div><b>${esc((nomes[v.user_id] || {}).nome || "")}</b><small class="muted">Código esperado na foto: <b>${esc(v.codigo || "")}</b> · ${new Date(v.criado).toLocaleDateString("pt-BR")}</small>${v.motivo ? `<small>Motivo: ${esc(v.motivo)}</small>` : ""}
    <div class="acts needs-edit">${v.status !== "verified" ? `<button class="btn btn-accent btn-sm" data-dv="${v.id}" data-s="verified">Aprovar</button>` : `<button class="btn btn-bad btn-sm" data-dv="${v.id}" data-s="revoked">Revogar</button>`}${v.status === "pending" || v.status === "needs_review" ? `<button class="btn btn-line btn-sm" data-dv="${v.id}" data-s="needs_review">Pedir nova foto</button><button class="btn btn-bad btn-sm" data-dv="${v.id}" data-s="rejected">Recusar</button>` : ""}</div></div>`).join("")}</div>` : `<div class="card empty">Nada aqui.</div>`;
  $("vf-b").querySelectorAll("[data-dv]").forEach(b => b.onclick = async () => { const s = b.dataset.s; const m = s === "verified" ? null : prompt("Motivo (obrigatório):"); if(s !== "verified" && !m) return;
    try{ await sq(SB2().rpc("verificacao_decidir", { p_id: b.dataset.dv, p_status: s, p_motivo: m })); toast("Feito e registrado"); vVerificacoes(); }catch(e){ toast(e.message || "Sem permissão"); } });
}

/* ---------- Exercícios: explicação por voz, status e teste de áudio ---------- */
const ST_EX = { rascunho: "Rascunho", revisar: "Revisar", publicado: "Publicado" };
const falaAdmin = t => { try{ speechSynthesis.cancel(); const v = speechSynthesis.getVoices().filter(x => /pt-BR|pt_BR/i.test(x.lang)), pref = ["luciana","francisca","fernanda","vitória","thalita","camila","google português do brasil","maria"].map(n => v.find(x => x.name.toLowerCase().includes(n))).find(Boolean) || v[0];
  const u = new SpeechSynthesisUtterance(t); u.lang = "pt-BR"; if(pref) u.voice = pref; u.rate = ((DB().config.treinoVoz || {}).velocidade) || 1; speechSynthesis.speak(u); return true; }catch(e){ return false; } };
function vExerciciosVoz(){
  const L = F.exercicios(), extras = new Set((DB().exercExtras || []).map(x => x.id));
  const valido = e => (e.passos || []).length >= 1;
  $("adm-main").innerHTML = `<div class="head"><div><h1>Exercícios</h1><p class="muted">${L.length} exercícios. Antes de cada exercício o app explica por voz e por escrito como fazer, usando exatamente o texto daqui.</p></div><button class="btn btn-accent needs-edit" id="ex-new">+ Novo exercício</button></div>
    ${L.some(e => !valido(e)) ? `<div class="card" style="background:var(--warn-soft)"><b>⚠️ ${L.filter(e => !valido(e)).length} exercício(s) sem instrução válida</b></div>` : ""}
    <div class="tbl"><table><thead><tr><th></th><th>Exercício</th><th>Grupo</th><th>Explicação</th><th>Status</th><th></th></tr></thead><tbody>${L.map(e => `<tr><td><span class="exn th" style="width:44px;height:44px;display:block">${window.BONECO.thumb(e, "f")}</span></td><td><b>${esc(e.nome)}</b><br><small class="muted">${extras.has(e.id) ? "Criado no painel" : "Catálogo CK Life"}</small></td><td>${esc(e.grupo)}</td><td>${valido(e) ? (e.voz ? `<span class="st ok">revisada</span>` : `<span class="st ok">automática do passo a passo</span>`) : `<span class="st bad">falta instrução</span>`}</td><td><span class="st ${(e.status || "publicado") === "publicado" ? "ok" : "warn"}">${ST_EX[e.status || "publicado"]}</span></td><td><button class="btn btn-line btn-sm" data-xo="${esc(e.id)}">🔊</button> <button class="btn btn-line btn-sm needs-edit" data-xe="${esc(e.id)}">Editar</button></td></tr>`).join("")}</tbody></table></div>`;
  $("adm-main").querySelectorAll("[data-xo]").forEach(b => b.onclick = () => { const e = F.exercicios().find(x => x.id === b.dataset.xo); if(!falaAdmin(window.CKVOZ.texto(e))) toast("Este navegador não tem voz"); });
  $("adm-main").querySelectorAll("[data-xe]").forEach(b => b.onclick = () => formExVoz(F.exercicios().find(x => x.id === b.dataset.xe)));
  const n = $("ex-new"); if(n) n.onclick = () => formExVoz(null);
}
function formExVoz(e){
  const extra = !e || (DB().exercExtras || []).some(x => x.id === e.id), x = e || { nome: "", grupo: "Pernas", equip: "", passos: [], erros: [], resp: "", status: "rascunho" };
  const ta = (id, l, v, ph) => `<div class="field full"><label for="${id}">${l}</label><textarea class="input" id="${id}" ${ph ? `placeholder="${esc(ph)}"` : ""}>${esc(v || "")}</textarea></div>`;
  modal(e ? "Editar exercício" : "Novo exercício", `<div class="formgrid"><div class="field full"><label for="xv-n">Nome</label><input class="input" id="xv-n" value="${esc(x.nome)}"></div>
    ${ta("xv-d", "Descrição", x.descricao)}<div class="field"><label for="xv-g">Grupo muscular</label><input class="input" id="xv-g" value="${esc(x.grupo || "")}"></div><div class="field"><label for="xv-q">Equipamento</label><input class="input" id="xv-q" value="${esc(x.equip || "")}"></div>
    <div class="field"><label for="xv-ni">Nível</label><select class="input" id="xv-ni">${["", "Iniciante", "Intermediário", "Avançado"].map(v => `<option ${x.nivel === v ? "selected" : ""}>${v}</option>`).join("")}</select></div><div class="field"><label for="xv-o">Objetivo</label><input class="input" id="xv-o" value="${esc(x.objetivo || "")}"></div>
    ${ta("xv-p", "Instrução escrita: posição inicial e movimento (um passo por linha)", (x.passos || []).join("\n"))}
    ${ta("xv-e", "Erros comuns (um por linha)", (x.erros || []).join("\n"))}
    <div class="field full"><label for="xv-r">Respiração</label><input class="input" id="xv-r" value="${esc(x.resp || "")}"></div>
    <div class="field full"><label for="xv-s">Aviso de segurança</label><input class="input" id="xv-s" value="${esc(x.seguranca || "")}" placeholder="Se sentir dor aguda, interrompa o exercício."></div>
    ${ta("xv-v", "Texto da explicação por voz (deixe vazio para montar a partir dos campos acima)", x.voz, "")}
    <div class="field"><label for="xv-st">Status</label><select class="input" id="xv-st">${Object.entries(ST_EX).map(([k, n]) => `<option value="${k}" ${(x.status || "publicado") === k ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    <p class="muted" style="font-size:12.5px;grid-column:1/-1">Repetições, tempo e descanso são definidos em cada programa. Use orientações proporcionais, sem promessas médicas.</p></div>
    <div class="card" style="background:var(--surface-2)"><b>Prévia do que será falado</b><p id="xv-prev" style="margin:6px 0 0;font-size:14px"></p></div>
    <div id="xv-msg"></div><div class="toolbar" style="justify-content:space-between"><button class="btn btn-line" id="xv-ouvir">🔊 Testar explicação</button><button class="btn btn-accent" id="xv-ok">Salvar</button></div>`);
  const ls = id => val(id).split("\n").map(s => s.trim()).filter(Boolean);
  const dados = () => ({ nome: val("xv-n"), descricao: val("xv-d") || undefined, grupo: val("xv-g") || "Outros", equip: val("xv-q"), nivel: val("xv-ni") || undefined, objetivo: val("xv-o") || undefined, passos: ls("xv-p"), erros: ls("xv-e"), resp: val("xv-r"), seguranca: val("xv-s") || undefined, voz: val("xv-v") || undefined, status: val("xv-st") });
  const prev = () => { $("xv-prev").textContent = window.CKVOZ.texto({ ...x, ...dados() }); };
  $("mbox").querySelectorAll("input,textarea,select").forEach(i => i.addEventListener("input", prev)); prev();
  $("xv-ouvir").onclick = () => { if(!falaAdmin(window.CKVOZ.texto({ ...x, ...dados() }))) toast("Este navegador não tem voz"); };
  $("xv-ok").onclick = () => { const d = dados();
    if(!d.nome) return $("xv-msg").innerHTML = `<div class="msg msg-bad">Informe o nome.</div>`;
    if(d.status === "publicado" && !d.passos.length) return $("xv-msg").innerHTML = `<div class="msg msg-bad">Para publicar, escreva pelo menos um passo de execução.</div>`;
    if(/garantid|emagrece em|cura|100% seguro|seguro para todo/i.test([d.voz, d.descricao, d.seguranca].join(" "))) return $("xv-msg").innerHTML = `<div class="msg msg-bad">Evite promessas e afirmações médicas absolutas.</div>`;
    Object.keys(d).forEach(k => d[k] === undefined && delete d[k]);
    if(extra){ if(e) Object.assign((DB().exercExtras || []).find(y => y.id === e.id), d); else DB().exercExtras.push({ id: "x" + F.uid(), ...d }); }
    else { DB().exercAjustes = DB().exercAjustes || []; const a = DB().exercAjustes.find(y => y.id === e.id); if(a) Object.assign(a, d); else DB().exercAjustes.push({ id: e.id, ...d }); }
    save(); speechSynthesis.cancel(); fechar(); toast("Exercício salvo"); vExerciciosVoz(); };
}

/* ---------- Cidades com dados oficiais (IBGE) ---------- */
function vCidadesIBGE(){
  const db = DB(), L = db.cidades.slice().sort((a, b) => (b.populacao || 0) - (a.populacao || 0));
  $("adm-main").innerHTML = `<div class="head"><div><h1>Cidades e comunidades</h1><p class="muted">Cidades de MT com mais de 20 mil habitantes (IBGE) e "Outra cidade" para quem mora em município menor. O feed geral continua para todas.</p></div><button class="btn btn-accent needs-edit" id="cg-n">+ Nova cidade</button></div>
    <div class="tbl"><table><thead><tr><th>Cidade</th><th>UF</th><th>População</th><th>IBGE</th><th>Usuárias</th><th>Parceiros</th><th>Status</th><th></th></tr></thead><tbody>${L.map(c => `<tr><td><b>${esc(c.nome)}</b>${c.destaque ? " ★" : ""}${c.fonte ? `<br><small class="muted">${esc(c.fonte)} ${c.ano_estimativa || ""}</small>` : ""}</td><td>${esc(c.uf || "")}</td><td class="num">${c.populacao ? int(c.populacao) : "-"}</td><td class="num">${esc(c.ibge || "-")}</td><td class="num">${db.users.filter(u => +u.cidade === +c.id).length}</td><td class="num">${(db.empresas || []).filter(e => +e.cidade === +c.id).length + (db.parceiros || []).filter(p => +p.cidade === +c.id).length}</td><td><span class="st ${c.ativa ? "ok" : "off"}">${c.ativa ? "Ativa" : "Oculta"}</span></td><td><button class="btn btn-line btn-sm needs-edit" data-cg="${c.id}">Editar</button></td></tr>`).join("")}</tbody></table></div>`;
  const form = c => { const x = c || { ativa: true, uf: "MT" };
    modal(c ? "Editar cidade" : "Nova cidade", `<div class="formgrid"><div class="field"><label for="cg-nm">Nome</label><input class="input" id="cg-nm" value="${esc(x.nome || "")}"></div><div class="field"><label for="cg-uf">UF</label><input class="input" id="cg-uf" maxlength="2" value="${esc(x.uf || "")}"></div>
      <div class="field"><label for="cg-ib">Código IBGE</label><input class="input num" id="cg-ib" value="${esc(x.ibge || "")}"></div><div class="field"><label for="cg-po">População (fonte oficial)</label><input class="input num" id="cg-po" value="${esc(x.populacao || "")}"></div>
      <div class="field"><label for="cg-an">Ano da estimativa</label><input class="input num" id="cg-an" value="${esc(x.ano_estimativa || "")}"></div><div class="field"><label for="cg-fo">Fonte</label><input class="input" id="cg-fo" value="${esc(x.fonte || "")}"></div>
      <label class="field xf-chk"><input type="checkbox" id="cg-at" ${x.ativa ? "checked" : ""}> Ativa</label><label class="field xf-chk"><input type="checkbox" id="cg-de" ${x.destaque ? "checked" : ""}> Destaque</label></div>
      <p class="muted" style="font-size:12.5px">Não invente população: use o número do IBGE e informe ano e fonte.</p><button class="btn btn-accent" id="cg-ok">Salvar</button>`);
    $("cg-ok").onclick = () => { const d = { nome: val("cg-nm"), uf: val("cg-uf").toUpperCase(), ibge: val("cg-ib") || undefined, populacao: +val("cg-po") || undefined, ano_estimativa: +val("cg-an") || undefined, fonte: val("cg-fo") || undefined, ativa: $("cg-at").checked, destaque: $("cg-de").checked };
      if(!d.nome) return toast("Informe o nome"); if(d.populacao && !d.fonte) return toast("Informe a fonte da população");
      if(c){ const ant = c.nome; Object.assign(c, d); if(ant !== d.nome) F.nuvem.sb && F.nuvem.sb.rpc("auditar", { p_acao: "cidade_alterada", p_recurso: "cidades", p_alvo: ant + " → " + d.nome }); }
      else db.cidades.push({ id: d.ibge ? +d.ibge : Math.max(100, ...db.cidades.map(y => +y.id)) + 1, ...d });
      save(); fechar(); toast("Cidade salva"); vCidadesIBGE(); }; };
  const n = $("cg-n"); if(n) n.onclick = () => form();
  $("adm-main").querySelectorAll("[data-cg]").forEach(b => b.onclick = () => form(db.cidades.find(c => String(c.id) === b.dataset.cg)));
}

/* ---------- Clube CK Pro: marcar benefício como Pro, período e limite ---------- */
const formParcPro = formParc;
formParc = function(p){ formParcPro(p); const grid = $("mbox").querySelector(".formgrid"); if(!grid) return; const x = p || {};
  grid.insertAdjacentHTML("beforeend", `<label class="field xf-chk"><input type="checkbox" id="pa-pro" ${x.pro ? "checked" : ""}> <i class='ckc' aria-hidden='true'></i> Benefício do Clube CK Pro</label><div class="field"><label for="pa-ini">Início</label><input class="input" type="date" id="pa-ini" value="${esc(x.inicio || "")}"></div><div class="field"><label for="pa-lim">Limite de cupons</label><input class="input num" id="pa-lim" value="${esc(x.limite || "")}"></div>`);
  const ok = $("pa-ok"), s0 = ok.onclick; ok.onclick = () => { const extra = { pro: $("pa-pro").checked, inicio: val("pa-ini") || null, limite: +val("pa-lim") || null }; const antes = new Set(DB().parceiros.map(y => y.id)); s0(); const alvo = p || DB().parceiros.find(y => !antes.has(y.id)); if(alvo){ Object.assign(alvo, extra); save(); } }; };

/* ---------- papéis prontos novos ---------- */
const formPermMon = formPerm;
formPerm = function(u){ formPermMon(u); const box = $("mbox").querySelector("[data-papel2]"); if(!box) return;
  box.parentNode.insertAdjacentHTML("beforeend", `<button class="btn btn-line btn-sm" data-papel3="financeiro">Financeiro</button><button class="btn btn-line btn-sm" data-papel3="verificacao">Revisor de verificação</button><button class="btn btn-line btn-sm" data-papel3="conteudo">Conteúdo e exercícios</button>`);
  const P3 = { financeiro: { monetizacao: "editar", metricas: "ver", financeiro: "ver" }, verificacao: { verificacoes: "editar" }, conteudo: { exercicios: "editar", receitas: "editar", figurinhas: "editar", avisos: "editar" } };
  $("mbox").querySelectorAll("[data-papel3]").forEach(b => b.onclick = () => { const p = P3[b.dataset.papel3]; $("pm-t").checked = false; $("pm-t").onchange(); $("pm-g").querySelectorAll("select").forEach(s => s.value = p[s.dataset.k] || ""); toast("Papel aplicado. Clique em Salvar permissões."); }); };
/* ---------- Vendas e plano das alunas nas telas antigas (Resumo, Alunas, Financeiro) ---------- */
async function carregaVendasAdm(forca){
  if(!SB2() || (!forca && Date.now() - PLU_T < 60000)) return false; PLU_T = Date.now();
  try{ const [a, b] = await Promise.all([SB2().rpc("admin_planos_usuarias"), SB2().rpc("admin_vendas", { p_limite: 300 })]); if(!a.error && a.data) PLU = a.data; if(!b.error && b.data) VENDAS = b.data; return true; }catch(e){ return false; }
}
const comVendas = v => function(){ v.apply(this, arguments); const sec = SEC; carregaVendasAdm().then(ok => { if(ok && SEC === sec) v.apply(this, arguments), posVendasAdm(); }); posVendasAdm(); };
function posVendasAdm(){ if(SEC === "financeiro") blocoVendas(); }
function blocoVendas(){
  const h = document.querySelector("#adm-main .head"); if(!h || $("fi-vendas")) return;
  if(!VENDAS) return h.insertAdjacentHTML("afterend", `<div class="card" id="fi-vendas"><h3><i class='ckc' aria-hidden='true'></i> Vendas do CK Life Pro</h3><p class="muted" style="margin:6px 0 0">${SB2() ? "Carregando… (se não aparecer, seu acesso não inclui Monetização ou falta rodar o ajuste do banco)" : "Funciona no app oficial, com o banco conectado."}</p></div>`);
  const ok = VENDAS.filter(vendaOk), mes = today().slice(0, 7), tot = ok.reduce((s, v) => s + (+v.valor || 0), 0);
  const equipe = new Set((DB().users || []).filter(u => u.admin || u.soAdmin || ehTeste(u)).map(u => u.id)), ativos = PLU ? Object.entries(PLU).filter(([id, x]) => !equipe.has(id) && x.pro && !x.trial && ["kiwify", "apple", "google"].includes(x.provider)).length : 0;
  const EV = { order_approved: "Compra aprovada", subscription_renewed: "Renovação", subscription_canceled: "Cancelamento", subscription_late: "Atrasada", order_refunded: "Reembolso", chargeback: "Chargeback", pix_created: "Pix gerado", billet_created: "Boleto gerado", order_rejected: "Recusada" };
  h.insertAdjacentHTML("afterend", `<div class="card" id="fi-vendas"><div class="sec-title"><h3><i class='ckc' aria-hidden='true'></i> Vendas do CK Life Pro (Kiwify)</h3><button class="btn btn-line btn-sm" id="fv-csv">Copiar planilha</button></div>
    <div class="grid g3" style="margin:10px 0">${kpi("Vendido no mês", money(vendasMes(mes)), `${ok.filter(v => String(v.quando).slice(0, 7) === mes).length} venda(s)`)}${kpi("Assinantes Pro ativos", int(ativos))}${kpi("Total vendido", money(tot), `${ok.length} venda(s) no total`)}</div>
    <div class="tbl"><table><thead><tr><th>Quando</th><th>Aluna</th><th>Plano</th><th>Valor</th><th>Evento</th><th>Pedido</th></tr></thead><tbody>${VENDAS.filter(v => !["pix_created", "billet_created"].includes(v.evento)).slice(0, 100).map(v => `<tr><td class="num">${new Date(v.quando).toLocaleString("pt-BR")}</td><td><b>${esc(v.nome || "Sem conta ainda")}</b>${vendaEquipe(v) ? ` <span class="st off">teste da equipe · não conta</span>` : ""}<br><small class="muted">${esc(v.email || "")}</small></td><td>${v.plano === "pro_anual" ? "Anual" : v.plano === "pro_mensal" ? "Mensal" : "-"}</td><td class="num">${v.valor != null ? money(v.valor) : "-"}</td><td><span class="st ${vendaOk(v) ? "ok" : v.status === "erro" ? "bad" : "warn"}">${esc(EV[v.evento] || v.evento)}</span>${v.erro ? `<br><small class="muted">${esc(v.erro)}</small>` : ""}</td><td><small>${esc(v.pedido || "")}</small></td></tr>`).join("") || `<tr><td colspan="6" class="empty">Nenhuma venda ainda.</td></tr>`}</tbody></table></div></div>`);
  $("fv-csv").onclick = () => planilha(["Quando", "Aluna", "E-mail", "Plano", "Valor", "Evento", "Pedido"], VENDAS.map(v => [new Date(v.quando).toLocaleString("pt-BR"), v.nome || "", v.email || "", v.plano || "", v.valor != null ? String(v.valor).replace(".", ",") : "", EV[v.evento] || v.evento, v.pedido || ""]), "Vendas CK Life Pro");
}
VIEWS.resumo = comVendas(VIEWS.resumo); VIEWS.alunos = comVendas(VIEWS.alunos); VIEWS.financeiro = comVendas(VIEWS.financeiro);
VIEWS.monetizacao = vMonetizacao; VIEWS.verificacoes = vVerificacoes; VIEWS.exercicios = vExerciciosVoz; VIEWS.cidades = vCidadesIBGE;

/* ---------- Página de vendas (cklife.com.br/vsl e /oferta) · 18/12/2026 ----------
   Medição anônima feita pela própria página (assets/medir.js do site): visitas, play e quanto do vídeo,
   rolagem, tempo e botões. Uma visita = um código aleatório por aba aberta. Banco: sql/pagina-metricas.sql */
let PG = { dias: 1, pagina: "vsl", camp: null, anu: null };
const pgPct = (n, d) => d ? Math.round(100 * n / d) + "%" : "—";
const pgMin = s => { s = Math.round(s || 0); return s >= 60 ? Math.floor(s / 60) + "min " + String(s % 60).padStart(2, "0") + "s" : s + "s"; };
const pgBarras = (L, total, rot) => L.map(x => { const w = total ? Math.round(100 * x.n / total) : 0;
  return `<div style="display:grid;grid-template-columns:92px 1fr 74px;gap:10px;align-items:center;margin:6px 0;font-size:13.5px"><span>${rot(x)}</span>
    <div style="height:12px;border-radius:99px;background:var(--line,#e6e6e6);overflow:hidden"><div style="height:100%;width:${w}%;border-radius:99px;background:var(--acc,#3BAE74)"></div></div>
    <b class="num" style="text-align:right">${int(x.n)} <small class="muted">${w}%</small></b></div>`; }).join("");
/* nomes das campanhas e anúncios da Meta (a página recebe só o número/ID pelos UTMs) */
const NOMES_META = {
  "120249831067920574": "V03 · VSL · Micaela", "120249831068070574": "Vídeo cozinha (Micaela)", "120249831068090574": "Vídeo parede (Micaela)",
  "120249833542010574": "V04 · VSL livre (sem trava) · Micaela", "120249833542020574": "Vídeo cozinha (V04 livre)", "120249833542030574": "Vídeo parede (V04 livre)",
  "120249815479380574": "V02 · Micaela", "120249815479390574": "Imagem toalha branca", "120249815639180574": "Imagem toalha verde", "120249815716960574": "Vídeo frontal (Micaela)", "120249815804060574": "Vídeo de costas (Micaela)",
  "120249814404530574": "V02 · Dez 2026", "120249814404540574": "Imagem treinos em casa", "120249814629660574": "Imagem 200 alunas", "120249814940290574": "Vídeo IMG_9505", "120249815297650574": "Vídeo IMG_9506",
  "120249785442030574": "Paraguai · Validação 01", "120249785673980574": "EUA · Validação 01"
};
const nomeMeta = id => { if(!id) return id; const s = String(id); if(NOMES_META[s]) return NOMES_META[s]; return /^\d{10,}$/.test(s) ? "Nova (ID " + s.slice(-6) + ")" : s; };
const pgMin2 = s => { s = Math.max(0, Math.round(+s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
async function moPagina(){
  const fim = today(), ini = addD(fim, -(PG.dias - 1));
  const arg = { p_ini: ini, p_fim: fim, p_pagina: PG.pagina };
  if(PG.camp != null){ arg.p_campanha = PG.camp; if(PG.anu != null) arg.p_anuncio = PG.anu; }
  let r; try{ r = await sq(SB2().rpc("admin_pagina_metricas", arg)); }
  catch(e){ if(PG.camp == null) throw e; PG.camp = PG.anu = null; toast("Filtro por campanha ainda não ativado no banco (pagina-metricas-v2.sql)"); return moPagina(); }
  if(!r) return MB().innerHTML = `<div class="card">Seu acesso não inclui Monetização.</div>`;
  let trava = 100; if(PG.pagina === "vsl"){ try{ const c = await SB2().from("app_config").select("valor").eq("chave", "vsl").maybeSingle(); if(c.data && c.data.valor && c.data.valor.trava_seg != null) trava = +c.data.valor.trava_seg; }catch(e){} }
  const V = +r.visitas || 0, P = +r.plays || 0, dur = +r.duracao || 0, L = r.campanhas || [];
  const camps = [...new Set(L.map(c => c.campanha))];
  const filtros = `<div class="toolbar">${[["vsl", "Página VSL"], ["oferta", "Página /oferta"]].map(([k, n]) => `<button class="chip" data-pgp="${k}" aria-pressed="${PG.pagina === k}">${n}</button>`).join("")}
    <span style="width:12px"></span>${[[1, "Hoje"], [2, "Ontem e hoje"], [7, "7 dias"], [30, "30 dias"]].map(([d, n]) => `<button class="chip" data-pgd="${d}" aria-pressed="${PG.dias === d}">${n}</button>`).join("")}
    <span style="width:12px"></span><select id="pg-camp" class="input" style="width:auto;min-width:220px;padding:8px 10px"><option value="">Todas as campanhas</option>${(PG.camp != null && !camps.includes(PG.camp) ? [PG.camp, ...camps] : camps).map(c => `<option value="${esc(c)}"${PG.camp === c ? " selected" : ""}>${esc(nomeMeta(c))}</option>`).join("")}</select></div>
    ${PG.camp != null ? `<div class="card" style="padding:12px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;border:1px solid var(--acc,#3BAE74)"><span>Mostrando só: <b>${esc(nomeMeta(PG.camp))}</b>${PG.anu != null ? ` · <b>${esc(nomeMeta(PG.anu) || "sem anúncio")}</b>` : ""}</span><button class="btn btn-line btn-sm" id="pg-todas">Ver todas as campanhas</button></div>` : ""}
    ${PG.pagina === "vsl" ? `<div class="card" style="padding:14px 16px"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b>🔒 Trava da oferta no vídeo:</b><span>a página só mostra os botões de compra depois de</span><input id="pg-trava" class="input" style="width:90px;padding:8px 10px;text-align:center" value="${pgMin2(trava)}" inputmode="numeric" aria-label="Tempo da trava (minutos:segundos)"><span class="muted">minutos:segundos de vídeo</span><button class="btn btn-accent btn-sm needs-edit" id="pg-trava-ok">Salvar</button></div><p class="muted" style="font-size:12.5px;margin:8px 0 0">0:00 = sem trava. A mudança vale para quem abrir a página depois de salvar. Quem já liberou uma vez vê tudo direto.</p></div>` : ""}`;
  if(!V){ MB().innerHTML = filtros + `<div class="card"><h3>Nenhuma visita medida nesse período${PG.camp != null ? " para essa campanha" : ""}</h3><p class="muted">Troque o período (7 dias, 30 dias) ou escolha "Todas as campanhas". Campanhas novas só aparecem depois da primeira visita vinda do anúncio.</p></div>`; return liga(); }
  const lib = +r.liberou || 0;
  MB().innerHTML = filtros + `
    <div class="grid g4">${kpi("Visitas", int(V), `${pgPct(r.celular, V)} no celular`, "metricas", 1)}${kpi("Deram play no vídeo", int(P), `${pgPct(P, V)} das visitas`)}${PG.pagina === "vsl" ? kpi(`Chegaram em ${pgMin2(trava)} (oferta liberada)`, int(lib), `${pgPct(lib, V)} das visitas`) : kpi("Tempo médio na página", pgMin(r.tempo_medio), "com a aba aberta")}${kpi("Clicaram em comprar", int(r.cliques), `${pgPct(r.cliques, V)} das visitas`)}</div>
    ${PG.pagina === "vsl" ? `<div class="card"><h3>Carregamento do vídeo</h3>${+r.carrega_n ? `<div class="grid g4" style="margin-top:6px">${kpi("Começa a tocar em", ((+r.carrega_med || 0) / 1000).toFixed(1).replace(".", ",") + " s", "metade das visitas, desde abrir a página")}${kpi("Em até 2 segundos", pgPct(r.carrega_ate2, r.carrega_n), `${int(r.carrega_ate2)} de ${int(r.carrega_n)}`)}${kpi("Em até 5 segundos", pgPct(r.carrega_ate5, r.carrega_n), `${int(r.carrega_ate5)} de ${int(r.carrega_n)}`)}${kpi("Travou pra carregar", pgPct(r.travaram, r.carrega_n), `${int(r.travaram)} visitas${+r.erros_video ? ` · ${int(r.erros_video)} com erro` : ""}`)}</div>` : `<p class="muted">Ainda sem medida. Conta a partir das visitas depois que o vídeo passou a ficar no próprio site (18/12 à noite).</p>`}</div>` : ""}
    <div class="grid g2">
      <div class="card"><h3>Vídeo: até onde assistem</h3><p class="muted" style="font-size:13px">De quem deu play com som (${int(P)}). ${dur ? `Vídeo de ${pgMin(dur)}.` : ""}${PG.pagina === "vsl" && dur ? ` A trava (${pgMin2(trava)}) fica em ${Math.round(100 * trava / dur)}% do vídeo.` : ""}</p>${P ? pgBarras(r.video || [], P, x => `${x.p}%${dur ? ` · ${pgMin(dur * x.p / 100)}` : ""}`) : `<p class="muted">Ninguém deu play ainda.</p>`}</div>
      <div class="card"><h3>Até onde rolam a página</h3><p class="muted" style="font-size:13px">De todas as visitas (${int(V)}).</p>${pgBarras(r.scroll || [], V, x => `${x.p}% da página`)}</div>
    </div>
    <div class="grid g2">
      <div class="card"><h3>Por campanha e anúncio</h3><p class="muted" style="font-size:13px">Toque numa linha para ver os números só daquele anúncio.</p><div class="tbl"><table><thead><tr><th>Campanha · anúncio</th><th>Visitas</th><th>Play</th>${PG.pagina === "vsl" ? "<th>Liberou</th>" : ""}<th>Comprar</th></tr></thead><tbody>${L.map(c => { const on = PG.camp === c.campanha && PG.anu === c.anuncio;
        return `<tr data-pc="${esc(c.campanha)}" data-pa="${esc(c.anuncio)}" style="cursor:pointer${on ? ";background:rgba(59,174,116,.14);font-weight:600" : ""}"><td>${esc(nomeMeta(c.campanha))}${c.anuncio ? `<br><small class="muted">${esc(nomeMeta(c.anuncio))}</small>` : ""}</td><td class="num">${int(c.visitas)}</td><td class="num">${int(c.plays)} <small class="muted">${pgPct(c.plays, c.visitas)}</small></td>${PG.pagina === "vsl" ? `<td class="num">${int(c.liberou)} <small class="muted">${pgPct(c.liberou, c.visitas)}</small></td>` : ""}<td class="num">${int(c.cliques)} <small class="muted">${pgPct(c.cliques, c.visitas)}</small></td></tr>`; }).join("")}</tbody></table></div></div>
      <div class="card"><h3>Por dia</h3><div class="tbl"><table><thead><tr><th>Dia</th><th>Visitas</th><th>Play</th><th>Comprar</th></tr></thead><tbody>${(r.dias || []).map(d => `<tr><td>${esc(String(d.dia).split("-").reverse().join("/"))}</td><td class="num">${int(d.visitas)}</td><td class="num">${int(d.plays)}</td><td class="num">${int(d.cliques)} <small class="muted">${pgPct(d.cliques, d.visitas)}</small></td></tr>`).join("")}</tbody></table></div></div>
    </div>
    <div class="grid g2">
      <div class="card"><h3>Quanto tempo ficam</h3><p class="muted" style="font-size:13px">Visitas que ficaram pelo menos esse tempo.</p>${pgBarras(r.tempo || [], V, x => pgMin(x.s))}</div>
      <div class="card"><h3>Botões mais clicados</h3><p class="muted" style="font-size:13px">Visitas que tocaram em cada botão de compra.</p>${(r.botoes || []).length ? pgBarras((r.botoes || []).map(b => ({ n: b.n, b: b.botao })), V, x => esc(x.b || "—")) : `<p class="muted">Nenhum clique ainda.</p>`}</div>
    </div>
    <p class="muted" style="font-size:12.5px">Medição anônima: sem nome, e-mail ou IP. "Clicaram em comprar" conta quem tocou num botão; a venda em si aparece em Vendas. Quanto gastou e se a campanha está ligada: Gerenciador da Meta.</p>`;
  liga();
  function liga(){ MB().querySelectorAll("[data-pgp]").forEach(b => b.onclick = () => { PG.pagina = b.dataset.pgp; PG.camp = PG.anu = null; moPagina(); });
    MB().querySelectorAll("[data-pgd]").forEach(b => b.onclick = () => { PG.dias = +b.dataset.pgd; moPagina(); });
    const s = $("pg-camp"); if(s) s.onchange = () => { PG.camp = s.value || null; PG.anu = null; moPagina(); };
    const t = $("pg-todas"); if(t) t.onclick = () => { PG.camp = PG.anu = null; moPagina(); };
    MB().querySelectorAll("tr[data-pc]").forEach(tr => tr.onclick = () => { const c = tr.dataset.pc, a = tr.dataset.pa; if(PG.camp === c && PG.anu === a){ PG.camp = PG.anu = null; } else { PG.camp = c; PG.anu = a; } moPagina(); });
    const ok = $("pg-trava-ok"); if(ok) ok.onclick = async () => { const v = String(val("pg-trava") || "").trim(), m = v.match(/^(\d{1,2})(?::(\d{1,2}))?$/); if(!m) return toast("Use minutos:segundos, ex.: 1:40");
      const seg = m[2] != null ? (+m[1]) * 60 + (+m[2]) : (+m[1] >= 10 ? +m[1] : (+m[1]) * 60); if(seg > 1200) return toast("Máximo 20:00");
      try{ await sq(SB2().from("app_config").upsert({ chave: "vsl", valor: { trava_seg: seg }, atualizado: new Date().toISOString() })); toast(seg ? `Salvo: oferta aparece em ${pgMin2(seg)} de vídeo` : "Salvo: página sem trava"); moPagina(); }catch(e){ toast("Sem permissão para salvar"); } }; }
}
