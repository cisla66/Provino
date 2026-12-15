// Provino - logica dell'interfaccia
"use strict";
const $ = s => document.querySelector(s);
const post = (u,b)=>fetch(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}).then(r=>r.json());

let S = null, CAMS = null, filter = "both", picked = new Set(), built = false, metaShown = null;
let LANG = "it";
let cur = null;   // scatto mostrato nell'anteprima grande
let META = {}, metaN = -1, filmFilter = "", pendingKey = "", multiSlot = false;   // metadati per scatto (ricetta), filtro per pellicola

// ---------------------------------------------------------------- testi
function t(key, vars){
  let s = (I18N[LANG] && I18N[LANG][key]) ?? I18N.en[key] ?? key;
  // 1.1.4: plurali "{n|photo|photos}" (singolare se n vale 1)
  if(vars) s = s.replace(/\{(\w+)\|([^|}]*)\|([^|}]*)\}/g, (m,k,one,many)=> String(vars[k])==="1" ? one : many);
  if(vars) for(const k in vars) s = s.split("{"+k+"}").join(vars[k]);
  return s.replace(/\{([A-Z_]+)\}/g, (m,k)=> CAMS && CAMS.menus[k] ? M(k) : m);
}
function applyStatic(){
  document.documentElement.lang = LANG;
  document.querySelectorAll("[data-i18n]").forEach(el=>el.textContent = t(el.dataset.i18n));
  document.querySelectorAll("[data-i18n-html]").forEach(el=>el.innerHTML = t(el.dataset.i18nHtml));
  document.querySelectorAll("[data-i18n-aria]").forEach(el=>el.setAttribute("aria-label", t(el.dataset.i18nAria)));
  document.querySelectorAll("[data-i18n-title]").forEach(el=>el.title = t(el.dataset.i18nTitle));
}
function esc(v){ return String(v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
function fmtSize(b){ if(!b) return ""; const mb=b/1048576; return mb>=1? (mb.toFixed(mb>=10?0:1)+" MB").replace(".", LANG==="it"?",":".") : Math.round(b/1024)+" KB"; }
function fmtNum(n){ return Number(n).toLocaleString(LANG==="it"?"it-IT":"en-US"); }
function fmtDay(d){ // "20261031T131930" -> "31 ott 2026" / "Oct 31, 2026"
  if(!d || d.length<8) return "";
  const y=d.slice(0,4), m=+d.slice(4,6), dd=+d.slice(6,8), mo=DATE_MONTHS[LANG][m-1];
  return LANG==="it" ? `${dd} ${mo} ${y}` : `${mo} ${dd}, ${y}`;
}
function fmtTime(d){ return d && d.length>=13 ? d.slice(9,11)+":"+d.slice(11,13) : ""; }

// nomi dei menu della fotocamera nella lingua usata sulla fotocamera
function camLang(){ const c=(S.choice||{}).camera || (wiz&&wiz.camera) || "X-Pro3"; return ((S.settings||{}).menu_lang||{})[c] || LANG; }
function M(k){
  const m = CAMS.menus[k]; if(!m) return k;
  const l = camLang();
  if(l!=="it") return `<span class="mn">${m.en}</span>`;
  return m.it_verified ? `<span class="mn">${m.it}</span>` : `<span class="mn">${m.it}</span> <span class="mnen">(${m.en})</span>`;
}
function loc(o){ return o ? (o[LANG] || o.en || o.it) : ""; }
function serverMsg(){
  if(!S.message_key) return "";
  // i dettagli vengono da errori e dispositivi: testo, mai HTML
  const p = {}; for(const [k,v] of Object.entries(S.message_params||{})) p[k] = esc(v);
  return t("msg."+S.message_key, p);
}

// ---------------------------------------------------------------- dati
function groups(){
  const m = new Map();
  for(const f of S.files){ if(!m.has(f.base)) m.set(f.base,{base:f.base,date:f.date,files:{}}); m.get(f.base).files[f.kind]=f; }
  return [...m.values()];
}
function thumbHandle(g, ready=new Set(S.thumbs_ready)){
  const hit = Object.values(g.files).find(f=>ready.has(f.handle));
  return (hit || g.files.JPG || g.files.RAF || Object.values(g.files)[0]).handle;
}
const VIDEO = ["MOV","MP4"];
// icona di una scheda SD (angolo tagliato) con il numero dello slot
function sdIcon(n){
  return `<span class="sd" title="${esc(t("s.slot")+" "+t("slot.n",{n}))}" aria-label="SD ${n}"><svg viewBox="0 0 14 18" aria-hidden="true"><path d="M1.5 1h7.5l3.5 3.5v11.5a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-14a1 1 0 0 1 1-1z"/></svg><b>${n}</b></span>`;
}
function slotOf(g){ const sl=[...new Set(Object.values(g.files).map(f=>f.slot).filter(n=>n===1||n===2))].sort(); return sl.join("+"); }
function isVideo(g){ return !g.files.JPG && !g.files.RAF && !g.files.HIF; }
// lo scatto passa i filtri che valgono per tutto lo scatto (pellicola, tempo, ISO, focale)? Tra filtri diversi vale "e"
function shotOk(g){
  if(filmFilter && ((META[g.base]||{}).film||"") !== filmFilter) return false;
  return rngOk(g);
}
// prima di una nuova selezione: tolgo le scelte che si vedono, quelle nascoste dai filtri dello scatto restano
function dropShown(){ for(const g of groups()) if(shotOk(g)) for(const f of Object.values(g.files)) picked.delete(f.handle); }
function wanted(g){
  if(!shotOk(g)) return [];
  return Object.values(g.files).filter(f => filter==="both" || f.kind===filter || (filter==="VIDEO" && VIDEO.includes(f.kind)));
}

// ---------------------------------------------------------------- schermate di stato
let noticeKey = "";
function notice(title, text, busy, action, extra){
  $("#bar").hidden = !S || !S.files.length || S.status!=="ready";
  const key = [LANG,title,text,busy,action,extra].join("|");
  built = false;
  if(key===noticeKey) return;   // non ridisegnare: le spunte restano
  noticeKey = key;
  $("#main").innerHTML = `<section class="notice"><h1>${busy?'<span class="pulse"></span>':''}${title}</h1>${text?`<p>${text}</p>`:""}${extra||""}${action||""}</section>`;
}

function stepsFor(){
  const c = (S.choice||{}), cam = CAMS.cameras[c.camera] || {};
  const own = (cam.steps||{})[c.method];
  const list = (own || CAMS.default_steps[c.method] || []).map(s=>loc(s));
  if(c.method==="cable" && S.status==="cable")
    return list.concat([[t("cable.ic1"), t("cable.ic1.d",{cam:c.camera})],[t("cable.ic2"), t("cable.ic2.d")]]);
  return list;
}
const ticked = new Set();
function checklist(found){
  const c = S.choice||{}, key = (c.camera||"")+"/"+(c.method||"");
  const list = stepsFor();
  let html = '<ol class="steps">';
  list.forEach((st,i)=>{
    const id = key+i, on = found || ticked.has(id);
    html += `<li class="${on?'done':''}"><label><input type="checkbox" data-step="${id}" ${on?'checked':''}><span class="txt"><b>${t(st[0])}</b>${st[1]?`<small>${t(st[1])}</small>`:""}</span></label></li>`;
  });
  if(c.method==="cable" && S.status==="cable") return html + '</ol>';
  html += `<li class="auto ${found?'done':''}"><label>${found?'<input type="checkbox" checked disabled>':'<span class="spin"></span>'}<span class="txt"><b>${t(found?"auto.found":"auto.wait")}</b><small>${t(found?"auto.found.d":"auto.wait.d")}</small></span></label></li>`;
  const tip = (c.method==="cable" || c.method==="card") ? "" : `<p class="tip">${t(loc(CAMS.default_steps.tip))}</p>`;
  return html + `</ol>${tip}`;
}
document.addEventListener("change", e=>{
  const c = e.target.closest("input[data-step]"); if(!c) return;
  c.checked ? ticked.add(c.dataset.step) : ticked.delete(c.dataset.step);
  c.closest("li").classList.toggle("done", c.checked);
});

// ---------------------------------------------------------------- griglia (provino)
function build(){
  $("#bar").hidden = false;
  applyStatic();
  const gs = groups();
  const cm = S.camera_meta||{}, parts = [];
  if(cm.firmware) parts.push(t("meta.fw",{v:cm.firmware}));
  if(cm.serial) parts.push(t("meta.serial",{v:cm.serial})); else if(cm.internal_serial) parts.push(t("meta.internal",{v:cm.internal_serial}));
  const isCardSrc = (S.choice||{}).method==="card";
  // lettore di schede: il titolo e' la sorgente; la fotocamera che ha scattato va nella riga accanto
  const models = S.card_models||[];
  if(isCardSrc && models.length>1){ parts.length = 0; parts.push(t("card.fromN",{v:S.card||"", n:models.length, list:models.join(", ")})); }
  else if(isCardSrc) parts.unshift(t("card.from",{cam:S.camera, v:S.card||""}));
  $("#camMeta").textContent = parts.join(", ");
  $("#camMeta").title = cm.from ? t("meta.from",{f:cm.from}) : "";
  $("#camName").textContent = isCardSrc ? t("method.card") : S.camera;
  $("#camName").title = S.camera_id || "";
  const nRaf = S.files.filter(f=>f.kind==="RAF").length;
  const nVid = gs.filter(isVideo).length;
  const slots = new Set(S.files.map(f=>f.slot).filter(n=>n===1||n===2));
  multiSlot = slots.size > 1;
  document.querySelectorAll("[data-f=VIDEO],[data-all=VIDEO]").forEach(b=>b.hidden = !nVid);
  const method = (S.choice||{}).method;
  $("#camInfo").textContent = (S.camera_id? S.camera_id+". " : "") + t(multiSlot? "info.shots2" : "info.shots",{n:gs.length-nVid}) + (nRaf? t("info.withRaf",{n:nRaf}) : "") + (nVid? t("info.videos",{n:nVid}) : "")
    + (method==="cable" ? t("info.cable") : method==="card" ? "" : method==="direct" ? t("info.direct") : (!S.previews ? t("info.number") : ""));
  let html = "", lastDay = "";
  // 1.1: ogni giornata ha il suo colore (linea sopra le foto e data), a giro tra 7 tinte (--d0..--d6)
  const dayIdx = new Map(); for(const g of gs){ const k=(g.date||"").slice(0,8); if(!dayIdx.has(k)) dayIdx.set(k, dayIdx.size); }
  for(const g of gs){
    const day = fmtDay(g.date), dc = "dc"+(dayIdx.get((g.date||"").slice(0,8))%NDC);
    if(day!==lastDay){ html += `<h2 class="day">${day}</h2>`; lastDay = day; }
    const kinds = ["JPG","RAF"].filter(k=>g.files[k]).concat(Object.keys(g.files).filter(k=>k!=="JPG"&&k!=="RAF"));
    const vid = isVideo(g);
    // solo HEIF e il sistema non sa mostrarlo (Linux senza libheif): segnaposto invece della rotella infinita
    const heifOnly = !vid && !g.files.JPG && !g.files.RAF && g.files.HIF && !S.heif_preview;
    html += `<div class="frame ${dc}${vid||heifOnly?" video":""}" data-b="${esc(g.base)}">
      <div class="dtag"></div><div class="pic"><button class="photo" data-b="${esc(g.base)}" aria-label="${esc(t("select.photo",{name:g.base}))}">${vid? `<span class="vid" aria-hidden="true">▶</span><span class="vidl">${t("video")}</span>` : heifOnly? `<span class="vid" aria-hidden="true">HEIF</span><span class="vidl">${t("heif.nopreview")}</span>` : `<span class="wait"></span>`}</button>
      <svg class="mark" viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden="true"><rect x="3" y="3" width="94" height="64" rx="4" transform="rotate(-.6 50 35)"/></svg></div>
      <div class="cap"><span class="n">${esc(g.base.replace(/^_/,""))}</span><span class="t">${slotOf(g)? slotOf(g).split("+").map(n=>sdIcon(n)).join("")+" " : ""}${fmtTime(g.date)}</span><span class="film"></span></div>
      <div class="kinds">${kinds.map(k=>`<button class="kind" data-h="${g.files[k].handle}" aria-pressed="false">${k}${g.files[k].size? " "+fmtSize(g.files[k].size):""}</button>`).join("")}${vid? "" : `<span class="krow">${heifOnly? "" : `<button class="cmpk" role="checkbox" aria-checked="false" data-cmp="${esc(g.base)}"><i aria-hidden="true"></i>${t("cmp.go")}</button>`}<button class="kind meta" data-meta="${esc(g.base)}">META</button></span>`}</div>
    </div>`;
  }
  $("#main").innerHTML = `<section class="sheet"><p class="nomatch" id="nomatch" hidden></p>${html}</section>`;
  built = true;
  noticeKey = "";   // la griglia ha sostituito l'avviso: il prossimo avviso (anche identico) va ridisegnato
  filmOptions();
  paint();
}

function hideEmptyDays(){
  // le foto scorrono una dopo l'altra senza andare a capo a ogni giorno (niente spazio sprecato):
  // la data compare sopra la prima foto visibile di ogni giorno
  for(const h of document.querySelectorAll(".sheet h2.day")){
    let el = h.nextElementSibling, first = null;
    while(el && !el.matches("h2.day")){
      if(el.classList.contains("frame")){
        const tag = el.querySelector(".dtag");
        if(!first && !el.hidden){ first = el; if(tag.textContent!==h.textContent) tag.innerHTML = `<span class="dpill">${esc(h.textContent)}</span>`; el.classList.add("dfirst"); }
        else { tag.textContent = ""; el.classList.remove("dfirst"); }
      }
      el = el.nextElementSibling;
    }
    h.hidden = !first;
  }
}
function paint(){
  setTimeout(nativeState, 0);
  if(S.camera_meta && S.camera_meta.from && metaShown !== S.camera_meta.from) { metaShown = S.camera_meta.from; built=false; return build(); }
  const ready = new Set(S.thumbs_ready);
  const gm = new Map(groups().map(g=>[g.base,g]));
  const fm = new Map(S.files.map(f=>[f.handle,f]));
  for(const fr of document.querySelectorAll(".frame")){
    const g = gm.get(fr.dataset.b); if(!g) continue;
    const th = thumbHandle(g, ready), ph = fr.querySelector(".photo");
    if(ready.has(th) && !fr.classList.contains("video") && !ph.querySelector("img")){ ph.innerHTML = `<img alt="" src="/api/thumb/${th}?b=${encodeURIComponent(g.base)}&z=${(g.files.JPG||g.files.RAF||{}).size||0}" onload="this.dataset.ld=1;orient(this)">`; }
    const im = ph.querySelector("img"); if(im && im.dataset.ld) orient(im, g);
    else if(!S.previews && !ph.querySelector("img") && !ph.querySelector(".nopv")){ ph.innerHTML = `<span class="nopv"><b>${esc(g.base.replace(/^\D+/,""))}</b><small>${fmtTime(g.date)}</small></span>`; }
    let any=false;
    for(const k of fr.querySelectorAll(".kind:not(.meta)")){
      const h = +k.dataset.h, f = fm.get(h);
      k.setAttribute("aria-pressed", picked.has(h));
      k.classList.toggle("onmac", !!(f && f.on_mac));
      any = any || picked.has(h);
    }
    fr.classList.toggle("sel", any);
    fr.classList.toggle("cur", fr.dataset.b===cur);
    const fm2 = META[g.base], fc = fr.querySelector(".film");
    if(fc){
      const txt = fm2 && fm2.film ? filmName(fm2.film) : "", mdl = fm2 && fm2.model ? fm2.model.replace(/^FUJIFILM\s+/i,"") : "";
      const key = txt + "\u0001" + mdl;
      if(fc.dataset.k!==key){ fc.dataset.k = key; fc.innerHTML = (txt? `<span class="fn">${FILM_ICON}<span class="tx">${esc(txt)}</span></span>` : "<span class=\"fn\"></span>") + (mdl? `<span class="fm">${CAM_ICON}<span class="tx">${esc(mdl)}</span></span>` : ""); }
    }
    fr.hidden = wanted(g).length===0;
    for(const k of fr.querySelectorAll(".kind:not(.meta)")){ const f = fm.get(+k.dataset.h); k.hidden = filter!=="both" && f && f.kind!==filter; }
  }
  hideEmptyDays();
  cmpPaint();
  fltPaint();
  const nm = $("#nomatch");
  if(nm){ const none = !document.querySelector(".frame:not([hidden])"); nm.hidden = !none;
    if(none) nm.textContent = t(rngOn() ? "nomatch.flt" : filmFilter ? "nomatch.film" : "nomatch.kind", {kind: filter, film: filmName(filmFilter)}); }
  viewerPaint();
  const n = picked.size;
  $("#go").disabled = n===0;
  let bytes = 0, known = true;
  for(const h of picked){ const f = fm.get(h); if(f && f.size) bytes += f.size; else known = false; }
  const speed = (S.choice||{}).method==="card" ? 40 : (S.choice||{}).method==="cable" ? 20 : 1.1;   // MB/s indicativi
  const secs = bytes / (speed*1048576);
  const eta = secs < 90 ? t("dl.eta.s",{n:Math.max(1,Math.round(secs))}) : t("dl.eta.m",{n:Math.round(secs/60)});
  const shown = new Set(); for(const g of groups()) for(const f of wanted(g)) shown.add(f.handle);
  const hid = [...picked].filter(h=>!shown.has(h)).length;
  const hidTxt = hid ? t(hid===1? "dl.hidden1" : "dl.hidden", {n:hid}) : "";
  const small = [known&&bytes? `${fmtSize(bytes)}, ${eta}` : "", hidTxt].filter(Boolean).join(" · ");
  $("#go").innerHTML = n? `${t("dl.btnN",{n})}${small? `<small>${small}</small>`:""}` : t("dl.btn");
  $("#go").title = hid ? t("dl.hidden.title") : "";
}

function setFilter(f){
  filter = f;
  document.querySelectorAll(".fmtseg button").forEach(b=>b.setAttribute("aria-pressed", b.dataset.f===f));
}
function toggleGroup(base){
  const g = groups().find(x=>x.base===base); if(!g) return;
  const hs = wanted(g).map(f=>f.handle);
  const allOn = hs.length && hs.every(h=>picked.has(h));
  for(const f of Object.values(g.files)) picked.delete(f.handle);
  if(!allOn) hs.forEach(h=>picked.add(h));
  paint();
}
function selectAll(kind){
  dropShown();
  if(filter!=="both" && kind!==filter) setFilter(kind==="both"? "both" : kind);
  for(const g of groups()) if(shotOk(g)) for(const f of Object.values(g.files))
    if(kind==="both" ? (f.kind==="JPG"||f.kind==="RAF") : kind==="VIDEO" ? VIDEO.includes(f.kind) : f.kind===kind) picked.add(f.handle);
  paint();
}

let anchor = null, kAnchor = null, suppressClick = false;
document.addEventListener("click", e=>{
  const ck = e.target.closest("[data-cmp]");
  if(ck){ cmpFlag(ck.dataset.cmp); return; }
  if(e.target.closest("[data-cmpgo]")){ cmpOpen(); return; }
  const mc = e.target.closest("[data-meta]");
  if(mc){ openMeta(mc.dataset.meta); return; }
  const k = e.target.closest(".kind");
  if(k){
    // selezione per il download: si fa sulle etichette JPG / RAF (Maiusc+clic = una serie dello stesso tipo)
    const h=+k.dataset.h, f=S.files.find(x=>x.handle===h), base=k.closest(".frame").dataset.b;
    const order = groups().filter(g=>wanted(g).length).map(g=>g.base);
    if(e.shiftKey && kAnchor && f && order.includes(kAnchor)){
      const a=order.indexOf(kAnchor), b=order.indexOf(base), [lo,hi]=a<b?[a,b]:[b,a];
      for(const bs of order.slice(lo,hi+1)){ const g=groups().find(x=>x.base===bs); const x=g&&g.files[f.kind]; if(x) picked.add(x.handle); }
    } else picked.has(h)?picked.delete(h):picked.add(h);
    kAnchor = base; paint(); return; }
  const p = e.target.closest(".photo");
  if(p){
    // clic sulla foto = guardarla accanto alla griglia (apre la vista divisa); doppio clic = schermo intero.
    // Su una finestra stretta, dove la vista divisa non c'e', il clic apre lo schermo intero.
    if(suppressClick){ suppressClick=false; return; }
    setCur(p.dataset.b);
    if(!split && innerWidth > 900){ split = true; layout(); loadBig(); }
    else if(!splitActive()) openFull();
    return; }
  const all = e.target.closest("[data-all]");
  if(all){ selectAll(all.dataset.all); return; }
  const sb = e.target.closest(".fmtseg button");
  // il filtro cambia solo cosa si vede: le scelte restano (quelle nascoste si contano accanto a Scarica)
  if(sb){ setFilter(sb.dataset.f); paint(); return; }
});
document.addEventListener("keydown", e=>{
  if(!S || S.status!=="ready" || document.querySelector("dialog[open]")) return;
  if(e.target.closest && e.target.closest("input,textarea,select")) return;
  if(cmpKey(e)) return;
  if(viewerKey(e)) return;
  if((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==="p"){ e.preventDefault(); pdfAsk(); return; }
  if((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==="a"){ e.preventDefault(); for(const g of groups()) wanted(g).forEach(f=>picked.add(f.handle)); paint(); }
  if(e.key==="Escape"){ picked.clear(); paint(); }
});
// selezione con riquadro
let drag = null;
document.addEventListener("mousedown", e=>{
  if(e.button!==0 || !e.target.closest(".sheet") || e.target.closest(".kind,.cmpk")) return;
  e.preventDefault();
  // senza tasti il riquadro sostituisce le scelte che si vedono; quelle nascoste dai filtri restano
  const add = e.shiftKey||e.metaKey||e.ctrlKey, base = new Set(picked);
  if(!add) for(const g of groups()) if(shotOk(g)) for(const f of Object.values(g.files)) base.delete(f.handle);
  drag = {x:e.clientX, y:e.clientY, base, moved:false};
});
document.addEventListener("dragstart", e=>{ if(e.target.closest && e.target.closest(".sheet")) e.preventDefault(); });
document.addEventListener("mousemove", e=>{
  if(!drag) return;
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
  if(!drag.moved && Math.hypot(dx,dy) < 6) return;
  drag.moved = true;
  const L=Math.min(e.clientX,drag.x), T=Math.min(e.clientY,drag.y), W=Math.abs(dx), H=Math.abs(dy);
  const band = $("#band"); band.hidden=false; Object.assign(band.style,{left:L+"px",top:T+"px",width:W+"px",height:H+"px"});
  picked = new Set(drag.base);
  for(const fr of document.querySelectorAll(".frame")){
    const r = fr.querySelector(".photo").getBoundingClientRect();
    if(r.right>L && r.left<L+W && r.bottom>T && r.top<T+H){ const g = groups().find(x=>x.base===fr.dataset.b); if(g) wanted(g).forEach(f=>picked.add(f.handle)); }
  }
  paint();
});
document.addEventListener("mouseup", ()=>{
  if(drag && drag.moved){ suppressClick = true; setTimeout(()=>suppressClick=false, 50); }
  drag = null; $("#band").hidden = true;
});
$("#selNew").onclick = ()=>{ dropShown(); for(const g of groups()) for(const f of wanted(g)) if(!f.on_mac) picked.add(f.handle); paint(); };
$("#selNone").onclick = ()=>{ picked.clear(); paint(); };
$("#selDate").onclick = ()=>openByDate();

// 1.1: "Seleziona > Per data...": spunti le giornate e Provino sceglie le loro foto (rispettando i filtri)
const NDC = 7;
function dayColor(i){ return getComputedStyle(document.documentElement).getPropertyValue("--d"+(i%NDC)).trim(); }
function openByDate(){
  const gs = groups(), days = [];
  for(const g of gs){ const k=(g.date||"").slice(0,8); let d=days[days.length-1];
    if(!d || d.k!==k){ d={k, gs:[]}; days.push(d); } d.gs.push(g); }
  const dlg = $("#byDate"), list = $("#bdList");
  list.innerHTML = days.map((d,i)=>{
    const p = d.gs.filter(g=>wanted(g).length).length, f = d.gs.reduce((a,g)=>a+wanted(g).length,0);
    const all = f && d.gs.every(g=>wanted(g).every(x=>picked.has(x.handle)));
    return `<label class="bdrow${f?"":" off"}"><input type="checkbox" value="${esc(d.k)}"${f?"":" disabled"}${all?" checked":""}>
      <span class="bddot" style="background:${dayColor(i)}"></span><b>${esc(fmtDay(d.k+"T000000")||t("nodate"))}</b>
      <span class="cnt">${t("bydate.row",{p,f})}</span></label>`; }).join("");
  const note = [filter!=="both" ? filter : "", filmFilter ? filmName(filmFilter) : "", ...RNG.filter(k=>rng[k]).map(rngText)].filter(Boolean).join(", ");
  $("#bdNote").textContent = note ? t("bydate.filter",{k:note}) : "";
  const chosen = ()=>{ const ks = new Set([...list.querySelectorAll("input:checked")].map(i=>i.value));
    return gs.filter(g=>ks.has((g.date||"").slice(0,8)) && wanted(g).length); };
  const upd = ()=>{ const n = chosen().length; $("#bdGo").textContent = n? t("bydate.go",{n}) : t("bydate.go0"); $("#bdGo").disabled = !n; };
  list.querySelectorAll("input").forEach(i=>i.onchange=upd); upd();
  $("#bdCancel").onclick = ()=>dlg.close();
  $("#bdForm").onsubmit = ev=>{ ev.preventDefault(); dropShown();
    for(const g of chosen()) wanted(g).forEach(f=>picked.add(f.handle)); dlg.close(); paint(); };
  dlg.showModal();
}

// ---------------------------------------------------------------- download
let dlEvent = "";   // 1.1: cartella dell'evento scelta nella finestra Scarica (vale per questo download)
let qHs = [];   // file di questo download, nell'ordine scelto, per "Mostra tutti"
function evPrefix(hs){ const ds = S.files.filter(f=>hs.includes(f.handle)).map(f=>(f.date||"").slice(0,8)).filter(d=>/^\d{8}$/.test(d)).sort();
  const d = ds[0] || ""; return d ? `${d.slice(0,4)}_${d.slice(4,6)}_${d.slice(6,8)}_` : ""; }
function evClean(v){ return String(v||"").replace(/[\\/:*?"<>|\x00-\x1f]/g,"").replace(/\s+/g,"_"); }
async function startDownload(hs, options){
  batchBase = S.done.length; failBase = S.failed.length; trayClosedAt = -1; dlPending = true; tray();
  if(!S.current && !(S.queue_h||[]).length) qHs = hs.slice(); else qHs = qHs.concat(hs.filter(h=>!qHs.includes(h)));
  const r = await post("/api/download",{handles:hs, options, event:dlEvent});
  if(!(r && r.queued)){ dlPending = false; trayClosedAt = S.done.length + S.failed.length; tray(); }
  picked.clear(); paint(); poll();
}
$("#go").onclick = ()=>{ const hs=[...picked]; if(hs.length) askDest(hs); };

function askDest(hs){
  if(NATIVE){
    const st = S.settings||{};
    const sel = S.files.filter(f=>hs.includes(f.handle));
    const bytes = sel.reduce((a,f)=>a+(f.size||0),0);
    const kinds = {}; for(const f of sel){ const k = VIDEO.includes(f.kind)? "VIDEO" : f.kind==="HIF"? "HEIF" : f.kind; kinds[k]=(kinds[k]||0)+1; }
    const days = [...new Set(sel.map(f=>(f.date||"").slice(0,8)).filter(Boolean))].sort();
    nativeMsg({type:"askDest", hs, n:hs.length, size:fmtSize(bytes), kinds, days,
      files: sel.slice(0,400).map(f=>[f.name, (f.date||"").slice(0,8), VIDEO.includes(f.kind)? "VIDEO" : f.kind==="HIF"? "HEIF" : f.kind]),
      dest:S.dest, by_date:!!st.by_date, split_type:!!st.split_type,
      event_mode:!!st.event_mode, event:evPrefix(hs),
      L:{event:t("dest.event"), eventName:t("dest.eventName"), eventHint:t("dest.eventHint"), eventEmpty:t("dest.eventEmpty")}});
    return;
  }
  const st = S.settings||{}, d = $("#dest");
  // cartella scelta in questa finestra: tenuta qui, perche' S viene riletto dal programma ogni secondo
  let dest = S.dest;
  const sample = S.files.find(f=>hs.includes(f.handle) && f.kind==="RAF") || S.files.find(f=>hs.includes(f.handle)) || {};
  $("#destPath").textContent = S.dest;
  $("#destSplit").checked = !!st.split_type;
  d.querySelector(`input[name=org][value=${st.event_mode?"event":st.by_date?"date":"single"}]`).checked = true;
  $("#destEvent").value = evPrefix(hs);
  // 1.1.1: se la cartella scelta e' gia' una cartella evento (AAAA_MM_GG_...), le foto vanno li' dentro
  const evBase = p => (String(p||"").replace(/\/+$/,"").split("/").pop()||"");
  const isEvDir = p => /^\d{4}_\d{2}_\d{2}_/.test(evBase(p));
  const evDirPicked = ()=>{ if(isEvDir(dest)) d.querySelector("input[name=org][value=single]").checked = true; };
  evDirPicked();
  $("#destEvent").oninput = ()=>{ const el=$("#destEvent"), p=el.selectionStart, v=el.value, c=evClean(v);
    if(c!==v){ el.value=c; el.selectionStart=el.selectionEnd=Math.max(0,p-(v.length-c.length)); } preview(); };
  const nDays = new Set(S.files.filter(f=>hs.includes(f.handle)).map(f=>(f.date||"").slice(0,8))).size;
  const vid = S.files.find(f=>hs.includes(f.handle) && VIDEO.includes(f.kind));
  function preview(){
    const lab = d.querySelector("[data-i18n-html='dest.split']");
    if(lab) lab.innerHTML = splitLabel(hs);
    const parts = [dest.replace(/^\/(Users|home)\/[^/]+/,"~")];
    const dt = (sample.date||"").slice(0,8);
    const org = d.querySelector("input[name=org]:checked").value, byDate = org==="date", ev = org==="event";
    $("#destEvRow").hidden = !ev;
    if(ev) parts.push(evClean($("#destEvent").value).replace(/_+$/,"") || "…");
    else if(byDate && dt.length===8) parts.push(`${dt.slice(0,4)}-${dt.slice(4,6)}-${dt.slice(6,8)}`);
    if($("#destSplit").checked) parts.push(sample.kind==="HIF" ? "HEIF" : VIDEO.includes(sample.kind) ? "VIDEO" : (sample.kind||"RAF"));
    parts.push(sample.name||"DSCF0001.RAF");
    let txt = parts.join("/");
    if(vid && sample.handle!==vid.handle){
      const vp = [dest.replace(/^\/(Users|home)\/[^/]+/,"~")];
      const vd = (vid.date||"").slice(0,8);
      if(ev) vp.push(evClean($("#destEvent").value).replace(/_+$/,"") || "…");
      else if(byDate && vd.length===8) vp.push(`${vd.slice(0,4)}-${vd.slice(4,6)}-${vd.slice(6,8)}`);
      if($("#destSplit").checked) vp.push("VIDEO");
      vp.push(vid.name); txt += "\n" + vp.join("/");
    }
    $("#destPrev").textContent = txt; $("#destPrev").style.whiteSpace = "pre-line";
    $("#destDays").textContent = byDate && nDays>1 ? t("dest.days",{n:nDays}) : "";
    const inEv = isEvDir(dest);
    $("#destInEv").hidden = !inEv; $("#destInEv").textContent = t("dest.inEvent");
    $("#destNest").hidden = !(inEv && org!=="single"); $("#destNest").textContent = t("dest.nested",{n:evBase(dest)});
  }
  preview();
  d.querySelectorAll("input").forEach(i=>i.onchange=preview);
  $("#destPick").onclick = async ()=>{
    $("#destPick").disabled = true; $("#destPick").textContent = t("dest.picking");
    const r = await post("/api/choose-folder", {});
    $("#destPick").disabled = false; $("#destPick").textContent = t("dest.pick");
    if(r.path){ dest = r.path; $("#destPath").textContent = r.path; evDirPicked(); preview(); }
  };
  $("#destCancel").onclick = ()=>d.close();
  $("#destForm").onsubmit = async ev=>{
    ev.preventDefault();
    const org = d.querySelector("input[name=org]:checked").value;
    const evName = evClean($("#destEvent").value).replace(/_+$/,"");
    if(org==="event" && !evName){ $("#destErr").textContent = t("dest.eventEmpty"); return; }
    const r = await post("/api/dest-settings", {dest: dest, split_type: $("#destSplit").checked,
                       by_date: org==="date", event_mode: org==="event"});
    if(r.error){ $("#destErr").textContent = r.error; return; }
    dlEvent = org==="event" ? evName : "";
    S.settings = r.settings; S.dest = r.dest;
    d.close();
    afterDest(hs);
  };
  $("#destErr").textContent = "";
  d.showModal();
}

async function afterDest(hs){
  const {conflicts} = await post("/api/check",{handles:hs, event:dlEvent});
  if(!conflicts.length) return startDownload(hs, {});
  const same = conflicts.filter(c=>c.kind==="same"), diff = conflicts.filter(c=>c.kind!=="same");
  const others = hs.length-conflicts.length;
  if(NATIVE){
    // la finestra nativa disegna la scelta; i testi (gia' tradotti) arrivano da qui, una sola fonte per GNOME e Mac
    nativeMsg({type:"conflicts", hs,
      title: conflicts.length===1 ? t("conf.title1") : t("conf.titleN",{n:conflicts.length}),
      sub: t(others? (others===1?"conf.sub1":"conf.sub") : "conf.sub0",{n:others}),
      items: [...same, ...diff].map(c=>({h:c.handle, name:c.name, same:c.kind==="same", proposed:c.proposed||"",
        why: c.kind==="same"
          ? t("conf.same",{size:fmtSize(c.cam_size)}) + (c.local_date? t("conf.sameDate",{date:fmtDay(c.local_date)+" "+fmtTime(c.local_date)}) : "") + "."
          : t("conf.diff") + (c.local_date? t("conf.diffDetail",{ld:fmtDay(c.local_date)+" "+fmtTime(c.local_date), ls:fmtSize(c.local_size), cd:fmtDay(c.cam_date)+" "+fmtTime(c.cam_date), cs:c.cam_size?", "+fmtSize(c.cam_size):""}) : "") + "."})),
      labels: {skip:t("conf.skip"), over:t("conf.over"), saveAs:t("conf.saveAs"), ok:t("dl.btn"), cancel:t("cancel"),
               nothing:t("conf.nothing"), skipAll:t("conf.skip"), overAll:t("conf.over"), sameAll:t("conf.sameAll",{n:same.length}), newName:t("conf.newName")},
      others});
    return;
  }
  let h = `<p class="sub">${t(others? (others===1?"conf.sub1":"conf.sub") : "conf.sub0",{n:others})}</p>`;
  if(same.length>1) h += `<div class="all"><button type="button" class="quiet2" data-bulk="skip">${t("conf.skipAll")}</button><button type="button" class="quiet2" data-bulk="overwrite">${t("conf.overAll")}</button></div>`;
  for(const c of same) h += `<div class="conf" data-h="${c.handle}">
      <div class="fn">${esc(c.name)}</div>
      <div class="why">${t("conf.same",{size:fmtSize(c.cam_size)})}${c.local_date?t("conf.sameDate",{date:esc(fmtDay(c.local_date)+" "+fmtTime(c.local_date))}):""}.</div>
      <div class="opts"><label><input type="radio" name="a${c.handle}" value="skip" checked> ${t("conf.skip")}</label>
      <label><input type="radio" name="a${c.handle}" value="overwrite"> ${t("conf.over")}</label></div></div>`;
  for(const c of diff) h += `<div class="conf" data-h="${c.handle}">
      <div class="fn">${esc(c.name)}</div>
      <div class="why">${t("conf.diff")}${c.local_date?t("conf.diffDetail",{ld:esc(fmtDay(c.local_date)+" "+fmtTime(c.local_date)), ls:fmtSize(c.local_size), cd:esc(fmtDay(c.cam_date)+" "+fmtTime(c.cam_date)), cs:c.cam_size?", "+fmtSize(c.cam_size):""}):""}.</div>
      <div class="opts"><label><input type="radio" name="a${c.handle}" value="rename" checked> ${t("conf.saveAs")} <input type="text" name="n${c.handle}" value="${esc(c.proposed)}" aria-label="${esc(t("conf.newName"))}"></label>
      <label><input type="radio" name="a${c.handle}" value="skip"> ${t("conf.skip")}</label></div></div>`;
  $("#dlgBody").innerHTML = h;
  $("#dlgTitle").textContent = conflicts.length===1 ? t("conf.title1") : t("conf.titleN",{n:conflicts.length});
  const d = $("#dlg"); d.showModal();
  d.querySelectorAll("[data-bulk]").forEach(b=>b.onclick=()=>{ for(const c of same){ const r=d.querySelector(`input[name=a${c.handle}][value=${b.dataset.bulk}]`); if(r) r.checked=true; } });
  d.querySelectorAll("input[type=text]").forEach(x=>x.addEventListener("focus",()=>{ const r=x.closest(".opts").querySelector("input[value=rename]"); if(r) r.checked=true; }));
  // se per tutti i file la scelta e' "Non scaricare", il pulsante dice "Chiudi": nessun dubbio su cosa succede
  const okLabel = ()=>{ const all = conflicts.every(c=>(d.querySelector(`input[name=a${c.handle}]:checked`)||{}).value==="skip");
    $("#dlgOk").textContent = all && others===0 ? t("conf.nothing") : t("dl.btn"); };
  d.querySelectorAll("input[type=radio]").forEach(r=>r.addEventListener("change", okLabel));
  d.querySelectorAll("[data-bulk]").forEach(b=>b.addEventListener("click", okLabel));
  okLabel();
  $("#dlgCancel").onclick = ()=>d.close("cancel");
  $("#dlgForm").onsubmit = (ev)=>{
    ev.preventDefault();
    const options = {};
    for(const c of conflicts){
      const act = (d.querySelector(`input[name=a${c.handle}]:checked`)||{}).value || "skip";
      options[c.handle] = {action: act, name: act==="rename" ? d.querySelector(`input[name=n${c.handle}]`).value : undefined};
    }
    d.close("ok");
    startDownload(hs, options);
  };
}
$("#cancel").onclick = ()=>fetch("/api/cancel",{method:"POST"});
$("#openDir").onclick = ()=>fetch("/api/open-folder",{method:"POST"});

let trayClosedAt = -1, batchBase = 0, failBase = 0, dlPending = false;
function tray(){
  const tr=$("#tray"), c=S.current, q=S.queue.length;
  const set = (mode, name, info, pct)=>{
    tr.dataset.mode = mode;
    $("#trName").textContent = name; $("#trInfo").textContent = info;
    $("#trBar").style.width = (pct||0)+"%";
    $("#cancel").hidden = mode!=="run"; $("#trClose").hidden = mode==="run";
    $("#trIcon").textContent = mode==="ok" ? "✓" : mode==="warn" ? "!" : "";
    if(NATIVE){ nativeTransfer({mode, name, info, pct:pct||0, n:S.done.length+S.failed.length,
                                cancel:t("cancel"), open:t("tray.openDir"), all: Object.keys(S.batch||{}).length>1 ? t("queue.all") : ""}); return; }
    $("#trAll").hidden = Object.keys(S.batch||{}).length<2;
    tr.classList.add("show");
  };
  if(c || S.done.length > batchBase || S.failed.length > failBase) dlPending = false;
  if(!c && (dlPending || S.queue.length)){
    set("run", t("tray.start"), "", 0);
  } else if(!c && S.pending_n){
    set("warn", t("tray.interrupted",{n:S.pending_n}), t(S.status==="ready" ? "tray.interrupted.go" : "tray.interrupted.wait"));
  } else if(c){
    trayClosedAt = -1;
    const pct = c.total? Math.round(100*c.got/c.total):0;
    const left = c.speed? Math.round((c.total-c.got)/c.speed):null;
    set("run", `${c.name}  ${pct}%`, t("tray.of",{a:fmtSize(c.got), b:fmtSize(c.total), speed:(c.speed/1048576).toFixed(1)}) + (left!==null? t("tray.left",{n:left}):"") + (q? t("tray.queue",{n:q}):""), pct);
  } else if((S.done.length || S.failed.length) && trayClosedAt !== S.done.length + S.failed.length){
    // download finiti: riquadro di riepilogo con "Apri cartella" al posto della barra
    const n = Math.max(0, S.done.length - batchBase), last = S.done[S.done.length-1];
    const dir = last && last.path ? last.path.replace(/\/[^/]+$/,"").replace(/^\/(Users|home)\/[^/]+/,"~") : S.dest;
    const fl = S.failed.length;
    set(fl? "warn" : "ok",
        fl? t("tray.doneFail",{n, f:fl}) : (n===1? t("tray.done1") : t("tray.done",{n})),
        fl? S.failed[fl-1].name+": "+S.failed[fl-1].error : t("tray.where",{dir}));
  } else { tr.classList.remove("show"); if(NATIVE) nativeTransfer({mode:"none"}); }
}
let nativeTrKey = "";
function nativeTransfer(o){
  const k = JSON.stringify({type:"transfer", ...o});
  if(k===nativeTrKey) return;
  nativeTrKey = k; nativeMsg(JSON.parse(k));
}
// 1.1: "Mostra tutti": tutti i file di questo download, con miniatura e stato
$("#trAll").onclick = ()=>openQueue();
$("#qClose").onclick = ()=>$("#queue").close();
$("#qStop").onclick = ()=>fetch("/api/cancel",{method:"POST"});
function openQueue(){ queuePaint(true); if(!$("#queue").open) $("#queue").showModal(); }
let qKey = "";
function queuePaint(force){
  const dlg = $("#queue"); if(!force && !dlg.open) return;
  const fm = new Map(S.files.map(f=>[f.handle,f])), gm = new Map(groups().map(g=>[g.base,g]));
  const B = S.batch||{}, c = S.current;
  const hs = qHs.length ? qHs : Object.keys(B).map(Number);
  const rows = hs.map(h=>{ const f = fm.get(h); if(!f) return null;
    const b = B[h]; let st, cls = "";
    if(c && c.handle===h) st = "run";
    else if(b==="done"){ st = "✓ "+t("queue.done"); cls = "ok"; }
    else if(b==="skip"){ st = t("queue.skipped"); cls = "ok"; }
    else if(b==="fail"){ st = t("queue.fail"); cls = "err"; }
    else st = t("queue.wait");
    return {h, f, st, cls}; }).filter(Boolean);
  const nDone = rows.filter(r=>r.cls==="ok").length;
  $("#qHead").textContent = t("queue.head",{a:nDone, b:rows.length});
  $("#qStop").hidden = !(c || (S.queue_h||[]).length);
  const pct = c && c.total ? Math.round(100*c.got/c.total) : 0;
  const key = JSON.stringify([LANG, rows.map(r=>[r.h, r.st, r.cls]), pct, S.thumbs_ready.length]);
  if(key===qKey && !force) return; qKey = key;
  const ready = new Set(S.thumbs_ready);
  $("#qList").innerHTML = rows.length ? rows.map(r=>{
    const g = gm.get(r.f.base), th = g ? thumbHandle(g) : r.h;
    const img = ready.has(th) ? `<img alt="" src="/api/thumb/${th}?b=${encodeURIComponent(r.f.base)}&z=${((g&&(g.files.JPG||g.files.RAF))||{}).size||0}">` : "";
    const right = r.st==="run" ? `<span class="qbar"><i style="width:${pct}%"></i></span>` : `<span class="qst ${r.cls}">${esc(r.st)}</span>`;
    return `<div class="qrow${r.st==="run"?" qrun":r.cls?"":" qtodo"}"><span class="qimg">${img}</span><span class="qname"><b>${esc(r.f.name)}</b><small>${fmtSize(r.f.size)}</small></span>${right}</div>`; }).join("")
    : `<p class="muted">${t("queue.empty")}</p>`;
  queueFollow(force);
}
// l'elenco segue lo scaricamento: il file in corso resta al centro (se e' tutto fermo, il primo non ancora scaricato).
// Se scorri tu con il mouse o la tastiera, per qualche secondo l'elenco resta dove l'hai messo.
let qUserAt = 0;
["wheel","touchmove","keydown","mousedown"].forEach(ev=>$("#qList").addEventListener(ev, ()=>{ qUserAt = Date.now(); }, {passive:true}));
function queueFollow(now){
  if(Date.now()-qUserAt < 5000) return;
  const L = $("#qList"), r = L.querySelector(".qrun") || L.querySelector(".qtodo, .qst.err");
  const row = r && r.closest(".qrow"); if(!row) return;
  const top = row.offsetTop - L.offsetTop - (L.clientHeight - row.offsetHeight)/2;
  L.scrollTo({top: Math.max(0, top), behavior: now ? "auto" : "smooth"});
}
$("#trClose").onclick = ()=>{ trayClosedAt = S.done.length + S.failed.length; $("#tray").classList.remove("show"); };

// ---------------------------------------------------------------- scelta iniziale
let wiz = null, xaRunning = "", xaChecked = 0;
function checkXA(){
  if(Date.now()-xaChecked < 3000) return; xaChecked = Date.now();
  post("/api/xacquire", {}).then(r=>{ if(r.running!==xaRunning){ xaRunning=r.running; noticeKey=""; render(); } });
}
function langSeg(attr, current, label){
  return `<div class="seg" role="group" aria-label="${esc(label)}">${Object.entries(LANGS).map(([k,v])=>`<button ${attr}="${k}" aria-pressed="${current===k}">${v}</button>`).join("")}</div>`;
}
// icone generiche, come nella barra laterale del Finder: una fotocamera uguale per tutte, la scheda SD per il lettore
const CAM_ICON = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 11.5a2.5 2.5 0 0 1 2.5-2.5h3.2l1.8-2.6h9l1.8 2.6h3.2a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-19A2.5 2.5 0 0 1 4 23.5z"/><circle cx="16" cy="17" r="5.2"/><circle cx="24.2" cy="12.6" r=".9" class="dot"/></svg>`;
const FILM_ICON = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3.5" y="6.5" width="25" height="19" rx="2.5"/><rect x="10" y="11" width="12" height="10" rx="1"/><path d="M6.5 10v1.5M6.5 14.5V16M6.5 19.5V21M25.5 10v1.5M25.5 14.5V16M25.5 19.5V21"/></svg>`;
const SD_ICON = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10.5 4h11a2.5 2.5 0 0 1 2.5 2.5v19a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 6 25.5V10z"/><path d="M12 8v4.5M15 8v4.5M18 8v4.5M21 8v4.5"/></svg>`;
// cosa c'e' collegato adesso (fotocamere sul cavo, schede nel lettore): un pallino verde sulla scelta
let DEV = {usb:[], cards:[]}, devTimer = 0;
const norm = x => String(x||"").toUpperCase().replace(/[^A-Z0-9]/g, "");
function devOf(c){
  const cam = CAMS.cameras[c] || {};
  if(cam.icon === "reader") return DEV.cards.length ? t("dev.card", {v: DEV.cards.join(", ")}) : "";
  if(DEV.usb.some(u => u!=="?" && (norm(u) === norm(c) || norm(u).endsWith(norm(c))))) return t("dev.usb");
  return "";
}
async function pollDevices(){
  clearTimeout(devTimer);
  if(!S || S.status !== "setup"){ devTimer = 0; return; }
  try{
    const r = await fetch("/api/devices"); const d = await r.json();
    if(JSON.stringify(d) !== JSON.stringify(DEV)){ DEV = d; render(); }
  }catch(e){}
  devTimer = setTimeout(pollDevices, 3000);
}
function camArt(c){ return (CAMS.cameras[c]||{}).icon==="reader" ? SD_ICON : CAM_ICON; }

function wizard(){
  const names = Object.keys(CAMS.cameras);
  if(!wiz){ const st=S.settings||{}; wiz = {camera: CAMS.cameras[st.camera]? st.camera : names[0], method: st.method}; }
  const cam = CAMS.cameras[wiz.camera];
  // il cavo c'e' su macOS (ImageCaptureCore) e su Linux (libgphoto2); su Windows arrivera' dopo
  const methods = cam.methods.filter(m => m!=="cable" || !S.platform || S.platform==="darwin" || S.platform.startsWith("linux"));
  if(!methods.includes(wiz.method)) wiz.method = methods[0];
  let h = `<div class="pick cams" role="radiogroup" aria-label="${esc(t("wiz.title"))}">`;
  if(!devTimer) pollDevices();
  for(const c of names){
    const dv = devOf(c);
    h += `<button class="opt camcard ${wiz.camera===c?'on':''}" role="radio" aria-checked="${wiz.camera===c}" data-cam="${esc(c)}">${camArt(c)}<span class="camtxt"><b>${esc(CAMS.cameras[c].label? loc(CAMS.cameras[c].label) : c)}</b>${dv?`<small class="live">${esc(dv)}</small>`:""}</span></button>`;
  }
  const ml = ((S.settings||{}).menu_lang||{})[wiz.camera] || LANG;
  const camLabel = cam.label? loc(cam.label) : wiz.camera;
  h += `</div>`;
  // una Fujifilm sul cavo di cui non so ancora il modello: lo dico una volta sola, sotto la riga, senza
  // attribuirlo a una fotocamera (il modello lo imparo al primo collegamento col cavo)
  if(DEV.usb.includes("?")) h += `<p class="devnote"><span class="livedot"></span>${esc(t("dev.usbAny"))}</p>`;
  if(cam.methods.some(m=>m!=="card")) h += `<div class="langrow"><span class="lbl">${t("wiz.menuLang",{cam:esc(camLabel)})}</span>${langSeg("data-ml", ml, t("wiz.menuLang",{cam:camLabel}))}</div>`;
  else if(cam.note) h += `<p class="tip">${esc(loc(cam.note))}</p>`;
  const onlyCard = cam.methods.length===1 && cam.methods[0]==="card";   // "Lettore di schede": niente da scegliere
  h += `<h2 class="q" ${onlyCard?'hidden':''}>${t("wiz.how")}</h2><div class="pick col" role="radiogroup" aria-label="${esc(t("wiz.how"))}" ${onlyCard?'hidden':''}>`;
  for(const m of ["home","direct","cable","card"]){
    const ok = methods.includes(m);
    if(!cam.methods.includes(m)) continue;   // si mostrano solo i collegamenti che questa fotocamera ha davvero
    const why = cam.methods.includes(m) ? t("method.notHere") : loc(cam.unavailable);
    h += `<button class="opt ${wiz.method===m?'on':''}" role="radio" aria-checked="${wiz.method===m}" data-m="${m}" ${ok?'':'disabled'}><b>${t("method."+m)}</b><small>${ok?t("method."+m+".d"):esc(why)}</small></button>`;
  }
  h += `</div><div class="wizbar"><button class="go" id="wizGo">${t("wiz.start")}</button>`;
  if(cam.methods.includes("home")) h += `<button class="linkish" id="wizReg">${t("wiz.register")}</button>`;
  // nelle app vere la lingua sta nelle Impostazioni e la versione in "Informazioni su Provino"
  h += NATIVE ? `</div>` : `</div><div class="foot"><div class="langrow"><span class="lbl">${t("lang.label")}</span>${langSeg("data-lang", LANG, t("lang.label"))}</div><p class="disc">Provino ${esc(S.version)} · ${t("app.disclaimer")}</p></div>`;
  return h;
}
document.addEventListener("click", e=>{
  const c = e.target.closest("[data-cam]"); if(c){ wiz.camera=c.dataset.cam; noticeKey=""; render(); return; }
  const m = e.target.closest("[data-m]"); if(m && !m.disabled){ wiz.method=m.dataset.m; noticeKey=""; render(); return; }
  const ml = e.target.closest("[data-ml]");
  if(ml){ post("/api/menu-lang", {camera: wiz.camera, lang: ml.dataset.ml}).then(r=>{ S.settings = r.settings; noticeKey=""; render(); }); return; }
  const lg = e.target.closest("[data-lang]");
  if(lg){ setLang(lg.dataset.lang, true); return; }
  if(e.target.closest("#wizGo")){ ticked.clear(); post("/api/start", wiz).then(poll); return; }
  if(e.target.closest("#wizReg")){ post("/api/register", {camera: wiz.camera}).then(poll); return; }
  if(e.target.closest("[data-change]")){ wiz=null; built=false; post("/api/stop", {}).then(poll); return; }
  if(e.target.closest("#xaQuit")){ post("/api/xacquire-quit", {}).then(r=>{ xaRunning=r.running; noticeKey=""; render(); }); return; }
  if(e.target.closest("#openIC")){ post("/api/open-imagecapture", {}); return; }
  if(e.target.closest("#openDir2")){ post("/api/open-folder", {}); return; }
});
function setLang(l, save){
  if(!I18N[l]) l = "en";
  LANG = l; noticeKey = ""; built = false; metaShown = null;
  applyStatic();
  if(save) post("/api/ui-lang", {lang: l});
  if(S) render();
}

// ---------------------------------------------------------------- rendering
// ---------------------------------------------------------------- cornice nativa (finestra GNOME)
// Nella finestra GNOME il titolo, Scarica, il pannello e "Cambia fotocamera" stanno nella barra della finestra:
// la pagina manda lo stato alla finestra e la finestra rimanda i comandi (window.provinoNative).
const NATIVE = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.provino);
if(NATIVE) document.documentElement.classList.add("native");
let nativeKey = "";
function nativeState(){
  if(!NATIVE) return;
  const ready = S.status==="ready" && S.files.length>0;
  const go = $("#go");
  const st = {
    ready, status: S.status,
    title: ready ? ($("#camName").textContent || "Provino") : "Provino",
    subtitle: ready ? [$("#camMeta").textContent, $("#camInfo").textContent].filter(Boolean)[0] || "" : "",
    go: { label: go.firstChild ? (go.childNodes[0].textContent || t("dl.btn")) : t("dl.btn"), small: (go.querySelector("small")||{}).textContent || "", enabled: ready && !go.disabled },
    split: !!split, canChange: S.status!=="setup", lang: LANG,
  };
  if(ready){
    const files = S.files||[];
    const okF = new Set(); for(const g of groups()) if(shotOk(g)) for(const f of Object.values(g.files)) okF.add(f.handle);
    const nK = k => files.filter(f=>okF.has(f.handle)).filter(f=>k==="VIDEO"? VIDEO.includes(f.kind) : f.kind===k).length;
    const sel = $("#filmSel");
    st.filter = filter;
    st.hasVideo = files.some(f=>VIDEO.includes(f.kind));
    st.films = sel && !sel.hidden ? [...sel.options].map(o=>[o.value, o.textContent]) : [];
    st.film = filmFilter || "";
    st.counts = {JPG:nK("JPG"), RAF:nK("RAF"), HIF:nK("HIF"), VIDEO:nK("VIDEO"),
                 both:nK("JPG")+nK("RAF"), fresh:files.filter(f=>!f.on_mac && okF.has(f.handle)).length};
    st.picked = picked.size;
    st.sum = (go.querySelector("small")||{}).textContent || "";
  }
  const k = JSON.stringify({type:"state", ...st});
  if(k===nativeKey) return;
  nativeKey = k;
  try{ window.webkit.messageHandlers.provino.postMessage(k); }catch(e){}
}
function nativeMsg(o){ try{ window.webkit.messageHandlers.provino.postMessage(JSON.stringify(o)); }catch(e){} }
window.provinoNative = function(cmd, arg){
  if(cmd==="download"){ const hs=[...picked]; if(hs.length) askDest(hs); }
  else if(cmd==="filter"){ setFilter(arg); paint(); }
  else if(cmd==="film"){ filmFilter = arg||""; filmOptions(); paint(); }
  else if(cmd==="select"){ if(arg==="fresh") $("#selNew").click(); else if(arg==="none") $("#selNone").click();
    else if(arg==="bydate"){ openByDate(); }
    else if(arg==="visible"){ for(const g of groups()) wanted(g).forEach(f=>picked.add(f.handle)); paint(); }
    else selectAll(arg); }
  else if(cmd==="conflictsDone"){ startDownload(arg.hs, arg.options||{}); }
  else if(cmd==="lang"){ setLang(arg, true); }
  else if(cmd==="pdf"){ pdfAsk(); }
  else if(cmd==="pdfGo"){ pdfGo(arg||{}); }
  else if(cmd==="pdfRead"){ pdfRead(arg); }
  else if(cmd==="queue"){ openQueue(); }
  else if(cmd==="trayClosed"){ trayClosedAt = S.done.length + S.failed.length; tray(); }
  else if(cmd==="cancelDownload" && pdfBusy){ pdfCancel = true; }
  else if(cmd==="cancelDownload"){ fetch("/api/cancel",{method:"POST"}); }
  else if(cmd==="openFolder"){ fetch("/api/open-folder",{method:"POST"}); }
  else if(cmd==="destConfirmed"){ (async ()=>{
      const r = await post("/api/dest-settings", {dest: arg.dest, split_type: !!arg.split_type, by_date: !!arg.by_date && !arg.event, event_mode: !!arg.event});
      if(r.error){ nativeMsg({type:"error", text:r.error}); return; }
      dlEvent = arg.event ? evClean(arg.event).replace(/_+$/,"") : "";
      S.settings = r.settings; S.dest = r.dest; afterDest(arg.hs); })(); }
  else if(cmd==="split"){ $("#viewToggle").click(); }
  else if(cmd==="change"){ wiz=null; built=false; post("/api/stop", {}).then(poll); }
  else if(cmd==="theme"){ document.documentElement.dataset.theme = arg || ""; }
  nativeState();
};

function render(){
  setTimeout(nativeState, 0);
  // collegamento perso: chiudo la foto a tutto schermo, cosi' si vede subito il messaggio
  if(S.status!=="ready" && !$("#full").hidden){ $("#full").hidden = true; zoomFit($("#fbox")); try{ if(document.fullscreenElement) document.exitFullscreen().catch(()=>{}); }catch(e){} }
  if(S.status!=="ready" && cmpIsOpen()) cmpClose();
  if(S.status==="setup") cmpSel.length = 0;      // altra fotocamera o altra scheda: si riparte da capo
  $("#cmpbar").hidden = !(S.status==="ready" && S.files.length);
  if(S.status!=="ready"){ $("#fpanel").hidden = true; if(S.status==="setup") for(const k of RNG) rng[k] = null; }   // altra fotocamera o scheda: si riparte senza questi filtri
  layout();
  // nelle app native "Cambia fotocamera" sta solo nella barra della finestra (icona + scritta finche' non si e' dentro)
  const back = NATIVE ? "" : `<button class="linkish" data-change>${t("changeLong")}</button>`;
  if(S.status==="ready" && !S.files.length){ tray(); notice(t("empty.title"), t("empty.text"), false, back); return; }
  if(S.status==="ready"){ if(!built) build(); else paint(); tray(); return; }
  tray();
  const c = S.choice||{}, cam = c.camera || "";
  const msg = serverMsg();
  if(S.status==="setup"){
    notice(t("wiz.title"), msg? `<span class="ok">${msg}</span>`:"", false, "", wizard());
    return;
  }
  if(S.status==="registering"){ const reg = ((CAMS.cameras[cam]||{}).steps||{}).register; notice(t("register.title"), t(loc(reg)), true, back); return; }
  const isCable = c.method==="cable";
  if(isCable) checkXA();
  const xaWarn = (isCable && xaRunning) ? `<span class="warn">${t("xa.warn",{app:esc(xaRunning)})} <button class="quiet2" id="xaQuit">${t("xa.quit",{app:esc(xaRunning)})}</button></span>` : "";
  const cableWarn = isCable ? `<span class="warn">${t("cable.warn")}</span>` : "";
  if(S.status==="cable"){
    notice(t("connect.cable.title",{cam}), cableWarn + (msg? `<span class="err">${msg}</span>` : ""), false,
      xaWarn + `<div class="wizbar"><button class="go" id="openIC">${t("cable.openIC")}</button><button class="quiet" id="openDir2">${t("cable.openDir")}</button></div>` + back, checklist(false));
    return;
  }
  const btn = `<button class="go" id="reconnect">${t("reconnect")}</button>`;
  const isCard = c.method==="card";
  if(S.status==="waiting") notice(isCard? t("connect.card.title") : isCable? t("connect.cable.title",{cam}) : t("connect.title",{cam}), cableWarn + xaWarn + (msg? `<span class="err">${msg}</span>` : t("connect.follow")), false, back, checklist(false));
  else if(S.status==="connecting") notice(isCard? t("card.found") : t("connected.title",{cam:S.camera||cam}), (S.camera_id? S.camera_id+". ":"") + msg, true, "", checklist(true));
  else if(S.status==="error") notice(t("notconnected.title"), `<span class="err">${msg}</span>`, false, btn+back, checklist(false));
  else notice("Provino", t("starting"), true);
}
document.addEventListener("click", e=>{ if(e.target.closest("#reconnect")) post("/api/reconnect",{}).then(poll); });

let timer=null;
async function poll(){
  clearTimeout(timer);
  try{
    const r = await fetch("/api/state"); const prev=S; S = await r.json();
    if(prev && prev.files.length!==S.files.length) built=false;
    // l'ora di scatto puo' arrivare dopo, dall'EXIF: se cambia, ridisegno la griglia (giorni e ordine)
    if(prev && prev.files.map(f=>f.date).join()!==S.files.map(f=>f.date).join()) built=false;
    if(S.meta_n!==metaN){ metaN = S.meta_n; loadMeta(); }
    // download interrotti dal cavo: tornano selezionati, basta premere Scarica
    const pk = (S.pending||[]).join(",");
    if(pk && pk!==pendingKey){ for(const h of S.pending) picked.add(h); }
    pendingKey = pk;
    render();
    queuePaint(false);
  } catch(e){ noticeKey=""; notice(t("closed.title"), t("closed.text"), false); findNewer(); return; }
  timer = setTimeout(poll, S && (S.current||dlPending||S.status!=="ready") ? 700 : 1500);
}

(async function init(){
  CAMS = await (await fetch("/api/cameras")).json();
  const st = await (await fetch("/api/state")).json();
  const saved = (st.settings||{}).ui_lang;
  const sys = (navigator.language||"en").slice(0,2).toLowerCase();
  setLang(saved || (I18N[sys] ? sys : "en"), !saved);
  poll();
})();

// ---------------------------------------------------------------- anteprima grande
// Vista divisa: griglia a sinistra, foto grande a destra. Clic sulla foto grande = 100% (1 pixel
// della foto = 1 pixel dello schermo), trascina per spostarti. F o doppio clic = schermo intero.
let split = false;   // all'avvio sempre la griglia con tutte le foto; la vista divisa e' un'opzione
const bigCache = new Map();     // base -> {url, kind, w, h}
let bigReq = null, bigFor = null, bigRetry = null;

function curGroup(){ return cur ? groups().find(g=>g.base===cur) : null; }
function visibleBases(){ return groups().filter(g=>wanted(g).length).map(g=>g.base); }
function fullOpen(){ return !$("#full").hidden; }
// divisione trascinabile tra griglia e foto grande (larghezza ricordata, separata per foto e foto+META)
const VW = {photo:0, meta:0};
try{ const o = JSON.parse(localStorage.getItem("provino.vw")||"{}"); VW.photo = +o.photo||0; VW.meta = +o.meta||0; }catch(e){}
function vwKey(){ return document.body.classList.contains("metaon") ? "meta" : "photo"; }
function vwClamp(w){ return Math.round(Math.max(320, Math.min(innerWidth - 220, w))); }
function vwApply(){
  const w = VW[vwKey()];
  if(w) document.body.style.setProperty("--vw", vwClamp(w)+"px"); else document.body.style.removeProperty("--vw");
}
new MutationObserver(vwApply).observe(document.body, {attributes:true, attributeFilter:["class"]});
addEventListener("resize", vwApply);
(function(){
  const g = $("#vgrip"); if(!g) return;
  let x0 = 0, w0 = 0;
  g.addEventListener("pointerdown", e=>{
    e.preventDefault(); g.setPointerCapture(e.pointerId);
    x0 = e.clientX; w0 = $("#viewer").getBoundingClientRect().width;
    document.body.classList.add("vdrag");
  });
  g.addEventListener("pointermove", e=>{
    if(!document.body.classList.contains("vdrag")) return;
    VW[vwKey()] = vwClamp(w0 + (x0 - e.clientX)); vwApply();
  });
  const end = ()=>{ if(!document.body.classList.contains("vdrag")) return;
    document.body.classList.remove("vdrag");
    try{ localStorage.setItem("provino.vw", JSON.stringify(VW)); }catch(e){} };
  g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
  g.addEventListener("dblclick", ()=>{ VW[vwKey()] = 0; vwApply(); try{ localStorage.setItem("provino.vw", JSON.stringify(VW)); }catch(e){} });
})();
function splitActive(){ return split && innerWidth > 900; }

function layout(){
  document.body.classList.toggle("split", splitActive() && S && S.status==="ready");
  $("#viewer").hidden = !(splitActive() && S && S.status==="ready");
  $("#viewToggle").setAttribute("aria-pressed", split);
  const bar = $("#bar");
  if(!bar.hidden) document.documentElement.style.setProperty("--barh", bar.offsetHeight+"px");
}
addEventListener("resize", ()=>{ layout(); zoomFit($("#vbox")); zoomFit($("#fbox")); });
$("#viewToggle").onclick = ()=>{
  split = !split;
  if(!split) document.body.classList.remove("metaon"); else if(vtab==="meta") document.body.classList.add("metaon");
  layout(); if(split) loadBig();
  if(cur) gridCenter([cur], cur);       // le colonne cambiano: la foto che stavi guardando resta in vista
};

function setCur(base, scroll){
  if(!base) return;
  const changed = base!==cur;
  cur = base;
  for(const fr of document.querySelectorAll(".frame")) fr.classList.toggle("cur", fr.dataset.b===cur);
  if(scroll){ const fr = document.querySelector(`.frame[data-b="${CSS.escape(base)}"]`); if(fr) fr.scrollIntoView({block:"nearest"}); }
  if(changed){ zoomFit($("#vbox")); zoomFit($("#fbox")); }
  viewerPaint(); loadBig();
}
function step(d){
  const v = visibleBases(); if(!v.length) return;
  let i = v.indexOf(cur);
  i = i<0 ? 0 : Math.max(0, Math.min(v.length-1, i+d));
  setCur(v[i], true);
}
function toggleCur(){ if(cur){ toggleGroup(cur); anchor = cur; } }

function viewerPaint(){
  layout();
  const g = curGroup();
  const on = g && wanted(g).some(f=>picked.has(f.handle));
  for(const id of ["#vsel","#fsel"]){ const b=$(id); b.textContent = t(on?"view.selected":"view.sel"); b.setAttribute("aria-pressed", !!on); b.disabled = !g; }
  $("#vfull").disabled = !g;
  for(const b of document.querySelectorAll("#vrotL,#vrotR,#frotL,#frotR")) b.disabled = !g || isVideo(g);
  applyTurn();
  const name = g ? g.base.replace(/^_/,"") : "";
  const c = g && bigCache.get(g.base);
  const src = c ? `${t(c.kind==="RAF"?"view.srcRAF":"view.srcJPG")}, ${c.w}×${c.h} px` : (g? fmtDay(g.date)+" "+fmtTime(g.date) : "");
  if(vtab==="meta" || fmetaOn) renderMeta();
  $("#vname").textContent = $("#fname").textContent = name;
  $("#vsrc").textContent = $("#fsrc").textContent = src;
}

// ---------------------------------------------------------------- provino a contatto in PDF
let pdfCancel = false, pdfBusy = false;
function pdfShots(){
  // le foto scelte; se non ne hai scelte, tutte quelle che vedi (filtri compresi); mai i video
  const gs = groups().filter(g=>!isVideo(g));
  const chosen = gs.filter(g=>Object.values(g.files).some(f=>picked.has(f.handle)));
  if(chosen.length) return chosen;
  const vis = new Set([...document.querySelectorAll(".sheet .frame:not([hidden])")].map(el=>el.dataset.b));
  return gs.filter(g=>vis.has(g.base));
}
function pdfDefaultTitle(gs){
  const days = [...new Set(gs.map(g=>(g.date||"").slice(0,8)).filter(Boolean))].sort();
  if(!days.length) return "Provino";
  return days.length===1 ? t("pdf.day", {d: fmtDay(days[0])}) : t("pdf.days", {a: fmtDay(days[0]), b: fmtDay(days[days.length-1])});
}
function pdfAsk(){
  if(!S || S.status!=="ready" || pdfBusy) return;
  const gs = pdfShots();
  if(!gs.length) return;
  const title = pdfDefaultTitle(gs);
  if(NATIVE){ nativeMsg({type:"pdfAsk", n: gs.length, title, labels:{head: t("pdf.head", {n: gs.length}), body: t("pdf.body"),
                 title: t("pdf.titleLbl"), ok: t("pdf.create"), cancel: t("cancel")}}); return; }
  const v = prompt(t("pdf.head", {n: gs.length}) + "\n" + t("pdf.titleLbl"), title);
  if(v!==null) pdfGo({title: v || title});
}
async function pdfBig(g){
  const h = (g.files.JPG||g.files.RAF||g.files.HIF||Object.values(g.files)[0]).handle;
  for(let i=0; i<60 && !pdfCancel; i++){
    const r = await fetch(`/api/big/${h}?b=${encodeURIComponent(g.base)}&pdf=1`);
    if(r.status===409){ await new Promise(res=>setTimeout(res, 700)); continue; }
    if(!r.ok) return null;
    return await r.blob();
  }
  return null;
}
async function pdfJpeg(blob, max){
  const url = URL.createObjectURL(blob);
  try{
    const im = await new Promise((res, rej)=>{ const x=new Image(); x.onload=()=>res(x); x.onerror=rej; x.src=url; });
    const s = Math.min(1, max/Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth*s); c.height = Math.round(im.naturalHeight*s);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    const d = c.toDataURL("image/jpeg", 0.82);
    return d.slice(d.indexOf(",")+1);
  } finally { URL.revokeObjectURL(url); }
}
async function pdfGo(o){
  if(pdfBusy) return;
  const gs = pdfShots(); if(!gs.length) return;
  pdfBusy = true; pdfCancel = false;
  const prog = (i)=>{ const msg = t("pdf.making", {i, n: gs.length});
    if(NATIVE) nativeTransfer({mode:"run", name: msg, info:"", pct: Math.round(i*100/gs.length), n:-1, cancel: t("cancel"), open:""});
    else document.title = msg; };
  try{
    await post("/api/pdf/start", {});
    for(let i=0; i<gs.length && !pdfCancel; i++){
      prog(i+1);
      const g = gs[i], m = META[g.base] || {};
      const blob = await pdfBig(g); if(!blob) continue;
      const jpeg = await pdfJpeg(blob, 1400);
      const kinds = Object.keys(g.files).map(k=>k==="HIF"?"HEIF":k).join(" + ");
      await post("/api/pdf/add", {jpeg, name: g.base, line2: [fmtDay(g.date), fmtTime(g.date)].filter(Boolean).join(" · "),
                                  line3: [m.film ? filmName(m.film) : "", kinds].filter(Boolean).join(" · ")});
    }
    if(pdfCancel){ await post("/api/pdf/start", {}); return; }
    const r = await post("/api/pdf/finish", {title: o.title, path: o.path || "", subtitle: t("pdf.sub", {n: gs.length}), check_label: t("pdf.like")});
    if(r && r.ok){
      if(NATIVE) nativeMsg({type:"pdfDone", path: r.path, title: t("pdf.done"), open: t("pdf.open")});
      else { await post("/api/open-file", {path: r.path}); }
    } else if(NATIVE) nativeMsg({type:"error", text: t("pdf.fail")});
    else alert(t("pdf.fail"));
  } finally {
    pdfBusy = false;
    if(NATIVE) nativeTransfer({mode:"none"}); else document.title = "Provino";
  }
}

// le scelte di chi ha ricevuto il PDF: seleziono quelle foto, pronte da scaricare
async function pdfRead(path){
  const r = await post("/api/pdf/read", {path});
  if(!r || !r.ok){ nativeMsg({type:"error", text: t("pdf.readFail")}); return; }
  const by = new Map(groups().map(g=>[g.base, g]));
  let found = 0, missing = 0;
  if(r.names.length) picked.clear();
  for(const b of r.names){
    const g = by.get(b);
    if(!g){ missing++; continue; }
    found++;
    for(const f of Object.values(g.files)) picked.add(f.handle);
  }
  paint && paint();
  const text = !r.names.length ? t("pdf.readNone") : missing ? t("pdf.readSome", {n: found, m: missing}) : t("pdf.readOk", {n: found});
  if(NATIVE) nativeMsg({type:"toast", text}); else alert(text);
}

// ---------------------------------------------------------------- istogramma (calcolato qui dalla foto mostrata)
const HISTO = new Map();
function histoOf(img){
  const k = img.currentSrc || img.src;
  if(!k || !img.complete || !img.naturalWidth) return null;
  if(HISTO.has(k)) return HISTO.get(k);
  const W = Math.min(480, img.naturalWidth), H = Math.max(1, Math.round(W*img.naturalHeight/img.naturalWidth));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d", {willReadFrequently:true});
  let d;
  try{ x.drawImage(img, 0, 0, W, H); d = x.getImageData(0, 0, W, H).data; }catch(e){ return null; }
  const r = new Float32Array(256), g = new Float32Array(256), b = new Float32Array(256), l = new Float32Array(256);
  for(let i=0; i<d.length; i+=4){ r[d[i]]++; g[d[i+1]]++; b[d[i+2]]++; l[(0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2])|0]++; }
  const h = {r, g, b, l, low: img.classList.contains("low")};
  if(!h.low){ HISTO.set(k, h); if(HISTO.size > 60) HISTO.delete(HISTO.keys().next().value); }
  return h;
}
function drawHisto(){
  for(const [pane, pic] of [["#vmeta","#vpic"],["#fmeta","#fpic"]]){
    const cv = document.querySelector(pane+" .histo canvas"), img = $(pic);
    if(!cv || !img) continue;
    const h = histoOf(img), x = cv.getContext("2d"), W = cv.width, H = cv.height;
    x.clearRect(0, 0, W, H);
    if(!h) continue;
    // scala: il picco tra i toni intermedi (i pixel bruciati o chiusi non schiacciano tutto il resto)
    let top = 1;
    for(const a of [h.r, h.g, h.b, h.l]) for(let i=2; i<254; i++) if(a[i] > top) top = a[i];
    const curve = (a, fill)=>{
      x.beginPath(); x.moveTo(0, H);
      for(let i=0; i<256; i++) x.lineTo(i*W/255, H - Math.min(1, a[i]/top)*(H-4));
      x.lineTo(W, H); x.closePath(); x.fillStyle = fill; x.fill();
    };
    const dark = getComputedStyle(document.body).getPropertyValue("color-scheme").includes("dark")
      || matchMedia("(prefers-color-scheme: dark)").matches && document.documentElement.dataset.theme !== "light"
      || document.documentElement.dataset.theme === "dark";
    x.globalCompositeOperation = dark ? "lighter" : "multiply";
    if(dark){ curve(h.r, "rgba(255,69,58,.55)"); curve(h.g, "rgba(48,209,88,.55)"); curve(h.b, "rgba(10,132,255,.6)"); }
    else { curve(h.r, "rgba(255,110,100,.75)"); curve(h.g, "rgba(110,220,130,.75)"); curve(h.b, "rgba(100,160,255,.75)"); }
    x.globalCompositeOperation = "source-over";
    cv.parentElement.classList.toggle("low", h.low);
  }
}
for(const id of ["#vpic","#fpic"]){ const im = $(id); if(im) im.addEventListener("load", ()=>{ afPaint(); setTimeout(drawHisto, 0); }); }

function showImg(which, url, low){
  const img = $(which==="v"?"#vpic":"#fpic");
  if(img.dataset.url !== url){ img.dataset.url = url||""; if(url) img.src = url; else img.removeAttribute("src"); }
  img.classList.toggle("low", !!low);
  img.hidden = !url;
}
function setMsg(text, busy){
  $("#vmsg").textContent = $("#fmsg").textContent = text||"";
  $("#vwait").hidden = $("#fwait").hidden = !busy;
}

async function loadBig(){
  clearTimeout(bigRetry);
  const g = curGroup();
  if(!g){ showImg("v",null); showImg("f",null); setMsg(t("view.empty"), false); return; }
  if(!splitActive() && !fullOpen()) return;
  if(isVideo(g)){ showImg("v",null); showImg("f",null); setMsg(t("view.video"), false); return; }
  const c = bigCache.get(g.base);
  if(c){ showImg("v",c.url); showImg("f",c.url); setMsg("", false); viewerPaint(); prefetchNext(); return; }
  const th = thumbHandle(g);
  const lowUrl = (S.thumbs_ready||[]).includes(th) ? `/api/thumb/${th}?b=${encodeURIComponent(g.base)}&z=${(g.files.JPG||g.files.RAF||{}).size||0}` : null;
  showImg("v", lowUrl, true); showImg("f", lowUrl, true); setMsg("", true);
  if(bigFor===g.base) return;          // gia' in arrivo
  if(bigReq) bigReq.abort();
  bigReq = new AbortController(); bigFor = g.base;
  const base = g.base, h = (g.files.JPG||g.files.RAF||Object.values(g.files)[0]).handle;
  try{
    const r = await fetch(`/api/big/${h}?b=${encodeURIComponent(base)}&z=${(g.files.JPG||g.files.RAF||{}).size||0}`, {signal: bigReq.signal});
    if(r.status===409){
      const why = (await r.json()).error;
      bigFor = null;
      if(cur===base){ if(why==="busy") setMsg(t("view.busy"), false); bigRetry = setTimeout(loadBig, why==="busy"?2000:300); }
      return;
    }
    if(!r.ok){ bigFor = null; if(cur===base) setMsg(t("view.none"), false); return; }
    const kind = r.headers.get("X-Provino-Source") || "JPG";
    const url = URL.createObjectURL(await r.blob());
    const dim = await new Promise(res=>{ const im=new Image(); im.onload=()=>res([im.naturalWidth, im.naturalHeight]); im.onerror=()=>res([0,0]); im.src=url; });
    remember(base, {url, kind, w:dim[0], h:dim[1]});
    bigFor = null;
    if(cur===base) loadBig();
  }catch(e){ if(bigFor===base) bigFor = null; }
}
function remember(base, v){
  bigCache.set(base, v);
  while(bigCache.size > 30){ const k = bigCache.keys().next().value; if(k===cur) break; URL.revokeObjectURL(bigCache.get(k).url); bigCache.delete(k); }
}
// via cavo prepara anche la foto successiva, cosi' scorrere con le frecce e' immediato
let prefetching = null;
async function prefetchNext(){
  const pm = (S.choice||{}).method;
  if((pm!=="cable" && pm!=="card") || prefetching) return;
  const v = visibleBases(), i = v.indexOf(cur), base = v[i+1];
  if(!base || bigCache.has(base)) return;
  const g = groups().find(x=>x.base===base); if(!g) return;
  prefetching = base;
  try{
    const h = (g.files.JPG||g.files.RAF||Object.values(g.files)[0]).handle;
    const r = await fetch(`/api/big/${h}?b=${encodeURIComponent(base)}&z=${(g.files.JPG||g.files.RAF||{}).size||0}`);
    if(r.ok){
      const kind = r.headers.get("X-Provino-Source") || "JPG", url = URL.createObjectURL(await r.blob());
      const dim = await new Promise(res=>{ const im=new Image(); im.onload=()=>res([im.naturalWidth, im.naturalHeight]); im.onerror=()=>res([0,0]); im.src=url; });
      remember(base, {url, kind, w:dim[0], h:dim[1]});
    }
  }catch(e){}
  prefetching = null;
}

// ------ rotazione a mano: solo in visualizzazione, i file non cambiano. Vale finche' Provino resta aperto.
// Serve quando la fotocamera ha segnato come orizzontale una foto verticale (succede puntandola verso il basso).
const TURN = new Map();     // scatto -> gradi in senso orario, in piu' rispetto all'orientamento del file
function turnKey(g){ return [g.base, g.date||"", (g.files.JPG||g.files.RAF||{}).size||0].join("|"); }   // lo stesso nome puo' tornare su un'altra scheda
function turnOf(g){ return g ? TURN.get(turnKey(g))||0 : 0; }
function applyTurn(){
  const a = turnOf(curGroup());
  for(const id of ["#vpic","#fpic"]) for(const d of [90,180,270]) $(id).classList.toggle("t"+d, a===d);
  afPaint();
}
function turnCur(d){
  const g = curGroup(); if(g && !isVideo(g)) turnShot(g, d);
}
function turnShot(g, d){
  const a = (turnOf(g) + d + 360) % 360;
  if(a) TURN.set(turnKey(g), a); else TURN.delete(turnKey(g));
  if(g.base===cur){ zoomFit($("#vbox")); zoomFit($("#fbox")); applyTurn(); }
  const im = document.querySelector(`.frame[data-b="${CSS.escape(g.base)}"] .photo img`); if(im && im.dataset.ld) orient(im, g);
}
if(window.ResizeObserver){
  const ro = new ResizeObserver(es=>{ for(const e of es){ e.target.style.setProperty("--bw", e.contentRect.width+"px"); e.target.style.setProperty("--bh", e.contentRect.height+"px"); } afPaint(); });
  ro.observe($("#vbox")); ro.observe($("#fbox"));
}

// ------ zoom al 100% e spostamento
function zoomFit(box){
  box.classList.remove("z","drag");
  const img = box.querySelector("img"); img.style.cssText = "";
  afPaint();
}
function zoomAt(box, cx, cy){
  const img = box.querySelector("img");
  if(!img.naturalWidth || img.classList.contains("low")) return;
  const ib = img.getBoundingClientRect(), bb = box.getBoundingClientRect();
  const fx = Math.min(1, Math.max(0, (cx-ib.left)/ib.width)), fy = Math.min(1, Math.max(0, (cy-ib.top)/ib.height));
  const dpr = window.devicePixelRatio || 1;
  const iw = img.naturalWidth/dpr, ih = img.naturalHeight/dpr, side = sideways(img);
  const W = side ? ih : iw, H = side ? iw : ih;      // misure come si vedono, gia' girate
  box.classList.add("z");
  img.style.width = iw+"px"; img.style.height = ih+"px";
  place(box, (cx-bb.left) - fx*W, (cy-bb.top) - fy*H);
}
function sideways(img){ return img.classList.contains("t90") || img.classList.contains("t270"); }
function place(box, x, y){
  const img = box.querySelector("img"), bw = box.clientWidth, bh = box.clientHeight;
  const iw = parseFloat(img.style.width), ih = parseFloat(img.style.height), side = sideways(img);
  const W = side ? ih : iw, H = side ? iw : ih;
  x = W<=bw ? (bw-W)/2 : Math.min(0, Math.max(bw-W, x));
  y = H<=bh ? (bh-H)/2 : Math.min(0, Math.max(bh-H, y));
  box.dataset.x = x; box.dataset.y = y;
  // la rotazione gira attorno al centro: sposto il riquadro dell'immagine in modo che l'angolo visibile cada in x,y
  img.style.left = x+(W-iw)/2+"px"; img.style.top = y+(H-ih)/2+"px";
  afPaint();
}
for(const id of ["#vbox","#fbox"]){
  const box = $(id);
  let pan = null;
  box.addEventListener("mousedown", e=>{
    if(e.button!==0) return; e.preventDefault();
    pan = {x:e.clientX, y:e.clientY, l:+box.dataset.x||0, t:+box.dataset.y||0, moved:false};
  });
  addEventListener("mousemove", e=>{
    if(!pan) return;
    if(!pan.moved && Math.hypot(e.clientX-pan.x, e.clientY-pan.y) < 4) return;
    pan.moved = true;
    if(box.classList.contains("z")){ box.classList.add("drag"); place(box, pan.l + e.clientX-pan.x, pan.t + e.clientY-pan.y); }
  });
  addEventListener("mouseup", e=>{
    if(!pan) return;
    const p = pan; pan = null; box.classList.remove("drag");
    if(p.moved) return;
    box.classList.contains("z") ? zoomFit(box) : zoomAt(box, e.clientX, e.clientY);
  });
  box.addEventListener("dblclick", e=>{ if(id==="#vbox"){ zoomFit(box); openFull(); } });
}

// ------ schermo intero
function openFull(){
  if(!curGroup()) return;
  $("#full").hidden = false; zoomFit($("#fbox"));
  try{ const el=document.documentElement; if(el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(()=>{}); }catch(e){}
  viewerPaint(); loadBig();
}
function closeFull(){
  $("#full").hidden = true; zoomFit($("#fbox"));
  try{ if(document.fullscreenElement) document.exitFullscreen().catch(()=>{}); }catch(e){}
  if(cur) setCur(cur, true);
}
document.addEventListener("fullscreenchange", ()=>{ if(!document.fullscreenElement && fullOpen()) closeFull(); });
document.addEventListener("dblclick", e=>{
  const p = e.target.closest(".photo"); if(!p) return;
  setCur(p.dataset.b); openFull();
});
$("#vfull").onclick = openFull;
$("#fclose").onclick = closeFull;
$("#vrotL").onclick = $("#frotL").onclick = ()=>turnCur(-90);
$("#vrotR").onclick = $("#frotR").onclick = ()=>turnCur(90);
$("#fprev").onclick = ()=>step(-1);
$("#fnext").onclick = ()=>step(1);
$("#vsel").onclick = $("#fsel").onclick = toggleCur;

function viewerKey(e){
  if(e.metaKey || e.ctrlKey || e.altKey) return false;
  const k = e.key;
  if(fullOpen() && k==="Escape"){ e.preventDefault(); closeFull(); return true; }
  if(k==="ArrowRight" || k==="ArrowDown"){ e.preventDefault(); step(k==="ArrowDown" && !fullOpen() ? cols() : 1); return true; }
  if(k==="ArrowLeft" || k==="ArrowUp"){ e.preventDefault(); step(k==="ArrowUp" && !fullOpen() ? -cols() : -1); return true; }
  if(k===" "){ e.preventDefault(); if(!cur) step(0); else toggleCur(); return true; }
  if(k==="r" || k==="R"){ e.preventDefault(); turnCur(e.shiftKey ? 90 : -90); return true; }
  // F come il clic del mouse: dalla griglia apre la foto intera; nella foto intera alterna 100% e foto intera.
  // Per tornare alla griglia: Esc.
  if(k==="f" || k==="F"){ e.preventDefault(); if(!cur) step(0);
    if(!fullOpen()) openFull();
    else { const box=$("#fbox"); if(box.classList.contains("z")) zoomFit(box); else { const r=box.getBoundingClientRect(); zoomAt(box, r.left+r.width/2, r.top+r.height/2); } }
    return true; }
  return false;
}
function cols(){
  const fr = [...document.querySelectorAll(".frame")].filter(f=>!f.hidden);
  if(fr.length<2) return 1;
  const top = fr[0].getBoundingClientRect().top;
  const n = fr.findIndex(f=>Math.abs(f.getBoundingClientRect().top-top) > 5);
  return n>0 ? n : fr.length;
}

// ---------------------------------------------------------------- punto AF
// Spento all'avvio. Il punto viene dai metadati (provino_meta: focus), in frazioni della foto come e' scritta nel file:
// qui lo giro come la foto che si vede (orientamento del file piu' rotazione a mano) e lo appoggio sopra l'immagine.
// Dice dov'era il punto AF, non se la foto e' nitida. La misura del riquadro e' indicativa: nel file non la leggiamo.
let afOn = false;
function afPoint(g, im){
  const m = META[g.base], p = m && m.focus; if(!p) return null;
  let o = m.orientation||0;
  if(o%180 && im.naturalWidth>im.naturalHeight) o = 0;     // immagine non girata dal browser: vale la posizione del file
  const a = (o + turnOf(g)) % 360, [x,y] = p;
  return a===90 ? [1-y,x] : a===180 ? [1-x,1-y] : a===270 ? [y,1-x] : [x,y];
}
function afDraw(box, im, g){
  let el = box.querySelector(".afbox"), no = box.querySelector(".afnone");
  const ready = afOn && g && !isVideo(g) && im.getAttribute("src") && !im.hidden && im.naturalWidth && !im.classList.contains("low");
  const p = ready && afPoint(g, im);
  if(!p){ if(el) el.remove(); } else {
    if(!el){ el = document.createElement("div"); el.className = "afbox"; box.appendChild(el); }
    const r = im.getBoundingClientRect(), b = box.getBoundingClientRect(), d = Math.max(22, Math.max(r.width,r.height)*.04);
    Object.assign(el.style, {width:d+"px", height:d+"px", left:r.left-b.left+p[0]*r.width-d/2+"px", top:r.top-b.top+p[1]*r.height-d/2+"px"});
  }
  if(!ready || p || !META[g.base]){ if(no) no.remove(); }
  else { if(!no){ no = document.createElement("div"); no.className = "afnone"; box.appendChild(no); } no.textContent = t("af.none"); }
}
function afPaint(){
  const g = curGroup();
  afDraw($("#vbox"), $("#vpic"), g); afDraw($("#fbox"), $("#fpic"), g);
  if(cmpIsOpen()) cpanes.forEach((p,i)=>afDraw(p.querySelector(".cbox"), p.querySelector("img"), cmpGroup(i)));
}
for(const b of document.querySelectorAll("[data-af]")) b.onclick = ()=>{
  afOn = !afOn;
  for(const x of document.querySelectorAll("[data-af]")) x.setAttribute("aria-pressed", afOn);
  afPaint();
};

// ---------------------------------------------------------------- confronto tra due foto
// "Compara" sotto due foto, poi il pulsante in alto: le due foto affiancate, con lo stesso zoom e lo stesso punto.
// Si sceglie quale scaricare da qui; la scelta e' la stessa della griglia (picked).
const cmpSel = [];                       // scatti segnati, al massimo 2
const CZ = {k:null, x:.5, y:.5};         // zoom (1 = 100%, null = foto intera) e punto al centro (0..1), uguali per le due
let cmpRun = 0;                          // cmpRun: ogni apertura ha il suo numero, i caricamenti vecchi si fermano
const cpanes = [...document.querySelectorAll("#cmp .cpane")];
function cmpIsOpen(){ return !$("#cmp").hidden; }
function cmpGroup(i){ return groups().find(g=>g.base===cmpSel[i]); }
function cmpFlag(base){
  const i = cmpSel.indexOf(base);
  if(i>=0) cmpSel.splice(i,1); else if(cmpSel.length<2) cmpSel.push(base);
  cmpPaint();
}
function cmpPaint(){
  const all = new Set(groups().map(g=>g.base));
  for(let i=cmpSel.length-1; i>=0; i--) if(!all.has(cmpSel[i])) cmpSel.splice(i,1);
  const n = cmpSel.length;
  for(const b of document.querySelectorAll("[data-cmp]")){
    const on = cmpSel.includes(b.dataset.cmp);
    b.setAttribute("aria-checked", on); b.disabled = !on && n>=2;
    b.title = t(b.disabled ? "cmp.flag.max" : "cmp.flag.tip");
  }
  for(const b of document.querySelectorAll("[data-cmpgo]")){
    b.textContent = n ? t("cmp.goN",{n}) : t("cmp.go"); b.title = t("cmp.go.tip");
    b.disabled = n!==2; b.classList.toggle("ready", n===2);
  }
  if(cmpIsOpen()){ if(n===2) cmpInfo(); else cmpClose(); }
}
function cmpOpen(){
  if(cmpSel.length!==2 || cmpIsOpen()) return;
  // a sinistra quella che nella griglia viene prima
  const order = groups().map(g=>g.base); cmpSel.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
  Object.assign(CZ, {k:null, x:.5, y:.5});
  $("#cmp").hidden = false;
  cmpInfo(); cmpLoad(++cmpRun);
  $("#cclose").focus({preventScroll:true});
}
function cmpClose(){
  $("#cmp").hidden = true; cmpRun++;
  for(const p of cpanes){ const im = p.querySelector("img"); im.removeAttribute("src"); im.dataset.url = ""; im.hidden = true; }
  // pronti per il prossimo confronto: caselle vuote e griglia ferma sulle due foto appena viste
  const two = cmpSel.splice(0), gs = two.map(b=>groups().find(g=>g.base===b)).filter(Boolean);
  cmpPaint();
  if(S.status!=="ready" || !gs.length) return;
  const main = gs.find(g=>cmpPicked(g).length) || gs[0];      // foto grande: quella scelta, altrimenti la prima
  setCur(main.base); gridCenter(gs.map(g=>g.base), main.base);
}
// porta al centro della griglia le foto indicate; se sono troppo lontane per stare insieme, quella principale
function gridCenter(bases, main){
  const box = b=>{ const f = document.querySelector(`.frame[data-b="${CSS.escape(b)}"]`); return f && !f.hidden ? f.getBoundingClientRect() : null; };
  let rs = bases.map(box).filter(Boolean); if(!rs.length) return;
  const bar = [$("#bar"), $("#cmpbar")].reduce((h,e)=>h+e.offsetHeight, 0), tr = $("#tray");
  const top = bar, bottom = innerHeight - (tr.classList.contains("show") ? tr.offsetHeight : 0);
  const span = ()=>[Math.min(...rs.map(r=>r.top)), Math.max(...rs.map(r=>r.bottom))];
  let [a,b] = span();
  if(b-a > bottom-top && box(main)){ rs = [box(main)]; [a,b] = span(); }
  scrollBy(0, (a+b)/2 - (top+bottom)/2);
}
function cmpPicked(g){ return Object.values(g.files).filter(f=>picked.has(f.handle)); }
function cmpInfo(){
  cpanes.forEach((p,i)=>{
    const g = cmpGroup(i); if(!g) return;
    const m = META[g.base] || {}, on = cmpPicked(g);
    p.querySelector(".vtitle b").textContent = g.base.replace(/^_/,"");
    p.querySelector(".vtitle span").textContent = [expoText(m), m.focal ? fmtDec(m.focal)+" mm" : "", fmtTime(g.date)].filter(Boolean).join("  ·  ");
    const b = p.querySelector("[data-cpick]");
    b.textContent = on.length ? t("cmp.picked",{k: on.map(f=>f.kind==="HIF"?"HEIF":f.kind).join(" + ")}) : t("cmp.pick");
    b.title = t(on.length ? "cmp.unpick.tip" : "cmp.pick.tip");
    b.setAttribute("aria-pressed", on.length>0); p.classList.toggle("on", on.length>0);
  });
  afPaint();
}
function cmpPick(i, keep){
  const g = cmpGroup(i), o = cmpGroup(1-i); if(!g || !o) return;
  const on = cmpPicked(g);
  if(on.length && !keep) on.forEach(f=>picked.delete(f.handle));
  else {
    // se avevi gia' scelto solo il JPG o solo il RAF, resta cosi'; altrimenti i tipi mostrati nella griglia
    if(!on.length){ const w = wanted(g); (w.length ? w : Object.values(g.files)).forEach(f=>picked.add(f.handle)); }
    cmpPicked(o).forEach(f=>picked.delete(f.handle));
  }
  paint();
}
function cmpShow(i, url, low){
  const im = cpanes[i].querySelector("img");
  im.classList.toggle("low", !!low);
  if(im.dataset.url===url) return;
  im.dataset.url = url; im.onload = ()=>{ im.hidden = false; cmpPlace(); }; im.src = url;
}
async function cmpLoad(run){
  const live = ()=>run===cmpRun;
  const gs = [cmpGroup(0), cmpGroup(1)], z = g=>`b=${encodeURIComponent(g.base)}&z=${(g.files.JPG||g.files.RAF||{}).size||0}`;
  const msg = (i, text, busy)=>{ cpanes[i].querySelector(".vmsg").textContent = text; cpanes[i].querySelector(".vwait").hidden = !busy; };
  gs.forEach((g,i)=>{
    msg(i, "", true);
    const th = thumbHandle(g); if((S.thumbs_ready||[]).includes(th)) cmpShow(i, `/api/thumb/${th}?${z(g)}`, true);
    const h = (g.files.JPG||g.files.RAF||Object.values(g.files)[0]).handle;
    if(!META[g.base]) fetch(`/api/meta/${h}`).then(r=>r.ok?r.json():null).then(m=>{ if(m){ META[g.base] = m; if(live()) cmpInfo(); } }).catch(()=>{});
  });
  // una alla volta: il motore prepara una sola foto grande per volta
  for(let i=0; i<2; i++){
    const g = gs[i], h = (g.files.JPG||g.files.RAF||Object.values(g.files)[0]).handle;
    while(live()){
      const c = bigCache.get(g.base);
      if(c){ cmpShow(i, c.url, false); msg(i, "", false); break; }
      try{
        const r = await fetch(`/api/big/${h}?${z(g)}`);
        if(r.status===409){
          const busy = (await r.json()).error==="busy";
          if(live() && busy) msg(i, t("view.busy"), false);
          await new Promise(res=>setTimeout(res, busy?2000:300)); continue;
        }
        if(!r.ok) throw 0;
        const kind = r.headers.get("X-Provino-Source") || "JPG", url = URL.createObjectURL(await r.blob());
        const dim = await new Promise(res=>{ const im=new Image(); im.onload=()=>res([im.naturalWidth, im.naturalHeight]); im.onerror=()=>res([0,0]); im.src=url; });
        if(!dim[0]){ URL.revokeObjectURL(url); throw 0; }
        if(bigCache.has(g.base)) URL.revokeObjectURL(url); else remember(g.base, {url, kind, w:dim[0], h:dim[1]});
      }catch(e){ if(live()) msg(i, t("view.none"), false); break; }
    }
  }
}
// misure delle due foto nei riquadri, come si vedono (gia' girate); fit = scala della foto intera, s = scala attuale.
// 100% = 1 pixel della foto, 1 pixel dello schermo. Se le due foto hanno risoluzioni diverse vale per la piu' grande
// e l'altra la segue, cosi' il soggetto ha la stessa misura da tutte e due le parti.
function cmpGeo(){
  const dpr = window.devicePixelRatio||1, gs = cpanes.map((p,i)=>{
    const box = p.querySelector(".cbox"), im = p.querySelector("img");
    if(im.hidden || !im.naturalWidth) return null;
    const a = turnOf(cmpGroup(i)), side = a===90 || a===270, w = im.naturalWidth, h = im.naturalHeight;
    const W = side ? h : w, H = side ? w : h, bw = box.clientWidth, bh = box.clientHeight;
    return {box, im, a, w, h, W, H, bw, bh, long: Math.max(w,h), low: im.classList.contains("low"), fit: Math.min(bw/W, bh/H)};
  });
  const ok = gs.filter(Boolean), long = Math.max(0, ...ok.filter(g=>!g.low).map(g=>g.long));
  for(const g of ok){ g.one = long ? long/g.long/dpr : 0; g.s = CZ.k===null ? g.fit : Math.max(g.fit, CZ.k*g.one); }
  // min = la percentuale della foto intera; 0 = le foto grandi non sono ancora arrivate
  return {gs, ok, min: long ? Math.min(1, ...ok.map(g=>g.fit/g.one)) : 0};
}
const CZMAX = 2;        // 200%
function cmpPlace(){
  const {ok, min} = cmpGeo();
  // il punto al centro resta dentro la foto: lo stesso limite per tutte e due, cosi' non si sfasano
  for(const [k,b,d] of [["x","bw","W"],["y","bh","H"]]){
    const half = Math.min(.5, ...ok.map(g=>g[b]/(2*g[d]*g.s)));
    CZ[k] = Math.max(half, Math.min(1-half, CZ[k]));
  }
  for(const g of ok){
    const s = g.s, VW = g.W*s, VH = g.H*s;
    const pos = (b,v,c)=> v<=b ? b/2 : Math.min(v/2, Math.max(b-v/2, b/2 + (.5-c)*v));    // centro della foto nel riquadro
    g.im.style.width = g.w*s+"px"; g.im.style.height = g.h*s+"px";
    g.im.style.left = pos(g.bw,VW,CZ.x) - g.w*s/2 + "px"; g.im.style.top = pos(g.bh,VH,CZ.y) - g.h*s/2 + "px";
    g.im.style.transform = g.a ? `rotate(${g.a}deg)` : "";
    g.box.classList.toggle("z", CZ.k!==null);
  }
  afPaint();
  const r = $("#czr"), n = $("#czn"), k = CZ.k===null ? min : Math.max(min, CZ.k);
  r.disabled = n.disabled = !min; $("#czfit").disabled = CZ.k===null;
  // cursore in scala logaritmica: lo stesso spostamento ingrandisce sempre della stessa proporzione
  if(min){ r.value = Math.round(1000*Math.log(k/min)/Math.log(CZMAX/min)); r.setAttribute("aria-valuetext", Math.round(k*100)+"%"); }
  if(document.activeElement!==n) n.value = min ? Math.round(k*100) : "";
}
// zoom (1 = 100%) tenendo fermo il punto (cx,cy) dello schermo nella foto i; senza punto, il centro
function cmpZoom(k, i, cx, cy){
  const {gs, min} = cmpGeo(); if(!min) return;
  const g = i===undefined ? null : gs[i];
  let fx, fy;
  if(g){ const r = g.im.getBoundingClientRect(); fx = Math.min(1, Math.max(0, (cx-r.left)/r.width)); fy = Math.min(1, Math.max(0, (cy-r.top)/r.height)); }
  CZ.k = k===null || k<=min*1.001 ? null : Math.min(CZMAX, k);
  if(g){
    const b = g.box.getBoundingClientRect(), s = CZ.k===null ? g.fit : Math.max(g.fit, CZ.k*g.one);
    CZ.x = fx - (cx-b.left-g.bw/2)/(g.W*s); CZ.y = fy - (cy-b.top-g.bh/2)/(g.H*s);
  }
  cmpPlace();
}
function cmpStep(f, i, cx, cy){ const {min} = cmpGeo(); if(min) cmpZoom((CZ.k===null ? min : CZ.k)*f, i, cx, cy); }
function cmpPan(i, dx, dy){
  const g = cmpGeo().gs[i]; if(!g || CZ.k===null) return;
  CZ.x -= dx/(g.W*g.s); CZ.y -= dy/(g.H*g.s); cmpPlace();
}
cpanes.forEach((p,i)=>{
  const box = p.querySelector(".cbox");
  let pan = null;
  box.addEventListener("pointerdown", e=>{ if(e.button!==0) return; e.preventDefault(); box.setPointerCapture(e.pointerId); pan = {x:e.clientX, y:e.clientY, moved:false}; });
  box.addEventListener("pointermove", e=>{
    if(!pan) return;
    if(!pan.moved && Math.hypot(e.clientX-pan.x, e.clientY-pan.y) < 4) return;
    pan.moved = true; if(CZ.k!==null) box.classList.add("drag");
    cmpPan(i, e.clientX-pan.x, e.clientY-pan.y); pan.x = e.clientX; pan.y = e.clientY;
  });
  box.addEventListener("pointerup", e=>{
    if(!pan) return; const moved = pan.moved; pan = null; box.classList.remove("drag");
    if(!moved) cmpZoom(CZ.k===1 ? null : 1, i, e.clientX, e.clientY);   // clic: 100%, e da li' foto intera
  });
  box.addEventListener("pointercancel", ()=>{ pan = null; box.classList.remove("drag"); });
  // due dita sul trackpad: sposta; pizzico (o Ctrl+rotella): zoom
  box.addEventListener("wheel", e=>{ e.preventDefault();
    if(e.ctrlKey) cmpStep(Math.exp(-e.deltaY*.01), i, e.clientX, e.clientY); else cmpPan(i, -e.deltaX, -e.deltaY); }, {passive:false});
  p.querySelector("[data-cpick]").onclick = ()=>cmpPick(i);
  for(const b of p.querySelectorAll("[data-cturn]")) b.onclick = ()=>{ const g = cmpGroup(i); if(g){ turnShot(g, +b.dataset.cturn); cmpPlace(); } };
});
if(window.ResizeObserver) new ResizeObserver(()=>{ if(cmpIsOpen()) cmpPlace(); }).observe($("#cmp .cpanes"));
$("#czfit").onclick = ()=>cmpZoom(null);
$("#czr").addEventListener("input", e=>{
  const {min} = cmpGeo(); if(!min) return;
  const k = min*Math.pow(CZMAX/min, e.target.value/1000);
  cmpZoom(Math.abs(k-1)<.03 ? 1 : k);              // vicino al 100% si ferma esattamente li'
});
$("#czr").addEventListener("pointerup", e=>e.target.blur());      // finito di trascinare, le frecce tornano a scegliere la foto
$("#czr").addEventListener("keydown", e=>{ if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); cmpClose(); } });
$("#czn").addEventListener("focus", e=>setTimeout(()=>e.target.select(), 0));
$("#czn").addEventListener("keydown", e=>{
  if(e.key!=="Enter" && e.key!=="Escape") return;
  e.preventDefault(); e.stopPropagation();
  if(e.key==="Escape") e.target.value = "";        // annulla: torna la percentuale di prima
  e.target.blur(); cmpPct();
});
$("#czn").addEventListener("blur", cmpPct);
function cmpPct(){
  const raw = $("#czn").value.replace("%","").replace(",",".").trim(), v = parseFloat(raw), {min} = cmpGeo();
  const now = CZ.k===null ? min : CZ.k;
  if(v>0 && Math.round(now*100)!==v) cmpZoom(v/100); else cmpPlace();
}
$("#cclose").onclick = cmpClose;
function cmpKey(e){
  if(!cmpIsOpen()) return false;       // col confronto aperto i tasti della griglia non agiscono sotto
  if(e.metaKey || e.ctrlKey || e.altKey) { if("ap".includes(e.key.toLowerCase())) e.preventDefault(); return true; }
  const f = {Escape: cmpClose, ArrowLeft: ()=>cmpPick(0,true), ArrowRight: ()=>cmpPick(1,true),
             "+": ()=>cmpStep(1.25), "=": ()=>cmpStep(1.25), "-": ()=>cmpStep(.8), "0": ()=>cmpZoom(null)}[e.key];
  if(f){ e.preventDefault(); f(); }
  return true;
}

// ---------------------------------------------------------------- metadati e ricetta (META)
function filmName(k){ return (typeof FILM_NAMES!=="undefined" && FILM_NAMES[k]) || k; }
async function loadMeta(){
  try{ META = await (await fetch("/api/meta")).json(); }catch(e){ return; }
  filmOptions();
  if(S && S.status==="ready" && built) paint();
}
// ---------------------------------------------------------------- filtri per tempo di posa, ISO e focale (1.1.5)
// Cursori a due estremi sui valori che ci sono davvero nei file. rng[k] = [da, a]; null = estremo aperto, cosi' i dati
// che arrivano dopo (si leggono in sottofondo) allargano da soli l'intervallo. I filtri non toccano le scelte (picked).
const RNG = ["exp","iso","focal"], rng = {exp:null, iso:null, focal:null};
function rngVal(k, g){
  const m = META[g.base]; if(!m) return null;
  const v = k==="exp" ? m.exposure : k==="iso" ? m.iso : m.focal;
  if(!(v>0)) return null;                       // obiettivi manuali senza contatti: focale 0
  // stesso valore scritto = stesso valore del filtro (1/400 resta 1/400 anche se il file ha 0,002499)
  return k==="exp" ? (v>=.3 ? Math.round(v*10)/10 : 1/Math.round(1/v)) : k==="focal" ? Math.round(v*10)/10 : v;
}
function rngFmt(k, v){ return k==="exp" ? (v>=.3 ? fmtDec(v) : "1/"+Math.round(1/v))+" s" : k==="focal" ? fmtDec(v)+" mm" : String(v); }
function rngOn(){ return RNG.some(k=>rng[k]); }
function rngOk(g){
  for(const k of RNG){
    const r = rng[k]; if(!r) continue;
    const v = rngVal(k, g);
    if(v===null || (r[0]!==null && v<r[0]) || (r[1]!==null && v>r[1])) return false;
  }
  return true;
}
function rngText(k, bare){
  const r = rng[k]; if(!r) return t("flt.all");
  const [a,b] = r, p = k==="exp" ? "flt.exp." : "flt.", n = k==="iso" && !bare ? "ISO " : "";
  if(a!==null && b!==null) return n + (a===b ? rngFmt(k,a) : rngFmt(k,a)+" – "+rngFmt(k,b));
  return n + (a!==null ? t(p+"ge",{v:rngFmt(k,a)}) : t(p+"le",{v:rngFmt(k,b)}));
}
function rngVals(k, gs){ const s = new Set(); for(const g of gs){ const v = rngVal(k,g); if(v!==null) s.add(v); } return [...s].sort((a,b)=>a-b); }
const rngV = {exp:[], iso:[], focal:[]};
function fltPaint(){
  const gs = groups(), photos = gs.filter(g=>!isVideo(g)), read = photos.filter(g=>META[g.base]).length, open = !$("#fpanel").hidden;
  const on = RNG.filter(k=>rng[k]).length;
  for(const b of document.querySelectorAll("[data-fltgo]")){ b.textContent = t("flt.btn") + (on ? " · "+on : ""); b.classList.toggle("on", on>0); b.setAttribute("aria-expanded", open); }
  if(open){
    let rows = 0;
    for(const k of RNG){
      const row = document.querySelector(`.fr[data-r=${k}]`), v = rngV[k] = rngVals(k, gs), r = rng[k];
      row.hidden = v.length<2; if(row.hidden) continue;
      rows++;
      if(!row.firstChild) row.innerHTML = `<div class="frt"><b></b><span></span></div><div class="dual"><i></i><input type="range" min="0" step="1"><input type="range" min="0" step="1"></div><div class="fre"><span></span><span></span></div>`;
      const top = v.length-1, [lo,hi] = row.querySelectorAll("input");
      const a = !r || r[0]===null ? 0 : Math.min(top, Math.max(0, v.findIndex(x=>x>=r[0]))), bi = v.filter(x=>r && r[1]!==null && x<=r[1]).length-1;
      const b = !r || r[1]===null ? top : Math.max(a, bi);
      lo.max = hi.max = top; lo.value = a; hi.value = b;
      lo.setAttribute("aria-label", t("flt.min",{k:t("flt."+k)})); hi.setAttribute("aria-label", t("flt.max",{k:t("flt."+k)}));
      lo.setAttribute("aria-valuetext", rngFmt(k,v[a])); hi.setAttribute("aria-valuetext", rngFmt(k,v[b]));
      lo.style.zIndex = a>top/2 ? 2 : 1; hi.style.zIndex = a>top/2 ? 1 : 2;     // se si toccano resta sopra quello che si puo' ancora muovere
      const bar = row.querySelector(".dual i"); bar.style.left = `calc(9px + (100% - 18px)*${a/top})`; bar.style.right = `calc(9px + (100% - 18px)*${1-b/top})`;
      row.querySelector("b").textContent = t("flt."+k); row.querySelector(".frt span").textContent = rngText(k, true);
      const e = row.querySelectorAll(".fre span"); e[0].textContent = rngFmt(k,v[0]); e[1].textContent = rngFmt(k,v[top]);
    }
    const note = !read ? t("flt.nodata") : read<photos.length ? t("flt.reading",{n:read, tot:photos.length}) : !rows ? t("flt.same") : "";
    $("#fnote").textContent = note; $("#fnote").hidden = !note;
  }
  // filtri attivi: uno per etichetta, con quanti scatti restano
  const chips = [filter!=="both" && ["kind", filter==="VIDEO" ? t("fmt.VIDEO") : filter], filmFilter && ["film", filmName(filmFilter)], ...RNG.map(k=>rng[k] && [k, rngText(k)])].filter(Boolean);
  const miss = filmFilter || on ? photos.filter(g=>!META[g.base] || RNG.some(k=>rng[k] && rngVal(k,g)===null)).length : 0;
  const html = !chips.length ? "" : `<span class="fcount">${esc(t("flt.count",{n:gs.filter(g=>wanted(g).length).length, tot:gs.length}))}</span>`
    + chips.map(([k,x])=>`<button class="chip" data-unflt="${k}" title="${esc(t("flt.rm",{k:x}))}" aria-label="${esc(t("flt.rm",{k:x}))}">${esc(x)}<span aria-hidden="true">×</span></button>`).join("")
    + (miss ? `<span class="fmiss" title="${esc(t("flt.missing.title"))}">${esc(t("flt.missing",{n:miss}))}</span>` : "")
    + `<button class="chip clr" data-unflt="all">${esc(t("flt.reset"))}</button>`;
  for(const b of document.querySelectorAll("[data-fbar]")){ b.hidden = !html; if(b.dataset.html!==html){ b.dataset.html = html; b.innerHTML = html; } }
  if(open){   // sotto il pulsante; nelle finestre native sotto tutta la riga, per non coprire i filtri attivi
    const p = $("#fpanel"), btn = [...document.querySelectorAll("[data-fltgo]")].find(b=>b.offsetParent), r = btn.getBoundingClientRect();
    p.style.top = (NATIVE || !btn.closest("#bar") ? $("#cmpbar").getBoundingClientRect().bottom : r.bottom)+6+"px";
    p.style.left = Math.max(8, Math.min(r.left, innerWidth-p.offsetWidth-8))+"px";
  }
}
let fltT = 0;
$("#fpanel").addEventListener("input", e=>{
  const row = e.target.closest(".fr"); if(!row) return;
  const k = row.dataset.r, v = rngV[k], [lo,hi] = row.querySelectorAll("input");
  let a = +lo.value, b = +hi.value;
  if(a>b){ if(e.target===lo) a = b; else b = a; }        // i due estremi non si scavalcano
  rng[k] = a===0 && b===v.length-1 ? null : [a===0 ? null : v[a], b===v.length-1 ? null : v[b]];
  lo.value = a; hi.value = b;
  if(!fltT) fltT = setTimeout(()=>{ fltT = 0; paint(); }, 30);      // trascinando arrivano molti eventi: ridisegno ogni tanto
});
function fltReset(k){
  if(k==="kind" || k==="all") setFilter("both");
  if(k==="film" || k==="all"){ filmFilter = ""; filmOptions(); }
  for(const r of RNG) if(k===r || k==="all") rng[r] = null;
  if(S && S.status==="ready") paint();
}
function fltOpen(btn){
  $("#fpanel").hidden = !btn;
  if(S && S.status==="ready") fltPaint();
}
document.addEventListener("click", e=>{
  const go = e.target.closest("[data-fltgo]"), un = e.target.closest("[data-unflt]");
  if(go) fltOpen($("#fpanel").hidden ? go : null);
  else if(un) fltReset(un.dataset.unflt);
});
document.addEventListener("mousedown", e=>{ if(!$("#fpanel").hidden && !e.target.closest("#fpanel,[data-fltgo],[data-fbar]")) fltOpen(null); });
addEventListener("resize", ()=>{ if(!$("#fpanel").hidden) fltOpen(null); });
// Esc chiude il pannello e basta: non deve togliere anche le scelte
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && !$("#fpanel").hidden){ e.preventDefault(); e.stopPropagation(); fltOpen(null); } }, true);

function filmOptions(){
  const sel = $("#filmSel"); if(!sel) return;
  const count = {};
  for(const g of (S? groups() : [])){ const f=(META[g.base]||{}).film; if(f) count[f]=(count[f]||0)+1; }
  const keys = Object.keys(count).sort((a,b)=>count[b]-count[a]);
  if(filmFilter && !count[filmFilter]) keys.unshift(filmFilter);
  const html = `<option value="">${esc(t("film.all"))}</option>` + keys.map(k=>`<option value="${esc(k)}">${esc(filmName(k))} (${count[k]||0})</option>`).join("");
  if(sel.dataset.html!==html){ sel.dataset.html = html; sel.innerHTML = html; }
  sel.value = filmFilter; sel.classList.toggle("on", !!filmFilter);
  sel.hidden = keys.length===0;
}
document.addEventListener("change", e=>{
  if(e.target.id!=="filmSel") return;
  filmFilter = e.target.value;
  filmOptions(); paint();
});

let vtab = "photo", fmetaOn = false;
function openMeta(base){
  setCur(base);
  if(!split && innerWidth > 900){ split = true; layout(); loadBig(); }
  if(splitActive()){ setTab("meta"); }
  else { fmetaOn = true; openFull(); }
}
function setTab(tb){
  // "meta" = ricetta accanto alla foto (niente piu' schede Foto/META: si vedono insieme)
  vtab = tb;
  const on = tb==="meta";
  $("#vmeta").hidden = !on;
  $("#vmetaBtn").setAttribute("aria-pressed", on);
  document.body.classList.toggle("metaon", on && splitActive());
  renderMeta();
  requestAnimationFrame(()=>zoomFit($("#vbox")));
}
$("#vmetaBtn").onclick = ()=>setTab(vtab==="meta" ? "photo" : "meta");
document.addEventListener("click", e=>{
  const tb = e.target.closest("[data-vtab]"); if(tb){ setTab(tb.dataset.vtab); return; }
  if(e.target.closest("#fmetaBtn")){ fmetaOn = !fmetaOn; renderMeta(); return; }
  const cp = e.target.closest("[data-copy]");
  if(cp){ const txt = recipeText(META[cp.dataset.copy]||{});
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(()=>{ cp.textContent = t("meta.copied"); setTimeout(()=>cp.textContent=t("meta.copy"), 1500); }).catch(()=>{});
    return; }
});

const sgn = v => v>0 ? "+"+fmtDec(v) : v<0 ? "−"+fmtDec(-v) : "0";
function fmtDec(v){ return (Math.round(v*10)/10).toString().replace(".", LANG==="it"?",":"."); }
function strength(v){ return v ? t("v."+v) : ""; }
function recipeRows(m){
  const r = [];
  if(m.film) r.push(["r.film", filmName(m.film), "film"]);
  if(m.grain!==undefined) r.push(["r.grain", m.grain==="off" ? t("v.off") : `${t("v."+m.grain)}${m.grain_size?", "+t("v."+m.grain_size):""}`]);
  if(m.chrome!==undefined) r.push(["r.chrome", strength(m.chrome)]);
  if(m.chrome_blue!==undefined) r.push(["r.chrome_blue", strength(m.chrome_blue)]);
  if(m.wb) r.push(["r.wb", (t("wb."+m.wb)) + (m.wb_kelvin? ` ${m.wb_kelvin} K` : "")]);
  if(m.wb_shift) r.push(["r.wb_shift", `R ${sgn(m.wb_shift[0])}, B ${sgn(m.wb_shift[1])}`]);
  if(m.dr) r.push(["r.dr", m.dr==="auto" ? t("v.auto") : m.dr]);
  if(m.dr_priority) r.push(["r.dr_priority", t("v."+m.dr_priority)]);
  if(m.highlight!==undefined) r.push(["r.highlight", sgn(m.highlight)]);
  if(m.shadow!==undefined) r.push(["r.shadow", sgn(m.shadow)]);
  if(m.color!==undefined) r.push(["r.color", sgn(m.color)]);
  if(m.mono_wc!==undefined || m.mono_mg!==undefined) r.push(["r.mono", `${sgn(m.mono_wc||0)}, ${sgn(m.mono_mg||0)}`]);
  if(m.sharpness!==undefined) r.push(["r.sharpness", sgn(m.sharpness)]);
  if(m.nr!==undefined) r.push(["r.nr", sgn(m.nr)]);
  if(m.clarity!==undefined) r.push(["r.clarity", sgn(m.clarity)]);
  return r;
}
function expoText(m){
  const p = [];
  if(m.exposure) p.push(m.exposure>=0.3 ? fmtDec(m.exposure)+" s" : "1/"+Math.round(1/m.exposure)+" s");
  if(m.fnumber) p.push("f/"+fmtDec(m.fnumber));
  if(m.iso) p.push("ISO "+m.iso);
  return p.join("  ·  ");
}
function focusText(m){
  return [m.af_mode && t("af."+m.af_mode), m.af_area && t("af."+m.af_area), m.af_size && t("af.size",{n:m.af_size}),
          m.af_zone && m.af_zone.join(" × ")].filter(Boolean).join(", ");
}
function shotRows(m){
  const r = [];
  if(m.model) r.push(["s.camera", m.model + (m.firmware? `  (firmware ${m.firmware})`:"")]);
  if(m.lens) r.push(["s.lens", m.lens]);
  if(m.focal) r.push(["s.focal", m.focal35 && Math.round(m.focal35)!==Math.round(m.focal) ? t("s.focal35",{mm:fmtDec(m.focal), eq:m.focal35}) : fmtDec(m.focal)+" mm"]);
  const ex = expoText(m); if(ex) r.push(["s.exposure", ex]);
  const fo = focusText(m); if(fo) r.push(["s.focus", fo]);
  if(m.ev!==undefined) r.push(["s.ev", sgn(m.ev)+" EV"]);
  if(m.program) r.push(["s.program", t("v."+m.program)]);
  if(m.shutter) r.push(["s.shutter", t("v."+m.shutter)]);
  if(m.date){ const d = m.date.replace(/[: ]/g,""); r.push(["s.date", fmtDay(d.slice(0,8)+"T"+d.slice(8))+" "+m.date.slice(11,16)]); }
  if(m.shots!==undefined) r.push(["s.count", fmtNum(m.shots)]);
  return r;
}
function recipeText(m){
  return [filmName(m.film||"")].concat(recipeRows(m).filter(r=>r[0]!=="r.film").map(r=>`${t(r[0])}: ${r[1]}`)).join("\n");
}
function slotRow(g){ const sl = g && slotOf(g); return sl ? [["s.slot", t("slot.n",{n:sl})]] : []; }
function pixelRow(m){
  // dimensioni in pixel della foto (per il RAF le legge il motore dall'intestazione del file)
  if(!(m && m.width && m.height)) return [];
  const w=Math.max(m.width,m.height), h=Math.min(m.width,m.height);
  const [a,b] = m.portrait ? [h,w] : [w,h];
  const rows = [["meta.pixels", `${fmtNum(a)} × ${fmtNum(b)} px · ${Math.round(w*h/1e6)} MP`]];
  // stampa: alla risoluzione scritta nel file (di solito 72 dpi, solo un'etichetta) e a 300 dpi (stampa di qualita')
  const cm = (px, dpi) => (px/dpi*2.54).toLocaleString(LANG, {maximumFractionDigits:1});
  if(m.dpi) rows.push(["meta.dpi", `${m.dpi} dpi`]);
  rows.push(["meta.print", `${cm(a,300)} × ${cm(b,300)} cm ${t("meta.at")} 300 dpi` + (m.dpi && m.dpi!==300 ? ` · ${cm(a,m.dpi)} × ${cm(b,m.dpi)} cm ${t("meta.at")} ${m.dpi} dpi` : "")]);
  return rows;
}
function metaHTML(g){
  if(!g) return `<p class="soon">${t("view.empty")}</p>`;
  if(isVideo(g)) return `<p class="soon">${t("meta.video")}</p>`;
  const m = META[g.base];
  if(!m) return `<p class="soon">${t("meta.loading")}</p>`;
  const dl = rows => `<dl>${rows.map(([k,v,c])=>`<dt>${esc(t(k))}</dt><dd${c?` class="${c}"`:""}>${esc(v)}</dd>`).join("")}</dl>`;
  const rr = recipeRows(m), hasRecipe = rr.length>0;   // 1.1.4: senza ricetta il tasto "Copia ricetta" resta ma grigio e non cliccabile
  return `<div class="histo" aria-label="${esc(t("meta.histo"))}"><canvas width="512" height="140"></canvas></div>
    ${hasRecipe ? `<h3>${t("meta.recipe")}</h3>${dl(rr)}` : ""}
    <h3>${t("meta.shot")}</h3>${dl(shotRows(m).concat(pixelRow(m), slotRow(g)))}
    <div class="mfoot"><button class="quiet" data-copy="${esc(g.base)}"${hasRecipe ? "" : " disabled"}>${t("meta.copy")}</button><span>${esc(t("meta.readFrom",{f:m.from||""}))}</span></div>
`;
}
const metaAsked = new Set();
function renderMeta(){
  const g = curGroup();
  if(g && !isVideo(g) && !META[g.base] && !metaAsked.has(g.base)){
    metaAsked.add(g.base);
    const h = (g.files.JPG||g.files.RAF||Object.values(g.files)[0]).handle;
    fetch(`/api/meta/${h}`).then(r=>r.ok?r.json():null).then(m=>{ if(m){ META[g.base]=m; filmOptions(); renderMeta(); paint(); } else setTimeout(()=>metaAsked.delete(g.base), 3000); });
  }
  const html = metaHTML(g);
  for(const id of ["#vmeta","#fmeta"]){ const el=$(id); if(el.dataset.html!==html){ el.dataset.html=html; el.innerHTML=html; } }
  drawHisto();
  $("#fmeta").hidden = !fmetaOn; $("#fmetaBtn").setAttribute("aria-pressed", fmetaOn);
}

// Foto verticali nella griglia. Due casi possibili:
//  - miniatura orizzontale "coricata" (da girare secondo l'orientamento EXIF) -> la giro;
//  - miniatura gia' dritta (verticale, o orizzontale con bande nere ai lati) -> la ritaglio in verticale.
//    Via cavo il Mac (ImageCaptureCore) la manda gia' verticale: verificato con la X-Pro3, 2 nov 2026.
// In entrambi i casi la foto occupa una cornice verticale al centro del provino, cosi' si vede che e' verticale.
function orient(img, g){
  const fr = img.closest(".frame"), m = fr && META[fr.dataset.b];
  if(!g && fr && TURN.size) g = groups().find(x=>x.base===fr.dataset.b);
  const turn = turnOf(g);   // rotazione scelta a mano
  let cls = "";
  if((m || turn) && img.naturalWidth){
    const landscapeThumb = img.naturalWidth > img.naturalHeight;
    const upright = m && m.portrait ? !landscapeThumb || pillarbox(img) : !!turn && !landscapeThumb;   // miniatura gia' dritta e verticale
    if(upright) cls = "port" + (turn || "");
    else {
      const a = ((m && m.portrait ? (m.orientation===270 ? 270 : 90) : m && m.orientation===180 ? 180 : 0) + turn) % 360;
      cls = a ? "r"+a : "";
    }
  }
  if((img.dataset.rot||"") !== cls){
    img.classList.remove("r90","r180","r270","port","port90","port180","port270"); if(cls) img.classList.add(cls); img.dataset.rot = cls;
    if(fr) fr.classList.toggle("vert", ["port","port180","r90","r270"].includes(cls));
  }
}
function pillarbox(img){
  if(img.dataset.pb) return img.dataset.pb==="1";
  let r = false;
  try{
    const w=48, h=36, c=document.createElement("canvas"); c.width=w; c.height=h;
    const x=c.getContext("2d"); x.drawImage(img,0,0,w,h);
    const d=x.getImageData(0,0,w,h).data, lum=(i)=>0.3*d[i]+0.59*d[i+1]+0.11*d[i+2];
    let edge=0, mid=0, ne=0, nm=0;
    for(let yy=0; yy<h; yy++) for(let xx=0; xx<w; xx++){
      const v=lum((yy*w+xx)*4);
      if(xx<4 || xx>=w-4){ edge+=v; ne++; } else if(xx>w*0.3 && xx<w*0.7){ mid+=v; nm++; }
    }
    edge/=ne; mid/=nm;
    r = edge < 14 && mid > edge + 10;
  }catch(e){}
  img.dataset.pb = r ? "1" : "0";
  return r;
}

// Provino riaperto: questa scheda e' vecchia. Cerco la copia nuova sulle porte vicine (una risposta,
// anche "opaca", basta a sapere che c'e') e lo scrivo, cosi' non si resta su una scheda che non funziona.
async function findNewer(tries){
  tries = tries || 0;
  const here = +location.port || 80;
  for(let p=8765; p<8795; p++){
    if(p===here) continue;
    try{
      await fetch(`http://127.0.0.1:${p}/api/state`, {mode:"no-cors", cache:"no-store"});
      noticeKey=""; notice(t("moved.title"), t("moved.text"), false);
      return;
    }catch(e){}
  }
  // la copia nuova puo' metterci qualche secondo a partire: riprovo per circa un minuto
  if(tries < 30) setTimeout(()=>findNewer(tries+1), 2000);
}

// Testo della casella "Separa ...": solo i tipi di file scelti (es. RAF + video: niente JPG).
function splitLabel(hs){
  const sel = S.files.filter(f=>hs.includes(f.handle));
  const kinds = [];
  if(sel.some(f=>f.kind==="RAF")) kinds.push(["RAF", t("dest.kRAF")]);
  if(sel.some(f=>f.kind==="JPG")) kinds.push(["JPG", t("dest.kJPG")]);
  if(sel.some(f=>f.kind==="HIF")) kinds.push(["HEIF", "HEIF"]);
  if(sel.some(f=>VIDEO.includes(f.kind))) kinds.push(["VIDEO", t("dest.kVIDEO")]);
  if(!kinds.length) return t("dest.split");
  const join = a => a.length<2 ? a.join("") : a.slice(0,-1).join(", ") + t("dest.and") + a[a.length-1];
  const dirs = join(kinds.map(k=>"<b>"+k[0]+"</b>"));
  if(kinds.length===1) return t("dest.split1",{dir:dirs});
  return t("dest.splitN",{list:join(kinds.map(k=>k[1])), dirs});
}
