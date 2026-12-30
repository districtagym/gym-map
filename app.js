// App state, training, progress and staff tools. The 3D floor lives in floor.js.
const TRAINING = false; // true brings back the tabs (Map, Train, Progress, Staff) and the workout buttons
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MUSCLES = {chest:'Chest',back:'Back',shoulders:'Shoulders',biceps:'Biceps',triceps:'Triceps',core:'Core',quads:'Quads',hams:'Hamstrings',glutes:'Glutes',calves:'Calves',hips:'Inner & outer thigh',cardio:'Cardio'};
const ZONES = {cardio:'Cardio',hyrox:'Functional Area',legs:'Legs',glutes:'Glutes',back:'Back',chest:'Chest',shoulders:'Shoulders',arms:'Arms',core:'Core',cables:'Cables',free:'Free weights',room:'Furniture'};
const ALL = MACHINES.map(([id,zone,name,shape,main,also,cue]) => ({id,zone,name,shape,main,also,cue}));
for (const [id,name,shape] of FURNITURE) ALL.push({id, zone:'room', name, shape, main:[], also:[], cue:''});
// The buttons use the section names on the floor (owner, 28 Dec 2026). Arms is two sections there: Biceps and Triceps.
const SECTIONS = {glutes:'Glutes',legs:'Legs',chest:'Chest',shoulders:'Shoulders',back:'Back',biceps:'Biceps',triceps:'Triceps',core:'Abs / Core',cables:'Cables',free:'Free weights',cardio:'Cardio',hyrox:'Functional Area'};
const NOFILTER = ['cables','free','cardio','hyrox']; // named on the floor, but no button for them (owner, 28 Dec 2026)
const secOf = m => m.zone === 'arms' ? (m.main[0] === 'triceps' ? 'triceps' : 'biceps') : m.zone, secName = m => SECTIONS[secOf(m)] || ZONES[m.zone];
const BY = Object.fromEntries(ALL.map(m => [m.id, m]));

// Each member's training stays on their own device.
const KEY = 'district-a-gym-v1';
let S = {prog:0, active:null, mine:[], hist:[]};
try { S = {...S, ...JSON.parse(localStorage.getItem(KEY) || '{}')}; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

// Machine status and floor positions are shared with everyone who opens the app.
// Start from the saved copy in saved.js, so members who aren't signed in still see the real floor.
let STATUS = {}, LAYOUT = {...SAVED.layout}, LABELS = {...SAVED.labels}, db = null, canEdit = false; // LABELS: room names, plus machine renames by id
const ORIG = Object.fromEntries(ALL.map(m => [m.id, m.name]));
// A section can be moved as one: its shift is kept in layout/sec-<zone> and added to every machine in it.
// Saved machine positions are stored without that shift.
const shift = zone => LAYOUT['sec-' + zone] || {x:0, z:0};
// Copies made on the map: a layout document with `of` naming the machine it was copied from
function syncCopies() {
  for (let i = ALL.length - 1; i >= 0; i--) if (ALL[i].of && !LAYOUT[ALL[i].id]) { delete BY[ALL[i].id]; ALL.splice(i, 1); }
  for (const [id, v] of Object.entries(LAYOUT)) if (typeof v.of === 'string' && !BY[id] && BY[v.of]) { const src = BY[v.of], m = {...src, id, of:v.of}; BY[id] = m; ALL.splice(ALL.indexOf(src) + 1, 0, m); }
  applyNames();
}
const gone = id => LAYOUT[id]?.gone === true; // deleted from the map; can be restored
const live = () => ALL.filter(m => !gone(m.id) && m.zone !== 'room'); // equipment only
const isOut = id => STATUS[id]?.out === true;
let sel = {muscle:null, ids:null, title:'', q:''};
let Floor = null; // set by floor.js

let tt; const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 3200); };

function go(v) {
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== v;
  for (const b of document.querySelectorAll('nav button')) b.dataset.v === v ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current');
  $('resume').hidden = !TRAINING || !S.active || v === 'train';
  if (v === 'train') drawTrain(); if (v === 'progress') drawProgress(); if (v === 'staff') drawStaff();
  if (v === 'map') Floor?.wake(); else if (Floor?.editing) Floor.edit(false);
}
if (TRAINING) { document.querySelector('nav').hidden = false; document.querySelector('nav').classList.add('four'); document.querySelectorAll('nav [hidden]').forEach(b => b.hidden = false); }
document.querySelector('nav').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) go(v); };
$('resume').onclick = () => go('train');

