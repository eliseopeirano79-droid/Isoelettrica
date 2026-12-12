/* Isoelettrica — Laboratorio di ecocardiografia (v47, prima versione).
   Modulo separato e additivo: non modifica motore, dati né le altre viste.
   Che cosa fa: taglia il cuore anatomico 3D (prototipo-cuore/heart-eco.glb, Z-Anatomy, CC BY-SA 4.0)
   con il piano del fascio della sonda e disegna la sezione come un'immagine B-mode: pareti chiare, sangue nero.
   Che cosa NON è: un'ecografia vera. La tessitura è sintetica, il movimento è un modello geometrico
   (accorciamento radiale e longitudinale del ventricolo sinistro); le valvole sono ricostruite dagli anelli stimati. */
(function (root) {
'use strict';

/* ---------- vettori ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const orto = (a, n) => sub(a, mul(n, dot(a, n)));           // componente di a perpendicolare a n (n unitario)
const ruota = (a, b, g) => add(mul(a, Math.cos(g)), mul(b, Math.sin(g)));
const giro = (v, k, g) => add(add(mul(v, Math.cos(g)), mul(cross(k, v), Math.sin(g))), mul(k, dot(k, v) * (1 - Math.cos(g))));   // Rodrigues: v ruotato di g attorno all'asse unitario k

/* ---------- geometria ---------- */
/* Unisce i vertici coincidenti: senza, i bordi condivisi non si riconoscono e i contorni restano aperti. */
function salda(pos, idx) {
  const mappa = new Map(), nuovo = new Uint32Array(pos.length / 3), P = []; let n = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const k = Math.round(pos[i] * 2e4) + ',' + Math.round(pos[i + 1] * 2e4) + ',' + Math.round(pos[i + 2] * 2e4);
    let j = mappa.get(k); if (j === undefined) { j = n++; mappa.set(k, j); P.push(pos[i], pos[i + 1], pos[i + 2]); }
    nuovo[i / 3] = j;
  }
  const tri = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) tri[i] = nuovo[idx[i]];
  return { pos: new Float32Array(P), tri, nv: n };
}
/* Sezione di una mesh con il piano per o di normale nrm. Restituisce le catene di punti 3D: { p: Float32Array, chiusa }. */
function taglia(m, o, nrm, grezzo, interfacce) {
  const pos = m.pos, tri = m.tri, nv = m.nv, EPS = 1e-9;
  if (!o.every(Number.isFinite) || !nrm.every(Number.isFinite) || Math.hypot(...nrm) < EPS) return [];
  const d = m._d instanceof Float64Array && m._d.length === nv ? m._d : (m._d = new Float64Array(nv));
  let minimo = Infinity, massimo = -Infinity;
  for (let i = 0, j = 0; i < nv; i++, j += 3) {
    d[i] = (pos[j] - o[0]) * nrm[0] + (pos[j + 1] - o[1]) * nrm[1] + (pos[j + 2] - o[2]) * nrm[2];
    minimo = Math.min(minimo, d[i]); massimo = Math.max(massimo, d[i]);
  }
  if (minimo > EPS || massimo < -EPS) return [];
  const punti = new Map(), X = [], adiacenti = [], segmenti = [], presenti = new Set(), coplanari = new Map(), faccePiane = new Set();
  const vertice = a => {
    const key = -a - 1; let i = punti.get(key);
    if (i === undefined) { i = X.length / 3; punti.set(key, i); X.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]); adiacenti.push([]); }
    return i;
  };
  const punto = (a, b) => {
    if (Math.abs(d[a]) <= EPS) return vertice(a);
    if (Math.abs(d[b]) <= EPS) return vertice(b);
    if (a > b) { const t = a; a = b; b = t; }
    const key = a * nv + b; let i = punti.get(key);
    if (i === undefined) {
      const t = d[a] / (d[a] - d[b]), ia = a * 3, ib = b * 3;
      i = X.length / 3; punti.set(key, i); adiacenti.push([]);
      X.push(pos[ia] + (pos[ib] - pos[ia]) * t, pos[ia + 1] + (pos[ib + 1] - pos[ia + 1]) * t, pos[ia + 2] + (pos[ib + 2] - pos[ia + 2]) * t);
    }
    return i;
  };
  const lega = (a, b) => {
    if (a === b) return; const key = a < b ? a + ',' + b : b + ',' + a;
    if (presenti.has(key)) return; presenti.add(key);
    const e = segmenti.length; segmenti.push([a, b]); adiacenti[a].push(e); adiacenti[b].push(e);
  };
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2], da = d[a], db = d[b], dc = d[c];
    if (Math.min(da, db, dc) > EPS || Math.max(da, db, dc) < -EPS) continue;
    if (Math.abs(da) <= EPS && Math.abs(db) <= EPS && Math.abs(dc) <= EPS) {
      const fk = [a, b, c].sort((x, y) => x - y).join(','); if (faccePiane.has(fk)) continue; faccePiane.add(fk);
      for (const [u, v] of [[a, b], [b, c], [c, a]]) { const key = u < v ? u + ',' + v : v + ',' + u, e = coplanari.get(key); if (e) e.quante++; else coplanari.set(key, { u, v, quante: 1 }); }
      continue;
    }
    const hits = [];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      if (Math.abs(d[u]) <= EPS) { const i = vertice(u); if (!hits.includes(i)) hits.push(i); }
      if (Math.abs(d[v]) <= EPS) { const i = vertice(v); if (!hits.includes(i)) hits.push(i); }
      if (d[u] > EPS && d[v] < -EPS || d[u] < -EPS && d[v] > EPS) { const i = punto(u, v); if (!hits.includes(i)) hits.push(i); }
    }
    if (hits.length === 2) {
      let [i,j]=hits;
      if(interfacce && i!==j){
        // Verso della faccia dell’atlante. Nelle coordinate (marker, profondità)
        // la normale uscente è a destra della tangente del segmento.
        const abx=pos[b*3]-pos[a*3],aby=pos[b*3+1]-pos[a*3+1],abz=pos[b*3+2]-pos[a*3+2];
        const acx=pos[c*3]-pos[a*3],acy=pos[c*3+1]-pos[a*3+1],acz=pos[c*3+2]-pos[a*3+2];
        const nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx;
        const dx=X[j*3]-X[i*3],dy=X[j*3+1]-X[i*3+1],dz=X[j*3+2]-X[i*3+2];
        const verso=dx*(ny*nrm[2]-nz*nrm[1])+dy*(nz*nrm[0]-nx*nrm[2])+dz*(nx*nrm[1]-ny*nrm[0]);
        if(verso){if(verso<0)[i,j]=[j,i];interfacce.push(X[i*3],X[i*3+1],X[i*3+2],X[j*3],X[j*3+1],X[j*3+2]);}
      }
      lega(hits[0],hits[1]);
    }
  }
  for (const e of coplanari.values()) if (e.quante === 1) lega(vertice(e.u), vertice(e.v));
  /* Si percorrono gli archi, non i soli vertici: un nodo con tre o più rami non deve
     perdere segmenti. Una catena è chiusa solo tornando al punto iniziale lungo un arco reale. */
  const usati = new Uint8Array(segmenti.length), catene = [];
  const cammina = (inizio, primo) => {
    const p = [X[inizio * 3], X[inizio * 3 + 1], X[inizio * 3 + 2]]; let i = inizio, e = primo, chiusa = false;
    while (e !== undefined && !usati[e]) {
      usati[e] = 1; const s = segmenti[e], j = s[0] === i ? s[1] : s[0];
      if (j === inizio) { chiusa = true; break; }
      p.push(X[j * 3], X[j * 3 + 1], X[j * 3 + 2]); i = j;
      if (adiacenti[i].length !== 2) break;
      e = adiacenti[i].find(k => !usati[k]);
    }
    if (p.length >= 6) catene.push({ p: new Float32Array(p), chiusa });
  };
  for (let i = 0; i < adiacenti.length; i++) if (adiacenti[i].length !== 2) for (const e of adiacenti[i]) if (!usati[e]) cammina(i, e);
  for (let e = 0; e < segmenti.length; e++) if (!usati[e]) cammina(segmenti[e][0], e);
  return grezzo ? catene : unisci(catene);
}
/* Le superfici anatomiche possono essere aperte agli orifizi. Non si devono chiudere per
   vicinanza generica: il raccordo introdurrebbe una parete attraverso la cavità (anche di 10 cm).
   Si saldano soltanto estremi coincidenti entro la tolleranza numerica, in unità del modello. */
function unisci(catene, tolleranza = 1e-4) {
  const out=catene.filter(c=>c.chiusa), open=catene.filter(c=>!c.chiusa && c.p.length>=6);
  const end=(idx,side)=>{const p=open[idx].p;return side?p.subarray(p.length-3):p.subarray(0,3);};
  const neighbours=Array.from({length:2*open.length},()=>[]);
  for(let a=0;a<neighbours.length;a++)for(let b=a+1;b<neighbours.length;b++){
    if(len(sub(end(a>>1,a%2),end(b>>1,b%2)))<=tolleranza){neighbours[a].push(b);neighbours[b].push(a);}
  }
  // Una biforcazione non definisce una continuità univoca. Mantieni separati i suoi rami.
  const mate=neighbours.map(n=>n.length===1 && neighbours[n[0]].length===1?n[0]:-1);
  const used=new Set();
  function walk(start){
    if(used.has(start>>1))return;
    let at=start,closed=false;const parts=[];
    while(at>=0 && !used.has(at>>1)){
      const id=at>>1, p=open[id].p;used.add(id);
      if(at%2)for(let i=p.length-3;i>=0;i-=3)parts.push(p[i],p[i+1],p[i+2]);
      else for(let i=0;i<p.length;i+=3)parts.push(p[i],p[i+1],p[i+2]);
      at=mate[at^1];closed=at===start;
    }
    out.push({p:new Float32Array(parts),chiusa:closed && parts.length>=9});
  }
  mate.forEach((v,i)=>{if(v<0)walk(i);});mate.forEach((_,i)=>walk(i));
  return out;
}
function tipoDi(nome) {
  const s = nome.toLowerCase();
  if (/papillary/.test(s)) return 'pap';
  if (/leaflet|valve/.test(s)) return 'valv';
  if (/ventricle/.test(s) && !/vein|artery|branch/.test(s)) return 'mio';
  if (/atrium|auricle/.test(s) && !/vein|artery|branch/.test(s)) return 'atrio';
  if (/aort|pulmonary|vena cava|trunk|truncus|arteria (carotis|subclavia)/.test(s)) return 'vaso';
  return 'cor';
}
const centro = m => { let x = 0, y = 0, z = 0; for (let i = 0; i < m.pos.length; i += 3) { x += m.pos[i]; y += m.pos[i + 1]; z += m.pos[i + 2]; } const n = m.nv; return [x / n, y / n, z / n]; };
const trova = (M, re) => M.filter(m => re.test(m.nome));
const centroDi = (ms) => { if (!ms.length) return null; let s = [0, 0, 0], n = 0; for (const m of ms) { s = add(s, mul(centro(m), m.nv)); n += m.nv; } return mul(s, 1 / n); };

/* Punti di repere ricavati dalla geometria: asse lungo del ventricolo sinistro, apice, base, direzioni anatomiche. */
function reperi(M) {
  const LV = trova(M, /^Left ventricle/)[0], RV = trova(M, /^Right ventricle/)[0], LA = trova(M, /^Left atrium/)[0], RA = trova(M, /^Right atrium/)[0];
  if (!LV || !RV || !LA || !RA) return null;
  const cLV = centro(LV), cRV = centro(RV), cLA = centro(LA), cRA = centro(RA);
  let ax = norm(sub(cLV, cLA)), apice = cLV, base = cLA;
  for (let giro = 0; giro < 2; giro++) {
    let max = -1e9, min = 1e9; const q = [];
    for (let i = 0; i < LV.pos.length; i += 3) { const t = (LV.pos[i] - cLV[0]) * ax[0] + (LV.pos[i + 1] - cLV[1]) * ax[1] + (LV.pos[i + 2] - cLV[2]) * ax[2]; q.push(t); if (t > max) { max = t; apice = [LV.pos[i], LV.pos[i + 1], LV.pos[i + 2]]; } if (t < min) min = t; }
    const soglia = min + (max - min) * 0.1; let s = [0, 0, 0], n = 0;
    for (let i = 0; i < q.length; i++) if (q[i] < soglia) { s = add(s, [LV.pos[i * 3], LV.pos[i * 3 + 1], LV.pos[i * 3 + 2]]); n++; }
    base = mul(s, 1 / n); ax = norm(sub(apice, base));
  }
  const axb = mul(ax, -1), L = dot(sub(base, apice), axb);           // axb: dall'apice verso la base
  /* linea mediana della cavità: centroidi del contorno endocardico (il più piccolo chiuso) a tre altezze */
  const endo = z => {
    const o = add(apice, mul(axb, z * L)), e1 = norm(orto(Math.abs(axb[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], axb)), e2 = cross(axb, e1); let best = null;
    for (const c of taglia(LV, o, axb)) {
      if (!c.chiusa) continue; const p = c.p, n = p.length / 3; let A = 0, cx = 0, cy = 0;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, w1 = [p[i * 3] - o[0], p[i * 3 + 1] - o[1], p[i * 3 + 2] - o[2]], w2 = [p[j * 3] - o[0], p[j * 3 + 1] - o[1], p[j * 3 + 2] - o[2]];
        const x1 = dot(w1, e1), y1 = dot(w1, e2), x2 = dot(w2, e1), y2 = dot(w2, e2), cr = x1 * y2 - x2 * y1; A += cr; cx += (x1 + x2) * cr; cy += (y1 + y2) * cr; }
      A /= 2; if (Math.abs(A) < 0.004 * L * L) continue; cx /= 6 * A; cy /= 6 * A;
      if (!best || Math.abs(A) < best.A) best = { A: Math.abs(A), c: add(o, add(mul(e1, cx), mul(e2, cy))) };
    }
    return best;
  };
  const s1 = endo(0.3), s2 = endo(0.5), s3 = endo(0.7);
  let RmEndo = 0, aC = axb, oC = apice;     // linea mediana della cavità: serve solo alla deformazione
  if (s1 && s3) { const nuovo = norm(sub(s3.c, s1.c)); if (dot(nuovo, axb) > 0.8) { aC = nuovo; oC = add(s1.c, mul(aC, -dot(sub(s1.c, apice), aC))); } }
  if (s2) RmEndo = Math.sqrt(s2.A / Math.PI);
  const versoVS = norm(orto(sub(cLV, cRV), axb)), n4 = cross(axb, versoVS), ant = norm(orto(sub(cRV, cLA), axb));
  const ao = centroDi(trova(M, /aortic valve/i)) || centroDi(trova(M, /^Ascending aorta/)) || add(base, mul(axb, 0.1 * L));
  /* raggio della cavità a metà ventricolo: 15° percentile della distanza dall'asse */
  const rho = [];
  for (let i = 0; i < LV.pos.length; i += 3) { const w = [LV.pos[i] - apice[0], LV.pos[i + 1] - apice[1], LV.pos[i + 2] - apice[2]], z = dot(w, axb); if (z > 0.45 * L && z < 0.7 * L) rho.push(len(sub(w, mul(axb, z)))); }
  rho.sort((a, b) => a - b); const Rm = RmEndo || (rho.length ? rho[Math.floor(rho.length * 0.15)] : 0.25 * L);
  const terrIVA = norm(orto(add(ant, mul(versoVS, -0.6)), axb));
  const medie = {cava:centroDi(trova(M,/^Inferior vena cava/)),arco:centroDi(trova(M,/^Aortic arch/)),asc:centroDi(trova(M,/^Ascending aorta/))};
  return { assePolmonare:M.find(m=>m.asseEtichetta)?.asseEtichetta || [], medie, apice, base, axb, L, versoVS, n4, ant, ao, cLV, cRV, cLA, cRA, Rm, terrIVA, oC, aC, destre: [RV, RA], q: {} };
}
/* Correzione dichiarata del modello: nella mesh BodyParts3D la superficie settale del ventricolo destro è irregolare
   e dista fino a 1 cm dall'epicardio settale del sinistro. Riempito come tessuto, il setto risulterebbe spesso quasi il
   doppio della parete posteriore (quadro da ipertrofia settale asimmetrica). Qui i soli vertici settali del VD vengono
   avvicinati all'epicardio del VS, riducendo lo spazio del 35%; la parete libera del VD resta com'è.
   Quota illustrativa ricalibrata sulle sole interfacce reali dopo la rimozione dei raccordi artificiali. */
function correggiSetto(M, G, quota) {
  const LV = M.find(m => /^Left ventricle/.test(m.nome)), RV = M.find(m => /^Right ventricle/.test(m.nome));
  if (!LV || !RV || RV._setto) return 0;
  const O = G.oC, a = G.aC, L = G.L, NZ = 24, NA = 36, epi = new Float32Array(NZ * NA), e1 = norm(orto(G.versoVS, a)), e2 = cross(a, e1);
  const coord = (P, i) => { const w = [P[i] - O[0], P[i + 1] - O[1], P[i + 2] - O[2]], z = dot(w, a), r = sub(w, mul(a, z)), rho = len(r);
    return { z, rho, r, iz: Math.floor((z / L + 0.1) / 1.4 * NZ), ia: Math.floor((Math.atan2(dot(r, e2), dot(r, e1)) + Math.PI) / (2 * Math.PI) * NA) % NA }; };
  for (let i = 0; i < LV.pos.length; i += 3) { const q = coord(LV.pos, i); if (q.iz >= 0 && q.iz < NZ) { const k = q.iz * NA + q.ia; if (q.rho > epi[k]) epi[k] = q.rho; } }
  const giunzioni=new Map(), chiave=(p,i)=>Math.round(p[i]*1e6)+','+Math.round(p[i+1]*1e6)+','+Math.round(p[i+2]*1e6);
  const gapMax = 0.24 * L, f = quota === undefined ? 0.35 : quota; let mossi = 0;
  for (let i = 0; i < RV.pos.length; i += 3) {
    const q = coord(RV.pos, i); if (q.iz < 0 || q.iz >= NZ) continue;
    const R = epi[q.iz * NA + q.ia]; if (!R || q.rho <= R || q.rho > R + gapMax) continue;
    const verso = -dot(q.r, e1) / q.rho; if (verso < 0.2) continue;                      // solo dalla parte del setto
    const w = Math.min(1, (verso - 0.2) / 0.3) * Math.min(1, (R + gapMax - q.rho) / (0.25 * gapMax));
    const nuovo = q.rho - (q.rho - R) * f * w, k = nuovo / q.rho;
    const origine=chiave(RV.pos,i);
    RV.pos[i] = O[0] + a[0] * q.z + q.r[0] * k; RV.pos[i + 1] = O[1] + a[1] * q.z + q.r[1] * k; RV.pos[i + 2] = O[2] + a[2] * q.z + q.r[2] * k; mossi++;
    giunzioni.set(origine,RV.pos.slice(i,i+3));
  }
  // Le superfici adiacenti condividono i bordi degli osti nell'atlante
  // registrato. Spostare soltanto il VD aprirebbe una fessura nel raccordo.
  for(const m of M) if(m!==RV) {
    for(let i=0;i<m.pos.length;i+=3) {
      const p=giunzioni.get(chiave(m.pos,i)); if(p)m.pos.set(p,i);
    }
  }
  RV._setto = mossi; RV._d = null; return mossi;
}

/* ---------- anelli valvolari ---------- */
function jacobi(A) {            // autovettori di una 3x3 simmetrica
  const a = A.map(r => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 30; it++) {
    let p = 0, q = 1; if (Math.abs(a[0][2]) > Math.abs(a[p][q])) { p = 0; q = 2; } if (Math.abs(a[1][2]) > Math.abs(a[p][q])) { p = 1; q = 2; }
    if (Math.abs(a[p][q]) < 1e-12) break;
    const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]), c = Math.cos(th), s = Math.sin(th);
    for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; }
  }
  return [0, 1, 2].map(i => ({ l: a[i][i], v: [V[0][i], V[1][i], V[2][i]] })).sort((x, y) => x.l - y.l);
}
function punti(ms) { const P = []; for (const m of ms) for (let i = 0; i < m.pos.length; i += 3) P.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]); return P; }
/* cerchio che meglio approssima i punti nel piano di normale n (metodo di Kåsa) */
function cerchio(P, n, rmin, rmax) {
  let c = [0, 0, 0]; P.forEach(p => c = add(c, p)); c = mul(c, 1 / P.length);
  const e1 = norm(orto(Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], n)), e2 = cross(n, e1);
  let Sxx = 0, Sxy = 0, Syy = 0, Sx = 0, Sy = 0, Sxz = 0, Syz = 0, Sz = 0; const N = P.length;
  for (const p of P) { const w = sub(p, c), x = dot(w, e1), y = dot(w, e2), z = x * x + y * y; Sxx += x * x; Sxy += x * y; Syy += y * y; Sx += x; Sy += y; Sxz += x * z; Syz += y * z; Sz += z; }
  const M3 = [[Sxx, Sxy, Sx], [Sxy, Syy, Sy], [Sx, Sy, N]], b = [Sxz, Syz, Sz];
  const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M3); let cx = 0, cy = 0, r = (rmin + rmax) / 2;
  if (Math.abs(D) > 1e-12) {
    const col = k => M3.map((row, i) => row.map((v, j) => j === k ? b[i] : v)), A = det(col(0)) / D, B = det(col(1)) / D, C = det(col(2)) / D;
    cx = A / 2; cy = B / 2; const r2 = C + cx * cx + cy * cy; if (r2 > 0) r = Math.sqrt(r2);
  }
  if (!(r >= rmin && r <= rmax)) { cx = cy = 0; let s = 0; P.forEach(p => { const w = sub(p, c); s += Math.hypot(dot(w, e1), dot(w, e2)); }); r = Math.max(rmin, Math.min(rmax, s / N)); }
  return { c: add(c, add(mul(e1, cx), mul(e2, cy))), r };
}
function valvole(M, G) {
  const out = [], L = G.L;
  const cuspidi = (re, verso, nome, rmin, rmax) => {
    const ms = trova(M, re); if (!ms.length) return;
    const P = punti(ms); let c = [0, 0, 0]; P.forEach(p => c = add(c, p)); c = mul(c, 1 / P.length);
    let n = jacobi((() => { const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; P.forEach(p => { const w = sub(p, c); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i][j] += w[i] * w[j]; }); return A; })())[0].v;
    if (dot(n, sub(verso, c)) < 0) n = mul(n, -1);
    const f = cerchio(P, n, rmin * L, rmax * L);
    out.push({ nome, tipo: 'sl', c: f.c, r: f.r, n, cus: ms.map(m => centro(m)) });
  };
  const atrioventricolare = (re, atrio, nome, rmin, rmax, avanti, frazione) => {
    const ms = trova(M, re); if (!ms.length) return;
    const P = punti(ms); let c = [0, 0, 0]; P.forEach(p => c = add(c, p)); c = mul(c, 1 / P.length);
    const na = norm(sub(atrio, c)), q = P.map(p => dot(sub(p, c), na)).sort((a, b) => a - b), soglia = q[Math.floor(q.length * 0.72)];
    /* Il modello d'origine non ha il lembo anteriore: il cerchio stimato dai soli lembi presenti è spostato
       all'indietro. Si parte dal centroide della cerniera (su un arco di circa metà circonferenza dista 2r/π dal centro)
       e ci si sposta verso il lato mancante, cioè verso l'anello aortico o la parete anteriore. */
    const H = P.filter(p => dot(sub(p, c), na) >= soglia); let h = [0, 0, 0]; H.forEach(p => h = add(h, p)); h = mul(h, 1 / H.length);
    const f = cerchio(H, na, rmin * L, rmax * L), r = Math.max(rmin * L, Math.min(rmax * L, f.r));
    const dir = norm(orto(sub(avanti, h), na)), cc = add(h, mul(dir, frazione * r));
    out.push({ nome, tipo: 'av', c: cc, r, n: mul(na, -1), avanti });
  };
  const ascendente = centroDi(trova(M, /^Ascending aorta/)) || add(G.base, mul(G.axb, 0.6 * L));
  const tronco = centroDi(trova(M, /^Pulmonary trunk/)) || add(G.cRV, mul(G.axb, 0.8 * L));
  cuspidi(/coronary leaflet/i, ascendente, 'aortica', 0.08, 0.2);
  cuspidi(/semilunar leaflet of pulmonary/i, tronco, 'polmonare', 0.08, 0.2);
  const ao = out.find(v => v.nome === 'aortica');
  atrioventricolare(/left atrioventricular/i, G.cLA, 'mitrale', 0.16, 0.22, ao ? ao.c : G.ao, 0.64);
  atrioventricolare(/right atrioventricular/i, G.cRA, 'tricuspide', 0.18, 0.25, add(G.cRV, mul(G.ant, L)), 0.45);
  return out;
}
/* Apertura delle valvole nel ciclo (fase 0 = onda R). Atrioventricolari: onda E, diastasi, onda A. */
function apertura(tipo, f) {
  const liscio = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  if (tipo === 'sl') return liscio(0.06, 0.10, f) * (1 - liscio(0.31, 0.36, f));
  const E = liscio(0.44, 0.50, f) * (1 - 0.55 * liscio(0.52, 0.70, f)), A = 0.45 * liscio(0.84, 0.90, f);
  return Math.min(1, E + A) * (1 - liscio(0.955, 0.995, f)) * (f > 0.4 ? 1 : 0);
}

/* Campo di spostamento in sistole (c fra 0 e 1). Accorciamento radiale con ispessimento di parete
   (area conservata fuori dalla cavità) e discesa della base verso l'apice; gli atri si allungano. */
