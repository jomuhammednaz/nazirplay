/*
 * nazirplay — برا السالفة
 * منطق اللعبة: الجولات، الأسئلة، التصويت، النقاط، والإعدادات
 */

/* ---------- أدوات ---------- */
const $ = s => document.querySelector(s);
const shuffle = a => { a = a.slice(); for (let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
const pickOne = a => a[Math.floor(Math.random()*a.length)];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
function esc(s){ return String(s).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch])); }

let state = { players:[], scores:{}, cat:"family", recent:[], words:{} };
let round = null;

function load(){
  try{ const raw = localStorage.getItem("nazirplay"); if (raw) Object.assign(state, JSON.parse(raw)); }catch(e){}
  if (!state.words || typeof state.words !== "object") state.words = {};
  try{ const t = localStorage.getItem("nazirplay-theme"); if (t) document.documentElement.dataset.theme = t; }catch(e){}
}
function save(){ try{ localStorage.setItem("nazirplay", JSON.stringify(state)); }catch(e){} }

function wordsOf(cat){ return state.words[cat] || CATS[cat].words; }
function editable(cat){
  if (!state.words[cat]) state.words[cat] = CATS[cat].words.map(o => ({...o}));
  return state.words[cat];
}

let timerId = null;
function stopTimer(){ if (timerId){ clearInterval(timerId); timerId = null; } }

function saveRound(){
  if (!round) return;
  try{
    localStorage.setItem("nazirplay-round", JSON.stringify({
      outsider: state.players[round.outsider], word: round.word.w,
      cat: CATS[round.catKey].name, screen: round.screen, scored: round.scored, at: Date.now()
    }));
  }catch(e){}
}

function show(id){
  if (round && !["home","settings","secret"].includes(id)){ round.screen = id; saveRound(); }
  if (id !== "questions") stopTimer();
  document.querySelectorAll(".screen").forEach(s => s.hidden = s.id !== id);
  window.scrollTo(0,0);
}

/* ---------- الثيم والتنقل ---------- */
$("#themeBtn").onclick = () => {
  const root = document.documentElement;
  const isDark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = isDark ? "light" : "dark";
  try{ localStorage.setItem("nazirplay-theme", root.dataset.theme); }catch(e){}
};
function goHome(){
  renderCats(); renderPlayers();
  $("#resumeBtn").hidden = !(round && !round.scored && round.screen);
  show("home");
}
$("#logoBtn").onclick = goHome;
$("#homeBtn").onclick = goHome;
$("#settingsBack").onclick = goHome;
$("#resumeBtn").onclick = () => {
  const s = round.screen;
  if (s === "reveal") renderReveal();
  if (s === "vote") renderVote();
  show(s);
  if (s === "questions") startTimer();
};

/* ---------- الرئيسية ---------- */
function renderCats(){
  const box = $("#cats"); box.innerHTML = "";
  [...Object.keys(CATS), "mix"].forEach(key => {
    const c = key === "mix" ? MIX : CATS[key];
    const b = document.createElement("button");
    b.className = "cat" + (key === "mix" ? " wide" : "");
    b.setAttribute("aria-pressed", state.cat === key);
    if (key === "mix"){
      b.innerHTML = `<span class="em">${c.emoji}</span><span><span class="nm">${c.name}</span><br><span class="ct">كلمة من أي قسم</span></span>`;
    } else {
      b.innerHTML = `<span class="em">${c.emoji}</span><span class="nm">${c.name}</span><span class="ct">${wordsOf(key).length} كلمة</span>`;
    }
    b.onclick = () => { state.cat = key; save(); renderCats(); };
    box.appendChild(b);
  });
}
function renderPlayers(){
  const box = $("#chips"); box.innerHTML = "";
  state.players.forEach((p, i) => {
    const c = document.createElement("span");
    c.className = "chip";
    const pts = state.scores[p] ? `<span class="pts">${state.scores[p]} ن</span>` : "";
    c.innerHTML = `<span>${esc(p)}</span>${pts}<button aria-label="احذف ${esc(p)}">✕</button>`;
    c.querySelector("button").onclick = () => { state.players.splice(i,1); save(); renderPlayers(); };
    box.appendChild(c);
  });
  const n = state.players.length;
  $("#countHint").textContent = n < 3 ? `تحتاجون ${3-n} ${3-n===1?"لاعب":"لاعبين"} على الأقل للبدء.` : `${n} لاعبين جاهزين.`;
}
function addPlayer(){
  const inp = $("#nameInput"); const name = inp.value.trim();
  $("#homeError").textContent = "";
  if (!name) return;
  if (state.players.includes(name)){ $("#homeError").textContent = "هذا الاسم موجود. اكتب اسم مختلف."; return; }
  if (state.players.length >= 12){ $("#homeError").textContent = "الحد الأعلى 12 لاعب."; return; }
  state.players.push(name); inp.value = ""; inp.focus(); save(); renderPlayers();
}
$("#addBtn").onclick = addPlayer;
$("#nameInput").addEventListener("keydown", e => { if (e.key === "Enter") addPlayer(); });
$("#resetScores").onclick = () => { state.scores = {}; save(); renderPlayers(); };

