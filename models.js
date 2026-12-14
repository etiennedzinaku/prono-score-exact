/* Prono Foot : 10 modèles (+1 en mode RNG) de prédiction de score exact.
   JavaScript pur, aucune dépendance. Fonctionne dans le navigateur et dans Node (tests). */
(function (root) {
  'use strict';
  const MAXG = 10; // scores calculés de 0 à 10 buts par équipe

  // ---------- outils mathématiques ----------
  const LOGF = [0];
  for (let k = 1; k <= 60; k++) LOGF[k] = LOGF[k - 1] + Math.log(k);

  function lgamma(x) { // Lanczos
    const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
      -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
    x -= 1; let a = c[0]; const t = x + g + 0.5;
    for (let i = 1; i < 9; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sum = a => a.reduce((s, v) => s + v, 0);
  const mean = a => a.length ? sum(a) / a.length : 0;
  function variance(a) { const m = mean(a); return a.length > 1 ? sum(a.map(v => (v - m) ** 2)) / (a.length - 1) : 0; }

  function poisson(l) {
    l = Math.max(l, 0.01);
    const p = [];
    for (let k = 0; k <= MAXG; k++) p[k] = Math.exp(k * Math.log(l) - l - LOGF[k]);
    return p;
  }
  function negbin(mu, r) { // moyenne mu, variance mu + mu²/r
    mu = Math.max(mu, 0.01);
    const p = [], lr = Math.log(r / (r + mu)), lm = Math.log(mu / (r + mu)), base = lgamma(r);
    for (let k = 0; k <= MAXG; k++) p[k] = Math.exp(lgamma(k + r) - LOGF[k] - base + r * lr + k * lm);
    return p;
  }
  function comPoisson(target, nu) { // Conway-Maxwell-Poisson, on cherche lambda tel que la moyenne = target
    target = Math.max(target, 0.05);
    const dist = ll => {
      const w = []; let z = 0, m = 0;
      for (let k = 0; k <= 40; k++) { w[k] = Math.exp(k * ll - nu * LOGF[k]); z += w[k]; }
      for (let k = 0; k <= 40; k++) { w[k] /= z; m += k * w[k]; }
      return { w, m };
    };
    let lo = -12, hi = 12;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (dist(mid).m < target) lo = mid; else hi = mid; }
    return dist((lo + hi) / 2).w.slice(0, MAXG + 1);
  }
  function mixture(means, weights) {
    const tot = sum(weights), p = new Array(MAXG + 1).fill(0);
    means.forEach((m, i) => poisson(m).forEach((v, k) => { p[k] += v * weights[i] / tot; }));
    return p;
  }
  function nbDisp(own, opp) { // paramètre r de la binomiale négative estimé sur l'échantillon récent
    const s = own.concat(opp), m = mean(s), v = variance(s);
    return v > m + 0.05 ? clamp(m * m / (v - m), 1.5, 40) : 40;
  }
  // Weibull count (McShane et al. 2008), forme c ; lambda calé pour que la moyenne = target
  function weibullCount(target, c) {
    target = Math.max(target, 0.05);
    const J = 70, NN = 30, G = j => Math.exp(lgamma(j + 1));
    // alpha[n][j]
    const al = [[]];
    for (let j = 0; j <= J; j++) al[0][j] = Math.exp(lgamma(c * j + 1) - lgamma(j + 1));
    for (let n = 1; n <= NN; n++) {
      al[n] = [];
      for (let j = n; j <= J; j++) {
        let s = 0;
        for (let m = n - 1; m <= j - 1; m++) s += al[n - 1][m] * Math.exp(lgamma(c * j - c * m + 1) - lgamma(j - m + 1));
        al[n][j] = s;
      }
    }
    const pmf = lam => {
      const p = [], ll = Math.log(lam);
      for (let n = 0; n <= NN; n++) {
        let s = 0;
        for (let j = n; j <= J; j++) s += ((j + n) % 2 ? -1 : 1) * Math.exp(j * ll + Math.log(al[n][j]) - lgamma(c * j + 1));
        p[n] = Math.max(0, s);
      }
      const z = sum(p); return p.map(v => v / z);
    };
    let lo = -6, hi = 3;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, p = pmf(Math.exp(mid)); if (sum(p.map((v, k) => v * k)) < target) lo = mid; else hi = mid; }
    return pmf(Math.exp((lo + hi) / 2)).slice(0, MAXG + 1);
  }
  // copule de Frank sur deux lois marginales discrètes
  function frank(pa, pb, th) {
    const cdf = p => { const z = sum(p); let c = 0; return p.map(v => (c += v / z)); };
    const Fa = cdf(pa), Fb = cdf(pb), den = Math.exp(-th) - 1;
    const C = (u, v) => u <= 0 || v <= 0 ? 0 : -Math.log(1 + (Math.exp(-th * u) - 1) * (Math.exp(-th * v) - 1) / den) / th;
    return pa.map((_, x) => pb.map((_, y) => Math.max(0,
      C(Fa[x], Fb[y]) - C(x ? Fa[x - 1] : 0, Fb[y]) - C(Fa[x], y ? Fb[y - 1] : 0) + C(x ? Fa[x - 1] : 0, y ? Fb[y - 1] : 0))));
  }
  // Hurdle Poisson : P(0) = pi0, sinon Poisson tronqué en 0, moyenne totale = target
  function hurdle(target, pi0) {
    target = Math.max(target, 0.05);
    const m = mu => (1 - pi0) * mu / (1 - Math.exp(-mu));
    if (1 - pi0 > target * 0.97) pi0 = 1 - target * 0.97; // attaque très faible : il faut plus de matchs à 0
    let lo = 1e-4, hi = 15;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (m(mid) < target) lo = mid; else hi = mid; }
    const mu = (lo + hi) / 2, z = 1 - Math.exp(-mu), p = [pi0];
    for (let k = 1; k <= MAXG; k++) p[k] = (1 - pi0) * Math.exp(k * Math.log(mu) - mu - LOGF[k]) / z;
    return p;
  }
  function outer(pa, pb) { return pa.map(a => pb.map(b => a * b)); }
  function normalize(M) {
    let s = 0; M.forEach(r => r.forEach(v => { s += v; }));
    return M.map(r => r.map(v => v / s));
  }

  // générateur pseudo-aléatoire déterministe (mêmes entrées = mêmes résultats)
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function gammaDraw(r, k) { // Marsaglia-Tsang, moyenne 1 (forme k, échelle 1/k)
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v; do { x = gauss(r); v = 1 + c * x; } while (v <= 0);
      v = v * v * v; const u = r();
      if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v / k;
    }
  }
  function poissonDraw(r, l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; }

  // ---------- préparation des données ----------
  const W5 = [1, 0.85, 0.7, 0.55, 0.4]; // poids : match le plus récent d'abord
  const ewma = a => { let s = 0, w = 0; a.forEach((v, i) => { s += v * W5[i]; w += W5[i]; }); return w ? s / w : 0; };

  function prepare(A, B, venue, rngMode) {
    const t = T => ({
      mp: T.mp, gfpm: T.gf / T.mp, gapm: T.ga / T.mp,
      ppg: (3 * T.w + T.d) / T.mp,
      dr: T.d / T.mp,
      fs: ewma(T.last.map(m => m[0])), fc: ewma(T.last.map(m => m[1])),
      ls: T.last.map(m => m[0]), lc: T.last.map(m => m[1])
    });
    const a = t(A), b = t(B);
    const avg = Math.max(0.4, (a.gfpm + a.gapm + b.gfpm + b.gapm) / 4); // moyenne "championnat" estimée
    const hA = venue === 'A' ? 1.12 : venue === 'B' ? 0.9 : 1;
    const hB = venue === 'B' ? 1.12 : venue === 'A' ? 0.9 : 1;
    const seasonA = a.gfpm * b.gapm / avg, seasonB = b.gfpm * a.gapm / avg;
    const formA = (a.fs + b.fc) / 2, formB = (b.fs + a.fc) / 2;
    // en mode RNG chaque match est un tirage indépendant : la forme récente compte très peu
    const fw = rngMode ? 0.15 : 0.4;
    const lA = clamp(((1 - fw) * seasonA + fw * formA) * hA, 0.08, 7);
    const lB = clamp(((1 - fw) * seasonB + fw * formB) * hB, 0.08, 7);
    return { a, b, avg, hA, hB, seasonA, seasonB, formA, formB, lA, lB, venue, rngMode };
  }

  // ---------- les modèles (rngWeight = poids en mode FIFA virtuel / RNG) ----------
  const MODELS = [
    {
      id: 'rng', name: 'Tirage RNG (FIFA virtuel)', weight: 0, rngWeight: 1.8,
      desc: 'Chaque match est un tirage indépendant du générateur. On estime ses probabilités avec toute la saison (sans « série » ni « score dû »), en tenant compte de l\'incertitude quand il y a peu de matchs.',
      run: P => {
        const k = 4, sh = (v, n) => (v * n + P.avg * k) / (n + k);
        const muA = clamp(sh(P.a.gfpm, P.a.mp) * sh(P.b.gapm, P.b.mp) / P.avg * P.hA, 0.08, 7);
        const muB = clamp(sh(P.b.gfpm, P.b.mp) * sh(P.a.gapm, P.a.mp) / P.avg * P.hB, 0.08, 7);
        const n = (P.a.mp + P.b.mp) / 2 + k;
        return { M: outer(negbin(muA, Math.max(muA * n, 1)), negbin(muB, Math.max(muB * n, 1))), lA: muA, lB: muB };
      }
    },
    {
      id: 'weibull', name: 'Weibull count (Boshnakov)', weight: 1.1,
      desc: 'Remplace le Poisson simple : le temps entre deux buts suit une loi de Weibull au lieu d\'être « sans mémoire ». Mieux calibré que Poisson dans les études (Boshnakov, Kharrat & McHale 2017).',
      run: P => {
        const shape = (own, opp) => { const s = own.concat(opp), m = mean(s), v = variance(s); const est = v < 0.01 ? 1.25 : clamp(Math.sqrt(m / v), 0.8, 1.25); return clamp(0.5 * 1.08 + 0.5 * est, 0.85, 1.2); };
        return { M: outer(weibullCount(P.lA, shape(P.a.ls, P.b.lc)), weibullCount(P.lB, shape(P.b.ls, P.a.lc))), lA: P.lA, lB: P.lB };
      }
    },
    {
      id: 'dc', name: 'Dixon-Coles', weight: 1.2,
      desc: 'La référence des bookmakers : Poisson corrigé sur les petits scores (0-0, 1-0, 0-1, 1-1).',
      run: P => {
        const { lA, lB } = P, rho = clamp(-0.13, -1 / Math.max(lA * lB, 1e-6), 1);
        const M = outer(poisson(lA), poisson(lB));
        M[0][0] *= Math.max(0, 1 - lA * lB * rho); M[0][1] *= Math.max(0, 1 + lA * rho);
        M[1][0] *= Math.max(0, 1 + lB * rho); M[1][1] *= Math.max(0, 1 - rho);
        return { M: normalize(M), lA, lB };
      }
    },
    {
      id: 'bivar', name: 'Poisson bivariée calibrée sur les nuls', weight: 1.1,
      desc: 'Karlis-Ntzoufras : buts des deux équipes corrélés, puis la diagonale (nuls) est recalée sur le vrai taux de nuls des deux équipes dans la saison.',
      run: P => {
        const l3 = Math.min(0.15, 0.3 * Math.min(P.lA, P.lB));
        const l1 = P.lA - l3, l2 = P.lB - l3, M = [];
        for (let x = 0; x <= MAXG; x++) {
          M[x] = [];
          for (let y = 0; y <= MAXG; y++) {
            let s = 0;
            for (let k = 0; k <= Math.min(x, y); k++)
              s += Math.exp(LOGF[x] - LOGF[k] - LOGF[x - k] + LOGF[y] - LOGF[k] - LOGF[y - k] + LOGF[k]
                + k * Math.log(l3 / (l1 * l2)));
            M[x][y] = Math.exp(-(l1 + l2 + l3) + x * Math.log(l1) - LOGF[x] + y * Math.log(l2) - LOGF[y]) * s;
          }
        }
        const N = normalize(M);
        let d0 = 0; for (let i = 0; i <= MAXG; i++) d0 += N[i][i];
        const n = (P.a.mp + P.b.mp) / 2, k = P.rngMode ? 12 : 8;
        const t = clamp((n * (P.a.dr + P.b.dr) / 2 + k * d0) / (n + k), 0.05, 0.6);
        return { M: N.map((r, i) => r.map((v, j) => v * (i === j ? t / d0 : (1 - t) / (1 - d0)))), lA: P.lA, lB: P.lB };
      }
    },
    {
      id: 'nb', name: 'Binomiale négative', weight: 1.1,
      desc: 'Variance > moyenne : queues épaisses, capte les cartons (4-0, 5-0…) quand les équipes sont irrégulières.',
      run: P => {
        const rA = nbDisp(P.a.ls, P.b.lc), rB = nbDisp(P.b.ls, P.a.lc);
        return { M: outer(negbin(P.lA, rA), negbin(P.lB, rB)), lA: P.lA, lB: P.lB };
      }
    },
    {
      id: 'com', name: 'Conway-Maxwell-Poisson', weight: 0.9,
      desc: 'Dispersion libre : s\'adapte aux équipes très régulières (scores serrés) ou très irrégulières.',
      run: P => {
        const nu = (own, opp) => { const s = own.concat(opp), m = mean(s), v = variance(s); return v < 0.01 ? 1.4 : clamp(m / v, 0.6, 1.4); };
        return { M: outer(comPoisson(P.lA, nu(P.a.ls, P.b.lc)), comPoisson(P.lB, nu(P.b.ls, P.a.lc))), lA: P.lA, lB: P.lB };
      }
    },
    {
      id: 'bayes', name: 'Gamma-Poisson bayésien', weight: 1.2,
      desc: 'La saison sert d\'a priori, les 5 derniers matchs la mettent à jour ; l\'incertitude due au petit nombre de matchs est intégrée.',
      run: P => {
        const n0 = 8, post = (season, own, opp, h) => {
          const a = season * n0 + sum(own.map((v, i) => (v + opp[i]) / 2)), b = n0 + own.length;
          return { mu: clamp(a / b * h, 0.08, 7), r: Math.max(a, 0.5) };
        };
        const A = post(P.seasonA, P.a.ls, P.b.lc, P.hA), B = post(P.seasonB, P.b.ls, P.a.lc, P.hB);
        return { M: outer(negbin(A.mu, A.r), negbin(B.mu, B.r)), lA: A.mu, lB: B.mu };
      }
    },
    {
      id: 'copula', name: 'Copule de Frank', weight: 1,
      desc: 'Remplace la forme simple : deux lois binomiales négatives (saison + forme) liées par une copule de Frank, qui gère la dépendance entre les buts des deux équipes (McHale & Scarf 2011).',
      run: P => {
        const fw = P.rngMode ? 0.15 : 0.5;
        const mA = clamp(((1 - fw) * P.seasonA + fw * P.formA) * P.hA, 0.08, 7), mB = clamp(((1 - fw) * P.seasonB + fw * P.formB) * P.hB, 0.08, 7);
        return { M: frank(negbin(mA, nbDisp(P.a.ls, P.b.lc)), negbin(mB, nbDisp(P.b.ls, P.a.lc)), 0.9), lA: mA, lB: mB };
      }
    },
    {
      id: 'hurdle', name: 'Hurdle Poisson (zéro séparé)', weight: 1,
      desc: 'Remplace « supériorité » : la probabilité de ne pas marquer est estimée à part (matchs sans but marqué de l\'équipe, clean sheets de l\'adversaire), puis le nombre de buts quand elle marque.',
      run: P => {
        const k = P.rngMode ? 10 : 5;
        const zeros = a => a.filter(v => v === 0).length;
        const h = (lam, own, opp) => {
          const obs = (zeros(own) + zeros(opp)) / (own.length + opp.length);
          const pi0 = clamp((5 * obs + k * Math.exp(-lam)) / (5 + k), 0.02, 0.9);
          return hurdle(lam, pi0);
        };
        return { M: outer(h(P.lA, P.a.ls, P.b.lc), h(P.lB, P.b.ls, P.a.lc)), lA: P.lA, lB: P.lB };
      }
    },
    {
      id: 'mix', name: 'Mélange empirique', weight: 0.8, rngWeight: 0.4,
      desc: 'Chaque score récent (marqués, et encaissés par l\'adversaire) devient un scénario possible : le seul modèle qui « copie » directement les scores vus.',
      run: P => {
        const build = (own, opp, base) => {
          const vals = own.concat(opp), w = W5.concat(W5);
          return mixture(vals.map(v => 0.65 * v + 0.35 * base), w);
        };
        return { M: outer(build(P.a.ls, P.b.lc, P.lA), build(P.b.ls, P.a.lc, P.lB)), lA: P.lA, lB: P.lB };
      }
    },
    {
      id: 'mc', name: 'Dixon-Robinson (Monte-Carlo)', weight: 1, rngWeight: 0.4,
      desc: '40 000 matchs simulés minute par tranche de 15 min : l\'intensité de chaque équipe change selon le score (l\'équipe menée pousse) et la force a sa propre incertitude.',
      run: P => {
        const N = 40000, r = rng(Math.round(P.lA * 1e4) * 31 + Math.round(P.lB * 1e4)), k = 6 + Math.min(P.a.mp + P.b.mp, 60) / 4;
        const M = Array.from({ length: MAXG + 1 }, () => new Array(MAXG + 1).fill(0));
        for (let i = 0; i < N; i++) {
          const a = P.lA * gammaDraw(r, k) / 6, b = P.lB * gammaDraw(r, k) / 6;
          let ga = 0, gb = 0;
          for (let s = 0; s < 6; s++) {
            const fa = ga < gb ? 1.12 : ga > gb ? 0.95 : 1, fb = gb < ga ? 1.12 : gb > ga ? 0.95 : 1;
            ga += poissonDraw(r, a * fa); gb += poissonDraw(r, b * fb);
          }
          M[Math.min(ga, MAXG)][Math.min(gb, MAXG)]++;
        }
        return { M: normalize(M), lA: P.lA, lB: P.lB };
      }
    }
  ];

  // ---------- combinaison ----------
  function topScores(M, n) {
    const all = [];
    M.forEach((r, i) => r.forEach((p, j) => all.push({ a: i, b: j, p })));
    return all.sort((x, y) => y.p - x.p).slice(0, n);
  }
  function markets(M) {
    let h = 0, d = 0, w = 0, o25 = 0, btts = 0, xa = 0, xb = 0;
    M.forEach((r, i) => r.forEach((p, j) => {
      if (i > j) h += p; else if (i === j) d += p; else w += p;
      if (i + j > 2) o25 += p; if (i > 0 && j > 0) btts += p;
      xa += i * p; xb += j * p;
    }));
    return { h, d, w, o25, btts, xa, xb };
  }

  function predict(A, B, venue, mode) {
    const rngMode = mode === 'rng';
    const P = prepare(A, B, venue || 'N', rngMode);
    const results = MODELS.filter(m => rngMode || m.weight > 0).map(m => {
      const r = m.run(P);
      const weight = rngMode && m.rngWeight !== undefined ? m.rngWeight : m.weight;
      return { id: m.id, name: m.name, desc: m.desc, weight, M: normalize(r.M), lA: r.lA, lB: r.lB, top: topScores(r.M, 3) };
    });
    const tw = sum(results.map(r => r.weight));
    const E = Array.from({ length: MAXG + 1 }, (_, i) => Array.from({ length: MAXG + 1 }, (_, j) =>
      sum(results.map(r => r.M[i][j] * r.weight)) / tw));
    const top = topScores(E, 6).map(s => ({
      ...s,
      votes: results.filter(r => r.top.some(t => t.a === s.a && t.b === s.b)).length
    }));
    // score "large" (≥ 3 buts d'écart ou ≥ 5 buts au total) le plus probable
    const big = topScores(E, 121).slice(3).find(s => Math.abs(s.a - s.b) >= 3 || s.a + s.b >= 5);
    return { P, results, E, top, big, mk: markets(E) };
  }

  const api = { predict, MODELS, MAXG, _internal: { poisson, negbin, comPoisson } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Prono = api;
})(this);