function deforma(G, p, c, out) {
  const O = G.oC || G.apice, a = G.aC || G.axb, L = G.L, wx = p[0] - O[0], wy = p[1] - O[1], wz = p[2] - O[2];
  const z = wx * a[0] + wy * a[1] + wz * a[2];
  let rx = wx - z * a[0], ry = wy - z * a[1], rz = wz - z * a[2];
  const rho = Math.hypot(rx, ry, rz), z0 = 0.06 * L;
  let R0 = 0;
  if (z > z0 && z <= L) { const t = (L - z) / (L - z0); R0 = G.Rm * Math.sqrt(Math.max(0, 1 - 0.9 * t * t)); }
  else if (z > L) R0 = G.Rm * Math.max(0, 1 - (z - L) / (0.22 * L));
  const Q = G.q || {}; let reg = 1;
  if (Q.acin && rho > 1e-6) {
    /* territorio dell'interventricolare anteriore: parete anteriore, setto anteriore, apice */
    const t = G.terrIVA, cosv = (rx * t[0] + ry * t[1] + rz * t[2]) / rho, w = Math.max(z < 0.32 * L ? 1 : 0, Math.min(1, Math.max(0, (cosv - 0.15) / 0.3)));
    reg = 1 - Q.acin * w * 1.12;            // poco oltre l'acinesia: lieve discinesia
  }
  const k = 0.52 * c * reg; let f = 1;
  if (rho > 1e-6 && R0 > 0) f = rho < R0 ? Math.sqrt(Math.max(0.05, 1 - k)) : Math.sqrt(Math.max(rho * rho - k * R0 * R0, 0)) / rho;
  if (Q.dil && R0 > 0 && z > 0 && z < 1.08 * L) {
    /* ventricolo sinistro dilatato: la cavità si allarga e si allunga, la parete si assottiglia */
    const w = rho < 1.2 * R0 ? 1 : Math.max(0, 1 - (rho - 1.2 * R0) / (0.5 * R0)); f *= 1 + Q.dil * w;
  }
  const m = 0.13 * c, z2 = z <= L ? z * (1 - m * Math.max(0, z) / L) : z - m * L * Math.max(0, 1 - (z - L) / (0.9 * L));
  const zz = Q.dil ? z2 - 0.18 * Q.dil * L * Math.max(0, 1 - z / L) : z2;   // la dilatazione allunga verso l'apice
  out[0] = O[0] + zz * a[0] + rx * f; out[1] = O[1] + zz * a[1] + ry * f; out[2] = O[2] + zz * a[2] + rz * f;
  return out;
}
/* Frazione d'eiezione del modello: area di cavità × lunghezza (ellissoide). Acinesia: circa un terzo dei segmenti fermi. */
function frazione(contr, acin) { const a = 1 - (acin || 0) * 0.38; return 1 - (1 - 0.52 * contr * a) * (1 - 0.13 * contr); }
/* ASE/EACVI 2015 (uomo): normale 52–72%, lievemente ridotta 41–51, moderatamente 30–40, gravemente < 30 */
function classeFE(fe) { const p = fe * 100; return p > 72 ? 'oltre il normale' : p >= 52 ? 'normale' : p >= 41 ? 'lievemente ridotta' : p >= 30 ? 'moderatamente ridotta' : 'gravemente ridotta'; }
const QUADRI = [
  { id: 'normale', nome: 'Normale', p: { contr: 1, dil: 0, ipert: 0, vers: 0, acin: 0, fc: 70 },
    testo: 'Cuore normale. Pareti di 0,6–1,0 cm che si ispessiscono in sistole, valvole sottili, nessuno spazio fra il cuore e il pericardio.', caso: null },
  { id: 'versamento', nome: 'Versamento pericardico', p: { contr: 1.05, dil: 0, ipert: 0, vers: 16, acin: 0, fc: 108 },
    testo: 'Spazio nero fra epicardio e pericardio, attorno a tutto il cuore. Si misura in telediastole nel punto più ampio: lieve sotto 10 mm, moderato 10–20 mm, grande oltre 20 mm. Qui: 16 mm, moderato. La quantità non dice da sola se c’è tamponamento: conta la velocità con cui si è formato.', caso: 'tamponamento', fonte: 'esc-peri-2015' },
  { id: 'ipertrofia', nome: 'Ipertrofia ventricolare sinistra', p: { contr: 1, dil: 0, ipert: 0.7, vers: 0, acin: 0, fc: 66 },
    testo: 'Pareti spesse, cavità normale o piccola. Lo spessore di setto e parete posteriore è normale fra 0,6 e 1,0 cm nell’uomo (0,6–0,9 nella donna); qui supera 1,5 cm. All’ECG corrisponde ai criteri di voltaggio con alterazioni della ripolarizzazione «da sovraccarico».', caso: null, fonte: 'ase-2015' },
  { id: 'dilatata', nome: 'Cardiomiopatia dilatata', p: { contr: 0.34, dil: 0.32, ipert: 0, vers: 0, acin: 0, fc: 92 },
    testo: 'Ventricolo sinistro grande e sferico, pareti sottili che si muovono poco in tutti i segmenti. La frazione d’eiezione è gravemente ridotta. All’ECG: spesso blocco di branca sinistra, tachicardia, extrasistoli.', caso: null, fonte: 'ase-2015' },
  { id: 'acinesia', nome: 'Infarto anteriore (acinesia IVA)', p: { contr: 1, dil: 0, ipert: 0, vers: 0, acin: 1, fc: 96 },
    testo: 'Setto anteriore, parete anteriore e apice non si ispessiscono e non si muovono verso il centro; le altre pareti sì. È il territorio della discendente anteriore: guardalo in quattro camere, due camere e nell’asse corto ai muscoli papillari. All’ECG corrisponde al sopraslivellamento in V1–V4.', caso: 'stemi-anteriore', fonte: 'ase-2015' }
];

/* Contrazione nel ciclo: fase 0 = onda R. */
function contrazione(f) {
  if (f < 0.04) return 0;
  if (f < 0.34) { const t = (f - 0.04) / 0.30; return 0.5 - 0.5 * Math.cos(Math.PI * t); }
  if (f < 0.52) { const t = (f - 0.34) / 0.18; return 0.5 + 0.5 * Math.cos(Math.PI * t); }
  if (f > 0.86) { const t = (f - 0.86) / 0.14; return -0.06 * Math.sin(Math.PI * t); }   // contributo atriale
  return 0;
}

/* ---------- torace ----------
   Il modello è in coordinate anatomiche: +x verso la sinistra del paziente, +y craniale, +z anteriore.
   Scala: la distanza fra apice endocardico e centro della mitrale vale 8 cm, la lunghezza di un ventricolo sinistro
   adulto normale in telediastole. Con questa scala il modello dà anello aortico 2,3 cm, anello mitralico 3,4 cm,
   diametro telediastolico del ventricolo sinistro 4,7 cm, cuore largo 13 cm e torace osseo di 31 cm: misure normali,
   ricavate in modo indipendente l'una dall'altra (tests/eco.test.cjs). */
const LUNGHEZZA_VS_CM = 8;
/* finestra parasternale: cm a sinistra della linea mediana, cm sopra il centro del cuore */
const FINESTRA = { plax: [3, -.5], 'psax-ao': [3, -2], 'psax-mv': [2, -0.5], 'psax-pm': [1.5, 2], 'psax-ap': [5, -3.5] };   // scelte minimizzando i raggi bloccati dalle coste (tests/eco.test.cjs)
function torace(G) {
  const u = G.L / 8.5, cm = assi(G).Lc / LUNGHEZZA_VS_CM, hc = mul(add(add(G.cLV, G.cRV), add(G.cLA, G.cRA)), 0.25);
  /* misure prese dallo scheletro e dalla cute di Z-Anatomy, nella stessa scena del cuore
     (prototipo-cuore/torace-eco.glb): linea mediana dello sterno 1,65 cm a destra del centro del cuore,
     giugulo 9,9 cm sopra e xifoide 6,1 cm sotto; all'altezza del cuore la cute anteriore è 8,6 cm davanti,
     il torace è largo circa 28 cm (sesta costa 24,5 cm più la parete) e profondo 22,8 cm */
  /* (misure in unità del modello: u = lunghezza esterna del VS / 8,5, come al momento della misura sull'atlante) */
  const a = 14 * u, b = 11.4 * u, x0 = hc[0] - 1.65 * u, fronte = hc[2] + 8.6 * u;
  return { cm, hc, a, b, x0, zc: fronte - b, fronte, giugulo: hc[1] + 9.9 * u, xifoide: hc[1] - 6.1 * u, basso: hc[1] - 21 * u };
}
/* dove la retta o + t·d entra nel torace (cilindro ellittico): t del punto di ingresso, oppure null */
function ingresso(Tr, o, d) {
  const px = (o[0] - Tr.x0) / Tr.a, pz = (o[2] - Tr.zc) / Tr.b, dx = d[0] / Tr.a, dz = d[2] / Tr.b;
  const A = dx * dx + dz * dz, B = 2 * (px * dx + pz * dz), C = px * px + pz * pz - 1, D = B * B - 4 * A * C;
  if (A < 1e-9 || D < 0) return null;
  return (-B - Math.sqrt(D)) / (2 * A);
}
/* porta l'origine del fascio sulla cute, lungo il fascio stesso: il piano non cambia, cambia la profondità */
function sullaPelle(Tr, P, minProf) {
  const t = ingresso(Tr, P.o, P.d); if (t === null) return P;
  return Object.assign({}, P, { o: add(P.o, mul(P.d, t)), prof: Math.max(minProf, P.prof - t) });
}

/* ---------- proiezioni standard ---------- */
/* Esami reali di riferimento (casi normali con strutture etichettate, Radiopaedia, autore D. Carroll):
   solo collegamenti, nessuna immagine viene copiata nell'app. */
const REALE = {
  plax: 'https://radiopaedia.org/cases/62652', 'psax-ao': 'https://radiopaedia.org/cases/62654', 'psax-mv': 'https://radiopaedia.org/cases/62654',
  'psax-pm': 'https://radiopaedia.org/cases/62654', 'psax-ap': 'https://radiopaedia.org/cases/62654', a4c: 'https://radiopaedia.org/cases/62756',
  a5c: 'https://radiopaedia.org/articles/transthoracic-echocardiography', a2c: 'https://radiopaedia.org/articles/transthoracic-echocardiography', a3c: 'https://radiopaedia.org/articles/transthoracic-echocardiography',
  sub: 'https://radiopaedia.org/cases/154437'
};
const VISTA_TORONTO = {
  plax: 'Parasternal Long Axis', 'psax-ao': 'Parasternal Short Axis Aortic Valve and Right Ventricular Outflow Tract Level',
  'psax-mv': 'Parasternal Short Axis Left Ventricle at Mitral Valve Level', 'psax-pm': 'Parasternal Short Axis Left Ventricle at Mid Level',
  'psax-ap': 'Parasternal Short Axis Left Ventricle at Apex Level', a4c: 'Apical Four Chamber', a5c: 'Apical Five Chamber (Elevated Four Chamber view)',
  a2c: 'Apical Two Chamber (Vertical Long Axis view)', a3c: 'Apical Long Axis (Three Chamber view)', sub: 'Subcostal Four Chamber'
};
const VISTE = [
  { id: 'plax', nome: 'Parasternale asse lungo', breve: 'PLAX',
    sonda: 'Margine sinistro dello sterno, 3°–4° spazio intercostale. Repere della sonda verso la spalla destra. Paziente sul fianco sinistro.',
    vedi: 'In alto, vicino alla sonda, il ventricolo destro. Sotto, il setto interventricolare, la cavità del ventricolo sinistro e la parete posteriore. A destra dello schermo la radice aortica e, dietro, l’atrio sinistro. L’apice resta fuori dall’immagine, a sinistra.',
    valuta: ['Dimensioni e spessori del ventricolo sinistro (setto, cavità, parete posteriore).', 'Radice aortica e atrio sinistro.', 'Valvola mitrale e valvola aortica.', 'Versamento pericardico dietro la parete posteriore.'] },
  { id: 'psax-ao', nome: 'Parasternale asse corto · base', breve: 'PSAX base',
    sonda: 'Dalla parasternale asse lungo, ruota la sonda di 90° in senso orario (repere verso la spalla sinistra) e inclinala verso la base.',
    vedi: 'Al centro la valvola aortica in sezione trasversale. Attorno, in senso orario: tratto di efflusso del ventricolo destro, valvola polmonare, atrio sinistro, setto interatriale, atrio destro, valvola tricuspide.',
    valuta: ['Morfologia della valvola aortica (tre cuspidi).', 'Efflusso destro e valvola polmonare.', 'Setto interatriale.'] },
  { id: 'psax-mv', nome: 'Parasternale asse corto · mitrale', breve: 'PSAX mitrale',
    sonda: 'Dalla proiezione della base, inclina il fascio leggermente verso l’apice.',
    vedi: 'Il ventricolo sinistro circolare con la valvola mitrale in sezione («a bocca di pesce» in diastole). Il ventricolo destro è una mezzaluna in alto a sinistra.',
    valuta: ['Apertura della mitrale.', 'Cinetica dei segmenti basali.', 'Forma del setto: rotondo verso destra è normale; appiattito indica sovraccarico destro.'] },
  { id: 'psax-pm', nome: 'Parasternale asse corto · papillari', breve: 'PSAX papillari',
    sonda: 'Inclina ancora verso l’apice fino a vedere i due muscoli papillari.',
    vedi: 'Il ventricolo sinistro come un anello, con i due muscoli papillari che sporgono nella cavità. È la sezione in cui si vedono insieme i territori delle tre coronarie.',
    valuta: ['Cinetica segmentaria: ogni spicchio deve ispessirsi e muoversi verso il centro.', 'Funzione globale «a colpo d’occhio».', 'Rapporto fra ventricolo destro e sinistro.'] },
  { id: 'psax-ap', nome: 'Parasternale asse corto · apice', breve: 'PSAX apice',
    sonda: 'Sposta la sonda di uno spazio verso il basso o inclina ancora verso l’apice.',
    vedi: 'La parte apicale del ventricolo sinistro: un anello piccolo, senza papillari.',
    valuta: ['Cinetica dei segmenti apicali.', 'Trombi apicali dopo un infarto anteriore.'] },
  { id: 'a4c', nome: 'Apicale quattro camere', breve: 'A4C',
    sonda: 'Sull’itto della punta, repere verso sinistra (circa ore 3), fascio diretto verso la spalla destra.',
    vedi: 'L’apice in alto, vicino alla sonda. Ventricoli in alto e atri in basso; le camere sinistre a destra dello schermo. Il setto è verticale al centro; le due valvole atrio-ventricolari sono affiancate, con la tricuspide leggermente più vicina all’apice.',
    valuta: ['Dimensioni relative delle quattro camere: il ventricolo destro è normalmente più piccolo del sinistro.', 'Funzione sistolica dei due ventricoli e frazione di eiezione.', 'Parete anterolaterale e setto inferosettale del ventricolo sinistro.', 'Valvole mitrale e tricuspide.'] },
  { id: 'a5c', nome: 'Apicale cinque camere', breve: 'A5C',
    sonda: 'Parti dalla quattro camere. Mantieni il contatto sull’itto e inclina il fascio anteriormente fino a intercettare l’efflusso sinistro.',
    vedi: 'Il tratto di efflusso del ventricolo sinistro si continua con la valvola aortica e l’aorta ascendente prossimale. È questo tratto a dare il nome alla «quinta camera».',
    valuta: ['Continuità tra ventricolo sinistro, efflusso e radice aortica.', 'Allineamento del fascio Doppler con il flusso aortico.'] },
  { id: 'a2c', nome: 'Apicale due camere', breve: 'A2C',
    sonda: 'Dalla quattro camere, ruota la sonda di circa 60° in senso antiorario finché il ventricolo destro scompare.',
    vedi: 'Solo ventricolo sinistro e atrio sinistro. Le due pareti visibili sono l’anteriore e l’inferiore.',
    valuta: ['Cinetica di parete anteriore e inferiore.', 'Seconda misura per la frazione di eiezione biplana.'] },
  { id: 'a3c', nome: 'Apicale tre camere', breve: 'A3C',
    sonda: 'Ruota ancora di circa 60° in senso antiorario finché compare l’efflusso verso l’aorta.',
    vedi: 'Lo stesso piano della parasternale asse lungo, ma visto dall’apice: ventricolo sinistro, atrio sinistro e radice aortica.',
    valuta: ['Setto anteriore e parete infero-laterale.', 'Tratto di efflusso sinistro e valvola aortica.'] },
  { id: 'sub', nome: 'Sottocostale quattro camere', breve: 'Sottocostale',
    sonda: 'Sotto il processo xifoideo, sonda quasi piatta sull’addome, fascio verso la spalla sinistra, repere verso la sinistra del paziente. Paziente supino con le ginocchia flesse.',
    vedi: 'Le quattro camere viste da sotto, attraverso il fegato: le camere destre in alto, vicino alla sonda; l’apice a destra dello schermo.',
    valuta: ['Versamento pericardico: è la proiezione più usata in emergenza.', 'Setto interatriale, qui perpendicolare al fascio.', 'Alternativa quando le finestre toraciche sono scadenti.'] }
];
VISTE.push(...[
  {
    "id": "rv-in",
    "nome": "Parasternale · afflusso destro",
    "breve": "Afflusso VD",
    "sonda": "Dalla parasternale lunga, inclina verso l’anca destra del paziente fino a esporre la tricuspide.",
    "vedi": "Atrio destro, tricuspide e tratto di afflusso ventricolare destro.",
    "valuta": [
      "Segui l’inserzione e l’escursione dei lembi.",
      "Confronta l’orientamento con la quattro camere."
    ],
    "bersaglio": "Right atrium"
  },
  {
    "id": "rv-out",
    "nome": "Parasternale · efflusso destro",
    "breve": "Efflusso VD",
    "sonda": "Dal piano basale, orienta il fascio verso la spalla sinistra e segui il tronco polmonare.",
    "vedi": "Infundibolo destro, valvola polmonare e tronco polmonare prossimale.",
    "valuta": [
      "Segui l’apertura delle cuspidi in eiezione.",
      "Insegui il tronco verso la sua biforcazione."
    ],
    "bersaglio": "Pulmonary trunk"
  },
  {
    "id": "rv-focus",
    "nome": "Apicale focalizzata sul ventricolo destro",
    "breve": "VD focalizzato",
    "sonda": "Parti dall’apicale quattro camere e sposta lateralmente il punto di appoggio per centrare il ventricolo destro.",
    "vedi": "Il settore comprende il ventricolo destro, la tricuspide e l’atrio destro.",
    "valuta": [
      "Confronta la parete libera del VD e il setto.",
      "Segui il movimento longitudinale dell’anello tricuspidale."
    ],
    "bersaglio": "Right ventricle"
  },
  {
    "id": "sub-vci",
    "nome": "Sottocostale · vena cava inferiore",
    "breve": "Cava inferiore",
    "sonda": "Dalla sottocostale ruota verso l’asse lungo della cava inferiore e seguila fino all’atrio destro.",
    "vedi": "Giunzione cavo-atriale e tratto toracico della cava inferiore attraverso la finestra epatica.",
    "valuta": [
      "Identifica lo sbocco nell’atrio destro.",
      "L’estensione della cava è limitata al tratto presente nell’atlante."
    ],
    "bersaglio": "Inferior vena cava"
  },
  {
    "id": "supra",
    "nome": "Soprasternale · arco aortico",
    "breve": "Arco aortico",
    "sonda": "Appoggia la sonda all’incisura giugulare e orienta il fascio inferiormente lungo l’arco.",
    "vedi": "Arco aortico e continuità con il tratto ascendente nel piano.",
    "valuta": [
      "Segui la curvatura dell’arco.",
      "Esplora con il ventaglio le origini dei vasi sovra-aortici."
    ],
    "bersaglio": "Aortic arch"
  }
]);
/* Inclinazione del fascio nel proprio piano (gradi) per le viste apicali: la sonda scivola nello spazio
   intercostale libero più vicino all'apice e si inclina verso di esso, come fa l'ecografista.
   Valori scelti minimizzando i raggi bloccati dalle coste (tests/eco.test.cjs controlla che la sonda non sia su un osso). */
const INCLINAZIONE = { a4c: 18, a2c: 8, a3c: -8 };
function inclinaNelPiano(P, centro, g) {
  if (!g) return P; const t = g * Math.PI / 180, d = norm(ruota(P.d, P.u, t)), u = norm(ruota(P.u, mul(P.d, -1), t));
  const dist = len(sub(centro, P.o)); return Object.assign({}, P, { o: sub(centro, mul(d, dist)), d, u });
}
function pianoMirato(G,id) {
  const tr=G.Tr, cm=tr.cm, v=nome=>G.V.find(x=>x.nome===nome);
  const mi=v('mitrale'), tv=v('tricuspide'), pv=v('polmonare');
  const base=piano(G,id==='rv-focus'?'a4c':id==='sub-vci'?'sub':id==='rv-out'?'psax-ao':'plax');
  let origine=base.o, centro, repere;
  switch(id) {
    case 'rv-in': centro=tv.c; repere=sub(G.cRA,G.cRV);break;
    case 'rv-out': {
      // Inquadra insieme anello e tronco nel torace registrato.
      origine=add(origine,[2*cm,-1.5*cm,0]); centro=pv.c;
      const asse=G.assePolmonare;
      repere=asse?.length ? sub(asse[asse.length-1],centro) : pv.n;
      break;
    }
    case 'rv-focus': origine=add(origine,[.5*cm,0,0]);centro=mul(add(G.cRV,tv.c),.5);repere=sub(mi.c,tv.c);break;
    case 'sub-vci': centro=G.medie.cava;repere=sub(centro,G.cRA);break;
    // Nel torace registrato il bordo superiore mediano del manubrio è a circa 8 cm dal piano anteriore.
    case 'supra': origine=[tr.x0,tr.giugulo+.5*cm,tr.fronte-9*cm];centro=G.medie.arco;repere=sub(centro,G.medie.asc);break;
  }
  if(!centro)return base;
  if(id!=='supra')origine=[origine[0],origine[1],tr.zc+tr.b*Math.sqrt(Math.max(0,1-((origine[0]-tr.x0)/tr.a)**2))];
  const d=norm(sub(centro,origine)), u=norm(orto(repere,d));
  const baseMirata={o:origine,d,u,prof:18*cm};
  return id==='sub-vci' || id==='supra' ? orienta(baseMirata,-3*Math.PI/180,0) : baseMirata;
}
function piano(G, id) {
  if (VISTE.find(v=>v.id===id)?.bersaglio && G.Tr) return pianoMirato(G,id);
  if (id === 'a5c') {
    const p = piano(G, 'a4c'), n = cross(p.d, p.u), versoAnello = sub(assi(G).ao, p.o);
    // Ventaglio attorno al repere a contatto fermo, fino al centro dell'anello.
    return orienta3(p, 0, Math.atan2(dot(versoAnello, n), dot(versoAnello, p.d)), 0);
  }
  let P = pianoCuore(G, id); const Tr = G.Tr;
  if (id in INCLINAZIONE) { const g = (G.inclinazione || INCLINAZIONE)[id]; if (g) P = inclinaNelPiano(P, assi(G).apE, g); }
  if (!Tr) return P;
  if (id==='sub') {
    const skin=sullaPelle(Tr,P,P.prof),o=add(skin.o,[0,Tr.cm,0]);
    const d=norm(sub(Tr.hc,o)),u=norm(orto(skin.u,d));
    return {o,d,u,prof:skin.prof};
  }
  const skin=sullaPelle(Tr, P, (id[0] === 'a' ? 16 : 15) * Tr.cm);
  if(id==='a4c'){
    const A=assi(G),middle=sub(mul(add(A.mi,A.tr),.5),skin.o);
    const steer=.55*Math.atan2(dot(middle,skin.u),dot(middle,skin.d));
    return orienta3(skin,0,0,steer);
  }
  return skin;
}
/* Punti di repere dell'ecografista: apice endocardico, centro della mitrale, della tricuspide e dell'aorta.
   L'asse lungo del ventricolo sinistro è la linea apice–mitrale. */
function assi(G) {
  if (G._assi) return G._assi;
  const vv = n => (G.V || []).find(v => v.nome === n), mi = vv('mitrale'), tr = vv('tricuspide'), ao = vv('aortica');
  const O = G.oC || G.apice, a = G.aC || G.axb, zA = dot(sub(G.apice, O), a) + 0.07 * G.L;      // apice endocardico: ~0,6 cm dentro l'epicardio
  const apE = add(O, mul(a, zA)), M0 = mi ? mi.c : G.base, asse = norm(sub(M0, apE));
  return (G._assi = { apE, mi: M0, tr: tr ? tr.c : G.cRA, ao: ao ? ao.c : G.ao, asse, Lc: len(sub(M0, apE)) });
}
/* In tre camere la radice aortica si osserva lungo il suo asse. Il piano ruota
   attorno ad apice e centro aortico. Nel modello circolare della mitrale si
   conserva almeno il 95% del diametro visibile (tolleranza grafica). */
function pianoTreCamere(A, aortica, mitrale, cm) {
  const perno = norm(sub(A.ao, A.apE));
  const nBase = norm(cross(A.asse, perno));
  let n = nBase;
  if (aortica && mitrale) {
    let nEfflusso = cross(perno, aortica.n);
    if (len(nEfflusso) > 1e-6) {
      nEfflusso = norm(nEfflusso);
      if (dot(nBase, nEfflusso) < 0) nEfflusso = mul(nEfflusso, -1);
      const versoMitrale = sub(mitrale.c, A.apE);
      const scartoMax = mitrale.r * Math.sqrt(1 - 0.95 ** 2);
      let minimo = 0, massimo = 1;
      for (let i = 0; i < 12; i++) {
        const t = i === 0 ? 1 : (minimo + massimo) / 2;
        const candidato = norm(add(mul(nBase, 1 - t), mul(nEfflusso, t)));
        if (Math.abs(dot(versoMitrale, candidato)) <= scartoMax * len(cross(candidato, mitrale.n))) {
          minimo = t; n = candidato;
          if (t === 1) break;
        } else massimo = t;
      }
    }
  }
  const d = norm(orto(A.asse, n)); let u = norm(cross(n, d));
  if (dot(perno, u) < 0) u = mul(u, -1);
  return { o: sub(A.apE, mul(d, 1.5 * cm)), d, u, prof: 17 * cm };
}
function pianoCuore(G, id) {
  const { apice, axb, L, versoVS, n4, ant, ao } = G, pt = z => add(apice, mul(axb, z)), vv = n => (G.V || []).find(v => v.nome === n);
  const CM = G.Tr ? G.Tr.cm : L / 8.5, A = assi(G), lungo = z => add(A.apE, mul(A.asse, z * A.Lc));   // z = 0 apice, 1 mitrale
  if (id === 'a4c') {
    /* quattro camere: piano per apice, mitrale e tricuspide; camere sinistre a destra dello schermo */
    const d = A.asse, n = norm(cross(d, sub(A.tr, A.apE))); let u = norm(cross(n, d)); if (dot(sub(A.mi, A.tr), u) < 0) u = mul(u, -1);
    return { o: add(A.apE, mul(d, -1.5 * CM)), d, u, prof: 17 * CM };
  }
  if (id === 'a3c') return pianoTreCamere(A, vv('aortica'), vv('mitrale'), CM);
  if (id === 'a2c') {
    const P4 = pianoCuore(G, 'a4c'), n0 = cross(P4.d, P4.u), ruo = g => Object.assign({}, P4, { u: norm(ruota(P4.u, n0, g)) });
    /* due camere: fra la quattro e la tre camere, il piano che non incontra le camere destre (circa 60° dalla quattro camere) */
    const RD = G.destre || [], conta = P => { const n = cross(P.d, P.u); let k = 0; for (const m of RD) k += taglia(m, P.o, n).reduce((s, c) => s + c.p.length, 0); return k; };
    let best = 60, kmin = Infinity;
    if (RD.length) for (let g = 40; g <= 100; g += 5) { const k = conta(ruo(g * Math.PI / 180)) + Math.abs(g - 60) * 3; if (k < kmin) { kmin = k; best = g; } }
    return ruo(best * Math.PI / 180);
  }
  if (id === 'sub') {
    /* sonda sotto il processo xifoideo, quasi piatta sull'addome, fascio verso la spalla sinistra */
    const Tr = G.Tr, o = Tr ? [Tr.x0 - 0.5 * Tr.cm, Tr.xifoide - 2.5 * Tr.cm, Tr.fronte - 1.2 * Tr.cm] : add(pt(0.5 * L), [0, -1.4 * L, 0.6 * L]);
    const bers = Tr ? Tr.hc : pt(0.6 * L), d = norm(sub(bers, o)), nn = norm(orto(n4, d)); let u = norm(cross(nn, d));
    if (dot(sub(apice, o), u) < 0) u = mul(u, -1);
    return { o, d, u, prof: Math.min(20 * CM, len(sub(bers, o)) + 7 * CM) };
  }
  /* Finestra parasternale sinistra: 3°–4° spazio intercostale, circa 1,5 cm a sinistra del margine sternale.
     Tutte le proiezioni parasternali partono da qui (ASE 2019); cambia solo l'orientamento del piano. */
  const Tr = G.Tr, cm = CM;
  const F = (G.finestra || FINESTRA)[id] || FINESTRA.plax, W = Tr ? [Tr.x0 + F[0] * cm, Tr.hc[1] + F[1] * cm, Tr.fronte] : add(pt(0.72 * L), mul(ant, 0.95 * L));
  /* piano dell'asse lungo: apice, mitrale, aorta (ASE); la sonda è la finestra parasternale riportata sul piano */
  let nL = norm(cross(sub(A.mi, A.apE), sub(A.ao, A.apE))); if (dot(nL, versoVS) < 0) nL = mul(nL, -1);
  const Wp = sub(W, mul(nL, dot(sub(W, A.mi), nL)));
  if (id === 'plax') {
    const T0 = lungo(0.7), d = norm(sub(T0, Wp)); let u = norm(cross(nL, d));
    if (dot(sub(A.ao, T0), u) < 0) u = mul(u, -1);          // radice aortica a destra dello schermo
    return { o: Wp, d, u, prof: 16 * CM };
  }
  /* assi corti: dalla stessa finestra la sonda ruota di 90° e si inclina verso il livello voluto
     (valvola aortica, mitrale, muscoli papillari, apice) */
  const v = id === 'psax-ao' ? vv('aortica') : id === 'psax-mv' ? vv('mitrale') : null;
  const c0 = id === 'psax-ao' ? (v ? v.c : A.ao) : id === 'psax-mv' ? (v ? add(v.c, mul(v.n, 0.5 * v.r)) : lungo(0.85)) : lungo(id === 'psax-pm' ? 0.5 : 0.22);
  /* l'ecografista angola la sonda finché il ventricolo è rotondo: il piano è perpendicolare all'asse lungo del
     ventricolo sinistro (alla radice aortica per l'asse corto della base) e passa per il livello voluto */
  const ax = id === 'psax-ao' && v ? norm(v.n) : A.asse;
  if (!Tr) { const d = norm(sub(c0, Wp)); let u = norm(orto(nL, d)); if (u[0] < 0) u = mul(u, -1); return { o: Wp, d, u, prof: 16 * CM }; }
  const F2 = finestraCorta(G, id, c0, ax, W), d = F2.d; let u = norm(cross(F2.n, d)); if (u[0] < 0) u = mul(u, -1);   // sinistra del paziente a destra dello schermo
  return { o: F2.W, d, u, prof: 16 * CM };
}
/* Asse corto: l'ecografista fa scivolare la sonda nella zona parasternale sinistra (1–7 cm dalla linea mediana,
   da 4 cm sotto a 5,5 cm sopra il centro del cuore) e la angola finché il ventricolo è rotondo. Fra i punti della
   cute di quella zona si sceglie quello da cui il piano per il bersaglio è il più perpendicolare all'asse
   (asse lungo del ventricolo; radice aortica per la base) e il settore (±24°, il centro pesa di più) non incontra
   coste, cartilagini o sterno fra la cute e il bersaglio; a parità, il più vicino alla finestra standard. Senza scheletro (G.ossa) conta solo l'angolo. */