/* ---------- الإعدادات ---------- */
let setCat = "family";
$("#settingsBtn").onclick = () => { renderSettings(); show("settings"); };

function renderSettings(){
  $("#setError").textContent = "";
  const tabs = $("#tabs"); tabs.innerHTML = "";
  Object.entries(CATS).forEach(([key, c]) => {
    const b = document.createElement("button");
    b.className = "tab"; b.setAttribute("role","tab");
    b.setAttribute("aria-selected", key === setCat);
    b.textContent = `${c.emoji} ${c.name}`;
    b.onclick = () => { setCat = key; renderSettings(); };
    tabs.appendChild(b);
  });
  const cat = CATS[setCat];
  const sel = $("#tagSelect");
  sel.innerHTML = Object.entries(cat.tags).map(([k,v]) => `<option value="${k}" ${k===cat.defaultTag?"selected":""}>${v}</option>`).join("");
  $("#wordInput").placeholder = setCat === "family" ? "أضف اسم أو شخصية" : "أضف كلمة جديدة";

  const list = wordsOf(setCat);
  $("#wordCount").textContent = `${list.length} كلمة في هذا القسم`;
  const box = $("#wList"); box.innerHTML = "";
  list.forEach((o, i) => {
    const row = document.createElement("div");
    row.className = "w-row";
    row.innerHTML = `<input value="${esc(o.w)}" maxlength="30" aria-label="تعديل ${esc(o.w)}"><span class="tag">${cat.tags[o.t] || "عام"}</span><button class="del" aria-label="احذف ${esc(o.w)}">✕</button>`;
    const inp = row.querySelector("input");
    inp.addEventListener("change", () => {
      const arr = editable(setCat); const v = inp.value.trim();
      $("#setError").textContent = "";
      if (!v){ inp.value = arr[i].w; return; }
      if (arr.some((x, j) => j !== i && x.w === v)){ $("#setError").textContent = "هذه الكلمة موجودة في القسم."; inp.value = arr[i].w; return; }
      arr[i].w = v; save(); renderCats();
    });
    inp.addEventListener("keydown", e => { if (e.key === "Enter") inp.blur(); });
    row.querySelector(".del").onclick = () => {
      const arr = editable(setCat);
      if (arr.length <= 2){ $("#setError").textContent = "القسم يحتاج كلمتين على الأقل."; return; }
      arr.splice(i, 1); save(); renderSettings(); renderCats();
    };
    box.appendChild(row);
  });
}
function addWord(){
  const inp = $("#wordInput"); const v = inp.value.trim();
  $("#setError").textContent = "";
  if (!v) return;
  const arr = editable(setCat);
  if (arr.some(x => x.w === v)){ $("#setError").textContent = "هذه الكلمة موجودة في القسم."; return; }
  arr.unshift({ w: v, t: $("#tagSelect").value });
  inp.value = ""; inp.focus(); save(); renderSettings(); renderCats();
}
$("#addWordBtn").onclick = addWord;
$("#wordInput").addEventListener("keydown", e => { if (e.key === "Enter") addWord(); });
$("#restoreBtn").onclick = () => { delete state.words[setCat]; save(); renderSettings(); renderCats(); };

