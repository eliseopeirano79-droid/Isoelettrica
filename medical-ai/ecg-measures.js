/* Intervalli condivisi dal monitor, dal tutor e dal generatore di esempi. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IsoEcgMeasures = factory();
})(globalThis, function () {
  'use strict';
  function read(st, time) {
    if (!st) return { state: 'attesa' };
    if (st.cfg.mode === 'sampled') {
      const beats = st.battiti || [];
      if (beats.length < 2) return { state: 'campionato', peaks: beats.length };
      const rr = (beats.at(-1) - beats[0]) / (beats.length - 1);
      return { state: 'campionato', peaks: beats.length, rr, hr: 60000 / rr };
    }
    if (st.cfg.mode === 'continuous') return { state: 'continuo' };
    const beats = st.ev.filter(e => e.kind === 'V' && e.t <= time);
    if (beats.length < 2) return { state: 'attesa' };
    const last = beats.at(-1), rr = last.t - beats.at(-2).t;
    const base = beats.findLast(e => e.meta.paced || ['conducted','escape-j','escape-v','vt'].includes(e.meta.type)) || last;
    const prev = beats.slice(0, beats.indexOf(base)).findLast(e => e.meta.type === base.meta.type);
    const rrBase = prev ? base.t - prev.t : rr;
    const m = { state:'simulato', hr:60000/rr, rr, qrs:base.meta.w, beat:base.meta.type, irregular:st.cfg.atrial === 'af' };
    if (base.meta.type === 'conducted' && !['af','flutter'].includes(st.cfg.atrial) && st.cfg.mode !== 'svt') {
      const atrium = st.ev.findLast(e => e.kind === 'A' && e.t < base.t && base.t-e.t < 450 && !e.meta.blocked && e.meta.type !== 'retro');
      if (atrium) m.pr = base.t-atrium.t;
    } else if (base.meta.type === 'paced-crt') m.prNote = 'stimolato';
    else if (base.meta.paced || st.cfg.mode === 'vt' || st.cfg.av === 'III') m.prNote = 'dissociato';
    if (base.meta.type !== 'vt' && Number.isFinite(base.meta.qt) && rrBase > 0) {
      m.qt = base.meta.qt;
      m.qtcB = m.qt / Math.sqrt(rrBase/1000);
      m.qtcF = m.qt / Math.cbrt(rrBase/1000);
    }
    return m;
  }
  return { read };
});