function finestraCorta(G, id, c0, ax, Wst) {
  const Tr = G.Tr, cm = Tr.cm, ossa = G.ossa && G.ossa.length ? G.ossa : null, key = id + (ossa ? '+o' : '');
  const cache = G._fin || (G._fin = {}); if (cache[key]) return cache[key];
  const pelle = (dx, dy) => { const X = Tr.x0 + dx * cm, xr = (X - Tr.x0) / Tr.a; return [X, Tr.hc[1] + dy * cm, Tr.zc + Tr.b * Math.sqrt(Math.max(0, 1 - xr * xr))]; };
  const cand = [];
  for (let dx = 1; dx <= 7.01; dx += 0.5) for (let dy = -4; dy <= 5.51; dy += 0.5) {
    const W = pelle(dx, dy), d = norm(sub(c0, W)), n0 = orto(ax, d); if (len(n0) < 1e-6) continue;
    const n = norm(n0), obl = Math.acos(Math.min(1, Math.abs(dot(n, ax)))) * 180 / Math.PI;
    cand.push({ W, d, n, obl, sc: obl + 0.3 * len(sub(W, Wst)) / cm });
  }
  cand.sort((a, b) => a.sc - b.sc);
  const bloccati = c => {             // raggi del centro del settore che incontrano osso fra la cute e il bersaglio
    const e1 = c.d, e2 = norm(cross(c.n, c.d)), seg = [], Ls = len(sub(c0, c.W));
    for (const m of ossa) for (const ch of taglia(m, c.W, c.n, true)) {
      const p = ch.p, k = p.length / 3; let prev = null;
      for (let s = 0; s < k; s++) { const w = [p[3 * s] - c.W[0], p[3 * s + 1] - c.W[1], p[3 * s + 2] - c.W[2]], q = [dot(w, e1), dot(w, e2)];
        if (prev && Math.hypot(q[0] - prev[0], q[1] - prev[1]) < cm) seg.push(prev, q); prev = q; }
    }
    let nb = 0;
    for (let h = -24; h <= 24; h += 3) {
      const r = [Math.cos(h * Math.PI / 180), Math.sin(h * Math.PI / 180)];
      for (let i = 0; i < seg.length; i += 2) {
        const a = seg[i], b = seg[i + 1], e = [b[0] - a[0], b[1] - a[1]], den = r[0] * e[1] - r[1] * e[0]; if (Math.abs(den) < 1e-12) continue;
        const t = (a[0] * e[1] - a[1] * e[0]) / den, u = (a[0] * r[1] - a[1] * r[0]) / den;
        if (t > 0.05 * cm && t < Ls && u >= 0 && u <= 1) { nb += Math.abs(h) <= 9 ? 3 : 1; break; }
      }
    }
    return nb;
  };
  let scelto = cand[0];
  if (ossa) { let best = Infinity; for (const c of cand.slice(0, 160)) { if (c.sc > best) break; const k = bloccati(c), sc = c.sc + 2.5 * k; if (sc < best) { best = sc; scelto = c; } } }
  return (cache[key] = scelto);
}
/* applica rotazione attorno all'asse del fascio e inclinazione attorno all'asse laterale */
function orienta(P, rot, incl) {
  const n = cross(P.d, P.u), u = norm(ruota(P.u, n, rot)), n2 = cross(P.d, u), d = norm(ruota(P.d, n2, incl));
  return { o: P.o, d, u, n: norm(cross(d, u)), prof: P.prof };
}

/* ---------- valvulopatie ----------
   Soglie dalle linee guida (fonte per ogni lesione); i valori del modello (vmax, apertura, getto) sono scelti
   dentro ciascun intervallo e i test controllano che le misure simulate ricadano nell'intervallo del grado. */
const VALVULOPATIE = [
  { id: 'sa', nome: 'Stenosi aortica', valv: 'aortica', tipo: 'stenosi', fonte: 'eacvi-ase-2017',
    criteri: ['Velocità di picco', 'Gradiente medio', 'Area valvolare'],
    gradi: { lieve: { val: ['< 3,0 m/s', '< 20 mmHg', '> 1,5 cm²'], vmax: 2.75, ap: 0.8, sp: 1, ipert: 0, lim: { vmax: [2.0, 2.99], mg: [0, 19.9] } },
      moderata: { val: ['3,0–3,9 m/s', '20–39 mmHg', '1,0–1,5 cm²'], vmax: 3.5, ap: 0.55, sp: 1.8, ipert: 0.25, lim: { vmax: [3.0, 3.99], mg: [20, 39.9] } },
      severa: { val: ['≥ 4,0 m/s', '≥ 40 mmHg', '≤ 1,0 cm²'], vmax: 4.7, ap: 0.3, sp: 2.6, ipert: 0.5, lim: { vmax: [4.0, 9], mg: [40, 200] } } },
    testo: 'Lembi ispessiti e calcifici che si aprono poco in sistole; la parete del ventricolo sinistro si ispessisce (sovraccarico di pressione). Al Color, le velocità assiali oltre la scala impostata producono aliasing. Il Doppler continuo dall’apice (cinque o tre camere), parallelo al flusso, misura la velocità di picco; il gradiente si ricava con Bernoulli semplificato (4v²).' },
  { id: 'ia', nome: 'Insufficienza aortica', valv: 'aortica', tipo: 'insufficienza', fonte: 'ase-2017-rig',
    criteri: ['Vena contracta', 'EROA', 'Volume rigurgitante'],
    gradi: { lieve: { val: ['< 0,3 cm', '< 0,10 cm²', '< 30 mL'], vc: 0.2, L: 1.6, gap: 0, dil: 0, fine: 3.6 },
      moderata: { val: ['0,3–0,6 cm', '0,10–0,29 cm²', '30–59 mL'], vc: 0.45, L: 3.4, gap: 0.08, dil: 0.08, fine: 2.9 },
      severa: { val: ['> 0,6 cm', '≥ 0,30 cm²', '≥ 60 mL'], vc: 0.75, L: 5.5, gap: 0.16, dil: 0.18, fine: 1.8 } },
    testo: 'Getto diastolico dalla valvola aortica nel ventricolo sinistro, in asse lungo parasternale e in apicale tre camere. La larghezza del getto alla sua origine (vena contracta) è il criterio più rapido. Al Doppler continuo il segnale diastolico è tanto più ripido quanto più il rigurgito è grave; nelle forme severe il ventricolo sinistro si dilata (sovraccarico di volume).' },
  { id: 'sm', nome: 'Stenosi mitralica', valv: 'mitrale', tipo: 'stenosi', fonte: 'eae-ase-2009',
    criteri: ['Area valvolare', 'Gradiente medio'],
    gradi: { lieve: { val: ['> 1,5 cm²', '< 5 mmHg'], vmax: 1.45, tau: 0.35, ap: 0.7, sp: 1.2, lim: { mg: [1, 4.9] } },
      moderata: { val: ['1,0–1,5 cm²', '5–10 mmHg'], vmax: 1.95, tau: 0.9, ap: 0.45, sp: 2, lim: { mg: [5, 10] } },
      severa: { val: ['< 1,0 cm²', '> 10 mmHg'], vmax: 2.45, tau: 1.6, ap: 0.25, sp: 2.8, lim: { mg: [10.1, 40] } } },
    testo: 'Lembi ispessiti con apertura a cupola («doming») e orifizio ridotto in asse corto alla mitrale; l’atrio sinistro si dilata. Al Doppler continuo la velocità diastolica è alta e cala lentamente: il gradiente medio dipende dalla frequenza cardiaca.' },
  { id: 'im', nome: 'Insufficienza mitralica', valv: 'mitrale', tipo: 'insufficienza', fonte: 'ase-2017-rig',
    criteri: ['Vena contracta', 'EROA', 'Volume rigurgitante', 'Frazione rigurgitante'],
    gradi: { lieve: { val: ['< 0,3 cm', '< 0,20 cm²', '< 30 mL', '< 30%'], vc: 0.2, L: 1.8, gap: 0, dil: 0, dens: 0.35 },
      moderata: { val: ['0,3–0,69 cm', '0,20–0,39 cm²', '30–59 mL', '30–49%'], vc: 0.5, L: 3.6, gap: 0.08, dil: 0.06, dens: 0.65 },
      severa: { val: ['≥ 0,7 cm', '≥ 0,40 cm²', '≥ 60 mL', '≥ 50%'], vc: 0.85, L: 5.6, gap: 0.16, dil: 0.15, dens: 1 } },
    testo: 'Getto sistolico dal ventricolo all’atrio sinistro, con una zona di convergenza emisferica (PISA) sul versante ventricolare. Si guarda in quattro camere, due camere e asse lungo. Al Doppler continuo il segnale sistolico è tanto più denso quanto più il rigurgito è grave; nelle forme severe atrio e ventricolo sinistro si dilatano.' },
  { id: 'it', nome: 'Insufficienza tricuspidale', valv: 'tricuspide', tipo: 'insufficienza', fonte: 'ase-2017-rig',
    criteri: ['Vena contracta', 'EROA', 'Volume rigurgitante'],
    gradi: { lieve: { val: ['< 0,3 cm', '—', '—'], vc: 0.2, L: 1.6, gap: 0, dens: 0.35 },
      moderata: { val: ['0,3–0,69 cm', '—', '—'], vc: 0.5, L: 3.2, gap: 0.08, dens: 0.65 },
      severa: { val: ['≥ 0,7 cm', '≥ 0,40 cm²', '≥ 45 mL'], vc: 0.85, L: 5.2, gap: 0.16, dens: 1 } },
    testo: 'Getto sistolico dal ventricolo all’atrio destro, in quattro camere, afflusso del ventricolo destro e asse corto alla base. La velocità del getto al Doppler continuo stima la pressione sistolica del ventricolo destro, non la gravità del rigurgito.' }
];
/* Velocità dei flussi attraverso una valvola in un istante del ciclo (fase 0 = R): componenti in m/s,
   dir +1 nel verso del flusso anterogrado (normale della valvola), −1 rigurgito; dens = intensità del segnale. */
function velocita(valv, les, f) {
  const out = [], liscio = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /* onda a campana fra a e b con il picco alla frazione pk della durata (forma beta normalizzata) */
  const campana = (a, b, x, pk, k = 2.4) => { if (x <= a || x >= b) return 0; const s = (x - a) / (b - a), al = pk * k, be = (1 - pk) * k; return Math.pow(s, al) * Math.pow(1 - s, be) / (Math.pow(pk, al) * Math.pow(1 - pk, be)); };
  const L = les && les.valv === valv ? les : null, g = L ? L.g : null;
  if (valv === 'polmonare') {
    out.push({v:0.85*campana(0.07,0.36,f,0.32),dir:1,dens:1});
  } else if (valv === 'aortica') {
    const vm = L && L.tipo === 'stenosi' ? g.vmax : 1.1, pk = L && L.tipo === 'stenosi' ? 0.3 + 0.2 * (1 - g.ap) : 0.3;
    out.push({ v: vm * campana(0.07, 0.36, f, pk), dir: 1, dens: 1 });
    if (L && L.tipo === 'insufficienza' && f > 0.40) { const s = (f - 0.40) / 0.58; if (s < 1) out.push({ v: (4.4 - (4.4 - g.fine) * s) * liscio(0.40, 0.43, f), dir: -1, dens: 0.4 + 0.6 * (g.vc / 0.8) }); }
  } else if (valv === 'mitrale' || valv === 'tricuspide') {
    const k = valv === 'mitrale' ? 1 : 0.62;
    if (L && L.tipo === 'stenosi') { const s = (f - 0.44) / 0.54; if (s > 0 && s < 1) out.push({ v: g.vmax * liscio(0.44, 0.47, f) * Math.exp(-s / g.tau) * (1 + 0.25 * liscio(0.84, 0.9, f)), dir: 1, dens: 1 }); }
    else out.push({ v: k * (0.8 * campana(0.44, 0.66, f, 0.3) + 0.5 * campana(0.84, 0.99, f, 0.4)), dir: 1, dens: 1 });
    if (L && L.tipo === 'insufficienza') out.push({ v: (valv === 'mitrale' ? 5.0 : 2.6) * campana(0.05, 0.42, f, 0.4), dir: -1, dens: g.dens });
  }
  return out.filter(c => c.v > 0.02);
}
/* misure del Doppler continuo sul ciclo simulato: velocità di picco e gradiente medio (Bernoulli 4v²) del flusso indicato */
function misureCW(valv, les, dir) {
  let vmax = 0, s = 0, n = 0;
  for (let i = 0; i < 1000; i++) { const c = velocita(valv, les, i / 1000).find(x => x.dir === dir); if (!c) continue; vmax = Math.max(vmax, c.v); s += 4 * c.v * c.v; n++; }
  return { vmax, picco: 4 * vmax * vmax, medio: n ? s / n : 0 };
}

/* ---------- sonda libera ----------
   La sonda è un oggetto: punto di contatto sulla cute (o), direzione del fascio (d) e repere (u, lato dello schermo).
   Le proiezioni standard sono bersagli; l'immagine è sempre il taglio della posizione corrente. */
/* rotazione attorno al fascio, ventaglio (il piano spazza le strutture) e basculamento (il fascio si piega nel piano) */
function orienta3(P, rot, fan, rock) {
  let d = P.d, u = norm(giro(P.u, d, rot));
  d = norm(giro(d, u, -fan));                          // stesso verso di orienta()
  const n = norm(cross(d, u)); d = norm(giro(d, n, rock)); u = norm(giro(u, n, rock));
  return { o: P.o, d, u, n: norm(cross(d, u)), prof: P.prof };
}
/* normale interna della cute (cilindro ellittico del torace) in un punto */
function centratoNelSettore(P, valvola, mezzo) {
  const r = sub(valvola.c, P.o), z = dot(r, P.d), x = dot(r, P.u);
  return z > 0 && Math.abs(x) <= z * Math.tan(mezzo) && Math.hypot(x, z) <= P.prof &&
    Math.abs(dot(r, P.n)) <= 0.35 * valvola.r;
}
function normalePelle(Tr, p) { return norm([-(p[0] - Tr.x0) / (Tr.a * Tr.a), 0, -(p[2] - Tr.zc) / (Tr.b * Tr.b)]); }
/* punto della cute colpito da un raggio (dalla telecamera): il primo ingresso, entro collo e addome */
function suPelle(Tr, ro, rd) {
  const t = ingresso(Tr, ro, rd); if (t === null || t < 0) return null;
  const p = add(ro, mul(rd, t)); if (p[1] > Tr.giugulo + 2 * Tr.cm || p[1] < Tr.basso) return null; return p;
}
/* la sonda scivola sulla cute mantenendo lo stesso angolo rispetto alla superficie */
function contattoRelativo(Tr, base, inizio, fine) {
  const ang=p=>Math.atan2((p[0]-Tr.x0)/Tr.a,(p[2]-Tr.zc)/Tr.b);
  const delta=ang(fine)-ang(inizio), a=ang(base)+delta;
  const y=Math.max(Tr.basso,Math.min(Tr.giugulo+2*Tr.cm,base[1]+fine[1]-inizio[1]));
  // La superficie giugulare è arretrata rispetto al cilindro toracico.
  const r0=Math.hypot((base[0]-Tr.x0)/Tr.a,(base[2]-Tr.zc)/Tr.b);
  const dist=Math.hypot(delta*Tr.a,y-base[1]), r=1+(r0-1)*Math.exp(-((dist/(4*Tr.cm))**2));
  return [Tr.x0+r*Tr.a*Math.sin(a),y,Tr.zc+r*Tr.b*Math.cos(a)];
}
function scivola(Tr, P, p) {
  const n0 = normalePelle(Tr, P.o), n1 = normalePelle(Tr, p), ax = cross(n0, n1), s = len(ax), c = dot(n0, n1);
  if (s < 1e-9) return Object.assign({}, P, { o: p });
  const a = norm(ax), g = Math.atan2(s, c);
  return Object.assign({}, P, { o: p, d: norm(giro(P.d, a, g)), u: norm(giro(P.u, a, g)) });
}
/* Guida verso la proiezione bersaglio: prima la posizione, poi la rotazione, poi l'inclinazione.
   x del modello: verso la sinistra del paziente; y: verso la testa. */
function guida(Pc, Pt, Tr) {
  const cm = Tr.cm, dp = sub(Pt.o, Pc.o), dx = dp[0] / cm, dy = dp[1] / cm, dist = len(dp) / cm;
  const tu = orto(Pt.u, Pc.d), rotG = Math.atan2(dot(cross(Pc.u, tu), Pc.d), dot(Pc.u, norm(tu))) * 180 / Math.PI;
  const incG = Math.acos(Math.max(-1, Math.min(1, dot(Pc.d, Pt.d)))) * 180 / Math.PI;
  const r = { dist, rot: rotG, incl: incG, ok: false, titolo: '', dettaglio: '' };
  if (dist > 1.5) {
    const v = []; if (Math.abs(dy) > 0.8) v.push(dy > 0 ? 'verso la testa' : 'verso i piedi'); if (Math.abs(dx) > 0.8) v.push(dx > 0 ? 'verso la sinistra del paziente' : 'verso la destra del paziente');
    r.titolo = 'Fai scivolare la sonda ' + (v.join(' e ') || 'sulla finestra giusta'); r.dettaglio = 'Circa ' + dist.toFixed(0) + ' cm: trascina la sonda sulla pelle.'; return r;
  }
  if (Math.abs(rotG) > 12) { r.titolo = 'Ruota la sonda in senso ' + (rotG > 0 ? 'orario' : 'antiorario'); r.dettaglio = 'Circa ' + Math.round(Math.abs(rotG)) + '°, guardando la sonda dall’alto (anello blu o cursore «Ruota»).'; return r; }
  if (incG > 8) {
    const dd = sub(Pt.d, Pc.d), v = []; if (Math.abs(dd[1]) > 0.05) v.push(dd[1] > 0 ? 'verso la testa' : 'verso i piedi'); if (Math.abs(dd[0]) > 0.05) v.push(dd[0] > 0 ? 'verso la sinistra del paziente' : 'verso la destra del paziente');
    r.titolo = 'Inclina il fascio ' + (v.join(' e ') || ''); r.dettaglio = 'Circa ' + Math.round(incG) + '°: trascina la coda della sonda (o i cursori «Ventaglio» e «Bascula»).'; return r;
  }
  r.ok = true; r.titolo = 'Proiezione allineata'; r.dettaglio = 'Ora ottimizza profondità e guadagno e osserva le strutture.'; return r;
}

// Profondità radiale del bordo cardiaco nel settore, inclusa la deformazione
// del quadro a fine diastole. Il margine è un parametro di inquadratura.
function profonditaSezione(sezione, P, G, mezzo, giaDeformata = false, vista = null) {
  const cm = G.Tr.cm, out = [0, 0, 0];
  let massimo = 0;
  for (const s of sezione) {
    if(vista==='supra'){
      if(!/^Aortic arch/.test(s.nome))continue;
    }else if(vista==='sub-vci'){
      if(!/^Inferior vena cava|^Right atrium/.test(s.nome))continue;
    }else if(s.tipo!=='mio' && s.tipo!=='atrio')continue;
    for (const cat of s.catene) {
      for (let i = 0; i < cat.p.length; i += 3) {
        const p = cat.p.subarray(i, i + 3);
        const w = sub(giaDeformata ? p : deforma(G, p, 0, out), P.o), x = dot(w, P.u), z = dot(w, P.d);
        if (z > 0 && Math.abs(x) <= z * Math.tan(mezzo)) massimo = Math.max(massimo, Math.hypot(x, z));
      }
    }
  }
  const margine = 1 + (G.q.vers || 0) / 10;
  return Math.min(24, Math.max(8, Math.ceil(massimo ? massimo / cm + margine : P.prof / cm)));
}

  /* direzione del flusso anterogrado: il riempimento va dall'anello atrioventricolare verso la punta, l'eiezione
     dalla punta verso la valvola aortica (le linee di flusso del ventricolo sinistro convergono sull'efflusso) */
  function direzioneFlusso(G,v) {
    if(v.nome==='polmonare')return v.n;
    if(v.nome==='tricuspide')return norm(add(mul(norm(sub(G.cRV,v.c)),.75),mul(v.n,.25)));
    const A = assi(G); return v.tipo === 'sl' ? norm(add(mul(norm(sub(v.c, A.apE)), 0.7), mul(v.n, 0.3))) : norm(add(mul(norm(sub(A.apE, v.c)), 0.75), mul(v.n, 0.25))); }
  function gettiValvolari(G,valvoleAttuali,lesione,fase,contrazioneAttuale=0) {
    const out = [], cm = G.Tr.cm, vv = nm => valvoleAttuali.find(v => v.nome === nm);
    for (const nm of ['mitrale', 'tricuspide', 'aortica','polmonare']) {
      const v = vv(nm); if (!v) continue; const c = velocita(nm, lesione, fase).find(x => x.dir === 1); if (!c) continue;
      const st = lesione && lesione.valv === nm && lesione.tipo === 'stenosi', fd = direzioneFlusso(G,v);
      if (st) out.push({ valve:nm, reverse:false, o: v.c, d: fd, L: 4.5 * cm, w0: Math.max(0.25 * cm, 2 * lesione.g.ap * v.r * 0.5), w1: 1.6 * cm, v: c.v, pisa: 0.5 * cm });
      else if(nm==='polmonare' && G.assePolmonare?.length){
        // La radice e il tronco cambiano direzione. Il getto condivide la linea
        // centrale registrata del vaso e la deformazione del fotogramma.
        const path=[sub(v.c,mul(fd,1.5*cm)),v.c,...G.assePolmonare.map(p=>deforma(G,p,contrazioneAttuale,[]))];
        for(let i=1;i<path.length;i++){
          const delta=sub(path[i],path[i-1]),length=len(delta);
          if(length>1e-5)out.push({valve:nm,reverse:false,o:path[i-1],d:mul(delta,1/length),L:length,w0:1.2*cm,w1:1.2*cm,v:c.v});
        }
      }
      else if (v.tipo === 'sl') out.push({ valve:nm, reverse:false, o: sub(v.c, mul(fd, 2.0 * cm)), d: fd, L: 4.4 * cm, w0: 1.2 * cm, w1: 1.5 * cm, v: c.v });
      else out.push({ valve:nm, reverse:false, o: v.c, d: fd, L: (nm === 'mitrale' ? 4.6 : 3.8) * cm * Math.min(1, 0.35 + c.v / 0.8), w0: 1.1 * v.r, w1: 0.8 * v.r, v: c.v });
    }
    if (lesione && lesione.tipo === 'insufficienza') {
      const v = vv(lesione.valv), c = v && velocita(lesione.valv, lesione, fase).find(x => x.dir === -1);
      if (c) { const e = Math.min(1, c.v / (lesione.valv === 'mitrale' ? 4 : lesione.valv === 'aortica' ? 3.5 : 2.2)), g = lesione.g;
        out.push({ valve:v.nome, reverse:true, o: v.c, d: mul(direzioneFlusso(G,v), -1), L: g.L * cm * (0.35 + 0.65 * e), w0: g.vc * cm, w1: (g.vc + g.L * 0.42) * cm, v: c.v, pisa: (0.25 + 0.9 * g.vc) * cm }); }
    }
    return out;
  }

const API = { gettiValvolari, contattoRelativo, centratoNelSettore, profonditaSezione, VALVULOPATIE, velocita, misureCW, orienta3, normalePelle, suPelle, scivola, guida, REALE, INCLINAZIONE, FINESTRA, correggiSetto, assi, salda, taglia, unisci, tipoDi, reperi, deforma, contrazione, piano, orienta, valvole, apertura, torace, ingresso, frazione, classeFE, VISTE, QUADRI };
if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