/* ---------- صفحة الكشف (رابط مستقل: #kashf) ---------- */
const STAGES = { reveal:"توزيع البطاقات", questions:"الأسئلة", vote:"التصويت", result:"النتيجة" };
function renderSecret(){
  let snap = null;
  try{ snap = JSON.parse(localStorage.getItem("nazirplay-round")); }catch(e){}
  const box = $("#spy");
  if (!snap){
    box.innerHTML = `<div class="spy-box"><div class="k">ما فيه جولة شغالة الحين.</div><p class="hint">ابدأ جولة في النافذة الثانية، وهذي الصفحة تتحدث لحالها.</p></div>`;
    return;
  }
  const stage = snap.scored ? "الجولة انتهت" : (STAGES[snap.screen] || "بداية الجولة");
  let time = "";
  try{ time = new Date(snap.at).toLocaleTimeString("ar", { hour:"2-digit", minute:"2-digit" }); }catch(e){}
  box.innerHTML = `
    <div class="spy-box out"><div class="k">برا السالفة</div><div class="v">${esc(snap.outsider)}</div></div>
    <div class="spy-box word"><div class="k">الكلمة</div><div class="v">${esc(snap.word)}</div></div>
    <div class="spy-box"><div class="k">القسم: ${esc(snap.cat)}</div><div class="hint" style="margin-top:2px">المرحلة الحالية: ${stage}${time ? ` · آخر تحديث ${time}` : ""}</div></div>`;
}
function openSecret(){ renderSecret(); show("secret"); }
function route(){ if (location.hash === "#kashf") openSecret(); }
$("#secretLink").onclick = () => {
  if (location.hash === "#kashf") openSecret(); else location.hash = "kashf";
};
window.addEventListener("hashchange", () => {
  if (location.hash === "#kashf") openSecret();
  else if (!$("#secret").hidden) goHome();
});
// تحديث مباشر لما تتغير الجولة في نافذة ثانية
window.addEventListener("storage", e => {
  if (e.key === "nazirplay-round" && !$("#secret").hidden) renderSecret();
});
$("#secretBack").onclick = () => {
  try{ history.replaceState(null, "", location.pathname + location.search); }catch(e){}
  renderSettings(); show("settings");
};

/* ---------- الجولة ---------- */
function startRound(){
  $("#homeError").textContent = "";
  if (state.players.length < 3){ $("#homeError").textContent = "أضف 3 لاعبين على الأقل عشان تبدأ الجولة."; show("home"); return; }
  const usable = Object.keys(CATS).filter(k => wordsOf(k).length >= 2);
  const catKey = state.cat === "mix" ? pickOne(usable) : state.cat;
  const all = wordsOf(catKey);
  const pool = all.filter(o => !state.recent.includes(o.w));
  const word = pickOne(pool.length ? pool : all);
  state.recent = [word.w, ...state.recent].slice(0, 15); save();
  const n = state.players.length;
  round = {
    catKey, word,
    outsider: Math.floor(Math.random()*n),
    revealIdx: 0, order: shuffle([...Array(n).keys()]), qIdx: 0,
    voteIdx: 0, votes: {}, scored: false,
    used: new Set(), asked: Array(n).fill(0), answered: Array(n).fill(0),
    usedQ: [], cur: null, lastPair: null, screen: null
  };
  renderReveal(); show("reveal");
}
$("#startBtn").onclick = startRound;

function renderReveal(){
  const n = state.players.length;
  $("#revealStep").textContent = `البطاقة ${round.revealIdx+1} من ${n}`;
  $("#revealName").textContent = state.players[round.revealIdx];
  $("#card").classList.remove("flipped");
  $("#cardBack").innerHTML = "";
  $("#hideBtn").disabled = true;
}
$("#card").onclick = () => {
  const card = $("#card");
  if (card.classList.contains("flipped")) return;
  const back = $("#cardBack");
  const catName = CATS[round.catKey].name;
  if (round.revealIdx === round.outsider){
    back.className = "face back out";
    back.innerHTML = `<div class="cat-lbl">${catName}</div><div class="word">أنت برا السالفة</div><div class="sub">اسمع زين، جاوب بثقة، وحاول تعرف الكلمة.</div>`;
  } else {
    back.className = "face back";
    back.innerHTML = `<div class="cat-lbl">${catName}</div><div class="word">${esc(round.word.w)}</div><div class="sub">لا تخلي أحد يشوف الشاشة.</div>`;
  }
  card.classList.add("flipped");
  $("#hideBtn").disabled = false;
};
$("#hideBtn").onclick = () => {
  $("#card").classList.remove("flipped");
  $("#hideBtn").disabled = true;
  setTimeout(() => {
    round.revealIdx++;
    if (round.revealIdx >= state.players.length){ renderQuestion(); show("questions"); }
    else renderReveal();
  }, reduceMotion ? 0 : 450);
};

