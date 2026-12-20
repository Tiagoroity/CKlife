/* CPF Livre · medição própria (separada do CK Life). Sem nome, e-mail, CPF, IP ou dado financeiro.
   Mede: visita, visitante único (código aleatório), aparelho, origem/UTM, rolagem 25/50/75/90/100, tempo,
   cliques por botão, páginas ampliadas, última seção vista ao sair e volta do checkout. */
(function(){
  var SUPA = "https://psxmyiudtuozasbqzvnu.supabase.co", ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBzeG15aXVkdHVvemFzYnF6dm51Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3MDcxOTEsImV4cCI6MjEwODI4MzE5MX0.-uSUzK80Eh43YJzjLGh_yUN4tsw7DtejWiHqzQefPv8";
  function id(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  var ses, vis; try{ ses = sessionStorage.getItem("cpf_ses") || id(); sessionStorage.setItem("cpf_ses", ses); vis = localStorage.getItem("cpf_vis") || id(); localStorage.setItem("cpf_vis", vis); }catch(e){ ses = id(); vis = ses; }
  var q = new URLSearchParams(location.search), base = { sessao: ses, visitante: vis };
  ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","placement"].forEach(function(k){ base[k] = q.get(k) || ""; });
  try{ base.referencia = document.referrer ? new URL(document.referrer).hostname : ""; }catch(e){}
  base.origem = base.utm_source ? "anuncio" : (base.referencia ? "link" : "direto");
  var fila = [], vistos = {};
  function ev(tipo, valor, rotulo, unico){ var k = tipo + "|" + (valor||0) + "|" + (rotulo||""); if(unico !== false && vistos[k]) return; vistos[k] = 1;
    var o = { tipo: tipo, valor: Math.round(valor||0), rotulo: rotulo||"" }; for(var b in base) o[b] = base[b]; fila.push(o); if(tipo === "cta") envia(); }
  function envia(){ if(!fila.length) return; var body = JSON.stringify({ p: fila.splice(0, 40) });
    try{ fetch(SUPA + "/rest/v1/rpc/cpf_livre_evento", { method: "POST", keepalive: true, headers: { apikey: ANON, Authorization: "Bearer " + ANON, "Content-Type": "application/json" }, body: body }).catch(function(){}); }catch(e){} }
  setInterval(envia, 5000); addEventListener("pagehide", function(){ ev("saida", 0, ultima); envia(); });
  document.addEventListener("visibilitychange", function(){ if(document.hidden) envia(); else if(clicou) ev("volta", 0, ""); });
  ev("view", matchMedia("(max-width:820px)").matches ? 1 : 0);
  function rola(){ var h = document.documentElement.scrollHeight - innerHeight, p = h > 0 ? scrollY / h * 100 : 100; [25,50,75,90,100].forEach(function(m){ if(p >= m - 1) ev("scroll", m); }); }
  addEventListener("scroll", rola, { passive: true });
  var seg = 0, M = [5,10,20,30,60,90,120,180,300,600]; setInterval(function(){ if(document.hidden) return; seg++; if(M.indexOf(seg) >= 0) ev("tempo", seg); }, 1000);
  var clicou = false;
  document.addEventListener("click", function(e){ var a = e.target.closest && e.target.closest(".compra"); if(a){ clicou = true; ev("cta", 0, a.dataset.cta || "botao"); } }, true);
  addEventListener("pageshow", function(e){ if(e.persisted) ev("volta", 0, "", false); });
  /* última seção vista */
  var ultima = "s01", secs = document.querySelectorAll("main section");
  if("IntersectionObserver" in window){ var io = new IntersectionObserver(function(es){ es.forEach(function(x){ if(x.isIntersecting) ultima = x.target.dataset.s; }); }, { threshold: .35 });
    secs.forEach(function(s, i){ s.dataset.s = "s" + (i < 9 ? "0" : "") + (i + 1); io.observe(s); }); }
  window.cpfMedir = { ev: ev };
})();