// ---- Map results
function lit() { // id -> 2 main, 1 also works
  const o = {};
  if (sel.ids) sel.ids.forEach(i => o[i] = 2);
  else if (sel.q) live().forEach(m => { if ((m.name + ' ' + secName(m) + ' ' + ZONES[m.zone] + ' ' + m.zone + ' ' + m.main.map(k => MUSCLES[k]).join(' ')).toLowerCase().includes(sel.q)) o[m.id] = 2; });
  else if (sel.muscle) live().forEach(m => { if (secOf(m) === sel.muscle) o[m.id] = 2; });
  return o;
}
function drawMap(fit) {
  $('chips').innerHTML = Object.entries(SECTIONS).filter(([k]) => !NOFILTER.includes(k)).map(([k,n]) => `<button data-m="${k}" aria-pressed="${!sel.ids && !sel.q && sel.muscle === k}">${n}</button>`).join('');
  const l = lit(), any = sel.ids || sel.q || sel.muscle;
  const ms = sel.ids ? sel.ids.map(i => BY[i]) : live().filter(m => !any || l[m.id]).sort((a,b) => (l[b.id]||0) - (l[a.id]||0));
  // identical machines (same name and area) share one card
  const same = {}; if (!sel.ids) ms.forEach(m => (same[m.zone + m.name] ??= []).push(m));
  const cards = sel.ids ? ms : Object.values(same).map(g => g.find(m => !isOut(m.id)) || g[0]);
  const n = ms.filter(m => l[m.id] === 2).length;
  $('rt').textContent = sel.ids ? sel.title : sel.q ? `${ms.length} found` : sel.muscle ? `${SECTIONS[sel.muscle]}, ${n} on the floor` : 'Everything on the floor';
  // The list only shows once something is searched or picked, or when the 3D map can't run (owner, 28 Dec 2026)
  $('rc').hidden = !any; $('res').hidden = Floor?.editing || (!any && !$('ctl').hidden); if (any) $('hint').hidden = true;
  $('cards').innerHTML = cards.map((m,i) => `<button data-id="${m.id}">${esc(m.name)}<small class="${isOut(m.id) ? 'bad' : ''}">${isOut(m.id) ? 'Out of order' : (same[m.zone + m.name]?.length > 1 ? same[m.zone + m.name].length + ' in ' : '') + secName(m)}</small></button>`).join('') || '<p class="dim" style="padding:8px 0">Nothing matches that. Try a shorter word.</p>';
  $('cards').scrollTo(0,0);
  Floor?.paint(sel.one ? onlyOne() : l, sel.ids, !!any, fit);
}
// Picking a machine from a section or search leaves only that machine red; the list stays (owner, 30 Dec 2026)
const onlyOne = () => Object.fromEntries(live().filter(m => m.zone === BY[sel.one].zone && m.name === BY[sel.one].name).map(m => [m.id, 2]));
function showMachine(id) { if (sel.muscle || sel.q) { sel.one = id; Floor?.paint(onlyOne(), null, true); } Floor?.focus(id); openMachine(id); }
// Arrows show there are more sections to swipe to (owner, 28 Dec 2026)
const arrows = () => { const c = $('chips'), max = c.scrollWidth - c.clientWidth; $('chl').hidden = c.scrollLeft < 8; $('chr').hidden = c.scrollLeft > max - 8; };
$('chips').addEventListener('scroll', arrows, {passive:true}); new ResizeObserver(arrows).observe($('chips'));
for (const [b,d] of [['chl',-1],['chr',1]]) $(b).onclick = () => $('chips').scrollBy({left:d*$('chips').clientWidth*.7, behavior:'smooth'});
$('chips').onclick = e => { const m = e.target.closest('button')?.dataset.m; if (!m) return; sel = {muscle: !sel.ids && !sel.q && sel.muscle === m && !sel.one ? null : m, ids:null, q:''}; $('find').value = ''; const x = $('chips').scrollLeft; drawMap(); $('chips').scrollLeft = x; };
$('find').oninput = e => { sel = {muscle:null, ids:null, q:e.target.value.trim().toLowerCase()}; drawMap(); };
$('rc').onclick = () => { sel = {muscle:null, ids:null, q:''}; $('find').value = ''; drawMap(true); };
$('cards').onclick = e => { const id = e.target.closest('button')?.dataset.id; if (id) showMachine(id); };
function showOnMap(ids, title) { sel = {muscle:null, q:'', ids:[...new Set(ids)], title}; $('find').value = ''; $('dlg').close(); go('map'); drawMap(true); }