/* ---------- الأسئلة ---------- */
function nextPair(){
  const n = state.players.length, o = round.order;
  if (round.qIdx < n) return [o[round.qIdx], o[(round.qIdx+1) % n]];
  const last = round.lastPair, allUsed = round.used.size >= n*(n-1);
  let best = null, bestScore = Infinity;
  for (let a=0; a<n; a++) for (let b=0; b<n; b++){
    if (a === b) continue;
    if (!allUsed && round.used.has(a+"-"+b)) continue;
    if (last && (a === last[0] || (a === last[1] && b === last[0]))) continue;
    const score = round.asked[a]*2 + round.answered[b]*2 + Math.random();
    if (score < bestScore){ bestScore = score; best = [a,b]; }
  }
  return best || shuffle([...Array(n).keys()]).slice(0,2);
}

function templateQ(){
  const r = Math.random();
  if (r < .45){ let [a, b] = pickOne(TPL.pairs); if (Math.random() < .5) [a, b] = [b, a]; return `أقرب ${a} ولا ${b}؟`; }
  if (r < .75) return `لو كان ${pickOne(TPL.ifs)}، وش بيكون؟`;
  return `كم تعطيه من 10 في ${pickOne(TPL.rates)}؟`;
}

function pickSuggestion(){
  const bank = QB[round.catKey];
  const fresh = list => (list || []).filter(q => !round.usedQ.includes(q));
  const tagQs = fresh(bank[round.word.t]), anyQs = fresh(bank.any);
  const current = $("#suggestTxt").textContent;
  const r = Math.random();
  let q = null;
  // 60% أسئلة نوع الكلمة، 15% أسئلة القسم، والباقي قوالب متغيرة
  if (r < .6 && tagQs.length) q = pickOne(tagQs);
  else if (r < .75 && anyQs.length) q = pickOne(anyQs);
  if (!q){
    for (let k = 0; k < 30; k++){ const t = templateQ(); if (!round.usedQ.includes(t) && t !== current){ q = t; break; } }
  }
  if (!q){ round.usedQ = []; q = pickOne([...(bank[round.word.t] || []), ...bank.any]); }
  round.usedQ.push(q);
  $("#suggestTxt").textContent = q;
}

function startTimer(){
  stopTimer();
  const total = 30; let left = total;
  const fill = $("#timerFill"), txt = $("#timerTxt"), box = $("#timer");
  fill.style.transition = "none"; fill.style.width = "100%"; void fill.offsetWidth; fill.style.transition = "";
  box.classList.remove("low");
  txt.textContent = `${left} ثانية للسؤال والجواب`;
  timerId = setInterval(() => {
    left--;
    fill.style.width = (left/total*100) + "%";
    box.classList.toggle("low", left <= 10);
    txt.textContent = left > 0 ? `${left} ثانية` : "خلص الوقت! التردد علامة 👀";
    if (left <= 0) stopTimer();
  }, 1000);
}

function renderQuestion(){
  const n = state.players.length;
  const [a, b] = nextPair();
  round.cur = [a, b];
  const first = round.qIdx < n;
  $("#qStep").textContent = first ? `الجولة الأولى: سؤال ${round.qIdx+1} من ${n}` : `سؤال إضافي ${round.qIdx-n+1}`;
  $("#dots").innerHTML = Array.from({length:n}, (_, i) =>
    `<span class="dot ${!first || i < round.qIdx ? "done" : i === round.qIdx ? "now" : ""}"></span>`).join("");
  const duel = $("#duel");
  duel.innerHTML = `<span class="p">${esc(state.players[a])}</span><span class="arrow">يسأل</span><span class="p">${esc(state.players[b])}</span>`;
  duel.classList.remove("pop"); void duel.offsetWidth; duel.classList.add("pop");
  pickSuggestion();
  $("#toVote").disabled = first;
  $("#toVote").textContent = first ? `التصويت يفتح بعد ما الكل يسأل (باقي ${n - round.qIdx})` : "ابدأ التصويت";
  startTimer();
}
$("#nextQ").onclick = () => {
  const [a, b] = round.cur;
  round.used.add(a+"-"+b); round.asked[a]++; round.answered[b]++; round.lastPair = [a, b];
  round.qIdx++;
  renderQuestion();
};
$("#newSuggest").onclick = pickSuggestion;
$("#toVote").onclick = () => { round.voteIdx = 0; renderVote(); show("vote"); };