/* ====================================================================== interfaccia */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GRIGI = { mio: 150, pap: 160, valv: 235, atrio: 170, vaso: 180, cor: 120 };
const ORDINE = { vaso: 0, atrio: 1, cor: 2, mio: 3, pap: 4, valv: 5 };
function avvia() {
  let MEZZO = Math.PI / 4, contatto=100; // semiapertura in radianti e accoppiamento didattico
  const vista = $('#v-eco'); if (!vista || !root.THREE || !root.THREE.GLTFLoader) return;
  const T = root.THREE, sezioni = root.EcoSezioni;
  const FINESTRE = [['Parasternale', ['plax', 'psax-ao', 'psax-mv', 'psax-pm', 'psax-ap']], ['Apicale', ['a4c', 'a5c', 'a2c', 'a3c']], ['Afflusso ed efflusso destro', ['rv-in','rv-out','rv-focus']], ['Sottocostale', ['sub','sub-vci']], ['Soprasternale',['supra']]];
  vista.innerHTML =
    '<div class="eco-3dpane"><canvas id="eco3d"></canvas>' +
      '<div class="eco-3dtop"><h3 id="eco3dTitolo"></h3><div class="eco-strati" id="ecoStrati"><button data-s="fantasma" class="on" title="Sonda fantasma sulla proiezione bersaglio">Fantasma</button><button data-s="pelle" class="on">Pelle</button><button data-s="scheletro" class="on">Scheletro</button><button data-s="polmone">Polmoni</button><button data-s="fegato" class="on">Fegato</button><button type="button" id="ecoMappa" aria-pressed="false" title="Cambia localizzatore conservando la posa della sonda" disabled>Localizzatore 3D</button><button type="button" id="ecoIspeziona" disabled>Cuore e grossi vasi</button></div></div>' +
      '<div class="eco-manovre"><label>Manovra <select id="ecoManovra" data-native aria-label="Manovra della sonda"><option value="auto">Presa libera</option><option value="presa">Scorri sulla cute</option><option value="anello">Ruota</option><option value="fan">Ventaglio</option><option value="rock">Bascula</option></select></label><span class="eco-3dhint"></span></div></div>' +
    '<div class="eco-main">' +
      '<div class="eco-guida" id="ecoGuida"><b>Carico il modello…</b><span></span></div>' +
      '<div class="eco-schermo" id="ecoSchermo"><canvas id="ecoTela"></canvas><canvas id="ecoMM" class="eco-mm"></canvas><div class="eco-cwtxt" id="ecoCWTesto"></div><div class="eco-stato" id="ecoStato">Carico il modello del cuore…</div></div>' +
      '<div class="eco-pannello">' +
        '<div class="eco-bmode-comandi"><label>Immagine <select id="ecoMotore"><option value="classico">B-mode classico</option><option value="nuovo">Nuovo B-mode sperimentale</option></select></label><span id="ecoMotoreStato" role="status">Canvas 2D</span></div>' +
        '<details class="eco-bmode-avanzati"><summary>Formazione dell’immagine</summary><p>Il nuovo B-mode lega la grana al tessuto e applica una risposta impulsiva ridotta. La geometria resta quella attuale; non è ancora una simulazione acustica volumetrica completa.</p><div class="eco-ctl"><label>Gamma dinamica <output id="ecoDbV">60 dB</output><input id="ecoDb" type="range" min="40" max="80" value="60"></label><label>Fuoco <output id="ecoFuocoV">10 cm</output><input id="ecoFuoco" type="range" min="2" max="24" value="10"></label></div><label class="eco-bmode-check"><input id="ecoRiverbero" type="checkbox" checked> Riverbero di campo vicino (modello)</label><div class="eco-tgc">' + Array.from({length:8}, (_, i) => '<label>TGC ' + (i+1) + '<input type="range" class="ecoTgc" aria-label="Correzione TGC zona ' + (i+1) + ' in dB" min="-12" max="12" value="0"></label>').join('') + '</div><p class="eco-fonte">TGC: compensazione automatica più correzione per otto zone. Parametri acustici del modello e diffusori: <a href="https://field-ii.dk/program_code/matlab_8.20/m_files/users_guide.pdf" target="_blank" rel="noopener">Jensen, Field II user’s guide, 2014</a>. Implementazione semplificata originale, non Field II.</p></details>' +
        '<div class="eco-ctl">' +
        '<label>Ruota <output id="ecoRotV">0°</output><input type="range" id="ecoRot" min="-180" max="180" value="0" step="0.1"></label>' +
        '<label>Ventaglio <output id="ecoFanV">0°</output><input type="range" id="ecoFan" min="-45" max="45" value="0" step="0.1"></label>' +
        '<label>Bascula <output id="ecoIncV">0°</output><input type="range" id="ecoInc" min="-45" max="45" value="0" step="0.1"></label>' +
        '<label>Profondità <output id="ecoProfV">auto</output><input type="range" id="ecoProf" min="8" max="24" value="16" step="1"></label>' +
        '</div>' +
        '<div class="eco-viste" id="ecoViste">' + FINESTRE.map(([n, ids]) => '<div class="eco-fin"><span>' + esc(n) + '</span><div>' + ids.map(id => { const v = VISTE.find(x => x.id === id); return '<button data-v="' + id + '">' + esc(v.breve) + '</button>'; }).join('') + '</div></div>').join('') + '<button id="ecoPassaggio" type="button">Dalla quattro alla cinque camere</button></div>' +
        '<div class="eco-riga"><button class="btn" id="ecoZero" title="Porta la sonda sulla proiezione bersaglio">Posiziona</button><button class="btn" id="ecoAllena" title="La sonda parte fuori posizione: trova la proiezione seguendo la guida">Allenati</button><button class="btn" id="ecoPausa">Pausa</button><button class="btn" id="ecoTD" title="Ferma il modello in telediastole">Telediastole</button><button class="btn" id="ecoTS" title="Ferma il modello in telesistole">Telesistole</button><button class="btn" id="ecoEt">Etichette</button><button class="btn" id="ecoOssa" title="Ombre e riflessi di coste e sterno">Coste</button><button class="btn" id="ecoCal">Calibro</button><button class="btn" id="ecoMMb">M-mode</button><button class="btn" id="ecoColor" title="Color Doppler: rosso verso la sonda, blu in allontanamento, aliasing oltre la scala selezionata">Color</button><button class="btn" id="ecoCW" title="Doppler continuo lungo la linea tratteggiata">Doppler CW</button><button class="btn" id="ecoPW" title="Doppler pulsato a profondità selezionata">Doppler PW</button></div>' +
        '<div class="eco-ctl" id="ecoPWComandi" hidden><label>Segnale <select id="ecoPWSorgente" data-native><option value="sangue">Flusso ematico</option><option value="tessuto">TDI · anello mitralico o tricuspidale</option></select></label><label>Profondità campione PW <output id="ecoGateV">8 cm</output><input id="ecoGate" type="range" min="0.5" max="24" step="0.1" value="8"></label><label>Limite di Nyquist <output id="ecoNyqV">100 cm/s</output><input id="ecoNyq" type="range" min="20" max="200" step="5" value="100"></label></div>' +
        '<div class="eco-ctl"><label>Ciclo cardiaco <output id="ecoCineV">0%</output><input id="ecoCine" type="range" min="0" max="999" step="1" value="0" aria-label="Fotogramma del ciclo cardiaco"></label></div>' +
        '<details id="ecoStudio" class="eco-bmode-avanzati"><summary>Secondo piano e studio delle valvole</summary><label>Vista <select id="ecoStudioModo" data-native><option value="biplano">Piano anatomico ortogonale</option><option value="mitrale">Mitrale dal lato atriale</option><option value="tricuspide">Tricuspide dal lato atriale</option><option value="aortica">Aortica dal vaso</option><option value="polmonare">Polmonare dal vaso</option></select></label><canvas id="ecoStudioTela" width="420" height="260" aria-label="Vista anatomica sincronizzata con il ciclo"></canvas><p>Usa il cursore del ciclo per fermare il movimento dei lembi ricostruiti. Il secondo piano passa dallo stesso punto di appoggio della sonda e interseca il primo a 90°.</p></details>' +
        '<details class="eco-bmode-avanzati" id="ecoSimpson"><summary>Volume del VS e frazione di eiezione · Simpson biplano</summary><p>Parti da un’inserzione mitralica. Traccia l’endocardio fino all’apice e risali all’altra inserzione. Segui il bordo endocardico del miocardio compatto. Acquisisci quattro contorni per calcolare la FE. <a href="https://www.asecho.org/wp-content/uploads/2015/01/ChamberQuantification2015.pdf" target="_blank" rel="noopener">Metodo ASE/EACVI</a></p><label>Contorno <select id="ecoSimScelta" data-native><option value="a4c-d">Quattro camere · telediastole</option><option value="a2c-d">Due camere · telediastole</option><option value="a4c-s">Quattro camere · telesistole</option><option value="a2c-s">Due camere · telesistole</option></select></label><div class="eco-riga"><button id="ecoSimInizia">Inizia traccia</button><button id="ecoSimIndietro" disabled>Annulla ultimo punto</button><button id="ecoSimFine" disabled>Completa contorno</button><button id="ecoSimCancella">Azzera misure</button></div><div id="ecoSimStato" role="status"></div><output id="ecoSimRis"></output></details>' +
        '<details id="ecoArchivio" class="eco-bmode-avanzati"><summary>Acquisizioni e confronto</summary><button type="button" id="ecoAcquisisci">Acquisisci fotogramma</button><span id="ecoAcqStato" role="status"></span><div id="ecoAcquisizioni"></div></details>' +
        '<p class="eco-aiuto" id="ecoAiuto"></p>' +
        '<div class="eco-ctl">' +
        '<label>Settore <output id="ecoSettoreV">90°</output><input type="range" id="ecoSettore" min="40" max="90" value="90" step="5"></label>' +
        '<label>Contatto <output id="ecoContattoV">100%</output><input type="range" id="ecoContatto" min="0" max="100" value="100" step="5"></label>' +
        '<label>Guadagno <output id="ecoGuaV">0</output><input type="range" id="ecoGua" min="-10" max="10" value="0" step="1"></label>' +
        '<label>Frequenza <output id="ecoFcV">70/min</output><input type="range" id="ecoFc" min="40" max="150" value="70" step="1"></label>' +
        '<label>Contrattilità <output id="ecoCoV">normale</output><input type="range" id="ecoCo" min="10" max="120" value="100" step="5"></label>' +
        '</div>' +
        '<div class="eco-quadri"><span>Quadro</span><div id="ecoQuadri">' + QUADRI.map(q => '<button data-q="' + q.id + '">' + esc(q.nome) + '</button>').join('') + '</div><div class="eco-quadro-testo" id="ecoQTesto"></div></div>' +
        '<div class="eco-quadri"><span>Valvulopatia</span><div id="ecoValv"><button data-l="" class="on">Nessuna</button>' + VALVULOPATIE.map(l => '<button data-l="' + l.id + '">' + esc(l.nome) + '</button>').join('') + '</div>' +
          '<div id="ecoGradi" class="eco-gradi"><button data-g="lieve">Lieve</button><button data-g="moderata" class="on">Moderata</button><button data-g="severa">Severa</button></div><div class="eco-quadro-testo" id="ecoVTesto"></div></div>' +
        '<div class="eco-testo" id="ecoTesto"></div>' +
        '<p class="eco-nota">Simulazione geometrica a scopo didattico: non è un’ecografia reale. Sezione calcolata dal modello anatomico Z-Anatomy (CC BY-SA 4.0); tessitura e movimento sono sintetici, le valvole sono ricostruite (il modello non ha i lembi anteriori). Color, CW e PW campionano flussi sintetici. Nel PW puoi spostare il volume campione e cambiare la scala. Le velocità del modello sono illustrative. Non certificata da un cardiologo.</p>' +
      '</div>' +
    '</div>';

  const tela = $('#ecoTela'), cx = tela.getContext('2d'), stato = $('#ecoStato');
  const masc = document.createElement('canvas'), mx = masc.getContext('2d');
  let W = 0, H = 0, S = 1, ox = 0, oy = 0, grana = null, immagineGrana = null;
  let M = null, G = null, V = [], P = null, sfoc = null, ossaM = [], scheletroM = [], fegatoM = [], taglioFegato = [], posEt = [], profUtente = 0, guadagno = 0, coste = true, calibro = false, misure = [], mmodo = false, mmAng = 0, sezione = [], idVista = 'a4c', rot = 0, incl = 0, fan = 0, posa = null, bersP = null, mosso = false, fantasma = true, esercizio = false, sporcoP = false, sondaG = null, lesione = null, grado = 'moderata', colore = false, doppler = false, fc = 70, contr = 1, etichette = true, pausa = false;
  let casoAvviato = false, passaggioApicale = false, allineata = false;
  let fase = 0, ultimo = 0, attiva = false, raf = 0, sporco3d = true, idQuadro = 'normale';
  let profonditaAuto = null;
  let local2d = null, bmode = null, nuovoBmode = false, gammaDb = 60, fuoco = 10, riverbero = true;
  const tgc = new Float32Array(8);
  const FONTI_ECO = {
    'ase-2015': { t: 'ASE/EACVI 2015 — Quantificazione delle camere cardiache', r: 'Lang RM et al. J Am Soc Echocardiogr 2015;28:1–39', u: 'https://doi.org/10.1016/j.echo.2014.10.003' },
    'esc-peri-2015': { t: 'ESC 2015 — Malattie del pericardio', r: 'Adler Y et al. Eur Heart J 2015;36:2921–2964', u: 'https://doi.org/10.1093/eurheartj/ehv318' },
    'eacvi-ase-2017': { t: 'EACVI/ASE 2017 — Valutazione ecocardiografica della stenosi aortica', r: 'Baumgartner H et al. J Am Soc Echocardiogr 2017;30:372–392', u: 'https://www.asecho.org/guideline/update-of-aortic-valve-stenosis/' },
    'ase-2017-rig': { t: 'ASE 2017 — Valutazione non invasiva dei rigurgiti valvolari nativi', r: 'Zoghbi WA et al. J Am Soc Echocardiogr 2017;30:303–371', u: 'https://www.asecho.org/wp-content/uploads/2017/04/2017VavularRegurgitationGuideline.pdf' },
    'eae-ase-2009': { t: 'EAE/ASE 2009 — Valutazione ecocardiografica delle stenosi valvolari', r: 'Baumgartner H et al. J Am Soc Echocardiogr 2009;22:1–23', u: 'https://doi.org/10.1016/j.echo.2008.11.029' }
  };
  let r3 = null, scena = null, cam = null, ventaglio = null, sonda3 = null, az = 0.6, el = 0.25, raggio = 6, bersaglio = null;

  function suggerimentoManovra() {
    const aiuti = {
      auto: local2d ? 'Trascina la sonda per spostarla. Scegli una manovra per orientarla.' : 'Trascina la presa per scorrere, l’anello per ruotare o la coda per inclinare. Trascina lo sfondo per osservare il torace.',
      presa: 'Trascina sul torace fino al punto di appoggio desiderato.',
      anello: 'Trascina orizzontalmente per ruotare attorno al fascio.',
      fan: 'Trascina verticalmente per inclinare il piano mantenendo fermo il punto di appoggio.',
      rock: 'Trascina orizzontalmente per basculare il fascio nel suo piano.'
    };
    $('.eco-3dhint').textContent = aiuti[$('#ecoManovra').value];
  }
  $('#ecoManovra').addEventListener('change', suggerimentoManovra);
  suggerimentoManovra();

  // Il riferimento resta quello della pressione iniziale anche per i piccoli movimenti del trackpad.
  function iniziaAngoli(x, y) { return { x, y, rot, fan, incl }; }
  function trascinaAngoli(modo, presa, x, y) {
    const dx = x - presa.x, dy = y - presa.y;
    angoli(presa.rot + (modo === 'anello' ? 0.6 * dx : 0),
      presa.fan - (modo === 'fan' || modo === 'coda' ? 0.3 * dy : 0),
      presa.incl + (modo === 'rock' || modo === 'coda' ? 0.3 * dx : 0));
    mosso = true; sporcoP = true;
  }

  const rumoreMateriale=root.ISO_ECO_BMODE_CORE.tramaCoerente();
  function creaGrana(){
    if(!grana)grana=document.createElement('canvas');
    grana.width=Math.ceil(W/2);grana.height=Math.ceil(H/2);
    immagineGrana=grana.getContext('2d').createImageData(grana.width,grana.height);
  }
  function tessitura(c){
    const w=grana.width,h=grana.height,data=immagineGrana.data;
    const freq=6/G.Tr.cm,dx=2/S,passo=8;
    // Inversione locale del moto agli estremi di piccoli intervalli. I diffusori
    // tra questi punti sono interpolati nella stessa base anatomica 3D.
    const origine=[0,0,0],materiale=[0,0,0],f=[0,0,0];
    function campione(x,y){
      for(let k=0;k<3;k++)origine[k]=P.o[k]+P.d[k]*y+P.u[k]*x;
      for(let k=0;k<3;k++)materiale[k]=origine[k];
      if(c || G.q.dil)for(let j=0;j<4;j++){
        deforma(G,materiale,c,f);for(let k=0;k<3;k++)materiale[k]+=origine[k]-f[k];
      }
      return materiale.map(v=>v*freq);
    }
    for(let y=0;y<h;y++){
      const d=(2*y+1-oy)/S;
      if(d<=0 || d>P.prof)continue;
      const extent=Math.min(d,Math.sqrt(Math.max(0,P.prof*P.prof-d*d)));
      const left=Math.max(0,Math.floor((ox-extent*S)/2)-1),end=Math.min(w,Math.ceil((ox+extent*S)/2)+1);
      let start=campione((2*left+1-ox)/S,d);
      for(let x=left;x<end;x+=passo){
        const n=Math.min(passo,end-x),next=campione((2*x+1-ox)/S+n*dx,d);
        const vx=(next[0]-start[0])/n,vy=(next[1]-start[1])/n,vz=(next[2]-start[2])/n;
        for(let j=0;j<n;j++){
          const a=start[0]+j*vx,b=start[1]+j*vy,z=start[2]+j*vz;
          const amp=.67*rumoreMateriale(a,b,z)+.33*rumoreMateriale(a*2.31+8,b*2.31+5,z*2.31-7);
          const i=4*(y*w+x+j);data[i]=data[i+1]=data[i+2]=Math.max(36,Math.min(255,1.48*amp-5));data[i+3]=255;
        }
        start=next;
      }
    }
    grana.getContext('2d').putImageData(immagineGrana,0,0);
    return grana;
  }
  function misura() {
    const box = tela.getBoundingClientRect(), dpr = Math.min(root.devicePixelRatio || 1, 1.5,1440/Math.max(1,box.width),900/Math.max(1,box.height));
    const w = Math.max(280, Math.round(box.width * dpr)), h = Math.max(240, Math.round(box.height * dpr));
    if (w === W && h === H) return; W = w; H = h; tela.width = W; tela.height = H; masc.width = Math.ceil(W / 2); masc.height = Math.ceil(H / 2);
    ox = W / 2; oy = 30 * dpr; creaGrana(); scala();
  }
  function scala() { if (!P) return; S = Math.min((H - oy - 46) / P.prof, (W / 2 - 8) / (P.prof * Math.sin(MEZZO))); }

  /* ----- sezione ----- */
  let materiali = [], modelloQuadro = null, ultimaC = NaN, ultimaFase = NaN;
  let volumeEco, volumeVS;
  let ultimaLesione, contrValvole, tagliValvole = [], superfici = [], valvoleAttuali = [];
  function preparaTaglio() {
    if (modelloQuadro !== G.q) {
      materiali = M.filter(m=>m.tipo!=='valv').map(mesh=>({mesh,campo:sezioni.movimento(mesh,G,deforma)}));
      modelloQuadro = G.q;
    }
    for (const item of materiali) item.facce = item.campo.candidati(P);
    ultimaC = NaN; ultimaFase = NaN;
  }
  function aggiornaTessuti(c) {
    if (ultimaC === c) return;
    sezione = [];
    for (const {mesh,campo,facce} of materiali) {
      const attuale = campo.aggiorna(c);
      if (mesh.attributo3d) {
        mesh.attributo3d.array.set(attuale.pos);
        mesh.attributo3d.needsUpdate = true;
      }
      if (!facce.length) continue;
      const catene = taglia({pos:attuale.pos,tri:facce,nv:mesh.nv},P.o,P.n);
      if (catene.length) sezione.push({tipo:mesh.tipo,nome:mesh.nome,catene});
    }
    ultimaC = c; aggiornaEtichette(c); sporco3d = true;
  }
  function aggiornaValvole(c) {
    if (ultimaFase===fase && ultimaLesione===lesione && contrValvole===c) return;
    tagliValvole = [];
    valvoleAttuali = V.map((v,i)=>{
      const les = lesione && lesione.valv===v.nome ? lesione : null;
      let opening = apertura(v.tipo,fase);
      if (les && les.tipo==='stenosi') opening *= les.g.ap;
      if (les && les.tipo==='insufficienza') opening = Math.max(opening,les.g.gap || 0);
      for (const leaf of superfici[i]) {
        sezioni.animaLembo(leaf,G,c,opening,deforma);
        if (leaf.attributo3d) leaf.attributo3d.needsUpdate = true;
        tagliValvole.push({catene:taglia(leaf,P.o,P.n,true),spessore:les && les.tipo==='stenosi' ? 1+.6*les.g.sp : 1});
      }
      return sezioni.anelloAttuale(v,G,c,deforma);
    });
    ultimaFase=fase; ultimaLesione=lesione; contrValvole=c; sporco3d=true;
  }
  function aggiorna() {
    if (!G) return;
    const D = Math.PI / 180; if (!posa) posa = piano(G, idVista); if (!bersP) bersP = piano(G, idVista);
    P = orienta3(posa, rot * D, fan * D, incl * D); if (profUtente) P.prof = profUtente * G.Tr.cm;
    taglioFegato = fegatoM.map(m => taglia(m, P.o, P.n).filter(ch => ch.chiusa));
    preparaTaglio(); aggiornaTessuti(profonditaAuto === null && !profUtente ? 0 : contrazione(fase)*contr);
    if (!profUtente) {
      if (profonditaAuto === null) profonditaAuto = profonditaSezione(sezione, P, G, MEZZO, true, idVista);
      P.prof = profonditaAuto * G.Tr.cm;
      $('#ecoProf').value = profonditaAuto;
      $('#ecoProfV').textContent = 'auto · ' + profonditaAuto + ' cm';
    }
    scala(); calcolaOmbre(); guidaUI(); sporco3d=true; if (ventaglio) posaVentaglio();
  }
  function aggiornaEtichette(c) {
    /* etichette: baricentro della sezione realmente visibile di ogni camera (cade nella cavità) */
    posEt = [];
    for (const [t, re] of [['VS', /^Left ventricle/], ['VD', /^Right ventricle/], ['AS', /^Left atrium/], ['AD', /^Right atrium/], ['Ao', /^Ascending aorta/], ['AP', /^Pulmonary trunk/], ['VCI', /^Inferior vena cava/]]) {
      if(t==='VCI' && idVista!=='sub-vci')continue;
      const se = sezione.find(x => re.test(x.nome)); if (!se) continue;
      if(t==='VCI'){
        const centro=deforma(G,G.medie.cava,c,[0,0,0]), delta=sub(centro,P.o);
        if(Math.abs(dot(delta,P.n))<.5*G.Tr.cm)posEt.push([t,dot(delta,P.u),dot(delta,P.d),200]);
        continue;
      }
      if (t === 'AP') {
        // Label the proximal trunk only when the cut crosses its lumen.
        // A distant section of either branch is part of the same welded mesh.
        const axis=G.assePolmonare;
        let sum=[0,0,0], count=0;
        for(let j=1;j<axis.length;j++)for(let i=0;i<12;i++) {
          const p=add(axis[j-1],mul(sub(axis[j],axis[j-1]),(i+.5)/12)),w=sub(deforma(G,p,c,[0,0,0]),P.o);
          const depth=dot(w,P.d), lateral=dot(w,P.u);
          if(Math.abs(dot(w,P.n))<.1 && depth>0 && depth<P.prof && Math.abs(lateral)<depth*Math.tan(MEZZO)){sum=add(sum,w);count++;}
        }
        if(count)posEt.push([t,dot(sum,P.u)/count,dot(sum,P.d)/count,80]);
        continue;
      }
      let sa = 0, sb = 0, n = 0;
      for (const ch of se.catene) for (let i = 0; i < ch.p.length; i += 3) { const w = [ch.p[i] - P.o[0], ch.p[i + 1] - P.o[1], ch.p[i + 2] - P.o[2]]; sa += dot(w, P.u); sb += dot(w, P.d); n++; }
      if (n < 25) continue; posEt.push([t, sa / n, sb / n, n]);
    }
    /* valvola aortica nel piano (asse corto alla base): l'anello centrale è l'aorta */
    const anelli=V.map(v=>sezioni.anelloAttuale(v,G,c,deforma));
    const va = anelli.find(v => v.nome === 'aortica');
    if (va && Math.abs(dot(P.n, va.n)) > 0.55) {
      const t = dot(sub(P.o, va.c), P.n) / dot(P.n, va.n);
      if (Math.abs(t) < 0.8 * va.r) { const c3 = add(va.c, mul(va.n, t)), w = sub(c3, P.o); posEt = posEt.filter(e => e[0] !== 'Ao' && e[0] !== 'VS' || Math.hypot(e[1] - dot(w, P.u), e[2] - dot(w, P.d)) > 2 * va.r); posEt.push(['Ao', dot(w, P.u), dot(w, P.d), 1e6]); }
    }
    /* asse corto alla mitrale o alla tricuspide: il pezzo d'atrio tagliato dietro l'anello non è una camera visibile */
    for (const [vn, et] of [['mitrale', 'AS'], ['tricuspide', 'AD']]) {
      const vv = anelli.find(v => v.nome === vn); if (!vv || Math.abs(dot(P.n, vv.n)) < 0.55) continue;
      const t = dot(sub(P.o, vv.c), P.n) / dot(P.n, vv.n), w = sub(add(vv.c, mul(vv.n, t)), P.o);
      posEt = posEt.filter(e => e[0] !== et || Math.hypot(e[1] - dot(w, P.u), e[2] - dot(w, P.d)) > 1.6 * vv.r);
    }
    /* etichette troppo vicine: resta quella della sezione più estesa */
    posEt.sort((a, b) => b[3] - a[3]);
    posEt = posEt.filter((e, i) => posEt.slice(0, i).every(f => Math.hypot(e[1] - f[1], e[2] - f[2]) > 1.6 * G.Tr.cm));
    sezione.sort((a, b) => ORDINE[a.tipo] - ORDINE[b.tipo]);

  }
  const tmp = [0, 0, 0];
  function traccia(g, cat, c, k) {
    const p = cat.p, o = P.o, u = P.u, d = P.d;
    for (let i = 0; i < p.length; i += 3) {
      tmp[0]=p[i]; tmp[1]=p[i+1]; tmp[2]=p[i+2];
      const x = ((tmp[0] - o[0]) * u[0] + (tmp[1] - o[1]) * u[1] + (tmp[2] - o[2]) * u[2]) * S * k + ox * k, y = ((tmp[0] - o[0]) * d[0] + (tmp[1] - o[1]) * d[1] + (tmp[2] - o[2]) * d[2]) * S * k + oy * k;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    if (cat.chiusa) g.closePath();
  }
  function settore(g, k) { const R = P.prof * S * k; g.beginPath(); g.moveTo(ox * k, oy * k); g.arc(ox * k, oy * k, R, Math.PI / 2 - MEZZO, Math.PI / 2 + MEZZO); g.closePath(); }
  function speculare(lumi, cat, c) {
    const p = cat.p, o = P.o, u = P.u, d = P.d, k = 0.5; let px = 0, py = 0;
    for (let j=0;j<p.length/3+(cat.chiusa ? 1 : 0);j++) {
      const i=3*j%p.length;
      tmp[0]=p[i]; tmp[1]=p[i+1]; tmp[2]=p[i+2];
      const x = ((tmp[0] - o[0]) * u[0] + (tmp[1] - o[1]) * u[1] + (tmp[2] - o[2]) * u[2]) * S * k + ox * k, y = ((tmp[0] - o[0]) * d[0] + (tmp[1] - o[1]) * d[1] + (tmp[2] - o[2]) * d[2]) * S * k + oy * k;
      if (j) {
        const sx = x - px, sy = y - py, rx = (x + px) / 2 - ox * k, ry = (y + py) / 2 - oy * k, ls = Math.hypot(sx, sy), lr = Math.hypot(rx, ry);
        if (ls > 1e-6 && lr > 1e-6) { const sen = Math.abs(sx * ry - sy * rx) / (ls * lr), b = sen > 0.8 ? 2 : sen > 0.45 ? 1 : 0; lumi[b].moveTo(px, py); lumi[b].lineTo(x, y); }
      }
      px = x; py = y;
    }
  }
  /* Ombre acustiche delle coste: per ogni direzione del settore, la profondità della prima superficie ossea nel piano. */
  const NB = 240; let ombre = null, penombra = null;
  function calcolaOmbre() {
    ombre = null; if (!ossaM.length || !P) return;
    const r = new Float32Array(NB).fill(1e9);
    const polare = (p, i) => { const w = [p[i] - P.o[0], p[i + 1] - P.o[1], p[i + 2] - P.o[2]], x = dot(w, P.u), y = dot(w, P.d); return [Math.atan2(x, y), Math.hypot(x, y), y]; };
    const lmax = 1.0 * G.Tr.cm;
    for (const m of ossaM) for (const ch of taglia(m, P.o, P.n, true)) {
      const p = ch.p, n = p.length / 3, chiudi = ch.chiusa ? n : n - 1;
      for (let s = 0; s < chiudi; s++) {          // ogni segmento del contorno osseo copre tutte le direzioni fra i suoi estremi
        const A = polare(p, s * 3), B = polare(p, ((s + 1) % n) * 3); if (A[2] <= 0 || B[2] <= 0) continue;
        if (Math.hypot(p[s * 3] - p[((s + 1) % n) * 3], p[s * 3 + 1] - p[((s + 1) % n) * 3 + 1], p[s * 3 + 2] - p[((s + 1) % n) * 3 + 2]) > lmax) continue;
        let b0 = Math.floor((A[0] + MEZZO) / (2 * MEZZO) * NB), b1 = Math.floor((B[0] + MEZZO) / (2 * MEZZO) * NB);
        let rA = A[1], rB = B[1]; if (b0 > b1) { [b0,b1]=[b1,b0]; [rA,rB]=[rB,rA]; }
        for (let b = Math.max(0, b0); b <= Math.min(NB - 1, b1); b++) { const t = b1 > b0 ? (b - b0) / (b1 - b0) : 0, rr = rA + (rB - rA) * t; if (rr < r[b]) r[b] = rr; }
      }
    }
    ombre = r;
  }
  function ritagliaFinestra(g) {
    g.beginPath(); g.moveTo(ox,oy);
    for(let i=0;i<NB;i++) {
      const r=Math.min(P.prof,ombre[i])*S;
      for(const j of [i,i+1]) {
        const a=-MEZZO+2*MEZZO*j/NB;
        g.lineTo(ox+r*Math.sin(a),oy+r*Math.cos(a));
      }
    }
    g.closePath(); g.clip();
  }
  function ombraAcustica(w,h,k){
    const sk=S*k;
    if(penombra && penombra.raggi===ombre && penombra.scala===sk && penombra.tela.width===w && penombra.tela.height===h)return penombra.tela;
    const tela=penombra?.tela || document.createElement('canvas');
    tela.width=w;tela.height=h;
    const g=tela.getContext('2d'),img=g.createImageData(w,h),data=img.data;
    const nr=192,table=root.ISO_ECO_BMODE_CORE.trasmissioneOssea(ombre,P.prof,.26*G.Tr.cm,nr);
    data.fill(255);
    for(let y=0;y<h;y++){
      const dy=y+.5-oy*k;if(dy<=0)continue;
      const span=Math.min(dy,Math.sqrt(Math.max(0,(P.prof*sk)**2-dy*dy)));
      const min=Math.max(0,Math.floor(ox*k-span)),max=Math.min(w,Math.ceil(ox*k+span));
      for(let x=min;x<max;x++){
        const dx=x+.5-ox*k,depth=Math.min(nr-1,Math.floor(Math.hypot(dx,dy)*nr/(P.prof*sk)));
        const b=Math.min(NB-1,Math.max(0,Math.floor((Math.atan2(dx,dy)+MEZZO)*NB/(2*MEZZO))));
        const a=table[depth*NB+b],offset=4*(y*w+x);
        data[offset]=data[offset+1]=data[offset+2]=a;
      }
    }
    g.putImageData(img,0,0);penombra={raggi:ombre,scala:sk,tela};return tela;
  }
  function disegnaOmbre(g, k) {
    if (!ombre) return; const cx = g, OX = ox * k, OY = oy * k, S0 = S * k;
    cx.save();cx.globalCompositeOperation='multiply';
    cx.drawImage(ombraAcustica(cx.canvas.width,cx.canvas.height,k),0,0);cx.restore();
    for (let b = 0; b < NB; ) {
      if (ombre[b] > 1e8) { b++; continue; }
      let e = b; while (e + 1 < NB && ombre[e + 1] < 1e8 && Math.abs(ombre[e + 1] - ombre[e]) < 0.6 * G.Tr.cm) e++;
      const polar = (t, rr) => [OX + Math.sin(t) * rr, OY + Math.cos(t) * rr];
      /* superficie ossea brillante, poi ombra che si allarga verso il fondo */
      const ang = j => -MEZZO + 2 * MEZZO * j / NB;
      cx.beginPath(); for (let j = b; j <= e + 1; j++) { const pnt = polar(ang(j), ombre[Math.min(j, e)] * S0); if (j === b) cx.moveTo(pnt[0], pnt[1]); else cx.lineTo(pnt[0], pnt[1]); }
      cx.strokeStyle = 'rgb(235,235,235)'; cx.lineWidth = Math.max(1.2, 0.18 * G.Tr.cm * S0); cx.stroke();
      b = e + 1;
    }
  }
  function disegna() {
    if (!P) return;
    const c = contrazione(fase) * contr, w2 = masc.width, h2 = masc.height;
    aggiornaTessuti(c); aggiornaValvole(c);
    mx.setTransform(1, 0, 0, 1, 0, 0); mx.globalCompositeOperation = 'source-over'; mx.fillStyle = 'rgb(40,40,40)'; mx.fillRect(0, 0, w2, h2);
    mx.lineJoin = 'round';
    {   /* campo vicino: parete toracica (circa 1,5 cm), o fegato nella finestra sottocostale */
      const cm = G.Tr.cm * S * 0.5, r = 1.6 * cm;
      const gr = mx.createRadialGradient(ox * 0.5, oy * 0.5, 0, ox * 0.5, oy * 0.5, r); gr.addColorStop(0, 'rgb(95,95,95)'); gr.addColorStop(0.85, 'rgb(55,55,55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      mx.fillStyle = gr; mx.beginPath(); mx.moveTo(ox * 0.5, oy * 0.5); mx.arc(ox * 0.5, oy * 0.5, r, Math.PI / 2 - MEZZO, Math.PI / 2 + MEZZO); mx.closePath(); mx.fill();
    }
    // Ogni segmento epatico occupa un volume proprio. Un segmento vicino
    // non può cancellarlo per effetto del verso arbitrario dei suoi contorni.
    mx.fillStyle='rgb(137,137,137)';
    for(const contorni of taglioFegato)if(contorni.length){
      mx.beginPath();for(const ch of contorni)traccia(mx,ch,c,.5);
      mx.fill('evenodd');
    }
    pareti(c);
    mx.drawImage(pm, 0, 0, w2, h2);
    /* Riflessione speculare: un'interfaccia perpendicolare al fascio rimanda molta energia alla sonda (bordo brillante),
       una parallela quasi nulla (perdita di segnale, tipica della parete laterale in quattro camere). */
    const lumi = [new Path2D(), new Path2D(), new Path2D()];
    for (const s of sezione) {
      if (s.tipo === 'valv') continue;   // le valvole sono ricostruite e animate più sotto
      // Nel VS ispessito il bordo è quello del nuovo volume, già tracciato in pareti().
      if (G.q.ipert && /^Left ventricle/.test(s.nome)) continue;
      if (s.tipo !== 'cor') for (const cat of s.catene) speculare(lumi, cat, c);
    }
    mx.lineCap = 'round';
    [['rgba(170,170,170,.35)', 0.7], ['rgba(205,205,205,.75)', 0.9], ['rgba(245,245,245,1)', 1.4]].forEach(([col, lw], i) => { mx.strokeStyle = col; mx.lineWidth = lw; mx.stroke(lumi[i]); });
    mx.lineCap = 'butt';
    // Il tratto di Canvas è simmetrico e invaderebbe il sangue con mezzo
    // spessore. Deposita l'eco sul lato tissutale prima della risposta acustica.
    // I lembi attraversano realmente il lume e vengono sovrapposti dopo.
    mx.drawImage(lumeNetto,0,0);
    disegnaValvole(c, 0.5);
    if (coste) disegnaOmbre(mx, 0.5);      // coste: superficie brillante e ombra acustica, sotto la grana (disattivabile per studiare l'anatomia)
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H);
    cx.save(); settore(cx, 1); cx.clip();
    cx.imageSmoothingEnabled = true;
    if (nuovoBmode && bmode) {
      const r = bmode.render(masc, { G, P, fase, contr: c, ox: ox * .5, oy: oy * .5, scala: S * .5, gammaDb, gain: guadagno * 2, focus: fuoco, riverbero, tgc: Array.from(tgc), geometryKey: [idVista, idQuadro, MEZZO, coste, lesione && lesione.id, grado] });
      cx.drawImage(r.canvas, 0, 0, W, H);
      $('#ecoMotoreStato').textContent = r.motore + (r.motore === 'WebGL2' ? '' : ' · risoluzione ridotta') + (r.mancati > 0 ? ' · inversione non convergente in ' + r.mancati + ' campioni' : '');
    } else {
    cx.drawImage(masc, 0, 0, W, H);
    if (guadagno > 0) { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = guadagno / 12; cx.drawImage(masc, 0, 0, W, H); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; }
    {   /* risoluzione laterale che peggiora con la profondità: in campo lontano si sovrappone una copia sfocata */
      if (!sfoc) { sfoc = document.createElement('canvas'); }
      const sw = Math.max(8, Math.round(masc.width / 4)), sh = Math.max(8, Math.round(masc.height / 4)); if (sfoc.width !== sw || sfoc.height !== sh) { sfoc.width = sw; sfoc.height = sh; }
      const sg = sfoc.getContext('2d'); sg.imageSmoothingEnabled = true; sg.drawImage(masc, 0, 0, sw, sh);
      const radius=P.prof*S*sw/W, x=ox*sw/W,y=oy*sh/H;
      const blend=sg.createRadialGradient(x,y,0,x,y,radius);
      blend.addColorStop(0,'transparent');blend.addColorStop(.35,'transparent');blend.addColorStop(1,'#fff');
      sg.globalCompositeOperation='destination-in';sg.fillStyle=blend;sg.fillRect(0,0,sw,sh);sg.globalCompositeOperation='source-over';
      cx.save();
      cx.globalAlpha = 0.55; cx.drawImage(sfoc, 0, 0, W, H); cx.globalAlpha = 1; cx.restore();
    }
    cx.globalCompositeOperation = 'multiply'; cx.drawImage(tessitura(c), 0, 0, W, H);
    const gr = cx.createRadialGradient(ox, oy, 0, ox, oy, P.prof * S); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#e2e2e2'); gr.addColorStop(1, '#9a9a9a'); cx.fillStyle = gr; cx.fillRect(0, 0, W, H);
    cx.globalCompositeOperation = 'source-over';
    const vic = cx.createRadialGradient(ox, oy, 0, ox, oy, 26); vic.addColorStop(0, 'rgba(230,230,230,.9)'); vic.addColorStop(1, 'rgba(230,230,230,0)'); cx.fillStyle = vic; cx.fillRect(ox - 30, oy - 4, 60, 34);
    if (guadagno < 0) { cx.fillStyle = 'rgba(0,0,0,' + (-guadagno / 13) + ')'; cx.fillRect(0, 0, W, H); }
    }
    cx.globalCompositeOperation='source-over';
    if (colore || consoleEco.mask()) disegnaColore(c);
    if (consoleEco.contours() || consoleEco.highlight() || consoleEco.audit()) contorniDiagnostici(c);

    if(contatto<100){
      cx.fillStyle='rgba(0,0,0,'+(1-(contatto/100)**1.5)+')';cx.fillRect(0,0,W,H);
    }
    cx.restore(); cx.globalCompositeOperation = 'source-over';
    if (mmodo && !pausa) campionaMM(dtUltimo);      // prima delle sovrimpressioni: si campiona solo l'immagine
    if (doppler && !pausa) campionaCW(dtUltimo);
    if(contatto>=35&&consoleEco.materiali())disegnaMateriali();
    disegnaMisure(); simpson.disegna(cx,aPx); if (mmodo || doppler) lineaM();
    /* scala di profondità: una tacca ogni decimo della profondità */
    const px = Math.max(11, Math.round(W / 58)), cmS = G.Tr.cm * S, profCm = P.prof / G.Tr.cm;
    cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 1; cx.beginPath();
    for (let i = 1; i <= profCm; i++) { const y = oy + i * cmS, l = i % 5 === 0 ? 9 : 4; cx.moveTo(W - 14, y); cx.lineTo(W - 14 - l, y); } cx.stroke();
    cx.font = '500 ' + Math.round(px * 0.85) + 'px system-ui,sans-serif'; cx.fillStyle = 'rgba(255,255,255,.6)'; cx.textAlign = 'right'; cx.textBaseline = 'middle';
    for (let i = 5; i <= profCm; i += 5) cx.fillText(String(i), W - 26, oy + i * cmS);
    cx.textBaseline = 'top'; cx.fillText('Profondità ' + profCm.toFixed(0) + ' cm', W - 10, 8 + px * 1.4);
    if(!bedside&&contatto>=35) { const fe = frazione(contr, G.q.acin); cx.textAlign = 'left'; cx.fillStyle = 'rgba(255,217,94,.9)'; cx.fillText('FE simulata ≈ ' + Math.round(fe * 100) + '% · ' + classeFE(fe), 10, 8 + px * 1.4);
      if (G.q.vers) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillText('Versamento ' + G.q.vers + ' mm', 10, 8 + px * 2.7); } }
    cx.font = '600 ' + px + 'px system-ui,-apple-system,sans-serif'; cx.textBaseline = 'top'; cx.fillStyle = 'rgba(255,255,255,.85)';
    const v = VISTE.find(x => x.id === idVista); cx.textAlign = 'left'; cx.fillText(allineata ? v.nome : 'Sonda libera · bersaglio ' + v.breve, 10, 8);
    cx.textAlign = 'right'; cx.textBaseline = 'top'; cx.fillText(Math.round(fc) + '/min', W - 10, 8);
    /* repere dello schermo */
    cx.beginPath(); cx.arc(ox + Math.sin(MEZZO) * 26 + 10, oy + 4, 4, 0, 7); cx.fillStyle = '#6fd3ff'; cx.fill();
    if (etichette&&contatto>=35) scritte(c, px);
    if (colore){
      const b=root.EcoColor.box(colorSettings);cx.save();cx.strokeStyle='#78acb7';cx.lineWidth=1;cx.setLineDash([4,4]);
      cx.strokeRect(b.x*W,b.y*H,b.w*W,b.h*H);
      if(tela.classList.contains('eco-editing')){cx.fillStyle='#88e4d0';cx.fillRect((b.x+b.w)*W-5,(b.y+b.h)*H-5,10,10);}
      cx.restore();barraColore(px);
    }
    if(!bedside)ecg(px);
    if(consoleEco.ideal())pianoIdeale(c);
    consoleEco.update(poseUI());
    aggiornaVettori3D();
    studio.disegna({P,G,c,fase,les:lesione,valvole:valvoleAttuali,lembi:superfici,
      get parti() { return materiali.map(x=>x.campo.aggiorna(c)).concat(superfici.flat()); }});
  }
  // Campi distinti per la materia, il sangue e la sagoma destinata al solo pericardio.
  const pm = document.createElement('canvas'), px2 = pm.getContext('2d', {willReadFrequently:true});
  const lumeNetto=document.createElement('canvas'),lumeCtx=lumeNetto.getContext('2d');
  let buf=null, sangue=null, sil=null, per=null, epicardio=null, immagineLume=null;
  /* erosione binaria con elemento quasi circolare: trasformata di distanza chamfer 3-4 (due passate) */
  let dt = null;
  function erosione(b, w, h, R) {
    if (R <= 0) return; const n = w * h; if (!dt || dt.length !== n) dt = new Uint16Array(n);
    const MAX = 65000;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      if (!b[i]) { dt[i] = 0; continue; }
      let d = MAX;
      if (x > 0) d = Math.min(d, dt[i - 1] + 3);
      if (y > 0) { d = Math.min(d, dt[i - w] + 3); if (x > 0) d = Math.min(d, dt[i - w - 1] + 4); if (x < w - 1) d = Math.min(d, dt[i - w + 1] + 4); }
      dt[i] = d;
    }
    for (let y = h - 1, i = n - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) {
      if (!b[i]) continue; let d = dt[i];
      if (x < w - 1) d = Math.min(d, dt[i + 1] + 3);
      if (y < h - 1) { d = Math.min(d, dt[i + w] + 3); if (x < w - 1) d = Math.min(d, dt[i + w + 1] + 4); if (x > 0) d = Math.min(d, dt[i + w - 1] + 4); }
      dt[i] = d;
    }
    const lim = 3 * R; for (let i = 0; i < n; i++) if (b[i] && dt[i] <= lim) b[i] = 0;
  }
  function dilatazione(b, w, h, R) { if (R <= 0) return; for (let i = 0; i < b.length; i++) b[i] = b[i] ? 0 : 1; erosione(b, w, h, R); for (let i = 0; i < b.length; i++) b[i] = b[i] ? 0 : 1; }
  function pareti(c) {
    const k=.5, w=masc.width, h=masc.height;
    if (pm.width !== w || pm.height !== h) { pm.width = w; pm.height = h; buf = null; }
    const n=w*h, sk=S*k;
    if (!buf || buf.length!==n) {
      buf=new Uint8Array(n); sangue=new Uint8Array(n); sil=new Uint8Array(n);
      per=new Uint8Array(n); epicardio=new Uint8Array(n);
      lumeNetto.width=w;lumeNetto.height=h;immagineLume=lumeCtx.createImageData(w,h);
    }
    buf.fill(0); sangue.fill(0);
    const spessoreVS=(G.q.ipert||0)*G.Tr.cm;
    if(spessoreVS && !volumeVS){
      const vs=M.find(m=>/^Left ventricle/.test(m.nome));
      if(vs)volumeVS=root.EcoVolume.costruisci([vs],.08*G.Tr.cm,{endocardio:true});
    }
    const mondo=[0,0,0], cur=[0,0,0], f=[0,0,0];
    function riferimento(x,y,out){
      for(let j=0;j<3;j++)out[j]=mondo[j]=P.o[j]+(x+.5-ox*k)/sk*P.u[j]+(y+.5-oy*k)/sk*P.d[j];
      if(!c && !G.q.dil)return;
      for(let it=0;it<14;it++){
        deforma(G,out,c,f);
        const dx=mondo[0]-f[0],dy=mondo[1]-f[1],dz=mondo[2]-f[2];
        out[0]+=dx;out[1]+=dy;out[2]+=dz;
        if(dx*dx+dy*dy+dz*dz<1e-8)break;
      }
    }
    const next=[0,0,0],halo=.3*G.L+((G.q.vers||0)/10+.22)*G.Tr.cm;
    // Campiona anche oltre il settore visibile: il bordo del fascio non
    // deve diventare una superficie pericardica nella dilatazione successiva.
    for(let y=0;y<h;y++){
      const d=(y+.5-oy*k)/sk;
      if(d < -halo || d>P.prof+halo)continue;
      const r=P.prof+halo;
      const extent=Math.min(Math.max(0,d)*Math.tan(MEZZO)+2*halo,Math.sqrt(Math.max(0,r*r-d*d)))*sk;
      const left=Math.max(0,Math.floor(ox*k-extent)-1),end=Math.min(w,Math.ceil(ox*k+extent)+1);
      riferimento(left,y,cur);
      for(let x=left;x<end;){
        const step=Math.min(3,end-x);riferimento(x+step,y,next);
        for(let j=0;j<step;j++){
          const t=j/step,i=y*w+x+j;
          const vx=cur[0]+t*(next[0]-cur[0]),vy=cur[1]+t*(next[1]-cur[1]),vz=cur[2]+t*(next[2]-cur[2]);
          let materiale=volumeEco.campiona(vx,vy,vz);
          if(spessoreVS && materiale===root.EcoVolume.SANGUE && volumeVS?.ispessito(vx,vy,vz,spessoreVS))
            materiale=root.EcoVolume.PARETE;
          buf[i]=Number(materiale===root.EcoVolume.PARETE);
          sangue[i]=Number(materiale===root.EcoVolume.SANGUE);
        }
        cur[0]=next[0];cur[1]=next[1];cur[2]=next[2];x+=step;
      }
    }
    // L'aorta ha una sola superficie. Rendi la sola interfaccia nel suo piano.
    px2.setTransform(1,0,0,1,0,0);px2.clearRect(0,0,w,h);
    px2.strokeStyle='#fff';px2.fillStyle='#fff';px2.lineJoin='round';px2.lineCap='round';px2.lineWidth=1;
    px2.beginPath();
    for(const s of sezione)if(root.EcoVolume.superficieAortica(s.nome))
      for(const ch of s.catene)traccia(px2,ch,c,k);
    px2.stroke();
    for(const s of sezione)if(s.tipo==='pap'){
      px2.beginPath();for(const ch of s.catene)if(ch.chiusa)traccia(px2,ch,c,k);
      px2.fill('evenodd');
      px2.beginPath();for(const ch of s.catene)if(!ch.chiusa)traccia(px2,ch,c,k);
      px2.stroke();
    }
    const im=px2.getImageData(0,0,w,h),D=im.data;
    for(let i=0;i<n;i++)if(D[i*4+3]>100)buf[i]=1;
    const cmK = G.Tr.cm * S * k, Q = G.q;
    /* sagoma del cuore (chiusura ampia: riempie le cavità), poi pericardio a distanza «versamento» */
    for(let i=0;i<n;i++){
      if(buf[i])sangue[i]=0;
      sil[i]=buf[i] || sangue[i];
    }
    const Rb=Math.round(.3*G.L*sk);
    dilatazione(sil,w,h,Rb);erosione(sil,w,h,Rb);epicardio.set(sil);
    const e = Math.round((Q.vers || 0) / 10 * cmK), t = Math.max(1, Math.round(0.22 * cmK));
    per.set(sil); dilatazione(per, w, h, e + t); if (e > 0) dilatazione(sil, w, h, e);
    // La riflessione pericardica segue la superficie delle camere. Estenderla
    // alla cava o ai rami dell’arco produce un secondo contorno vasale spurio.
    px2.fillStyle='#000';px2.fillRect(0,0,w,h);
    px2.strokeStyle='#fff';px2.lineWidth=2*(e+t+2);px2.beginPath();
    for(const part of sezione)if(part.tipo==='mio' || part.tipo==='atrio')
      for(const chain of part.catene)traccia(px2,chain,c,k);
    px2.stroke();
    const bordoCardiaco=px2.getImageData(0,0,w,h).data;
    /* livelli d'eco: bordo del miocardio più brillante (interfaccia sangue-tessuto), miocardio, pericardio,
       tessuti attorno al cuore a bassa intensità; sangue e versamento neri */
    for (let i = 0; i < n; i++) {
      let v;
      if (buf[i]) {
        // Non considerare il pixel finale di una riga adiacente al primo della successiva.
        // Ai margini del canvas i vicini fuori immagine sono tessuto non campionato, non un foro.
        const x = i % w, y = (i / w) | 0;
        const bordo = (x > 0 && !buf[i - 1]) || (x + 1 < w && !buf[i + 1]) ||
          (y > 0 && !buf[i - w]) || (y + 1 < h && !buf[i + w]);
        v = bordo ? 170 : 128;
      }
      else v = !sangue[i] && per[i] && !sil[i] && bordoCardiaco[i*4]>60 ? 205 : 0;
      const versamento=e>0 && sil[i] && !epicardio[i] && bordoCardiaco[i*4]>60;
      D[i*4]=D[i*4+1]=D[i*4+2]=v;
      D[i*4+3]=buf[i] || sangue[i] || v || versamento ? 255 : 0;
      immagineLume.data[i*4+3]=sangue[i]?255:0;

    }
    px2.putImageData(im, 0, 0); lumeCtx.putImageData(immagineLume,0,0);
  }
  const mappaMateriali=document.createElement('canvas'), mappaCtx=mappaMateriali.getContext('2d');
  let pixelMateriali;
  function disegnaMateriali(){
    if(!pixelMateriali || mappaMateriali.width!==pm.width || mappaMateriali.height!==pm.height){
      mappaMateriali.width=pm.width;mappaMateriali.height=pm.height;
      pixelMateriali=mappaCtx.createImageData(pm.width,pm.height);
    }
    const dati=pixelMateriali.data;
    for(let i=0;i<buf.length;i++){
      const k=i*4;
      dati[k]=buf[i]?238:65;dati[k+1]=buf[i]?171:186;dati[k+2]=buf[i]?80:202;
      dati[k+3]=buf[i]?136:sangue[i]?106:0;
    }
    mappaCtx.putImageData(pixelMateriali,0,0);
    // I lembi attraversano il sangue: conserva qui la loro interfaccia originale.
    mappaCtx.save();mappaCtx.globalCompositeOperation='destination-out';
    disegnaValvole(contrazione(fase)*contr,.5,mappaCtx);mappaCtx.restore();
    cx.save();settore(cx,1);cx.clip();if(coste && ombre)ritagliaFinestra(cx);
    cx.imageSmoothingEnabled=false;cx.drawImage(mappaMateriali,0,0,W,H);cx.restore();
  }
  function disegnaValvole(c,k,g=mx) {
    g.strokeStyle='rgb(242,242,242)'; g.lineCap='round';
    for (const {catene,spessore} of tagliValvole) {
      g.lineWidth=1.4*spessore; g.beginPath();
      for (const cat of catene) traccia(g,cat,c,k);
      g.stroke();
    }
    g.lineCap='butt';
  }
  function scritte(c, px) {
    cx.font = '700 ' + Math.round(px * 1.05) + 'px system-ui,-apple-system,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    for (const [t, u, d] of posEt) {
      const x=ox+u*S, y=oy+d*S;
      const mx=Math.floor(x*pm.width/W),my=Math.floor(y*pm.height/H),pixel=my*pm.width+mx;
      if(mx<0||my<0||mx>=pm.width||my>=pm.height||!sangue[pixel])continue;
      if (!sezioni.visibile(u,d,P,MEZZO,coste && ombre)) continue;
      cx.lineWidth = 3; cx.strokeStyle = 'rgba(0,0,0,.8)'; cx.strokeText(t, x, y); cx.fillStyle = '#ffd95e'; cx.fillText(t, x, y);
    }
  }
  function onda(f) {   // tracciato schematico, fase 0 = R
    const g = (m, s, a) => a * Math.exp(-((f - m) * (f - m)) / (2 * s * s)), h = (m, s, a) => a * Math.exp(-((f - 1 - m) * (f - 1 - m)) / (2 * s * s));
    return g(0, 0.008, 1) + g(-0.022, 0.007, -0.12) + h(-0.022, 0.007, -0.12) + g(0.024, 0.008, -0.22) + g(0.30, 0.045, 0.3) + g(0.88, 0.022, 0.12) + h(0, 0.008, 1);
  }
  function ecg(px) {
    const x0 = 10, w = Math.min(W * 0.42, 300), y0 = H - 16, a = 22;
    cx.strokeStyle = '#59e39a'; cx.lineWidth = 1.4; cx.beginPath();
    for (let i = 0; i <= w; i += 2) { const f = (((i / w) * 2) % 1); const y = y0 - onda(f) * a; if (i === 0) cx.moveTo(x0 + i, y); else cx.lineTo(x0 + i, y); } cx.stroke();
    const xm = x0 + (fase / 2) * w; cx.strokeStyle = 'rgba(255,255,255,.8)'; cx.beginPath(); cx.moveTo(xm, y0 - a - 4); cx.lineTo(xm, y0 + 6); cx.stroke();
    cx.font = '600 ' + Math.round(px * 0.85) + 'px system-ui,sans-serif'; cx.textAlign = 'left'; cx.textBaseline = 'bottom'; cx.fillStyle = 'rgba(255,255,255,.7)';
    cx.fillText(fase > 0.04 && fase < 0.42 ? 'SISTOLE' : 'DIASTOLE', x0 + w + 10, y0 + 4);
  }

  /* ----- localizzatore 3D ----- */
  function crea3d(gltf) {
    const c = $('#eco3d'); r3 = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true }); r3.setPixelRatio(Math.min(root.devicePixelRatio || 1, 1.5));
    scena = new T.Scene(); cam = new T.PerspectiveCamera(30, 1, 0.1, 100);
    scena.add(new T.AmbientLight(0xffffff, 0.7)); const l = new T.DirectionalLight(0xffffff, 0.95); l.position.set(2, 4, 5); scena.add(l);
    const l2 = new T.DirectionalLight(0xbfd4ff, 0.35); l2.position.set(-3, 1, -2); scena.add(l2);
    r3.outputEncoding = T.sRGBEncoding;
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      const mesh=M.find(m=>m.nome===(o.userData.sourceName || o.name.replace(/_/g,' ')));
      if (mesh && mesh.tipo==='valv') { o.visible=false; return; }
      if (mesh) {
        mesh.oggetto=o;
        // L'esportatore salva le coordinate registrate senza trasformazioni nodali.
        const g=new T.BufferGeometry();
        mesh.attributo3d=new T.BufferAttribute(new Float32Array(mesh.pos),3).setUsage(T.DynamicDrawUsage);
        g.setAttribute('position',mesh.attributo3d); g.setIndex(new T.BufferAttribute(mesh.tri,1));
        o.geometry=g; o.frustumCulled=false;
      }
      o.geometry.computeVertexNormals();
      o.material = new T.MeshLambertMaterial({ color: root.ISO_ECO_ANATOMIA.colore(o.userData.sourceName || o.name, o.userData.layer), side: T.DoubleSide });
      o.material.color.convertSRGBToLinear();
    });
    scena.add(gltf.scene); scena.add(corpo());
    const materialeLembi=new T.MeshBasicMaterial({color:0xe6c2a4,side:T.DoubleSide});
    for (const leaves of superfici) for (const leaf of leaves) {
      const geometry=new T.BufferGeometry();
      leaf.attributo3d=new T.BufferAttribute(leaf.pos,3).setUsage(T.DynamicDrawUsage);
      geometry.setAttribute('position',leaf.attributo3d); geometry.setIndex(new T.BufferAttribute(leaf.tri,1));
      const surface=new T.Mesh(geometry,materialeLembi); surface.frustumCulled=false; scena.add(surface);
    }
    ventaglio = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x6fd3ff, transparent: true, opacity: 0.38, side: T.DoubleSide, depthWrite: false }));
    scena.add(ventaglio);
    sonda3 = sonda(G.Tr.cm, false); scena.add(sonda3); sondaG = sonda(G.Tr.cm, true); sondaG.traverse(o => { o.renderOrder = 20; }); scena.add(sondaG);
    bersaglio = new T.Vector3().fromArray(add(G.Tr.hc, [-1 * G.Tr.cm, 0, 0])); raggio = 84 * G.Tr.cm;
    inquadra();
    /* maniglie: la presa scivola sulla cute, l'anello ruota, la coda inclina; fuori dalla sonda si gira la vista */
    const rc = new T.Raycaster(), ndc = new T.Vector2(), punti = new Map(); let modo = null, ult = null, dist0 = 0, r0 = 0, presaAng = null, scarto = [0,0], inizioCute = null, posaIniziale=null;
    const raggioDa = (e, offset = [0,0]) => { const b = c.getBoundingClientRect(); ndc.set((e.clientX + offset[0] - b.left) / b.width * 2 - 1, -((e.clientY + offset[1] - b.top) / b.height) * 2 + 1); rc.setFromCamera(ndc, cam); return rc.ray; };
    // Al margine del profilo la semiretta può mancare il torace. Continua
    // sul piano tangente del contatto iniziale, poi riproietta sulla cute.
    function cutePuntata(ray,base){
      const ro=ray.origin.toArray(),rd=ray.direction.toArray();
      const hit=suPelle(G.Tr,ro,rd);
      if(hit)return hit;
      const T=G.Tr,n=normalePelle(T,base),den=dot(n,rd);
      if(Math.abs(den)<.08)return null;
      const dist=dot(n,sub(base,ro))/den;
      if(dist<0)return null;
      const near=add(ro,mul(rd,dist)),angle=Math.atan2((near[0]-T.x0)/T.a,(near[2]-T.zc)/T.b);
      return [T.x0+T.a*Math.sin(angle),Math.max(T.basso,Math.min(T.giugulo+2*T.cm,near[1])),T.zc+T.b*Math.cos(angle)];
    }
    const colpisci = e => {
      raggioDa(e); const h = rc.intersectObject(sonda3, true)[0];
      if (h) { let o = h.object; while (o && !o.name) o = o.parent; return o && o.name ? o.name : 'presa'; }
      const b = c.getBoundingClientRect(), q = new T.Vector3().fromArray(P.o).project(cam), sx = (q.x + 1) / 2 * b.width + b.left, sy = (1 - q.y) / 2 * b.height + b.top;
      return Math.hypot(e.clientX - sx, e.clientY - sy) < 46 ? 'presa' : 'orbita';      // tocco vicino alla sonda: la si afferra
    };
    c.addEventListener('pointerdown', e => {
      e.preventDefault();
      if(G && sporcoP){aggiorna();sporcoP=false;revision++;}
      c.setPointerCapture(e.pointerId); punti.set(e.pointerId, [e.clientX, e.clientY]);
      if (punti.size >= 2) { const [a, b] = [...punti.values()]; dist0 = Math.hypot(a[0] - b[0], a[1] - b[1]); r0 = raggio; modo = 'zoom'; return; }
      const scelta = $('#ecoManovra').value;
      modo = G && P ? (scelta === 'auto' ? colpisci(e) : scelta) : 'orbita';
      if (modo==='presa') {
        const b=c.getBoundingClientRect(), tip=new T.Vector3().fromArray(P.o).project(cam);
        scarto=[b.left+(1+tip.x)*b.width/2-e.clientX,b.top+(1-tip.y)*b.height/2-e.clientY];
        const r=raggioDa(e,scarto); posaIniziale=posa; inizioCute=cutePuntata(r,posaIniziale.o);
      }
      presaAng = iniziaAngoli(e.clientX, e.clientY); ult = [e.clientX, e.clientY]; c.classList.toggle('presa', modo !== 'orbita');
    });
    c.addEventListener('pointermove', e => {
      if (!punti.has(e.pointerId)) return; punti.set(e.pointerId, [e.clientX, e.clientY]);
      if (modo === 'zoom' && punti.size === 2) { const [a, b] = [...punti.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); raggio = Math.max(25 * G.Tr.cm, Math.min(110 * G.Tr.cm, r0 * dist0 / Math.max(10, d))); sporco3d = true; return; }
      if (!ult) return; const dx = e.clientX - ult[0], dy = e.clientY - ult[1]; ult = [e.clientX, e.clientY];
      if (modo === 'orbita') { az -= dx * 0.01; el = Math.max(-1.3, Math.min(1.3, el + dy * 0.01)); sporco3d = true; }
      else if (modo === 'presa' && (dx || dy)) { const ry = raggioDa(e,scarto), p = cutePuntata(ry,posaIniziale.o); if (p && inizioCute) { posa = scivola(G.Tr,posaIniziale,contattoRelativo(G.Tr,posaIniziale.o,inizioCute,p)); mosso = true; sporcoP = true; } }
      else if (presaAng && ['anello', 'coda', 'fan', 'rock'].includes(modo)) trascinaAngoli(modo, presaAng, e.clientX, e.clientY);
    });
    const su = e => {
      if (!punti.delete(e.pointerId)) return;
      if (modo==='zoom' && punti.size===1) { modo='orbita'; ult=[...punti.values()][0]; }
      if (!punti.size) { modo=null; ult=null; }
      c.classList.toggle('presa', !!punti.size && modo!=='orbita');
    };
    c.addEventListener('pointerup', su); c.addEventListener('pointercancel', su);
    c.addEventListener('lostpointercapture', e => {
      if(!punti.has(e.pointerId))return;
      // Chrome può consegnare la perdita della presa precedente dopo il nuovo
      // pointerdown. Il pulsante ancora premuto mantiene la manovra in corso.
      if(e.buttons && c.isConnected){
        try{c.setPointerCapture(e.pointerId);}catch{}
      }else su(e);
    });
    root.addEventListener('pointerup',su);
    root.addEventListener('pointercancel',su);
    root.addEventListener('blur',()=>{punti.clear();modo=null;ult=null;c.classList.remove('presa');});
    c.addEventListener('wheel', e => { e.preventDefault(); raggio = Math.max(25 * G.Tr.cm, Math.min(110 * G.Tr.cm, raggio * (1 + e.deltaY * 0.001))); sporco3d = true; }, { passive: false });
    posaVentaglio();
  }
  function posa3(obj, Q) {
    obj.position.fromArray(Q.o);
    const y = mul(Q.d, -1), z = cross(Q.u, y), m = new T.Matrix4().makeBasis(new T.Vector3().fromArray(Q.u), new T.Vector3().fromArray(y), new T.Vector3().fromArray(z)); obj.quaternion.setFromRotationMatrix(m);
  }
  function posaVentaglio() {
    const v = [P.o[0], P.o[1], P.o[2]], n = 24, R = P.prof;
    for (let i = 0; i <= n; i++) { const a = -MEZZO + 2 * MEZZO * i / n, p = add(P.o, add(mul(P.d, Math.cos(a) * R), mul(P.u, Math.sin(a) * R))); v.push(p[0], p[1], p[2]); }
    const idx = []; for (let i = 1; i <= n; i++) idx.push(0, i, i + 1);
    const g = ventaglio.geometry; g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeBoundingSphere();
    posa3(sonda3, P); if (sondaG && bersP) posa3(sondaG, bersP);

  }
  /* Torace anatomico di Z-Anatomy (CC BY-SA 4.0), estratto dalla stessa scena del cuore con la stessa
     trasformazione: coste, cartilagini, sterno, vertebre, clavicole e scapole sono nella posizione reale. */
  const STRATI = {
    osso: { color: 0xeadfc8, opacity: 0.48, ordine: 1 }, vertebra: { color: 0xe2d6bd, opacity: 0.48, ordine: 1 },
    cartilagine: { color: 0xc9dde4, opacity: 0.35, ordine: 1 }, fegato: { color: 0x9b4b40, opacity: 0.55, ordine: 2 },
    diaframma: { color: 0xb0645a, opacity: 0.18, ordine: 3 }, polmone: { color: 0xf2b3b8, opacity: 0.14, ordine: 4 },
    pelle: { color: 0xb88a70, opacity: 0.12, ordine: 6 }
  };
  const gruppi = {}, visibili = { scheletro: true, pelle: true, polmone: false, fegato: true, diaframma: false };
  function corpo() {
    const g = new T.Group();
    new T.GLTFLoader().load(new URL('prototipo-cuore/torace-eco.glb', document.baseURI).href, gltf => {
      gltf.scene.traverse(o => {
        if (!o.isMesh) return; const k = (o.userData && o.userData.layer) || 'osso', st = STRATI[k] || STRATI.osso;
        o.geometry.computeVertexNormals();
        const scheletro = ['osso','vertebra','cartilagine'].includes(k);
        o.material = new T.MeshLambertMaterial({ color: st.color, transparent: true, opacity: st.opacity, depthWrite: false, side: scheletro ? T.FrontSide : T.DoubleSide });
        o.material.color.convertSRGBToLinear();
        if (scheletro) o.visible = visibili.scheletro;
        o.renderOrder = st.ordine; (gruppi[k] = gruppi[k] || []).push(o); if (k in visibili) o.visible = visibili[k];
        if ((scheletro || k === 'fegato') && o.geometry.index) {     // superfici ossee per le ombre acustiche
          o.updateMatrixWorld(true); const a = o.geometry.attributes.position, pos = new Float32Array(a.count * 3), v3 = new T.Vector3();
          for (let i = 0; i < a.count; i++) { v3.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pos[i * 3] = v3.x; pos[i * 3 + 1] = v3.y; pos[i * 3 + 2] = v3.z; }
          const mesh = salda(pos, o.geometry.index.array);
          if (k === 'fegato') fegatoM.push(mesh);
          else { scheletroM.push(mesh); if (k !== 'vertebra') ossaM.push(mesh); }
        }
      });
      vista.dataset.torace = '1'; revision++; profonditaAuto = null; g.add(gltf.scene); sporco3d = true; if (G) { G._fin = {}; bersP = null; if (!mosso) posa = null; aggiorna(); } else calcolaOmbre();   // con lo scheletro la sonda cerca lo spazio intercostale
    }, undefined, () => {});
    return g;
  }
  function strato(k, on) { visibili[k] = on; if (k === 'scheletro') for (const layer of ['osso','vertebra','cartilagine']) (gruppi[layer] || []).forEach(o => { o.visible = on; }); (gruppi[k] || []).forEach(o => { o.visible = on; }); if (k === 'polmone') (gruppi.diaframma || []).forEach(o => { o.visible = on; }); sporco3d = true; }
  /* sonda settoriale: impugnatura affusolata a sezione ellittica, lente nera, repere blu sul lato del marcatore,
     coda nera (maniglia per inclinare) e anello tratteggiato (maniglia per ruotare) */
  function sonda(cm, ghost) {
    const g = new T.Group(), mat = col => ghost ? new T.MeshBasicMaterial({ color: 0x5fdcff, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false }) : new T.MeshPhongMaterial({ color: col, shininess: 60, specular: 0x444444 });
    const prof = [[0, 0], [1.08, 0], [1.28, 0.3], [1.34, 1.1], [1.2, 2.5], [0.9, 4.3], [0.74, 6.1], [0.76, 7.3], [0.58, 8.1], [0, 8.3]].map(([r, y]) => new T.Vector2(r * cm, y * cm));
    const presa = new T.Group(); presa.name = 'presa'; g.add(presa);
    const corpo = new T.Mesh(new T.LatheGeometry(prof, 48), mat(0xf2f4f7)); corpo.scale.set(1.35, 1, 0.62); presa.add(corpo);
    const lente = new T.Mesh(new T.BoxGeometry(2.75 * cm, 0.28 * cm, 1.1 * cm), mat(0x1b1f26)); lente.position.y = 0.12 * cm; presa.add(lente);
    const rep = new T.Mesh(new T.BoxGeometry(0.22 * cm, 1.3 * cm, 0.55 * cm), ghost ? mat(0) : new T.MeshBasicMaterial({ color: 0x3aa8ff })); rep.position.set(1.78 * cm, 1.0 * cm, 0); presa.add(rep);
    const coda = new T.Group(); coda.name = 'coda'; g.add(coda);
    const ct = new T.Mesh(new T.CylinderGeometry(0.42 * cm, 0.55 * cm, 3 * cm, 20), mat(0x1b1f26)); ct.position.y = 9.7 * cm; coda.add(ct);
    const cv = new T.Mesh(new T.CylinderGeometry(0.28 * cm, 0.28 * cm, 6 * cm, 12), mat(0x23272e)); cv.position.y = 14 * cm; coda.add(cv);
    if (!ghost) {
      const an = new T.Group(); an.name = 'anello'; an.position.y = 4.4 * cm; g.add(an);
      const mt = new T.MeshBasicMaterial({ color: 0x3a7bff });
      for (let i = 0; i < 28; i += 2) { const a = i / 28 * 2 * Math.PI, d = new T.Mesh(new T.BoxGeometry(0.95 * cm, 0.34 * cm, 0.34 * cm), mt); d.position.set(Math.cos(a) * 3.1 * cm, 0, Math.sin(a) * 3.1 * cm); d.rotation.y = -a + Math.PI / 2; an.add(d); }
    }
    return g;
  }
  function inquadra() { if(bersaglio && G && P)bersaglio.fromArray(add(mul(G.Tr.hc,.62),mul(P.o,.38)));const v = idVista; az = v[0] === 'a' ? 0.85 : v === 'sub' ? 0.1 : 0.25; el = v === 'sub' ? -0.05 : 0.22; sporco3d = true; }
  let mappa2d=null, canvasMappa=null;
  function attivaDisegno2d(c) {
    return root.ISO_ECO_2D ? root.ISO_ECO_2D.crea(c, () => ({ G, P, M, apertura:2*MEZZO, ossa: visibili.scheletro ? scheletroM : [], bersP, fantasma, focus: names[consoleEco.highlight()], modo: $('#ecoManovra').value }), p => { posa = scivola(G.Tr, posa, p); mosso = true; sporcoP = sporco3d = true; }, iniziaAngoli, trascinaAngoli, contattoRelativo) : null;
  }
  function aggiornaComandiMappa() {
    const b=$('#ecoMappa');
    b.disabled=!r3 || !root.ISO_ECO_2D;b.textContent=local2d?'Localizzatore 2D':'Localizzatore 3D';
    b.setAttribute('aria-pressed',String(!!local2d));
    for(const x of vista.querySelectorAll('#ecoStrati [data-s]'))
      x.disabled=!!local2d && !['fantasma','scheletro'].includes(x.dataset.s);
    suggerimentoManovra();
  }
  $('#ecoMappa').addEventListener('click',()=>{
    if(!r3 || !root.ISO_ECO_2D)return;
    const webgl=r3.domElement;
    if(local2d){
      canvasMappa.id='ecoMappaInattiva';canvasMappa.hidden=true;
      webgl.id='eco3d';webgl.hidden=false;local2d=null;
    }else{
      webgl.id='ecoWebglInattivo';webgl.hidden=true;
      if(!canvasMappa){canvasMappa=document.createElement('canvas');webgl.after(canvasMappa);mappa2d=attivaDisegno2d(canvasMappa);}
      canvasMappa.id='eco3d';canvasMappa.hidden=false;local2d=mappa2d;
    }
    sporco3d=true;aggiornaComandiMappa();rendi3d();
  });
  function rendi3d() {
    if (local2d) { local2d.disegna(); sporco3d = false; return; }
    if (!r3) return; const c = r3.domElement, b = c.parentElement.getBoundingClientRect(), w = Math.max(120, Math.round(b.width)), h = Math.max(120, Math.round(b.height));
    if (c.width !== Math.round(w * r3.getPixelRatio()) || c.height !== Math.round(h * r3.getPixelRatio())) { r3.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    cam.position.set(bersaglio.x + raggio * Math.cos(el) * Math.sin(az), bersaglio.y + raggio * Math.sin(el), bersaglio.z + raggio * Math.cos(el) * Math.cos(az)); cam.lookAt(bersaglio);
    r3.render(scena, cam); sporco3d = false;
  }

  /* ----- ciclo ----- */
  let revision=0,renderedRevision=-1,lastRenderPhase=NaN,lastRenderW=0,lastRenderH=0;
  for(const event of ['click','input','change','toggle','pointerdown','pointerup'])
    vista.addEventListener(event,()=>{revision++;},true);
  function ciclo(ora) {
    raf = 0; if (!attiva) return;
    const dt = Math.min(0.1, (ora - ultimo) / 1000 || 0); ultimo = ora;
    if (!pausa) { fase = bedside ? (externalPhase ?? fase) : (fase + dt * fc / 60) % 1; }
    dtUltimo=dt;misura();
    if(G){
      if(sporcoP){sporcoP=false;aggiorna();revision++;}
      if(!pausa || fase!==lastRenderPhase || revision!==renderedRevision || W!==lastRenderW || H!==lastRenderH){
        disegna();lastRenderPhase=fase;renderedRevision=revision;lastRenderW=W;lastRenderH=H;
      }
      if(sporco3d)rendi3d();
    }
    raf = requestAnimationFrame(ciclo);
  }
  let stopRemote;
  function mostra(on) {
    if(!on)stopRemote?.();
    attiva = on; if (on) { if (!M && !avvia.caricato) carica(); misura(); sporco3d = true; ultimo = performance.now(); if (!raf) raf = requestAnimationFrame(ciclo); }
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  function scegliQuadro(id) {
    const q = QUADRI.find(x => x.id === id) || QUADRI[0]; idQuadro = q.id;
    contr = q.p.contr; fc = q.p.fc;
    if (G) { profonditaAuto = null; sporcoP = true; G.q = { dil: q.p.dil, ipert: q.p.ipert, vers: q.p.vers, acin: q.p.acin }; if (lesione) { G.q.dil += lesione.g.dil || 0; G.q.ipert += lesione.g.ipert || 0; } }
    $('#ecoFc').value = fc; $('#ecoFcV').textContent = fc + '/min'; $('#ecoCo').value = Math.round(contr * 100); etichettaContr();
    document.querySelectorAll('#ecoQuadri button').forEach(b => b.classList.toggle('on', b.dataset.q === q.id));
    const f = q.fonte && FONTI_ECO[q.fonte];
    const descrizione = q.id === 'normale' && lesione
      ? 'Quadro di base senza altre patologie selezionate. Il modello include gli effetti della valvulopatia ' + lesione.nome.toLowerCase() + '.'
      : q.testo;
    $('#ecoQTesto').innerHTML = '<p>' + esc(descrizione) + '</p>' + (f ? '<p class="eco-fonte">Fonte: <a href="' + esc(f.u) + '" target="_blank" rel="noopener">' + esc(f.t) + '</a>. ' + esc(f.r) + '</p>' : '') +
      (q.caso && root.ISO_CASI ? '<button class="btn" id="ecoCaso">Apri il caso clinico collegato</button>' : '');
    const b = $('#ecoCaso'); if (b) b.addEventListener('click', () => { const n = document.querySelector('#nav button[data-v="casi"]'); if (n) n.click(); setTimeout(() => root.ISO_CASI.apri(q.caso), 60); });
  }
  function etichettaContr() { const fe = frazione(contr, G && G.q ? G.q.acin : 0); $('#ecoCoV').textContent = 'FE ≈ ' + Math.round(fe * 100) + '%'; }
  /* ---- calibro: due tocchi sull'immagine ferma, distanza in cm (coordinate del piano, indipendenti dallo schermo) ---- */
  function aCm(ev) { const r = tela.getBoundingClientRect(), x = (ev.clientX - r.left) * tela.width / r.width, y = (ev.clientY - r.top) * tela.height / r.height; return [(x - ox) / (S * G.Tr.cm), (y - oy) / (S * G.Tr.cm)]; }
  function aPx(c) { return [ox + c[0] * S * G.Tr.cm, oy + c[1] * S * G.Tr.cm]; }
  function disegnaMisure() {
    if (!misure.length) return; const px = Math.max(11, Math.round(W / 58));
    cx.save(); cx.font = '700 ' + px + 'px system-ui,sans-serif'; cx.textBaseline = 'bottom';
    misure.forEach((m, i) => {
      const a = aPx(m[0]), col = i ? '#7fe3ff' : '#ffe14d', croce = p => { cx.beginPath(); cx.moveTo(p[0] - 6, p[1]); cx.lineTo(p[0] + 6, p[1]); cx.moveTo(p[0], p[1] - 6); cx.lineTo(p[0], p[1] + 6); cx.stroke(); };
      cx.strokeStyle = col; cx.lineWidth = 1.6; croce(a);
      if (m[1]) { const b = aPx(m[1]); croce(b); cx.setLineDash([5, 4]); cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); cx.setLineDash([]);
        const d = Math.hypot(m[1][0] - m[0][0], m[1][1] - m[0][1]); cx.fillStyle = col; cx.textAlign = 'left'; cx.fillText((i + 1) + ': ' + d.toFixed(2).replace('.', ',') + ' cm', 10, H - 46 - i * (px + 4)); }
    });
    cx.restore();
  }
  tela.addEventListener('pointerdown', ev => {
    if (!G || !P) return;
    if(simpson.attivo()) {
      const c=aCm(ev);
      if(c[1]>0 && Math.abs(Math.atan2(c[0],c[1]))<MEZZO && Math.hypot(...c)*G.Tr.cm<=P.prof)simpson.punto(c);
      return;
    }
    if (calibro) {
      const c = aCm(ev), u = misure[misure.length - 1];
      if (u && !u[1]) u[1] = c; else { if (misure.length >= 2) misure = []; misure.push([c, null]); }
      aiuto(); return;
    }
    if (mmodo || doppler) { const c = aCm(ev); if (c[1] > 0 && Math.abs(Math.atan2(c[0],c[1]))<=MEZZO && Math.hypot(...c)<=P.prof/G.Tr.cm) { if(pw)impostaGate(Math.hypot(...c)); mmAng = Math.max(-MEZZO, Math.min(MEZZO, Math.atan2(c[0], c[1]))); azzeraMM(); cwT = 0; } }
  });
  /* ---- M-mode: la linea scelta campionata a ogni fotogramma e fatta scorrere nel tempo ---- */
  const mm = $('#ecoMM'), mmx = mm.getContext('2d'), col = document.createElement('canvas'), colx = col.getContext('2d');
  function azzeraMM() { mmx.fillStyle = '#000'; mmx.fillRect(0, 0, mm.width, mm.height); }
  function lineaM() {
    const R = P.prof * S, x1 = ox + Math.sin(mmAng) * R, y1 = oy + Math.cos(mmAng) * R;
    cx.save(); cx.strokeStyle = 'rgba(120,220,255,.85)'; cx.setLineDash([3, 5]); cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(ox, oy); cx.lineTo(x1, y1); cx.stroke();
    if(pw && gate*G.Tr.cm<=P.prof) {
      cx.setLineDash([]); cx.lineWidth=2;
      for(const z of [gate-.15,gate+.15]) {
        const x=ox+Math.sin(mmAng)*z*G.Tr.cm*S, y=oy+Math.cos(mmAng)*z*G.Tr.cm*S;
        cx.beginPath();cx.moveTo(x-5*Math.cos(mmAng),y+5*Math.sin(mmAng));cx.lineTo(x+5*Math.cos(mmAng),y-5*Math.sin(mmAng));cx.stroke();
      }
    }
    cx.restore();
  }
  function campionaMM(dt) {
    const r = mm.getBoundingClientRect(), dpr = Math.min(root.devicePixelRatio || 1, 1.5), w = Math.max(60, Math.round(r.width * dpr)), h = Math.max(40, Math.round(r.height * dpr));
    if (mm.width !== w || mm.height !== h) { mm.width = w; mm.height = h; azzeraMM(); }
    if (col.height !== h) { col.width = 1; col.height = h; }
    const k = h / (P.prof * S), c = Math.cos(mmAng), sn = Math.sin(mmAng);
    colx.setTransform(c, k * sn, -sn, k * c, -(c * ox - sn * oy) + 0.5, -k * (sn * ox + c * oy));
    colx.fillStyle = '#000'; colx.fillRect(-1e4, -1e4, 2e4, 2e4); colx.drawImage(tela, 0, 0); colx.setTransform(1, 0, 0, 1, 0, 0);
    mmAcc += dt * w / 4;                         // quattro secondi per schermata
    const dx = Math.floor(mmAcc); if (dx < 1) return; mmAcc -= dx;
    mmx.drawImage(mm, -dx, 0); mmx.drawImage(col, w - dx, 0, dx, h);
    if ((mmT += dt) > 0.5) { mmT = 0; mmx.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 1; i * G.Tr.cm * S * k < h; i++) if (i % 5 === 0) mmx.fillRect(w - 3, i * G.Tr.cm * S * k, 3, 1); }
  }
  let mmAcc = 0, mmT = 0, dtUltimo = 0;
  /* Campi di flusso in coordinate anatomiche e campionamento sul piano corrente. */
  const colorSettings={...root.EcoColor.defaults}, colorRenderer=root.EcoColor.crea();
  const colorMask=document.createElement('canvas'), maskCtx=colorMask.getContext('2d',{willReadFrequently:true});
  let lastColorLayer=null, vectorGroup=null, idealCache=null;
  function sc3(p) { const w = sub(p, P.o); return [dot(w, P.u) * S + ox, dot(w, P.d) * S + oy]; }
  const flusso=v=>direzioneFlusso(G,v);
  const getti=()=>gettiValvolari(G,valvoleAttuali,lesione,fase,contrazione(fase)*contr);
  function disegnaColore(c) {
    if(colorMask.width!==pm.width || colorMask.height!==pm.height){colorMask.width=pm.width;colorMask.height=pm.height;}
    const w=pm.width,h=pm.height;
    maskCtx.clearRect(0,0,w,h);maskCtx.strokeStyle='#fff';maskCtx.lineCap='round';
    for(const v of tagliValvole){
      maskCtx.lineWidth=1.4*v.spessore;maskCtx.beginPath();
      for(const ch of v.catene)traccia(maskCtx,ch,c,.5);maskCtx.stroke();
    }
    const leaves=maskCtx.getImageData(0,0,w,h), wall=buf.slice();
    for(let i=0;i<wall.length;i++)if(leaves.data[4*i+3]>60)wall[i]=1;
    const jets=getti();
    if(colore && consoleEco.colorPanel.open){
      const visible=jets.filter(j=>root.EcoPW.interseca(j,P,0)).sort((a,b)=>Number(b.reverse)-Number(a.reverse)||b.v-a.v);
      const j=visible[0],el=$('#ecoAngoloFlusso');
      if(j){
        const ray=norm(sub(add(j.o,mul(j.d,j.L*.5)),P.o)),cos=dot(ray,j.d);
        const angle=Math.acos(Math.min(1,Math.abs(cos)))*180/Math.PI;
        el.textContent=j.valve.charAt(0).toUpperCase()+j.valve.slice(1)+(j.reverse?' · rigurgito':' · flusso anterogrado')+
          ' · angolo acuto fascio–getto '+Math.round(angle)+'° · componente assiale al centro '+Math.round(-100*j.v*cos)+' cm/s (modello).';
      }else el.textContent='Nessun getto interseca il piano in questa fase.';
    }
    lastColorLayer=colorRenderer.render(colorSettings,{P,ox,oy,S,W,H,w,h,wall,inside:sangue,jets,phase:fase,dt:dtUltimo,caseKey:[idQuadro,lesione?.id,grado].join('/')});
    cx.save();if(coste && ombre)ritagliaFinestra(cx);
    if(colore){cx.imageSmoothingEnabled=false;cx.drawImage(lastColorLayer,0,0,W,H);}
    if(consoleEco.mask()){
      for(let i=0;i<wall.length;i++){leaves.data[4*i]=65;leaves.data[4*i+1]=220;leaves.data[4*i+2]=170;leaves.data[4*i+3]=wall[i]?135:0;}
      maskCtx.putImageData(leaves,0,0);cx.drawImage(colorMask,0,0,W,H);
    }
    if(colore && colorSettings.vectors){
      for(const jet of jets) {
        if(!root.EcoPW.interseca(jet,P,0))continue;
        const a=sc3(jet.o), b=sc3(add(jet.o,mul(jet.d,jet.L*.72)));
        cx.strokeStyle='#ece4ba';cx.setLineDash([3,5]);cx.beginPath();cx.moveTo(ox,oy);cx.lineTo(...a);cx.stroke();
        const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);cx.setLineDash([]);cx.strokeStyle='#79f1d2';cx.lineWidth=2;
        cx.beginPath();cx.moveTo(...a);cx.lineTo(...b);
        for(const sign of [-1,1]){cx.moveTo(...b);cx.lineTo(b[0]-8*Math.cos(angle+sign*.55),b[1]-8*Math.sin(angle+sign*.55));}cx.stroke();
      }
    }
    cx.restore();

  }
  function barraColore(px) {
    const {low,high}=root.EcoColor.bounds(colorSettings),x=13,y=oy+52,h=Math.min(92,H*.22);
    for(let i=0;i<h;i++){
      const v=high-(high-low)*i/h,q=v/(v<0?-low:high);
      cx.fillStyle='rgb('+root.EcoColor.rgb(q,colorSettings.invert).join(',')+')';cx.fillRect(x,y+i,7,1);
    }
    cx.font='500 '+Math.max(10,px*.8)+'px system-ui';cx.fillStyle='#edf4f7';cx.textAlign='left';cx.textBaseline='middle';
    cx.fillText('+'+Math.round(100*high),x+10,y);cx.fillText('0',x+10,y+h*high/(high-low));
    cx.fillText(Math.round(low*100)+' cm/s',x+10,y+h);
  }
  const names={VS:/^Left ventricle/,VD:/^Right ventricle/,AS:/^Left atrium/,AD:/^Right atrium/,Ao:/^Ascending aorta/,AP:/^Pulmonary trunk/};
  function contorniDiagnostici(c){
    const focus=names[consoleEco.highlight()];cx.save();cx.lineWidth=1.5;
    const audit=consoleEco.audit(), paths=[];
    if(audit && buf){
      // Confronto diretto fra il bordo raster del tessuto e il taglio triangolare.
      cx.fillStyle='#de63ca';
      const w=pm.width,h=pm.height;
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const i=y*w+x;if(buf[i] && (!buf[i-1] || !buf[i+1] || !buf[i-w] || !buf[i+w]))cx.fillRect(x*2,y*2,2,2);
      }
    }
    for(const s of sezione)for(const ch of s.catene){
      if(!audit && !consoleEco.contours() && !focus?.test(s.nome))continue;
      cx.strokeStyle=focus?.test(s.nome)?'#6affc7':ch.chiusa?'#5ed1ef':'#ffad60';cx.beginPath();traccia(cx,ch,c,1);cx.stroke();
      if((consoleEco.contours() || audit) && !ch.chiusa){for(const j of [0,ch.p.length-3]){const q=sc3(ch.p.subarray(j,j+3));cx.fillStyle='#ffad60';cx.fillRect(q[0]-2,q[1]-2,4,4);}}
      if(audit && ['mio','atrio','vaso','pap'].includes(s.tipo)){
        const xy=[];for(let j=0;j<ch.p.length;j+=3)xy.push(sc3(ch.p.subarray(j,j+3)));
        if(ch.chiusa)xy.push(xy[0]);paths.push(xy);
      }
    }
    if(audit){
      const hits=sezioni.incrociPropri(paths);
      cx.strokeStyle='#fff05a';for(const [x,y] of hits){cx.beginPath();cx.arc(x,y,4,0,2*Math.PI);cx.stroke();}
      $('#ecoDiagEsito').textContent=hits.length+' incroci interni ai segmenti. Giallo = incrocio da rivedere; magenta = bordo del tessuto raster; azzurro = contorno chiuso; arancio = contorno aperto.';
    }
    cx.restore();
  }
  function pianoIdeale(c){
    // Inset nello stesso istante e alla stessa scala relativa, sul piano bersaglio.
    if(!idealCache || idealCache.P!==bersP || idealCache.model!==modelloQuadro){
      idealCache={P:bersP,model:modelloQuadro,items:materiali.filter(m=>m.mesh.tipo==='mio'||m.mesh.tipo==='atrio').map(m=>({campo:m.campo,faces:m.campo.candidati(bersP)}))};
    }
    const h=H*.26,w=h*1.35,k=h*.85/bersP.prof;
    cx.save();cx.fillStyle='#101d27';cx.fillRect(W-w-5,48,w,h);cx.translate(W-w*.5-5,62);cx.strokeStyle='#89dac9';cx.lineWidth=1;
    for(const item of idealCache.items){
      const mesh=item.campo.aggiorna(c);for(const ch of taglia({...mesh,tri:item.faces},bersP.o,bersP.n,true)){
        cx.beginPath();for(let j=0;j<ch.p.length;j+=3){const rel=sub(ch.p.subarray(j,j+3),bersP.o);cx[j?'lineTo':'moveTo'](dot(rel,bersP.u)*k,dot(rel,bersP.d)*k);}
        if(ch.chiusa)cx.closePath();cx.stroke();
      }
    }cx.font='11px system-ui';cx.fillStyle='white';cx.textAlign='center';cx.fillText('Piano ideale',0,0);cx.restore();
  }
  /* ---- Doppler continuo lungo la linea: spettro velocità–tempo della valvola attraversata ---- */
  function lineaDir() { return norm(add(mul(P.d, Math.cos(mmAng)), mul(P.u, Math.sin(mmAng)))); }
  function valvolaSullaLinea() {
    const dl = lineaDir(); let best = null, bd = 1.6 * G.Tr.cm;
    for (const v of valvoleAttuali) { const w = sub(v.c, P.o), t = dot(w, dl); if (t <= 0 || t > P.prof) continue; const pd = len(sub(w, mul(dl, t))); if (pd < Math.min(bd, v.r)) { bd = pd; best = v; } }
    return best;
  }
  let cwT = 0, cwV = null, pw=false, gate=8, nyquist=1;
  let tdi=false, puntiAnelli=[];
  function campioneTessuto() {
    if(!puntiAnelli.length) {
      for(const v of V.filter(v=>v.tipo==='av')){
        const ex=norm(orto(sub(v.avanti,v.c),v.n)),ey=cross(v.n,ex);
        for(let i=0;i<96;i++){
          const a=i*2*Math.PI/96;
          puntiAnelli.push(add(v.c,add(mul(ex,Math.cos(a)*v.r),mul(ey,Math.sin(a)*v.r))));
        }
      }
    }
    const dl=lineaDir(),centro=add(P.o,mul(dl,gate*G.Tr.cm)),c=contrazione(fase)*contr;
    let near=null,best=.30*G.Tr.cm;
    for(const p of puntiAnelli){
      const d=len(sub(deforma(G,p,c,[]),centro));
      if(d<best){near=p;best=d;}
    }
    return near?[root.EcoPW.velocitaTessuto(near,fase,fc,G.Tr.cm,dl,(p,f)=>deforma(G,p,contrazione(f)*contr,[]))]:[];
  }
  function impostaGate(cm) {
    gate=Math.max(.5, Math.min(24, P && G ? P.prof/G.Tr.cm : 24, cm));
    $('#ecoGate').value=gate; $('#ecoGateV').textContent=gate.toFixed(1)+' cm';
    azzeraMM();
  }
  function profonditaLibera(){
    if(contatto<35||Math.abs(mmAng)>MEZZO)return 0;
    const bin=Math.max(0,Math.min(NB-1,Math.floor((mmAng+MEZZO)*NB/(2*MEZZO))));
    return coste&&ombre?Math.min(P.prof,ombre[bin]):P.prof;
  }
  function campioniDoppler(){
    const depth=profonditaLibera();
    if(!doppler||depth<=0)return [];
    if(!pw)return root.EcoPratica.continuous(getti(),P.o,lineaDir(),depth,.05*G.Tr.cm);
    if(gate*G.Tr.cm>depth)return [];
    return tdi?campioneTessuto():root.EcoPW.campiona(getti(),P.o,lineaDir(),gate*G.Tr.cm,.3*G.Tr.cm);
  }
  function campionaCW(dt) {
    const r = mm.getBoundingClientRect(), dpr = Math.min(root.devicePixelRatio || 1, 1.5), w = Math.max(60, Math.round(r.width * dpr)), h = Math.max(40, Math.round(r.height * dpr));
    if (mm.width !== w || mm.height !== h) { mm.width = w; mm.height = h; azzeraMM(); }
    if(pw) {
      mmAcc+=dt*w/3; const dx=Math.min(w,Math.floor(mmAcc)); if(dx<1)return; mmAcc-=dx;
      mmx.drawImage(mm,-dx,0);mmx.fillStyle='#000';mmx.fillRect(w-dx,0,dx,h);
      mmx.fillStyle='#547586';mmx.fillRect(w-dx,h/2,dx,1);
      const segnali=campioniDoppler();
      for(const v of segnali) {
        const y=h/2-root.EcoPW.alias(v,nyquist)*.46*h/nyquist;
        mmx.fillStyle='#e4ebef';mmx.fillRect(w-dx,y-1,dx,2);
      }
      return;
    }
    if ((cwT -= dt) <= 0) { cwT = 0.4; cwV = valvolaSullaLinea(); testoCW(); }
    mmAcc += dt * w / 3; const dx = Math.floor(mmAcc); if (dx < 1) return; mmAcc -= dx;
    mmx.drawImage(mm, -dx, 0); mmx.fillStyle = '#000'; mmx.fillRect(w - dx, 0, dx, h);
    const base = h * 0.5, kv = h * 0.46 / 6;
    mmx.fillStyle = 'rgba(120,200,255,.55)'; mmx.fillRect(w - dx, base, dx, 1);
    if (root.EcoPratica) {
      for (const vm of campioniDoppler()) {
        const y = base - vm * kv, a = 1;
        for (let xx = w - dx; xx < w; xx++) {
          const top = Math.min(base, y), bot = Math.max(base, y), hh = bot - top; if (hh < 1) continue;
          mmx.fillStyle = 'rgba(200,200,200,' + (0.18 * a) + ')'; mmx.fillRect(xx, top, 1, hh);
          // Inviluppo deterministico della proiezione, senza rumore cosmetico.
          mmx.fillStyle = 'rgba(255,255,255,' + (0.9 * a) + ')'; mmx.fillRect(xx, y - (vm > 0 ? 0 : 1), 1, 2);
        }
      }
    }
    if ((mmT += dt) > 0.5) { mmT = 0; mmx.fillStyle = 'rgba(255,255,255,.35)'; for (let v = -6; v <= 6; v++) mmx.fillRect(w - (v % 2 ? 3 : 7), base - v * kv, v % 2 ? 3 : 7, 1); }
  }
  function testoCW() {
    const el = $('#ecoCWTesto'); if (!el) return;
    if(!profonditaLibera()){el.textContent='Fascio non disponibile. Verifica contatto e settore.';return;}
    if (bedside) { el.textContent='CW · campionamento lungo il fascio · ±6 m/s';return; }
    if (!cwV) { el.innerHTML = '<b>Doppler continuo</b> Porta la linea tratteggiata attraverso una valvola (tocca l’immagine). Dall’apice il fascio è quasi parallelo ai flussi. Scala ±6 m/s; sopra la linea di base i flussi verso la sonda.'; return; }
    const dl = lineaDir(), nome = { aortica: 'Valvola aortica', mitrale: 'Valvola mitrale', tricuspide: 'Valvola tricuspide', polmonare: 'Valvola polmonare' }[cwV.nome];
    const ang = Math.acos(Math.min(1, Math.abs(dot(flusso(cwV), dl)))) * 180 / Math.PI, cs = Math.cos(ang * Math.PI / 180), parti = [];
    for (const dir of [1, -1]) {
      const m = misureCW(cwV.nome, lesione, dir); if (m.vmax < 0.05) continue; const v = m.vmax * cs;
      const lab = dir === 1 ? (cwV.tipo === 'sl' ? 'eiezione' : 'riempimento') : 'rigurgito';
      parti.push(lab + ': Vmax ' + v.toFixed(1).replace('.', ',') + ' m/s · picco ' + Math.round(4 * v * v) + ' mmHg' + (dir === 1 && lesione && lesione.valv === cwV.nome && lesione.tipo === 'stenosi' ? ' · medio ' + Math.round(m.medio * cs * cs) + ' mmHg' : ''));
    }
    el.innerHTML = 'Riferimento geometrico · <b>' + nome + ' · angolo con il flusso ' + Math.round(ang) + '°</b> ' + esc(parti.join(' — ')) + (ang > 20 ? ' <em>Il fascio non è parallelo al flusso: la velocità è sottostimata (×cos ' + Math.round(ang) + '°).</em>' : '');
  }
  function aiuto() {
    const a = $('#ecoAiuto');
    a.textContent = calibro ? (misure.length && !misure[misure.length - 1][1] ? 'Tocca il secondo punto.' : 'Calibro: immagine ferma. Tocca due punti sull’immagine; per il diametro del ventricolo sinistro misura in telediastole, da endocardio a endocardio, perpendicolare all’asse, alle punte dei lembi mitralici.')
      : pw && tdi ? 'TDI anulare: in apicale tocca la cerniera mitralica o tricuspidale. Il tracciato mostra la componente lungo il fascio della velocità del tessuto animato, in cm/s.'
      : pw ? 'Doppler pulsato: tocca il flusso per centrare un campione di 3 mm. Se il punto esce dal getto lo spettro si spegne. Quando la velocità supera il limite di Nyquist il tracciato ricompare dall’altro lato della linea di base.'
      : doppler ? 'Doppler continuo: la linea tratteggiata è il fascio. Tocca l’immagine per farla passare da una valvola; lo spettro scorre sotto, le misure sono in alto a sinistra. Per misurare bene il fascio deve essere parallelo al flusso: dall’apice per aortica, mitrale e tricuspide.'
      : mmodo ? 'M-mode: la linea tratteggiata è il fascio campionato nel tempo (sotto). Tocca l’immagine per spostarla. In asse lungo, attraverso le punte mitraliche, mostra setto, cavità e parete posteriore che si avvicinano in sistole.' : '';
  }
  /* guida verso la proiezione bersaglio, sopra l'immagine */
  function ostruzione(){
    const middle=coste&&ombre?ombre.subarray(NB/3,2*NB/3):null;
    return middle?middle.reduce((n,r)=>n+(r<P.prof*.6?1:0),0)/middle.length:0;
  }
  function guidaUI() {
    const el = $('#ecoGuida'); if (!el || !P || !bersP) return; const g = guida(P, bersP, G.Tr);
    if (passaggioApicale) {
      const v = V.find(v => v.nome === 'aortica');
      const anello = v && centratoNelSettore(P, v, MEZZO);
      g.ok = !!anello && g.dist < 0.6 && Math.abs(g.rot) < 5 && g.incl < 3;
      if (g.dist >= 0.6) {
        g.titolo = 'Ritrova il contatto apicale';
        g.dettaglio = 'Riporta la sonda sul punto di partenza indicato dal fantasma.';
      } else if (v && Math.hypot(dot(sub(v.c, P.o), P.u), dot(sub(v.c, P.o), P.d)) > P.prof) {
        g.titolo = 'Aumenta la profondità';
        g.dettaglio = 'La valvola aortica è oltre il margine profondo del settore.';
      } else if (g.ok) {
        g.titolo = 'Cinque camere raggiunta';
        g.dettaglio = 'Il piano attraversa il centro dell’anello aortico. Segui l’efflusso dal ventricolo sinistro alla valvola.';
      } else if (Math.abs(g.rot) >= 5 || Math.abs(incl) >= 3) {
        g.titolo = 'Riallinea il repere e il fascio';
        g.dettaglio = 'Riporta Ruota e Bascula a 0° e continua con il solo ventaglio.';
      } else {
        const errore = Math.atan2(dot(bersP.d, P.n), dot(bersP.d, P.d));
        g.titolo = errore < 0 ? 'Inclina il fascio anteriormente' : 'Torna leggermente verso la quattro camere';
        g.dettaglio = 'In modalità Ventaglio trascina ' + (errore < 0 ? 'verso il basso' : 'verso l’alto') + ' sul torace. Cerca il tratto di efflusso e la valvola aortica.';
      }
    }
    if (casoAvviato && g.ok && lesione) {
      const valvola = V.find(v => v.nome === lesione.valv);
      if (!valvola || !centratoNelSettore(P, valvola, MEZZO)) {
        g.ok = false;
        g.titolo = 'Centra la valvola ' + lesione.valv;
        g.dettaglio = 'Controlla che la profondità includa la base del cuore. Regola il ventaglio finché il piano attraversa il centro dell’anello.';
      }
    }
    if(contatto<35){g.ok=false;g.titolo='Contatto insufficiente';g.dettaglio='Ripristina l’appoggio della sonda prima di orientarla.';}
    else if(ostruzione()>.6){g.ok=false;g.titolo='Ombra costale';g.dettaglio='Scorri verso lo spazio intercostale adiacente.';}
    if (esercizio && g.ok) { esercizio = false; g.titolo = 'Trovata! Proiezione allineata'; g.dettaglio = casoAvviato ? 'Acquisisci il fotogramma per conservarlo nel caso.' : 'Ottimo. Premi «Allenati» per un’altra prova o scegli un’altra proiezione.'; }
    allineata = g.ok;
    el.innerHTML = '<b>' + esc(g.titolo) + '</b><span>' + esc(g.dettaglio) + '</span>'; el.classList.toggle('ok', g.ok);
    if (sondaG) { sondaG.visible = fantasma && !g.ok; sporco3d = true; }
  }
  function testo() {
    const v = VISTE.find(x => x.id === idVista);
    $('#ecoPassaggio').hidden = casoAvviato || !['a4c', 'a5c'].includes(idVista);
    $('#ecoTesto').innerHTML = '<h3>' + esc(v.nome) + '</h3><p><b>Come si ottiene.</b> ' + esc(v.sonda) + '</p><p><b>Che cosa vedi.</b> ' + esc(v.vedi) + '</p><p><b>Che cosa si valuta</b></p><ul>' + v.valuta.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      (REALE[idVista] ? '<p><a class="btn" href="' + REALE[idVista] + '" target="_blank" rel="noopener">Confronta con un esame reale ↗</a></p><p class="eco-fonte">Riferimento esterno su Radiopaedia. Confronta orientamento, profilo delle cavità e strutture che entrano nel piano.</p>' : '') +
      (VISTA_TORONTO[idVista] ? '<p><a class="btn" href="https://pie.med.utoronto.ca/tte/TTE_content/assets/applications/TTE-HTML5-SV/index.html" target="_blank" rel="noopener">Apri i cine clinici di Toronto</a></p><p class="eco-fonte">Nel menu View scegli ' + esc(VISTA_TORONTO[idVista]) + ' per confrontare questa sezione con una registrazione del Toronto General Hospital.</p>' : '') +
      '<p class="eco-fonte">Proiezioni standard secondo le raccomandazioni ASE 2019 per l’ecocardiogramma transtoracico: <a href="https://doi.org/10.1016/j.echo.2018.06.004" target="_blank" rel="noopener">Mitchell C et al. J Am Soc Echocardiogr 2019;32:1–64</a>.</p>';
    document.querySelectorAll('#ecoViste button').forEach(b => b.classList.toggle('on', b.dataset.v === idVista)); $('#eco3dTitolo').textContent = passaggioApicale ? 'Obiettivo · cinque camere' : v.nome;
  }
  function carica() {
    avvia.caricato = true;
    new T.GLTFLoader().load(new URL('prototipo-cuore/heart-eco.glb', document.baseURI).href, gltf => {
      try {
        gltf.scene.updateMatrixWorld(true); M = [];
        gltf.scene.traverse(o => {
          if (!o.isMesh || !o.geometry || !o.geometry.index) return;
          const g = o.geometry, src = g.attributes.position, pos = new Float32Array(src.count * 3), v = new T.Vector3();
          for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i).applyMatrix4(o.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
          const m = salda(pos, g.index.array); m.nome = o.userData.sourceName || o.name.replace(/_/g, ' '); m.layer = o.userData.layer; m.asseEtichetta = o.userData.ecoTrunkAxis; m.tipo = tipoDi(m.nome); M.push(m);
        });
        G = reperi(M); if (!G) throw new Error('modello senza le quattro camere'); correggiSetto(M, G); V = valvole(M, G); G.V = V; G.Tr = torace(G); G.ossa = ossaM;
        volumeEco=root.EcoVolume.costruisci(M,.08*G.Tr.cm);
        superfici=V.map(sezioni.lembi); superfici.flat().forEach(m=>{m.valvola=true;});
        scegliQuadro(idQuadro); aggiorna();
        root.ISO_ECO_ANATOMIA.collega($('#ecoIspeziona'), {
          fase:()=>fase,
          modelli(f) {
            fermaFase(f);
            const c=contrazione(f)*contr;
            aggiornaTessuti(c);aggiornaValvole(c);
            return materiali.map(({mesh,campo})=>({nome:mesh.nome,layer:mesh.layer,m:campo.aggiorna(c)}))
              .concat(superfici.flatMap((foglie,i)=>foglie.map((m,j)=>({nome:V[i].nome+' leaflet '+(j+1),layer:'valvole',valvola:V[i].nome,m}))));
          }
        });
        try { crea3d(gltf); }
        catch (e) {
          r3 = null; cam = null; ventaglio = null;
          const old = $('#eco3d'), c = document.createElement('canvas'); c.id = old.id; old.replaceWith(c);
          local2d=attivaDisegno2d(c);
          corpo();
          suggerimentoManovra();
          document.querySelectorAll('#ecoStrati button[data-s]').forEach(b => { if (b.dataset.s !== 'fantasma' && b.dataset.s !== 'scheletro') { b.disabled = true; b.title = 'Livello disponibile nella vista 3D'; } });
          if (!local2d) document.querySelector('.eco-3dhint').textContent = 'Localizzatore non disponibile. Ecografia e cursori restano utilizzabili.';
        }
        aggiornaComandiMappa(); stato.hidden = true; vista.dataset.pronto = '1';
      } catch (e) { stato.textContent = 'Non riesco a preparare il modello: ' + e.message; }
    }, undefined, () => { stato.textContent = 'Modello del cuore non disponibile. Controlla la connessione e riapri la scheda.'; avvia.caricato = false; });
  }

  /* ----- comandi ----- */
  $('#ecoMotore').addEventListener('change', e => {
    nuovoBmode = e.target.value === 'nuovo';
    if (nuovoBmode && !bmode && root.ISO_ECO_BMODE) bmode = root.ISO_ECO_BMODE.creaRenderer(document, deforma);
    if (nuovoBmode && !bmode) { nuovoBmode = false; e.target.value = 'classico'; $('#ecoMotoreStato').textContent = 'Nuovo motore non disponibile · Canvas 2D'; }
    else if (!nuovoBmode) $('#ecoMotoreStato').textContent = 'Canvas 2D';
    azzeraMM();
  });
  $('#ecoDb').addEventListener('input', e => { gammaDb = +e.target.value; $('#ecoDbV').textContent = gammaDb + ' dB'; });
  $('#ecoFuoco').addEventListener('input', e => { fuoco = +e.target.value; $('#ecoFuocoV').textContent = fuoco + ' cm'; });
  $('#ecoRiverbero').addEventListener('change', e => { riverbero = e.target.checked; });
  document.querySelectorAll('.ecoTgc').forEach((el, i) => el.addEventListener('input', e => { tgc[i] = +e.target.value; }));
  /* angoli della sonda: cursori e maniglie 3D restano allineati */
  function angoli(r0, f0, i0) {
    rot = Math.max(-180, Math.min(180, Math.round(r0*10)/10)); fan = Math.max(-45, Math.min(45, Math.round(f0*10)/10)); incl = Math.max(-45, Math.min(45, Math.round(i0*10)/10));
    $('#ecoRot').value = rot; $('#ecoFan').value = fan; $('#ecoInc').value = incl; $('#ecoRotV').textContent = rot + '°'; $('#ecoFanV').textContent = fan + '°'; $('#ecoIncV').textContent = incl + '°';
  }
  function posiziona() { passaggioApicale = false; profonditaAuto = null; posa = null; bersP = null; mosso = false; esercizio = false; angoli(0, 0, 0); sporcoP = true; }
  $('#ecoPassaggio').addEventListener('click', () => {
    if (!G || casoAvviato) return;
    idVista = 'a5c'; posiziona(); passaggioApicale = true;
    posa = piano(G, 'a4c'); bersP = piano(G, 'a5c');
    profUtente = 0; misure = []; azzeraMM();
    $('#ecoManovra').value = 'fan'; suggerimentoManovra(); testo(); aggiorna(); inquadra();
    $('.eco-main').scrollTop = 0;
    $('#eco3d').scrollIntoView({ block: 'nearest' });
  });
  $('#ecoViste').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !b.dataset.v) return; idVista = b.dataset.v; profUtente = 0; $('#ecoProfV').textContent = 'auto'; misure = []; azzeraMM(); posiziona(); testo(); aggiorna(); inquadra(); $('.eco-main').scrollTop = 0; });
  $('#ecoRot').addEventListener('input', e => { angoli(+e.target.value, fan, incl); mosso = true; sporcoP = true; });
  $('#ecoFan').addEventListener('input', e => { angoli(rot, +e.target.value, incl); mosso = true; sporcoP = true; });
  $('#ecoInc').addEventListener('input', e => { angoli(rot, fan, +e.target.value); mosso = true; sporcoP = true; });
  $('#ecoAllena').addEventListener('click', () => {
    /* la sonda parte spostata di 2–4 cm, ruotata e inclinata: si ritrova la proiezione seguendo la guida */
    if (!G) return; passaggioApicale = false; testo(); posa = piano(G, idVista); bersP = piano(G, idVista); const cm = G.Tr.cm, a = Math.random() * 2 * Math.PI, r = (2 + 2 * Math.random()) * cm;
    const p = suPelle(G.Tr, add(add(posa.o, [Math.cos(a) * r, Math.sin(a) * r, 0]), mul(normalePelle(G.Tr, posa.o), -30 * cm)), normalePelle(G.Tr, posa.o));
    if (p) posa = scivola(G.Tr, posa, p);
    const sg = () => (Math.random() < 0.5 ? -1 : 1); angoli(sg() * (25 + 30 * Math.random()), sg() * (6 + 10 * Math.random()), 0); mosso = true; esercizio = true; sporcoP = true;
  });
  $('#ecoFc').addEventListener('input', e => { fc = +e.target.value; $('#ecoFcV').textContent = fc + '/min'; });
  $('#ecoCo').addEventListener('input', e => { contr = +e.target.value / 100; etichettaContr(); });
  $('#ecoStrati').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (!b) return; const on = !b.classList.contains('on'); b.classList.toggle('on', on); if (b.dataset.s === 'fantasma') { fantasma = on; sporco3d = true; guidaUI(); } else strato(b.dataset.s, on); });
  $('#ecoQuadri').addEventListener('click', e => { const b = e.target.closest('button'); if (b) scegliQuadro(b.dataset.q); });
  $('#ecoEt').addEventListener('click', e => { etichette = !etichette; e.target.classList.toggle('on', etichette); }); $('#ecoEt').classList.add('on');
  $('#ecoOssa').addEventListener('click', e => { coste = !coste; guidaUI(); e.target.classList.toggle('on', coste); }); $('#ecoOssa').classList.add('on');
  $('#ecoPausa').addEventListener('click', e => { pausa = !pausa; e.target.textContent = pausa ? 'Riprendi' : 'Pausa'; });
  function fermaFase(f) { fase = f; pausa = true; $('#ecoPausa').textContent = 'Riprendi'; }
  $('#ecoTD').addEventListener('click', () => fermaFase(0));
  $('#ecoTS').addEventListener('click', () => fermaFase(.34));
  $('#ecoProf').addEventListener('input', e => { profUtente = +e.target.value; $('#ecoProfV').textContent = profUtente + ' cm'; aggiorna(); azzeraMM(); });
  function ripristinaMacchina(v={}){
    const value=(x,f,a,b)=>Number.isFinite(x)?Math.max(a,Math.min(x,b)):f;
    const sector=value(v.sector,90,40,90);MEZZO=sector*Math.PI/360;
    contatto=value(v.contact,100,0,100);fuoco=value(v.fuoco,10,2,24);gammaDb=value(v.gammaDb,60,40,80);
    riverbero=v.riverbero!==false;$('#ecoRiverbero').checked=riverbero;
    for(const [id,n,u] of [['Settore',sector,'°'],['Contatto',contatto,'%'],['Fuoco',fuoco,' cm'],['Db',gammaDb,' dB']]){
      $('#eco'+id).value=n;$('#eco'+id+'V').textContent=n+u;
    }
    vista.querySelectorAll('.ecoTgc').forEach((el,i)=>{tgc[i]=value(v.tgc?.[i],0,-12,12);el.value=tgc[i];});
    azzeraMM();
  }
  $('#ecoSettore').addEventListener('input',e=>{
    MEZZO=+e.target.value*Math.PI/360;$('#ecoSettoreV').textContent=e.target.value+'°';
    azzeraMM();sporcoP=true;
  });
  $('#ecoContatto').addEventListener('input',e=>{
    contatto=+e.target.value;$('#ecoContattoV').textContent=contatto+'%';azzeraMM();cwT=0;guidaUI();
  });
  $('#ecoGua').addEventListener('input', e => { guadagno = +e.target.value; $('#ecoGuaV').textContent = (guadagno > 0 ? '+' : '') + guadagno; });
  $('#ecoCal').addEventListener('click', e => { calibro = !calibro; e.target.classList.toggle('on', calibro); if (calibro) { pausa = true; $('#ecoPausa').textContent = 'Riprendi'; } else misure = []; aiuto(); });
  function pannello() { $('#ecoSchermo').classList.toggle('mmodo', mmodo || doppler); $('#ecoSchermo').classList.toggle('cw', doppler); $('#ecoMMb').classList.toggle('on', mmodo); $('#ecoCW').classList.toggle('on', doppler && !pw); $('#ecoPW').classList.toggle('on',pw); $('#ecoPWComandi').hidden=!pw; W = 0; misura(); azzeraMM(); aiuto(); }
  $('#ecoMMb').addEventListener('click', () => { mmodo = !mmodo; if (mmodo) {doppler=false;pw=false;} pannello(); });
  $('#ecoCW').addEventListener('click', () => {
    doppler = pw || !doppler; pw=false; if (doppler) { mmodo = false;
      /* la linea parte sulla valvola malata (o sulla mitrale), se è nel piano */
      const v = V.find(x => x.nome === (lesione ? lesione.valv : 'mitrale')); if (v && P) { const w = sub(v.c, P.o); mmAng = Math.max(-MEZZO, Math.min(MEZZO, Math.atan2(dot(w, P.u), dot(w, P.d)))); }
      cwT = 0; }
    pannello();
  });
  $('#ecoPW').addEventListener('click',()=>{
    pw=!pw;doppler=pw;mmodo=false;
    if(pw && P) {
      const v=valvoleAttuali.find(v=>v.nome===(lesione?.valv || (idVista==='rv-out'?'polmonare':'mitrale')));
      if(v) {
        const w=sub(v.c,P.o);
        mmAng=Math.max(-MEZZO,Math.min(MEZZO,Math.atan2(dot(w,P.u),dot(w,P.d))));
        impostaGate(len(w)/G.Tr.cm);
      }
    }
    testoPW();
    pannello();
  });
  function testoPW() {
    $('#ecoCWTesto').textContent=(tdi?'TDI anulare · tessuto':'Doppler PW · sangue')+' · scala ±'+Math.round(100*nyquist)+' cm/s';
  }
  $('#ecoPWSorgente').addEventListener('change',e=>{
    tdi=e.target.value==='tessuto';const scala=$('#ecoNyq');
    scala.min=tdi?2:20;scala.max=tdi?40:200;scala.step=tdi?1:5;scala.value=tdi?15:100;
    nyquist=Number(scala.value)/100;$('#ecoNyqV').textContent=scala.value+' cm/s';testoPW();aiuto();azzeraMM();
  });
  $('#ecoGate').addEventListener('input',e=>impostaGate(Number(e.target.value)));
  $('#ecoNyq').addEventListener('input',e=>{nyquist=Number(e.target.value)/100;$('#ecoNyqV').textContent=e.target.value+' cm/s';testoPW();azzeraMM();});
  $('#ecoColor').addEventListener('click', e => { colore = !colore; e.target.classList.toggle('on', colore);consoleEco.colorPanel.hidden=!colore;consoleEco.colorPanel.open=colore; });
  function scegliLesione(id) {
    const L = VALVULOPATIE.find(x => x.id === id); lesione = L ? Object.assign({}, L, { g: L.gradi[grado], grado }) : null;
    document.querySelectorAll('#ecoValv button').forEach(b => b.classList.toggle('on', b.dataset.l === (L ? L.id : '')));
    document.querySelectorAll('#ecoGradi button').forEach(b => b.classList.toggle('on', b.dataset.g === grado)); $('#ecoGradi').hidden = !L;
    scegliQuadro(idQuadro); testoValv(); cwT = 0;
  }
  function testoValv() {
    const el = $('#ecoVTesto'); if (!lesione) { el.innerHTML = ''; return; } const L = lesione, f = FONTI_ECO[L.fonte];
    el.innerHTML = '<p><b>' + esc(L.nome) + ' ' + esc(L.grado) + '.</b> ' + esc(L.testo) + '</p>' +
      '<table class="eco-tab"><tr><th></th><th>Lieve</th><th>Moderata</th><th>Severa</th></tr>' + L.criteri.map((c, i) => '<tr><td>' + esc(c) + '</td>' + ['lieve', 'moderata', 'severa'].map(k => '<td' + (k === L.grado ? ' class="on"' : '') + '>' + esc(L.gradi[k].val[i]) + '</td>').join('') + '</tr>').join('') + '</table>' +
      '<p class="eco-fonte">Prova: accendi «Color» e «Doppler CW». Fonte: <a href="' + esc(f.u) + '" target="_blank" rel="noopener">' + esc(f.t) + '</a>. ' + esc(f.r) + '. I valori del modello sono scelti dentro gli intervalli del grado; nella pratica la gravità si stabilisce integrando più parametri.</p>';
  }
  $('#ecoValv').addEventListener('click', e => { const b = e.target.closest('button'); if (b) scegliLesione(b.dataset.l); });
  $('#ecoGradi').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; grado = b.dataset.g; scegliLesione(lesione ? lesione.id : ''); });
  $('#ecoGradi').hidden = true;
  $('#ecoZero').addEventListener('click', () => { posiziona(); testo(); aggiorna(); });
  const simpson=root.EcoSimpson.collega(vista,{
    caso:()=>[idQuadro,lesione?.id,grado,contr,bedside?'visita':fc].join('/'),
    quality:()=>evidence(),pose:()=>pose48(),riprendi:p=>resume48(p),
    save:record=>bedside?.measure?.(structuredClone(record)),
    stato:()=>[idVista,fase,rot,fan,incl,posa?.o,posa?.d,posa?.u,pausa].join('/'),
    prepara(id,f) {
      if(!P || (casoAvviato&&!bedside) || sporcoP || (bedside&&idVista!==id))return false;
      if(idVista!==id){idVista=id;posiziona();testo();aggiorna();inquadra();sporcoP=false;}
      fermaFase(f);tela.scrollIntoView({block:'nearest'});return true;
    }
  });
  function acquisitionPose(){return {idVista,idQuadro,grado,les:lesione?.id || '',posa:{o:[...posa.o],d:[...posa.d],u:[...posa.u],prof:posa.prof},rot,fan,incl,profUtente,fase,fc,contr,coste,guadagno,sector:Math.round(MEZZO*360/Math.PI),contact:contatto,fuoco,gammaDb,tgc:Array.from(tgc),riverbero};}
  const archivio = {
    taglia, ortogonale: p=>orienta3(p,Math.PI/2,0,0), ferma:fermaFase,
    acquisisci() {
      if (!P || casoAvviato) return null;
      if (sporcoP) { aggiorna(); sporcoP=false; }
      disegna();
      return { img:tela.toDataURL('image/jpeg',.74),
        label:VISTE.find(x=>x.id===idVista).breve+' · '+Math.round(fase*100)+'% · '+(lesione ? lesione.nome+' '+grado : QUADRI.find(x=>x.id===idQuadro).nome),
        pose:acquisitionPose() };
    },
    ripristina(v) {
      const vec=a=>Array.isArray(a) && a.length===3 && a.every(Number.isFinite);
      if (!G || casoAvviato || !VISTE.some(x=>x.id===v.idVista) || !QUADRI.some(x=>x.id===v.idQuadro) ||
          !v.posa || ![v.posa.o,v.posa.d,v.posa.u].every(vec) || !Number.isFinite(v.posa.prof) || !(v.posa.prof>0) ||
          Math.abs(len(v.posa.d)-1)>.001 || Math.abs(len(v.posa.u)-1)>.001 || Math.abs(dot(v.posa.d,v.posa.u))>.001 ||
          ![v.rot,v.fan,v.incl,v.profUtente,v.fase,v.fc,v.contr,v.guadagno].every(Number.isFinite) ||
          !(v.fc>=40 && v.fc<=150 && v.contr>=.1 && v.contr<=1.2 && v.fase>=0 && v.fase<1) ||
          !['lieve','moderata','severa'].includes(v.grado)) return false;
      idVista=v.idVista; idQuadro=v.idQuadro; grado=v.grado; posiziona(); scegliLesione(v.les);
      posa={...v.posa}; mosso=true; angoli(v.rot,v.fan,v.incl); profUtente=v.profUtente;
      fc=v.fc;contr=v.contr;guadagno=v.guadagno;coste=v.coste;ripristinaMacchina(v);
      $('#ecoFc').value=fc; $('#ecoFcV').textContent=fc+'/min'; $('#ecoCo').value=contr*100; etichettaContr();
      $('#ecoGua').value=guadagno; $('#ecoGuaV').textContent=guadagno; $('#ecoOssa').classList.toggle('on',coste);
      if(profUtente){$('#ecoProf').value=profUtente;$('#ecoProfV').textContent=profUtente+' cm';}
      fermaFase(v.fase); misure=[]; azzeraMM(); testo(); aggiorna(); inquadra(); sporcoP=false; return true;
    }
  };
  const studio=root.EcoStudio.collega(vista,archivio);
  function poseUI(){
    const chains=sezione.flatMap(s=>s.catene);
    return P && {id:idVista,o:P.o,n:P.n,cm:G.Tr.cm,rot,fan,incl,color:colore,caseMode:casoAvviato,allineata,pausa,fase,rigurgito:lesione?.id==='im' && idVista==='a4c',loops:chains.length,open:chains.filter(c=>!c.chiusa).length};
  }
  function aggiornaVettori3D(){
    if(!scena)return;
    if(!vectorGroup){vectorGroup=new T.Group();scena.add(vectorGroup);}
    const jets=colore&&colorSettings.vectors?getti():[];
    while(vectorGroup.children.length<jets.length)vectorGroup.add(new T.ArrowHelper(new T.Vector3(0,1,0),new T.Vector3(),1,0x68ffcf));
    vectorGroup.children.forEach((a,i)=>{const j=jets[i];a.visible=!!j;if(j){a.position.fromArray(j.o);a.setDirection(new T.Vector3().fromArray(j.d));a.setLength(j.L,.18*j.L,.11*j.L);}});
    if(jets.length || vectorGroup.visible){sporco3d=true;}vectorGroup.visible=!!jets.length;
  }
  const consoleEco=root.EcoConsole.collega(vista,{views:VISTE,settings:colorSettings,pose:poseUI,
    highlight(id){for(const m of M||[])if(m.oggetto)m.oggetto.material.emissive.setHex(names[id]?.test(m.nome)?0x278b71:0);sporco3d=true;},
    wire(on){for(const m of M||[])if(m.oggetto)m.oggetto.material.wireframe=on;sporco3d=true;},
    regurgitation(regurg){if(!G || casoAvviato)return;$('#ecoViste [data-v="a4c"]').click();grado='moderata';idQuadro='normale';scegliLesione(regurg?'im':'');fermaFase(regurg ? .18 : .51);if(!colore)$('#ecoColor').click();},
    record(){if(!P || casoAvviato)return null;return {version:1,pose:acquisitionPose(),color:colore,settings:{...colorSettings}};},
    restore(v){
      if(!v || v.version!==1 || !v.pose || !archivio.ripristina(v.pose))return false;
      for(const [key,input] of Object.entries(consoleEco.inputs)){const el=$('#ecol-'+key), value=v.settings?.[key];if(Number.isFinite(value)){colorSettings[key]=Math.max(+el.min,Math.min(+el.max,value));input();}}
      for(const key of ['invert','vectors']){colorSettings[key]=v.settings?.[key]===true;$('#ecol-'+key).checked=colorSettings[key];}
      if(colore!==!!v.color)$('#ecoColor').click();consoleEco.refreshLegend();return true;
    }
  });
  testo(); scegliQuadro('normale');
  new MutationObserver(() => mostra(vista.classList.contains('on'))).observe(vista, { attributes: true, attributeFilter: ['class'] });
  root.addEventListener('resize', () => { sporco3d = true; });
  if (vista.classList.contains('on')) mostra(true);

  function avviaCaso(id) {
    const caso = root.ISO_AMBULATORIO && root.ISO_AMBULATORIO.casi[id];
    if (!caso || !G || !vista.dataset.torace) return false;
    idVista = caso.vista; grado = caso.grado; posiziona(); scegliLesione(id); testo(); aggiorna(); inquadra();
    fc = caso.fc; $('#ecoFc').value = fc; $('#ecoFcV').textContent = fc + '/min';
    $('#ecoAllena').click(); casoAvviato = true; $('#ecoArchivio').hidden = true; return true;
  }
  function acquisisciCaso() {
    if (!casoAvviato || sporcoP || !P || !bersP || !allineata) return null;
    disegna();
    const q=evidence();
    if(!q.ok){$('#ecoGuida').classList.remove('ok');$('#ecoGuida').textContent=q.msg+' '+q.hint;return null;}
    return $('#ecoTela').toDataURL('image/jpeg', .9);
  }
  // API di acquisizione. Il laboratorio legge la stessa sezione e gli stessi
  // campioni del letto. Il congelamento locale non arresta il paziente.
  let bedside=null,externalPhase=null;
  function pose48(){
    if(!G || !P || !posa)return null;
    return {body:root.EcoPratica.toBody(G.Tr,P.o),base:acquisitionPose(),color:colore,settings:{...colorSettings},pause:pausa,
      line:mmAng,doppler,pw,tdi,gate,nyquist,plane:{o:[...P.o],n:[...P.n],u:[...P.u],d:[...P.d]},
      reference:{o:[...bersP.o],n:norm(cross(bersP.d,bersP.u)),u:[...bersP.u],d:[...bersP.d]}};
  }
  function resume48(v){
    if(!G||!v?.base)return false;
    const a=v.base;
    if(!VISTE.some(x=>x.id===a.idVista)||!a.posa||!['o','d','u'].every(k=>Array.isArray(a.posa[k])&&a.posa[k].length===3&&a.posa[k].every(Number.isFinite)))return false;
    idVista=a.idVista;posiziona();posa=structuredClone(a.posa);mosso=true;angoli(a.rot,a.fan,a.incl);
    profUtente=a.profUtente;guadagno=a.guadagno;coste=a.coste;mmAng=v.line;gate=v.gate;ripristinaMacchina(a);
    $('#ecoGua').value=guadagno;$('#ecoGuaV').textContent=guadagno;
    $('#ecoOssa').classList.toggle('on',coste);
    $('#ecoProfV').textContent=profUtente?profUtente+' cm':'auto';
    if(profUtente)$('#ecoProf').value=profUtente;
    if(v.color!==colore)$('#ecoColor').click();
    Object.assign(colorSettings,v.settings);
    for(const fn of Object.values(consoleEco.inputs))fn();
    for(const k of ['invert','vectors'])$('#ecol-'+k).checked=colorSettings[k];
    consoleEco.refreshLegend();
    mmodo=false;doppler=!!v.doppler;pw=!!v.pw;tdi=!!v.tdi;nyquist=v.nyquist||1;
    const source=$('#ecoPWSorgente'),scale=$('#ecoNyq');
    source.selectedIndex=tdi?1:0;
    scale.min=tdi?2:20;scale.max=tdi?40:200;scale.step=tdi?1:5;
    scale.value=nyquist*100;$('#ecoNyqV').textContent=scale.value+' cm/s';
    impostaGate(gate);if(pw)testoPW();pannello();
    if(v.pause)fermaFase(a.fase);else {pausa=false;$('#ecoPausa').textContent='Pausa';}
    testo();aggiorna();inquadra();sporcoP=false;revision++;return true;
  }
  function evidence(){
    const a=assi(G);
    function inside(p,tol){
      const w=sub(p,P.o),x=dot(w,P.u),y=dot(w,P.d);
      return Math.abs(dot(w,P.n))/G.Tr.cm<tol&&y>0&&Math.abs(x)<Math.tan(MEZZO)*y&&Math.hypot(x,y)<P.prof;
    }
    // Un'ombra può coprire il centro ma lasciare leggibile la parete.
    // Verifica anche le catene della struttura, non le etichette del preset.
    function visibleStructure([key,x,y]){
      if(!sezioni.visibile(x,y,P,MEZZO,null))return false;
      if(sezioni.visibile(x,y,P,MEZZO,coste&&ombre))return true;
      const name={VS:'Left ventricle',VD:'Right ventricle',AS:'Left atrium',AD:'Right atrium',Ao:'Ascending aorta',AP:'Pulmonary trunk',VCI:'Inferior vena cava'}[key];
      const section=sezione.find(a=>a.nome.startsWith(name));
      if(!section)return false;
      let seen=0,total=0;
      for(const {p} of section.catene)for(let j=0;j<p.length;j+=3){
        const w=sub([p[j],p[j+1],p[j+2]],P.o);
        total++;
        if(sezioni.visibile(dot(w,P.u),dot(w,P.d),P,MEZZO,ombre))seen++;
      }
      return seen>=6&&seen/total>=.2;
    }
    const labels=contatto<35?[]:posEt.filter(visibleStructure).map(e=>e[0]);
    if(contatto>=35&&sezione.some(s=>/^Aortic arch/.test(s.nome)&&s.catene.some(ch=>ch.p.length>30&&inside(Array.from(ch.p.slice(0,3)),.1))))labels.push('Arco');
    const signal=!!sangue?.some(x=>x>0)&&sezione.some(s=>s.catene.some(ch=>ch.p.length>30));
    const angle=Math.acos(Math.min(1,Math.abs(dot(P.n,norm(cross(bersP.d,bersP.u))))))*180/Math.PI;
    const obstruction=ostruzione();
    const quality=root.EcoPratica.quality({id:idVista,labels,apex:inside(a.apE,.75),annulus:inside(a.mi,.95),angle,signal,rot,fan,incl,contact:contatto,obstruction});
    if(bedside?.valve&&quality.ok){
      const valve=valvoleAttuali.find(v=>v.nome===bedside.valve);
      if(!valve||!centratoNelSettore(P,valve,MEZZO)){
        quality.ok=false;quality.msg='Anello di interesse escluso o eccentrico.';
      }
    }
    return quality;
  }
  function reduced(canvas,w){
    const small=document.createElement('canvas');
    small.width=w;small.height=Math.max(1,Math.round(canvas.height*w/canvas.width));
    small.getContext('2d').drawImage(canvas,0,0,w,small.height);
    return small.toDataURL('image/jpeg',.84);
  }
  function frame48(image=true){
    if(!G||!P||!W||!H)return null;
    if(bedside&&!pausa&&Number.isFinite(externalPhase))fase=externalPhase;
    if(sporcoP||fase!==lastRenderPhase||revision!==renderedRevision){
      if(sporcoP){aggiorna();sporcoP=false;}
      disegna();lastRenderPhase=fase;renderedRevision=revision;
    }
    const samples=campioniDoppler();
    return {phase:fase,pose:pose48(),quality:evidence(),samples,mode:!doppler?colore?'Color':'B':pw?tdi?'TDI':'PW':'CW',
      image:image?reduced(tela,560):null,spectrum:image&&doppler&&mm.width&&mm.height?reduced(mm,440):null};
  }
  function pair48(){
    if(!P)return;
    const before={...colorSettings},old=colore;
    fermaFase(fase);colore=true;
    try{return [[90,55],[32,55],[32,86]].map(([scale,gain])=>{
      Object.assign(colorSettings,{scale,gain,persistence:0});disegna();
      return {image:reduced(tela,620),scale,gain};
    });}finally{colore=old;Object.assign(colorSettings,before);disegna();revision++;}
  }
  function open48(options){
    if(!G||!vista.dataset.torace)return false;
    bedside=options;casoAvviato=true;ripristinaMacchina();
    idVista=options.view||'a4c';grado=options.grade||'moderata';posiziona();
    scegliQuadro(options.effusion?'versamento':'normale');scegliLesione(options.lesion||'');
    fc=options.rate||70;angoli(0,options.offset||0,0);
    testo();aggiorna();inquadra();sporcoP=false;
    vista.classList.add('eco-bed');vista.classList.toggle('eco-exam',options.exam);
    if(options.exam)$('[data-mode="avanzata"]')?.click();
    if(options.pose)resume48(options.pose);
    simpson.ripristina(options.measurements);
    revision++;return true;
  }
  const pratica={pose:pose48,frame:frame48,resume:resume48,open:open48,pair:pair48,
    orient(r,f,i){
      if(!attiva||!P||!posa||![r,f,i].every(Number.isFinite))return;
      angoli((r+540)%360-180,f,i);mosso=true;sporcoP=true;revision++;
    },
    contact(p){
      if(!P||!G||!posa)return false;
      const t=G.Tr,skin=root.EcoPratica.toAtlas(t,p);
      if(skin[1]>t.giugulo||skin[1]<t.basso||Math.abs(p.x-490)>268)return false;
      posa=scivola(t,posa,skin);mosso=true;aggiorna();sporcoP=false;
      inquadra();disegna();revision++;return true;
    },
    step(df){fermaFase((fase+1+df/60)%1);revision++;},
    clock(f,rate){externalPhase=f;if(rate)fc=rate;},
    play(){pausa=false;$('#ecoPausa').textContent='Pausa';},
    freeze(){fermaFase(fase);},visible:mostra};
  root.EcoPratica?.instrument(vista,pratica);
  stopRemote=root.EcoRemota?.mount(vista,pratica);
  root.ISO_ECO = { pratica, avviaCaso, acquisisciCaso, visibilitaCaso: on => { if (casoAvviato) mostra(on); }, _masc: masc, _color:()=>lastColorLayer, _fase: f => { fase = f; },
    // Audit puntuale nella maschera prima di grana e riflessioni speculari.
    _materiale(x,y){
      const u=Math.floor(x*pm.width),v=Math.floor(y*pm.height);
      if(!sangue || u<0 || v<0 || u>=pm.width || v>=pm.height)return null;
      const i=v*pm.width+u,mask=px2.getImageData(u,v,1,1).data;
      return [buf[i],sangue[i],mask[0],mask[3]];
    },
    /* per i test: posizione della sonda sullo schermo (pixel della pagina) */
    _sonda: () => { if (!P) return null; const c = $('#eco3d').getBoundingClientRect(); if (local2d) { const q = root.ISO_ECO_2D.proietta(P.o, G.Tr, $('#eco3d').width, $('#eco3d').height); return [c.left + q[0] * c.width / $('#eco3d').width, c.top + q[1] * c.height / $('#eco3d').height]; } if (!cam) return null; const q = new T.Vector3().fromArray(P.o).project(cam); return [(q.x + 1) / 2 * c.width + c.left, (1 - q.y) / 2 * c.height + c.top]; },
    /* per i test: coordinate di schermo (pixel della tela) di un punto 3D, assi e scala */
    _geo: () => { const A = assi(G), sc = p => { const w = sub(p, P.o); return [(dot(w, P.u) * S + ox), (dot(w, P.d) * S + oy), dot(w, P.n) / G.Tr.cm]; };
      return { contattoCm:P.o.map(x=>x/G.Tr.cm), cmPx: G.Tr.cm * S, W, H, apE: sc(A.apE), mi: sc(A.mi), ao: sc(A.ao), lungo: z => sc(add(A.apE, mul(A.asse, z * A.Lc))), asse: [dot(A.asse, P.u), dot(A.asse, P.d)], etichette: posEt.map(e => e[0]) }; }, stato: () => ({ pronto: !!G, vista: idVista, catene: sezione.reduce((s, x) => s + x.catene.length, 0), fase, localizzatore: local2d ? '2d' : r3 ? '3d' : 'assente', bmode: bmode && bmode.stato(), colore, rot,fan,incl, parametriColor:{...colorSettings} }), vista: id => { const b = document.querySelector('#ecoViste button[data-v="' + id + '"]'); if (b) b.click(); } };
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia); else avvia();
})(typeof self !== 'undefined' ? self : this);