// ---- Machine sheet
const swaps = id => { const m = BY[id], seen = new Set([m.name]); return live().filter(o => !isOut(o.id) && o.main[0] && o.main[0] === m.main[0]).sort((a,b) => (b.zone === m.zone) - (a.zone === m.zone)).filter(o => !seen.has(o.name) && seen.add(o.name)).slice(0,4); };
function lastDone(id) { for (let i = S.hist.length - 1; i >= 0; i--) { const x = S.hist[i].ex.find(x => x.mid === id && x.sets.length); if (x) return x; } }
const setTxt = s => (s[0] ? s[0] + ' kg × ' : '') + s[1];
// ---- Videos and programmes
const videosFor = (id, ex = '') => { const v = VIDEOS[BY[id]?.of || id] || [], k = /abduct/i.test(ex) ? 'Hip abduction' : /adduct/i.test(ex) ? 'Hip adduction' : ''; return ex && v.length > 1 ? [v.find(x => x[1] === k) || v[0]] : v; };
const videoLinks = (id, ex) => videosFor(id, ex).map(([v,t]) => `<a class="link vid" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${v}">${!ex && t ? 'Watch: ' + t.toLowerCase() : 'Watch video'}</a>`).join('');
const progName = p => `${p.who}’s ${p.n}`;
// Personal programme. A QR code opens the map with ?p=women-3-day; the phone remembers the programme and first name.
// Without either, the map shows no programmes.
const MINE = 'district-a-mine';
let mine = {}; try { mine = JSON.parse(localStorage.getItem(MINE) || '{}') || {}; } catch {}
const keepMine = () => { try { localStorage.setItem(MINE, JSON.stringify(mine)); } catch {} };
// The member stays on the version they were given (mine.v). &v= puts them on a set version, for coaches.
// The address then keeps &from=, used only if the phone has forgotten, so a home screen link finds the right version.
const ask = new URLSearchParams(location.search), asked = (ask.get('p') || '').toLowerCase(), has = (s,v) => versionsOf(s).some(([p]) => p.v === v);
if (mine.p && !mine.v) mine.v = FIRST; // saved before versions existed
if (versionsOf(asked).length) {
  const set = ask.get('v'), from = ask.get('from');
  if (has(asked, set)) { if (mine.p !== asked || mine.v !== set) delete mine.prev; mine.p = asked; mine.v = set; }
  else if (mine.p !== asked) { mine.p = asked; mine.v = has(asked, from) ? from : versionsOf(asked)[0][0].v; delete mine.prev; }
}
const keepLink = () => { if (mine.p) try { history.replaceState(null, '', `?p=${mine.p}&from=${mine.v}`); } catch {} };
if (mine.p) { keepMine(); keepLink(); }
const myProg = () => { const vs = versionsOf(mine.p); return vs.length ? (vs.find(([p]) => p.v === mine.v) || vs[0])[1] : -1; };
function switchTo(v, prev) { mine.v = v; if (prev) mine.prev = prev; else delete mine.prev; keepMine(); keepLink(); openProg(myProg()); toast(`You’re on the ${monthOf(v)} version`); }
function versionNote(p) {
  const top = versionsOf(slug(p))[0][0];
  if (top.v > p.v) return `<div class="alert" style="display:grid;gap:10px"><b>There’s a newer version, ${monthOf(top.v)}</b><span>${esc(top.note)}</span><span>You can stay on yours for as long as you like.</span><div><button class="p" style="color:#fff" data-to="${top.v}">Switch to the new one</button></div></div>`;
  return mine.prev ? `<div><button class="t s" data-back="1">Go back to my ${monthOf(mine.prev)} version</button></div>` : '';
}
const myTitle = () => mine.name ? `${mine.name}’s programme` : 'My programme';
function drawMine() { $('progs').hidden = myProg() < 0; $('progs').textContent = myTitle(); }
function askName() {
  $('dl').innerHTML = `<h2>${mine.name ? 'Change your name' : 'Welcome to District A'}</h2><p>${mine.name ? 'This only changes on your phone.' : `You’re on the <b>${esc(progName(PROGRAMMES[myProg()]))}</b> programme. What’s your first name?`}</p>
    <form style="display:grid;gap:12px"><input id="myname" maxlength="20" placeholder="First name" aria-label="First name" autocomplete="given-name" value="${esc(mine.name || '')}"><button class="p">${mine.name ? 'Save' : 'See my programme'}</button></form><p class="s dim">Your name stays on this phone. We don’t collect it.</p>`;
  $('dl').onclick = null;
  $('dl').querySelector('form').onsubmit = e => { e.preventDefault(); mine.name = $('myname').value.trim(); keepMine(); drawMine(); openProg(myProg()); };
  if (!$('dlg').open) $('dlg').showModal();
}
function inProgs(id) {
  const base = BY[id].of || id, hits = PROGRAMMES.flatMap((p,i) => { if (i !== myProg()) return []; const d = p.days.findIndex(d => d.x.some(x => x[1] === base)); return d < 0 ? [] : [[i,d,progName(p)]]; });
  return hits.length ? `<div style="display:grid;gap:8px"><h3>In your programme</h3><div class="row">${hits.map(h => `<button data-pr="${h[0]},${h[1]}">${esc(PROGRAMMES[h[0]].days[h[1]].t)}</button>`).join('')}</div></div>` : '';
}
function openProg(i, day = 0) {
  S.prog = i; save(); const p = PROGRAMMES[i] || PROGRAMMES[0], d = p.days[day], shown = x => BY[x[1]] && !gone(x[1]);
  $('dl').innerHTML = `<div class="row" style="flex-wrap:nowrap;align-items:start"><h2>${esc(myTitle())}</h2><button data-x="1">Close</button></div>
    <p class="dim">${esc(progName(p))}, ${esc(p.focus.toLowerCase())}. ${monthOf(p.v)} version.</p>
    ${versionNote(p)}
    ${p.days.length > 1 ? `<div class="row">${p.days.map((q,k) => `<button data-pr="${i},${k}" aria-pressed="${k === day}">${esc(q.t.split(':')[0])}</button>`).join('')}</div>` : ''}
    <div class="row"><h3 class="grow">${esc(d.t)}</h3><button class="p" data-map="1">Show on map</button></div>
    <div class="list">${d.x.map(x => `<div style="display:grid;gap:8px"><div class="row" style="flex-wrap:nowrap;align-items:start"><b class="grow">${esc(x[0])}</b><span class="dim s" style="flex:none">${x[2] === '-' ? '' : esc(x[2]) + ' × '}${esc(x[3])}</span></div><p class="s dim">${esc(x[5])}</p><div class="row">${shown(x) ? `<button data-go="${x[1]}">${esc(BY[x[1]].name)}</button>` : ''}${videoLinks(x[1], x[0])}</div></div>`).join('')}</div><div><button class="t s" data-nm="1">Change name</button></div>`;
  $('dl').onclick = e => { const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if (D.pr) { const [a,c] = D.pr.split(',').map(Number); return openProg(a, c); }
    if (D.go) { Floor?.focus(D.go); return openMachine(D.go); }
    if (D.nm) return askName();
    if (D.to) return switchTo(D.to, p.v);
    if (D.back) return switchTo(mine.prev);
    if (D.map) return showOnMap(d.x.filter(shown).map(x => x[1]), d.t);
    $('dlg').close(); };
  if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0;
}
$('progs').onclick = () => mine.name ? openProg(myProg()) : askName();
function openMachine(id) { $('hint').hidden = true;
  const m = BY[id], out = isOut(id), alt = swaps(id), last = TRAINING && lastDone(id);
  $('dl').innerHTML = `<div class="row" style="flex-wrap:nowrap;align-items:start"><h2>${esc(m.name)}</h2><button data-a="x">Close</button></div>
    <p class="dim">${secName(m)}</p>
    ${out ? `<div class="alert"><b>Out of order.</b> ${esc(STATUS[id].note || '')}</div>` : ''}
    ${m.main.length + m.also.length ? `<div class="mus">${m.main.map(k => `<span class="m">${MUSCLES[k]}</span>`).join('')}${m.also.map(k => `<span>${MUSCLES[k]}</span>`).join('')}</div>` : ''}
    <p>${esc(m.cue)}</p>
    ${last ? `<p><b>Last time:</b> ${last.sets.map(s => esc(setTxt(s))).join(', ')}</p>` : ''}
    <div class="row">${TRAINING && (m.main.length || m.also.length) ? `<button class="p" data-a="add">${S.active ? 'Add to this workout' : S.mine.includes(id) ? 'Remove from my workout' : 'Add to my workout'}</button>` : ''}${videoLinks(id)}</div>
    ${alt.length && m.zone !== 'cardio' ? `<div style="display:grid;gap:8px"><h3>${out ? 'Use one of these instead' : 'If it’s busy'}</h3><div class="row">${alt.map(o => `<button data-go="${o.id}">${esc(o.name)}</button>`).join('')}</div></div>` : ''}
    ${inProgs(id)}`;
  $('dl').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pr) { const [i,d] = b.dataset.pr.split(',').map(Number); return openProg(i, d); }
    if (b.dataset.go) return showMachine(b.dataset.go);
    if (b.dataset.a === 'add') {
      if (S.active) { S.active.ex.push(blank(m)); toast('Added to this workout'); }
      else if (S.mine.includes(id)) { S.mine = S.mine.filter(i => i !== id); toast('Removed'); }
      else { S.mine.push(id); toast(`Added. ${S.mine.length} in my workout`); }
      save();
    }
    $('dlg').close();
  };
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
}
$('dlg').onclick = e => { if (e.target === $('dlg')) $('dlg').close(); };

