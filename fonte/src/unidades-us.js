/* ===================== CK Life · unidades americanas (só no app /en) =====================
   O banco continua guardando tudo em kg, cm, ml e °C (dados originais preservados).
   Aqui só muda o que aparece na tela e o que a pessoa digita:
   - imperial (padrão nos EUA): lb, ft/in, in, oz, cups, fl oz, °F
   - métrico: tudo como no app original
   A escolha fica no Perfil ("Units") e é salva neste aparelho. */
(function(){
  const KEY = "ck-unid";
  const imperial = () => { try{ return (localStorage.getItem(KEY) || "imperial") === "imperial"; }catch(e){ return true; } };
  window.CK_UNID = { imperial, trocar(){ try{ localStorage.setItem(KEY, imperial() ? "metric" : "imperial"); }catch(e){} location.reload(); } };
  /* horário 12h (AM/PM): usado nos textos (os campos de horário do aparelho já seguem o padrão do celular) */
  window.hUS = h => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || "")); if(!m) return h || ""; const H = +m[1], ap = H >= 12 ? "PM" : "AM"; return `${H % 12 || 12}:${m[2]} ${ap}`; };

  /* ---------- conversões ---------- */
  const num = s => { s = String(s).trim(); if(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ""); else s = s.replace(",", "."); return parseFloat(s); };
  const r1 = v => { const x = Math.round(v * 10) / 10; return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const kgLb = kg => kg * 2.20462, lbKg = lb => lb / 2.20462;
  const frac = v => { const q = Math.round(v * 4) / 4, i = Math.floor(q), f = q - i, F = { 0.25: "¼", 0.5: "½", 0.75: "¾" }[f] || ""; return (i ? String(i) + (F ? " " : "") : "") + (F || (i ? "" : "¼")); };
  const tGraus = c => { let f = c * 9 / 5 + 32; if(c >= 100) f = Math.round(f / 5) * 5; return Math.round(f) + " °F"; };
  const tGramas = g => g >= 454 ? r1(g / 453.592) + " lb" : (Math.max(0.5, Math.round(g / 28.3495 * 2) / 2)).toString() + " oz";
  const tMlIngr = ml => { if(ml < 60){ const t = Math.max(0.5, Math.round(ml / 14.787 * 2) / 2); return t + " tbsp"; } const c = ml / 236.588; return frac(c) + (c > 1.125 ? " cups" : " cup"); };
  const N = "(\\d+(?:[.,]\\d+)*)";
  const REGRAS = [
    [new RegExp(N + "\\s?°\\s?C\\b", "g"), (m, a) => tGraus(num(a))],
    [new RegExp(N + "\\s?kg\\b", "gi"), (m, a) => r1(kgLb(num(a))) + " lb"],
    [new RegExp(N + " g(?= (?:of )?[A-Za-z])", "g"), (m, a) => tGramas(num(a))],
    [new RegExp(N + " ?ml(?= glass)", "g"), (m, a) => r1(num(a) / 29.5735) + " fl oz"],
    [new RegExp(N + " ?ml(?= (?:of )?[A-Za-z])", "g"), (m, a) => tMlIngr(num(a))],
    [new RegExp(N + "\\s?ml\\b", "g"), (m, a) => r1(num(a) / 29.5735) + " fl oz"],
    [new RegExp(N + "\\s?L\\b(?![A-Za-z])", "g"), (m, a) => r1(num(a) * 33.814) + " fl oz"],
    [new RegExp(N + "\\s?cm\\b", "g"), (m, a) => r1(num(a) / 2.54) + " in"],
    [/\(kg\)/g, "(lb)"], [/\(cm\)/g, "(in)"], [/\bin kg\b/g, "in lb"], [/\bin cm\b/g, "in inches"]
  ];
  const PULA = /^(SCRIPT|STYLE|INPUT|TEXTAREA|SELECT|OPTION|CODE|PRE)$/;
  function converteTexto(raiz){
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: n => {
      const p = n.parentElement; if(!p || PULA.test(p.tagName) || p.closest("[contenteditable],.no-unid")) return NodeFilter.FILTER_REJECT;
      return /\d|\((kg|cm)\)|in (kg|cm)/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP; } });
    const L = []; while(w.nextNode()) L.push(w.currentNode);
    L.forEach(n => { let t = n.nodeValue; const o = t; REGRAS.forEach(([re, f]) => { t = t.replace(re, f); }); if(t !== o) n.nodeValue = t; });
    /* eixo do gráfico de peso: números em kg viram lb */
    (raiz.querySelectorAll ? raiz.querySelectorAll(".chart svg text:not([data-u])") : []).forEach(e => { const v = num(e.textContent); if(!isNaN(v) && /^[\d.,]+$/.test(e.textContent.trim())){ e.textContent = String(Math.round(kgLb(v))); e.setAttribute("data-u", 1); } });
  }

  /* ---------- campos: a pessoa digita em lb / ft+in / in; o campo original (escondido) recebe kg / cm ---------- */
  const evento = el => { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
  function campoNovo(orig, ph, sufixo){ const i = document.createElement("input"); i.className = orig.className; i.inputMode = "decimal"; i.placeholder = ph; i.id = orig.id + "-" + sufixo; i.autocomplete = "off"; i.setAttribute("data-unid", "novo"); return i; }
  function adaptaPeso(orig, lab){
    const i = campoNovo(orig, orig.placeholder ? r1(kgLb(num(orig.placeholder))).replace(/\.\d$/, "") : "", "lb");
    if(orig.value) i.value = r1(kgLb(num(orig.value)));
    i.oninput = () => { const v = num(i.value); orig.value = isNaN(v) ? "" : String(Math.round(lbKg(v) * 100) / 100); evento(orig); };
    orig.type = "hidden"; orig.after(i); if(lab){ lab.htmlFor = i.id; lab.textContent = lab.textContent.replace(/\((kg|lb)\)/, "(lb)"); }
  }
  function adaptaAltura(orig, lab){
    const ft = campoNovo(orig, "5", "ft"), inch = campoNovo(orig, "6", "in"), box = document.createElement("div");
    box.style.cssText = "display:flex;gap:8px;align-items:center"; ft.style.flex = inch.style.flex = "1";
    const s1 = document.createElement("span"), s2 = document.createElement("span"); s1.textContent = "ft"; s2.textContent = "in"; s1.className = s2.className = "muted";
    box.append(ft, s1, inch, s2);
    if(orig.value){ const t = num(orig.value) / 2.54; let f = Math.floor(t / 12), n = Math.round(t - f * 12); if(n === 12){ f++; n = 0; } ft.value = f; inch.value = n; }
    const sync = () => { const f = num(ft.value) || 0, n = num(inch.value) || 0; orig.value = (f || n) ? String(Math.round((f * 12 + n) * 2.54)) : ""; evento(orig); };
    ft.oninput = inch.oninput = sync; orig.type = "hidden"; orig.after(box);
    if(lab){ lab.htmlFor = ft.id; lab.textContent = lab.textContent.replace(/\s*\((cm|in)\)/, "") + " (ft, in)"; }
  }
  function adaptaMedida(orig, lab){
    const i = campoNovo(orig, orig.placeholder && /\d/.test(orig.placeholder) ? r1(num(orig.placeholder) / 2.54) : orig.placeholder, "in");
    if(orig.value) i.value = r1(num(orig.value) / 2.54);
    i.oninput = () => { const v = num(i.value); orig.value = isNaN(v) ? "" : String(Math.round(v * 2.54 * 10) / 10); evento(orig); };
    orig.type = "hidden"; orig.after(i); if(lab){ lab.htmlFor = i.id; lab.textContent = lab.textContent.replace(/\((cm|in)\)/, "(in)"); }
  }
  const ALTURA = new Set(["ob-alt", "pe-alt"]), PESO = new Set(["ob-peso", "np", "pe-peso"]);
  function adaptaCampos(raiz){
    (raiz.querySelectorAll ? raiz.querySelectorAll("input:not([data-unid]):not([type=hidden])") : []).forEach(orig => {
      if(!orig.id) return; const lab = document.querySelector(`label[for="${orig.id}"]`), t = lab ? lab.textContent : "";
      let tipo = ALTURA.has(orig.id) ? "alt" : PESO.has(orig.id) || /\((kg|lb)\)/.test(t) ? "peso" : /\((cm|in)\)/.test(t) ? "med" : null;
      if(!tipo) return; orig.setAttribute("data-unid", tipo);
      if(tipo === "alt") adaptaAltura(orig, lab); else if(tipo === "peso") adaptaPeso(orig, lab); else adaptaMedida(orig, lab);
    });
  }

  /* ---------- botão no Perfil para escolher o sistema ---------- */
  function botaoPerfil(){
    if(document.getElementById("p-unid")) return; const ref = document.getElementById("p-lemb"); if(!ref) return;
    const b = ref.cloneNode(true); b.id = "p-unid"; b.classList.add("no-unid");
    const t = b.querySelector("b"), s = b.querySelector("small"); if(t) t.textContent = "Units";
    const txt = imperial() ? "Imperial (lb, ft, °F) · tap for metric" : "Metric (kg, cm, °C) · tap for imperial";
    if(s) s.textContent = txt; else if(t) t.insertAdjacentHTML("afterend", `<small>${txt}</small>`);
    b.onclick = () => window.CK_UNID.trocar(); ref.after(b);
  }

  function passa(raiz){ try{ botaoPerfil(); if(!imperial()) return; adaptaCampos(raiz); converteTexto(raiz); }catch(e){ /* nunca atrapalhar o app */ } }
  let fila = false;
  const obs = new MutationObserver(() => { if(fila) return; fila = true; setTimeout(() => { fila = false; obs.disconnect(); passa(document.body); obs.observe(document.body, { childList: true, subtree: true, characterData: true }); }, 30); });
  const inicia = () => { passa(document.body); obs.observe(document.body, { childList: true, subtree: true, characterData: true }); };
  if(document.body) inicia(); else document.addEventListener("DOMContentLoaded", inicia);
  window.CK_UNID.conv = { kgLb, lbKg, tGraus, tGramas, tMlIngr, num };
})();
