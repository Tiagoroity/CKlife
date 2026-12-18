/* CK Life · medição anônima das páginas de venda (sem nome, e-mail ou IP; só um código aleatório por visita).
   Guarda: abriu a página, quanto rolou, quanto tempo ficou, quais botões tocou e quanto do vídeo assistiu. */
(function(){
  try{ if(localStorage.getItem("ck_teste") === "1") return; }catch(e){}   /* modo teste: não mede */
  var SUPA = "https://psxmyiudtuozasbqzvnu.supabase.co", ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBzeG15aXVkdHVvemFzYnF6dm51Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3MDcxOTEsImV4cCI6MjEwODI4MzE5MX0.-uSUzK80Eh43YJzjLGh_yUN4tsw7DtejWiHqzQefPv8";
  var PAG = (document.currentScript && document.currentScript.dataset.pagina) || "pagina", fila = [], vistos = {};
  var ses; try{ ses = sessionStorage.getItem("ck_ses"); if(!ses){ ses = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); sessionStorage.setItem("ck_ses", ses); } }catch(e){ ses = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  var q = new URLSearchParams(location.search), utm = { utm_source: q.get("utm_source") || "", utm_campaign: q.get("utm_campaign") || "", utm_content: q.get("utm_content") || "" };
  function ev(tipo, valor, rotulo){ var k = tipo + "|" + (valor || 0) + "|" + (rotulo || ""); if(vistos[k]) return; vistos[k] = 1;
    var o = { pagina: PAG, sessao: ses, tipo: tipo, valor: Math.round(valor || 0), rotulo: rotulo || "" }; for(var u in utm) o[u] = utm[u]; fila.push(o); if(tipo === "cta" || tipo === "play") envia(); }
  function envia(){ if(!fila.length) return; var b = JSON.stringify({ p: fila.splice(0, 40) });
    try{ fetch(SUPA + "/rest/v1/rpc/pagina_evento", { method: "POST", keepalive: true, headers: { apikey: ANON, Authorization: "Bearer " + ANON, "Content-Type": "application/json" }, body: b }).catch(function(){}); }catch(e){} }
  setInterval(envia, 4000); addEventListener("pagehide", envia); document.addEventListener("visibilitychange", function(){ if(document.hidden) envia(); });
  ev("view", matchMedia("(max-width:820px)").matches ? 1 : 0);
  /* rolagem: 10%, 20% … 100% */
  function rola(){ var h = document.documentElement.scrollHeight - innerHeight, p = h > 0 ? (scrollY / h) * 100 : 100; for(var m = 10; m <= 100; m += 10) if(p >= m - 2) ev("scroll", m); }
  addEventListener("scroll", rola, { passive: true });
  /* tempo na página (só conta com a aba aberta) */
  var seg = 0, M = [5,10,20,30,60,90,120,180,300,600]; setInterval(function(){ if(document.hidden) return; seg++; if(M.indexOf(seg) >= 0) ev("tempo", seg); }, 1000);
  /* botões de compra */
  document.addEventListener("click", function(e){ var a = e.target.closest && e.target.closest(".compra,.checkout"); if(a) ev("cta", 0, a.dataset.cta || (a.closest("#oferta") ? "oferta" : "botao")); }, true);
  /* vídeo: a página chama ckMedir.video(segundos, duração) enquanto ele toca */
  var vmax = 0; window.ckMedir = { ev: ev, video: function(t, d){ if(!d) return; ev("play", d); if(t > vmax) vmax = t; var p = vmax / d * 100; for(var m = 10; m <= 100; m += 10) if(p >= m - 1) ev("video", m); } };
})();
