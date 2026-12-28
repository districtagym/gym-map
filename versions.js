// Programme versions. The programmes in data.js are the first version, December 2026.
// An update is added here as a new version and never replaces an old one, so members keep the one they started.
const FIRST = '2026-12';
for (const p of PROGRAMMES) { p.v = FIRST; p.note = 'First version'; }
const slug = p => (p.who + '-' + p.n).toLowerCase();
const versionsOf = s => PROGRAMMES.map((p,i) => [p,i]).filter(([p]) => slug(p) === s).sort((a,b) => a[0].v < b[0].v ? 1 : -1); // newest first
const monthOf = v => { const [y,m] = v.split('-'); return ['January','February','March','April','May','June','July','August','September','October','November','December'][m-1] + ' ' + y; };
// Copies the latest version, applies the change and adds it as a new one
function addVersion(s, v, note, change) { const p = JSON.parse(JSON.stringify(versionsOf(s)[0][0])); p.v = v; p.note = note; change(p); PROGRAMMES.push(p); }