// ---- Train
const blank = m => m.main[0] === 'cardio' ? {n:m.name, mid:m.id, reps:'10 min', rest:'', tip:m.cue, log:[{w:'',r:'',d:false}]} : {n:m.name, mid:m.id, reps:'10-12', rest:'1 min', tip:m.cue, log:[0,1,2].map(() => ({w:'',r:'',d:false}))};
function start(title, ex) { S.active = {title, at:Date.now(), ex}; save(); drawTrain(); $('train').scrollTop = 0; }
function drawTrain() {
  if (S.active) return drawActive();
  $('rest').hidden = true;
  const p = PROGRAMMES[S.prog] || PROGRAMMES[0];
  $('tr').innerHTML = `
   <div style="display:grid;gap:14px"><h2>Pick a programme</h2>${['Men','Women'].map(w => `<div style="display:grid;gap:8px"><h3>${w}</h3><div class="progs">${PROGRAMMES.map((q,i) => q.who === w ? `<button data-p="${i}" aria-pressed="${i === S.prog}"><b>${esc(q.n)}</b><span class="s">${esc(q.focus)}</span></button>` : '').join('')}</div></div>`).join('')}</div>
   <div style="display:grid;gap:12px"><h3>${p.who}, ${esc(p.n)}: ${esc(p.focus)}</h3>${p.days.map((d,i) => `<div class="day"><h3>${esc(d.t)}</h3><ol>${d.x.map(x => `<li><span>${esc(x[0])}${isOut(x[1]) ? ' <span class="bad">machine out</span>' : ''}</span><span class="dim s" style="flex:none">${x[2] === '-' ? '' : esc(x[2]) + ' × '}${esc(x[3])}</span></li>`).join('')}</ol><div class="row"><button class="p" data-d="${i}">Start</button><button data-r="${i}">See the route</button></div></div>`).join('')}</div>
   <div style="display:grid;gap:12px"><h3>My own workout</h3>${S.mine.length ? `<div class="list">${S.mine.map(i => `<div class="row"><span class="grow">${esc(BY[i]?.name)}</span><button data-rm="${i}">Remove</button></div>`).join('')}</div><div class="row"><button class="p" data-own="1">Start</button><button data-ownr="1">See the route</button></div>` : '<p class="dim">Tap any machine on the map and add it. Your list shows up here.</p>'}</div>`;
}
$('tr').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const D = b.dataset, p = PROGRAMMES[S.prog] || PROGRAMMES[0];
  if (D.p) { S.prog = +D.p; save(); return drawTrain(); }
  if (D.d) return start(p.days[D.d].t, p.days[D.d].x.map(x => ({n:x[0], mid:x[1], reps:x[3], rest:x[4], tip:x[5], log:Array.from({length:parseInt(x[2]) || 1}, () => ({w:'',r:'',d:false}))})));
  if (D.r) return showOnMap(p.days[D.r].x.map(x => x[1]), p.days[D.r].t);
  if (D.rm) { S.mine = S.mine.filter(i => i !== D.rm); save(); return drawTrain(); }
  if (D.own) { const ids = S.mine; return start('My workout', ids.map(i => blank(BY[i]))); }
  if (D.ownr) return showOnMap(S.mine, 'My workout');
  const A = S.active; if (!A) return;
  if (D.on) return showOnMap([A.ex[D.on].mid], A.ex[D.on].n);
  if (D.rt) return showOnMap(A.ex.map(x => x.mid), A.title);
  if (D.sw) { const x = A.ex[D.sw]; b.parentElement.innerHTML = `<span class="s dim" style="width:100%">Swap for</span>` + (swaps(x.mid).map(o => `<button data-to="${D.sw},${o.id}">${esc(o.name)}</button>`).join('') || '<span>No match on the floor.</span>') + `<button data-to="">Keep it</button>`; return; }
  if ('to' in D) { if (D.to) { const [i,id] = D.to.split(','); Object.assign(A.ex[i], {n:BY[id].name, mid:id, tip:BY[id].cue}); save(); } return drawActive(); }
  if (D.plus) { A.ex[D.plus].log.push({w:'',r:'',d:false}); save(); return drawActive(); }
  if (D.s) {
    const [i,j] = D.s.split(',').map(Number), x = A.ex[i], s = x.log[j]; s.d = !s.d;
    if (s.d) { const prev = x.log[j-1]; if (!s.w && prev?.w) s.w = prev.w; if (!s.r) s.r = topRep(x.reps); if (x.log.some(q => !q.d)) rest(x.rest); }
    save(); return drawActive();
  }
  if (D.fin) return finish();
  if (D.quit) { if (b.dataset.sure) { S.active = null; save(); stopRest(); return drawTrain(); } b.dataset.sure = 1; b.textContent = 'Tap again to discard'; }
};
const topRep = r => (String(r).match(/\d+/g) || ['']).pop();
$('tr').oninput = e => { const k = e.target.dataset.k; if (!k || !S.active) return; const [i,j,f] = k.split(','); S.active.ex[i].log[j][f] = e.target.value; save(); };
function drawActive() {
  const A = S.active, tot = A.ex.reduce((n,x) => n + x.log.length, 0), done = A.ex.reduce((n,x) => n + x.log.filter(s => s.d).length, 0);
  $('tr').innerHTML = `<div style="display:grid;gap:10px"><h2>${esc(A.title)}</h2><div class="row"><span class="grow">${done} of ${tot} sets done</span><button data-rt="1">See the route</button></div></div>
  ${A.ex.map((x,i) => { const l = lastDone(x.mid), time = /min/.test(x.reps); return `<div class="ex"><div><h3>${esc(x.n)}</h3><p class="dim s" style="margin-top:4px">${esc(BY[x.mid]?.name)} · ${esc(x.reps)}${time ? '' : ' reps'}</p></div>
   ${isOut(x.mid) ? '<p class="alert">This machine is out of order today. Swap it below.</p>' : ''}
   <p class="s">${esc(x.tip)}</p>${l ? `<p class="s"><b>Last time:</b> ${l.sets.map(s => esc(setTxt(s))).join(', ')}</p>` : ''}
   ${x.log.map((s,j) => `<div class="set"><b>${j+1}</b><input id="w${i}-${j}" data-k="${i},${j},w" inputmode="decimal" value="${esc(s.w)}" placeholder="${time ? 'level' : 'kg'}" aria-label="Set ${j+1} ${time ? 'level' : 'weight in kg'}"><input id="r${i}-${j}" data-k="${i},${j},r" inputmode="numeric" value="${esc(s.r)}" placeholder="${time ? 'min' : 'reps'}" aria-label="Set ${j+1} ${time ? 'minutes' : 'reps'}"><button data-s="${i},${j}" aria-pressed="${s.d}">${s.d ? 'Done' : 'Tick'}</button></div>`).join('')}
   <div class="row"><button data-on="${i}">Find it</button><button data-sw="${i}">Swap</button><button data-plus="${i}">Add a set</button></div></div>`; }).join('')}
  <div class="row"><button class="p grow" data-fin="1">Finish workout</button><button data-quit="1">Discard</button></div>`;
}
function finish() {
  const A = S.active, ex = A.ex.map(x => ({n:x.n, mid:x.mid, time:/min/.test(x.reps), sets:x.log.filter(s => s.d).map(s => [parseFloat(String(s.w).replace(',','.')) || 0, parseInt(s.r) || 0])})).filter(x => x.sets.length);
  if (!ex.length) return toast('Tick off at least one set first');
  S.hist.push({id:Date.now(), at:Date.now(), title:A.title, mins:Math.max(1, Math.round((Date.now() - A.at) / 6e4)), ex});
  S.active = null; save(); stopRest(); go('progress'); $('progress').scrollTop = 0; toast('Workout saved');
}
let ri, re; const stopRest = () => { clearInterval(ri); $('rest').hidden = true; };
function rest(t) {
  const n = parseFloat(t) * (/min/.test(t) ? 60 : 1); if (!n) return; re = Date.now() + n * 1000; clearInterval(ri);
  const f = () => { const s = Math.ceil((re - Date.now()) / 1000); if (s <= 0) return stopRest(); $('rs').textContent = Math.floor(s/60) + ':' + String(s%60).padStart(2,'0'); $('rest').hidden = false; }; f(); ri = setInterval(f, 250);
}
$('rx').onclick = stopRest;