/* ---------- التصويت ---------- */
function renderVote(){
  const n = state.players.length, v = round.voteIdx;
  $("#voteStep").textContent = `التصويت ${v+1} من ${n}`;
  $("#voterName").textContent = state.players[v];
  const box = $("#voteOptions"); box.innerHTML = "";
  state.players.forEach((p, i) => {
    if (i === v) return;
    const b = document.createElement("button");
    b.className = "pick"; b.textContent = p;
    b.onclick = () => {
      round.votes[v] = i; round.voteIdx++;
      if (round.voteIdx >= n) renderResult(); else renderVote();
    };
    box.appendChild(b);
  });
}

/* ---------- النتيجة ---------- */
function renderResult(){
  const n = state.players.length, out = round.outsider;
  const tally = Array(n).fill(0);
  Object.values(round.votes).forEach(t => tally[t]++);
  const max = Math.max(...tally);
  const top = tally.map((c,i)=>c===max?i:-1).filter(i=>i>=0);
  round.caught = top.length === 1 && top[0] === out;
  const outName = esc(state.players[out]);

  $("#verdict").innerHTML = round.caught
    ? `<div class="big display">انكشف ${outName}!</div><p>عرفتوه، بس باقي له فرصة يخمّن الكلمة.</p>`
    : `<div class="big display">${outName} فلت منكم</div><p>${top.length>1?"الأصوات تعادلت، و":""}اللي برا السالفة كان ${outName}.</p>`;

  const bars = $("#bars"); bars.innerHTML = "";
  state.players.map((p,i)=>({p,i,c:tally[i]})).sort((x,y)=>y.c-x.c).forEach(({p,i,c}) => {
    const row = document.createElement("div");
    row.className = "bar" + (i===out ? " is-out" : "");
    row.innerHTML = `<span>${esc(p)}${i===out?" 🤫":""}</span><div class="track"><div class="fill" style="width:${max? (c/max*100):0}%"></div></div><span class="n">${c}</span>`;
    bars.appendChild(row);
  });

  $("#guessTitle").textContent = `يا ${state.players[out]}، وش كانت الكلمة؟`;
  // الخيارات الخاطئة من نفس نوع الكلمة أولاً عشان يكون التخمين صعب
  const others = wordsOf(round.catKey).filter(o => o.w !== round.word.w);
  const same = shuffle(others.filter(o => o.t === round.word.t));
  const rest = shuffle(others.filter(o => o.t !== round.word.t));
  const opts = shuffle([round.word.w, ...[...same, ...rest].slice(0,7).map(o => o.w)]);
  const box = $("#guessOptions"); box.innerHTML = "";
  opts.forEach(w => {
    const b = document.createElement("button");
    b.className = "pick"; b.textContent = w;
    b.onclick = () => finishRound(w, b);
    box.appendChild(b);
  });
  $("#guessBlock").hidden = false;
  $("#scoreBlock").hidden = true;
  show("result");
}

function finishRound(guess, btn){
  if (round.scored) return;
  round.scored = true;
  const out = round.outsider, outName = state.players[out];
  const right = guess === round.word.w;
  document.querySelectorAll("#guessOptions .pick").forEach(b => {
    b.disabled = true;
    if (b.textContent === round.word.w) b.classList.add("right");
  });
  if (!right) btn.classList.add("wrong");

  const gains = {};
  state.players.forEach(p => gains[p] = 0);
  Object.entries(round.votes).forEach(([voter, target]) => {
    if (+target === out) gains[state.players[voter]] += 1;
  });
  if (!round.caught) gains[outName] += 2;
  if (right) gains[outName] += 1;
  Object.entries(gains).forEach(([p,g]) => state.scores[p] = (state.scores[p]||0) + g);
  save(); saveRound();

  $("#wordReveal").innerHTML = `<p>الكلمة كانت</p><div class="big display">${esc(round.word.w)}</div><p>${right ? `${esc(outName)} خمّنها صح!` : `${esc(outName)} ما عرفها.`}</p>`;
  const list = $("#scores"); list.innerHTML = "";
  [...state.players].sort((a,b)=>(state.scores[b]||0)-(state.scores[a]||0)).forEach(p => {
    const r = document.createElement("div");
    r.className = "score-row";
    r.innerHTML = `<span>${esc(p)}</span><span>${state.scores[p]||0}${gains[p]?`<span class="gain">+${gains[p]}</span>`:""}</span>`;
    list.appendChild(r);
  });
  $("#scoreBlock").hidden = false;
  setTimeout(() => $("#scoreBlock").scrollIntoView({behavior: reduceMotion ? "auto" : "smooth", block:"start"}), 300);
}
$("#againBtn").onclick = startRound;

load(); renderCats(); renderPlayers(); route();
