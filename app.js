{
  const KEY = 'prono-score-exact-v1';
  const STATS = [['mp', 'Matchs joués'], ['w', 'Victoires'], ['d', 'Nuls'], ['l', 'Défaites'], ['gf', 'Buts marqués'], ['ga', 'Buts encaissés']];
  const ORD = ['Dernier', '2e dernier', '3e dernier', '4e dernier', '5e dernier'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = p => (p * 100).toFixed(1).replace('.', ',') + ' %';
  const $ = s => document.querySelector(s);

  // ---------- construction du formulaire ----------
  document.querySelectorAll('.team').forEach(fs => {
    const t = fs.dataset.t;
    fs.innerHTML = `<legend>Équipe ${t}</legend>
      <label class="name">Nom de l'équipe<input id="${t}-name" autocomplete="off" placeholder="Équipe ${t}"></label>
      <div class="stats">${STATS.map(([k, l]) =>
        `<label>${l}<input id="${t}-${k}" type="number" inputmode="numeric" min="0" step="1"></label>`).join('')}</div>
      <div class="last"><h3>5 derniers matchs <span>(championnat, du plus récent au plus ancien)</span></h3>
        <div class="lhead"><span></span><span>Marqués</span><span>Encaissés</span></div>
        ${ORD.map((o, i) => `<div class="lrow"><span>${o}</span>
          <input id="${t}-s${i}" type="number" inputmode="numeric" min="0" step="1" aria-label="${o} match, buts marqués">
          <input id="${t}-c${i}" type="number" inputmode="numeric" min="0" step="1" aria-label="${o} match, buts encaissés"></div>`).join('')}
      </div>`;
  });

  const ids = () => [...document.querySelectorAll('#f input, #f select')].map(e => e.id);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(ids().map(i => [i, document.getElementById(i).value])))); } catch (e) {} };
  const load = o => ids().forEach(i => { if (o && o[i] !== undefined) document.getElementById(i).value = o[i]; });

  // matchs joués calculés automatiquement à partir de V + N + D
  ['A', 'B'].forEach(t => ['w', 'd', 'l'].forEach(k => document.getElementById(`${t}-${k}`).addEventListener('input', () => {
    const v = ['w', 'd', 'l'].map(x => document.getElementById(`${t}-${x}`).value);
    if (v.every(x => x !== '')) document.getElementById(`${t}-mp`).value = v.reduce((s, x) => s + +x, 0);
  })));

  // ---------- lecture et contrôle ----------
  function read(t) {
    const bad = [], num = id => {
      const el = document.getElementById(id), v = el.value.trim();
      const ok = v !== '' && /^\d+$/.test(v);
      el.classList.toggle('bad', !ok); if (!ok) bad.push(id);
      return +v;
    };
    const T = { name: document.getElementById(`${t}-name`).value.trim() || `Équipe ${t}` };
    STATS.forEach(([k]) => { T[k] = num(`${t}-${k}`); });
    T.last = ORD.map((_, i) => [num(`${t}-s${i}`), num(`${t}-c${i}`)]);
    const msg = [];
    if (bad.length) msg.push(`${T.name} : des cases sont vides ou invalides.`);
    else {
      if (T.mp < 1) msg.push(`${T.name} : il faut au moins 1 match joué.`);
      if (T.w + T.d + T.l !== T.mp) msg.push(`${T.name} : victoires + nuls + défaites (${T.w + T.d + T.l}) ≠ matchs joués (${T.mp}).`);
    }
    return { T, msg };
  }

  // ---------- affichage ----------
  function render(A, B, R) {
    document.querySelectorAll('#nA, .nA').forEach(e => { e.textContent = A.name; });
    document.querySelectorAll('#nB, .nB').forEach(e => { e.textContent = B.name; });

    $('#top3').innerHTML = R.top.slice(0, 3).map((s, i) => `<div class="pick${i ? '' : ' first'}">
      <div class="rk">${['Score n°1', 'Score n°2', 'Score n°3'][i]}</div>
      <div class="score">${s.a}-${s.b}</div>
      <div class="p">${pct(s.p)}</div>
      <div class="v">${s.votes}/${R.results.length} modèles l'ont dans leur top 3</div></div>`).join('');
    const cover = R.top.slice(0, 3).reduce((x, s) => x + s.p, 0);
    $('#bigline').textContent = `Ces 3 scores couvrent ${pct(cover)} des cas. Suivants : ${R.top.slice(3, 6).map(s => `${s.a}-${s.b} (${pct(s.p)})`).join(', ')}.`
      + (R.big ? ` Score fleuve le plus probable : ${R.big.a}-${R.big.b} (${pct(R.big.p)}).` : '');

    const m = R.mk;
    const seg = (parts) => `<div class="seg">${parts.map(([p, c, l]) => `<div style="width:${(p * 100).toFixed(2)}%;background:${c}" title="${esc(l)}">${p > 0.12 ? pct(p) : ''}</div>`).join('')}</div>`;
    const leg = parts => `<div class="legend">${parts.map(([p, , l]) => `<span>${esc(l)} ${pct(p)}</span>`).join('')}</div>`;
    const x12 = [[m.h, '#14632f', `${A.name}`], [m.d, '#7a8a76', 'Nul'], [m.w, '#ff5a36', `${B.name}`]];
    const ou = [[m.o25, '#14632f', '+2,5 buts'], [1 - m.o25, '#7a8a76', '-2,5 buts']];
    const bt = [[m.btts, '#14632f', 'Les deux marquent : oui'], [1 - m.btts, '#7a8a76', 'non']];
    $('#mk').innerHTML = `
      <div class="mkc"><h3>Résultat (1 N 2)</h3>${seg(x12)}${leg(x12)}</div>
      <div class="mkc"><h3>Buts attendus</h3><div class="legend" style="font-size:15px"><span>${esc(A.name)}</span><span>${esc(B.name)}</span></div>
        <div class="legend"><span class="big">${m.xa.toFixed(2).replace('.', ',')}</span><span class="big">${m.xb.toFixed(2).replace('.', ',')}</span></div></div>
      <div class="mkc"><h3>Plus / moins de 2,5 buts</h3>${seg(ou)}${leg(ou)}</div>
      <div class="mkc"><h3>Les deux équipes marquent</h3>${seg(bt)}${leg(bt)}</div>`;

    const heads = ['Modèle', 'Buts attendus', '1er', '2e', '3e'];
    $('#models tbody').innerHTML = R.results.map(r => `<tr>
      <td data-l="${heads[0]}"><strong>${esc(r.name)}</strong><small>${esc(r.desc)}</small></td>
      <td data-l="${heads[1]}">${r.lA.toFixed(2).replace('.', ',')} – ${r.lB.toFixed(2).replace('.', ',')}</td>
      ${r.top.map((s, i) => `<td data-l="${heads[2 + i]}"><b>${s.a}-${s.b}</b><small>${pct(s.p)}</small></td>`).join('')}</tr>`).join('');

    const N = 7, E = R.E, mx = Math.max(...E.flat());
    const topSet = new Set(R.top.slice(0, 3).map(s => `${s.a}-${s.b}`));
    let g = `<tr><th>${esc(A.name)} \\ ${esc(B.name)}</th>${[...Array(N + 1).keys()].map(j => `<th>${j}${j === N ? '+' : ''}</th>`).join('')}</tr>`;
    for (let i = 0; i <= N; i++) {
      g += `<tr><th>${i}${i === N ? '+' : ''}</th>`;
      for (let j = 0; j <= N; j++) {
        let p = 0;
        for (let a = i; a <= (i === N ? 10 : i); a++) for (let b = j; b <= (j === N ? 10 : j); b++) p += E[a][b];
        const k = Math.min(1, p / mx), dark = k > 0.55;
        g += `<td class="${topSet.has(`${i}-${j}`) ? 'hi' : ''}" style="background:rgba(20,99,47,${(0.06 + 0.94 * k).toFixed(3)});${dark ? 'color:#fff' : ''}">${p >= 0.0005 ? (p * 100).toFixed(1).replace('.', ',') : '·'}</td>`;
      }
      g += '</tr>';
    }
    $('#grid').innerHTML = g;
    $('#out').hidden = false;
  }

  // ---------- événements ----------
  $('#f').addEventListener('submit', e => {
    e.preventDefault();
    const a = read('A'), b = read('B'), msg = a.msg.concat(b.msg);
    $('#err').textContent = msg.join(' ');
    save();
    if (msg.length) return;
    const R = Prono.predict(a.T, b.T, $('#venue').value, $('#mode').value);
    render(a.T, b.T, R);
    $('#out').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  $('#f').addEventListener('input', save);

  const DEMO = {
    'A-name': 'Lions FC', 'A-mp': 15, 'A-w': 11, 'A-d': 3, 'A-l': 1, 'A-gf': 36, 'A-ga': 10,
    'B-name': 'Racing Sud', 'B-mp': 15, 'B-w': 3, 'B-d': 4, 'B-l': 8, 'B-gf': 14, 'B-ga': 29, venue: 'A'
  };
  [[3, 0], [2, 1], [4, 0], [1, 1], [2, 0]].forEach(([s, c], i) => { DEMO[`A-s${i}`] = s; DEMO[`A-c${i}`] = c; });
  [[0, 2], [1, 1], [0, 3], [2, 1], [1, 2]].forEach(([s, c], i) => { DEMO[`B-s${i}`] = s; DEMO[`B-c${i}`] = c; });
  $('#demo').addEventListener('click', () => { load(DEMO); save(); $('#f').requestSubmit(); });
  $('#reset').addEventListener('click', () => {
    ids().forEach(i => { const el = document.getElementById(i); el.value = el.tagName === 'SELECT' ? el.options[0].value : ''; el.classList.remove('bad'); });
    $('#err').textContent = ''; $('#out').hidden = true; save();
  });

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  load(saved);
}