// ---- Progress
const monday = t => { const d = new Date(t); d.setHours(0,0,0,0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return +d; };
function drawProgress() {
  if (!S.hist.length) { $('pr').innerHTML = `<div style="display:grid;gap:14px"><h2>Your first workout starts the record</h2><p class="dim">Finish a session in Train and you’ll see your weekly count, sets per muscle, best lifts and full history here. It’s saved on this phone only.</p><div><button class="p" id="pgo">Go to Train</button></div></div>`; $('pgo').onclick = () => go('train'); return; }
  const wk = monday(Date.now()), now = S.hist.filter(h => h.at >= wk), weeks = new Set(S.hist.map(h => monday(h.at)));
  let st = 0, w = wk; if (!weeks.has(w)) w = monday(w - 36e5); while (weeks.has(w)) { st++; w = monday(w - 36e5); }
  const mus = {}, best = {}; let sets = 0;
  now.forEach(h => h.ex.forEach(x => { sets += x.sets.length; (BY[x.mid]?.main || []).forEach(k => mus[k] = (mus[k] || 0) + x.sets.length); }));
  S.hist.forEach(h => h.ex.forEach(x => { if (!x.time) x.sets.forEach(s => { if (s[0] && (!best[x.n] || s[0] > best[x.n][0])) best[x.n] = [s[0], s[1], h.at]; }); }));
  const top = Math.max(1, ...Object.values(mus)), day = t => new Date(t).toLocaleDateString('en-IE', {weekday:'short', day:'numeric', month:'short'});
  $('pr').innerHTML = `<div style="display:grid;gap:16px"><h2>This week</h2><div class="big"><div><b>${now.length}</b>workout${now.length === 1 ? '' : 's'}</div><div><b>${sets}</b>sets</div><div><b>${st}</b>week${st === 1 ? '' : 's'} in a row</div></div></div>
  ${sets ? `<div><h3 style="margin-bottom:8px">Sets per muscle</h3>${Object.entries(mus).sort((a,b) => b[1]-a[1]).map(([k,n]) => `<div class="bar"><span class="s">${MUSCLES[k]}</span><i style="width:${n/top*100}%"></i><b>${n}</b></div>`).join('')}</div>` : ''}
  ${Object.keys(best).length ? `<div><h3>Heaviest sets</h3><div class="list" style="margin-top:8px">${Object.entries(best).sort((a,b) => b[1][2]-a[1][2]).map(([n,b]) => `<div class="row"><span class="grow">${esc(n)}</span><b>${b[0]} kg × ${b[1]}</b></div>`).join('')}</div></div>` : ''}
  <div><h3>History</h3><div class="list" style="margin-top:8px">${[...S.hist].reverse().map(h => `<details><summary style="min-height:32px;cursor:pointer"><b>${esc(h.title)}</b> <span class="dim s">${day(h.at)}, ${h.mins} min</span></summary><div style="display:grid;gap:6px;padding-top:10px">${h.ex.map(x => `<div>${esc(x.n)}<br><span class="dim s">${x.sets.map(s => x.time ? s[1] + ' min' : esc(setTxt(s))).join(', ')}</span></div>`).join('')}<div><button data-del="${h.id}">Delete</button></div></div></details>`).join('')}</div></div>`;
}
$('pr').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete'; return; } S.hist = S.hist.filter(h => String(h.id) !== b.dataset.del); save(); drawProgress(); };

// ---- Staff
function drawStaff() {
  const q = $('sf').value.trim().toLowerCase(), out = live().filter(m => isOut(m.id));
  $('oc').textContent = out.length ? `${out.length} out of order` : 'Nothing is out of order';
  $('sl').innerHTML = (q ? live().filter(m => (m.name + ' ' + m.id).toLowerCase().includes(q)) : out.length ? out : live()).map(m => `<div class="row"><span class="grow">${esc(m.name)}<br><span class="s ${isOut(m.id) ? 'bad' : 'dim'}">${m.id}, ${isOut(m.id) ? esc(STATUS[m.id].note || 'out of order') : ZONES[m.zone]}</span></span>${isOut(m.id) ? `<button data-ok="${m.id}">Fixed</button>` : `<button data-out="${m.id}">Report</button>`}</div>`).join('');
}
$('sf').oninput = drawStaff;
$('sl').onclick = e => {
  const D = e.target.closest('button')?.dataset; if (!D) return;
  if (D.ok) return setStatus(D.ok, {out:false, note:'', at:Date.now()});
  $('dl').innerHTML = `<h2>${esc(BY[D.out].name)}</h2><label for="note">What members should see</label><input id="note" maxlength="120" placeholder="Cable being replaced, back Thursday"><div class="row"><button class="p" id="nb">Mark out of order</button><button id="nx">Cancel</button></div>`;
  $('dl').onclick = null; $('dlg').showModal();
  $('nx').onclick = () => $('dlg').close();
  $('nb').onclick = () => { const note = $('note').value.trim(); $('dlg').close(); $('sf').value = ''; setStatus(D.out, {out:true, note, at:Date.now()}); };
};
async function setStatus(id, v) {
  const was = STATUS[id]; STATUS = {...STATUS, [id]:v}; refresh();
  if (db) try { await db.doc('status/' + id).set(v); toast(v.out ? 'Members now see it as out of order' : 'Back in use'); }
  catch { STATUS = {...STATUS, [id]:was}; refresh(); toast('That didn’t save. You may not have edit access.'); }
}
function refresh() { drawStaff(); drawMap(); if (!$('train').hidden && !$('train').contains(document.activeElement)) drawTrain(); }
// Position writes go out one at a time; live updates wait until they are all through, so a big move doesn't jump back.
let queue = Promise.resolve(), writing = 0, held = null, heldT;
const send = f => { writing++; return queue = queue.then(f).catch(() => toast('That change didn’t save. You may not have edit access.')).finally(() => { writing--; clearTimeout(heldT); heldT = setTimeout(() => { if (!writing && held) { const s = held; held = null; gotLayout(s); } }, 700); }); };
function gotLayout(s) { if (writing) { held = s; return; } LAYOUT = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); syncCopies(); Floor?.place(); refresh(); }
async function saveLayout(id, pos) { // null removes the record
  const of = BY[id]?.of || pos?.of, o = shift((BY[id] || BY[of])?.zone), v = pos && {x:+(pos.x - o.x).toFixed(2), z:+(pos.z - o.z).toFixed(2), r:pos.r, ...(of ? {of} : {}), ...(pos.gone ? {gone:true} : {})};
  LAYOUT = {...LAYOUT}; if (v) LAYOUT[id] = v; else delete LAYOUT[id]; syncCopies();
  if (db) return send(() => v ? db.doc('layout/' + id).set(v) : db.doc('layout/' + id).delete());
}
function applyNames() { for (const m of ALL) m.name = LABELS[m.id]?.t || LABELS[m.of]?.t || ORIG[m.of || m.id]; }
async function saveLabel(id, v) { // null puts the original back
  const was = LABELS; LABELS = {...LABELS}; if (v) LABELS[id] = v; else delete LABELS[id]; applyNames(); Floor?.names();
  if (db) try { v ? await db.doc('labels/' + id).set(v) : await db.doc('labels/' + id).delete(); }
  catch { LABELS = was; applyNames(); Floor?.names(); toast('That name didn’t save. You may not have edit access.'); }
}
async function saveShift(zone, v) {
  const id = 'sec-' + zone; LAYOUT = {...LAYOUT}; if (v) LAYOUT[id] = v; else delete LAYOUT[id]; Floor?.place();
  if (db) return send(() => v ? db.doc('layout/' + id).set(v) : db.doc('layout/' + id).delete());
}
syncCopies(); drawMap(); drawStaff(); drawMine();
if (myProg() >= 0 && !mine.name) askName();
if (TRAINING && S.active) $('resume').hidden = false;
