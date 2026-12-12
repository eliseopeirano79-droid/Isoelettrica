const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../ecocardio/volume.js');

function guscio(x, y) {
  const pos = [], tri = [];
  for (const r of [1, .6]) {
    const off = pos.length / 3;
    for (const dz of [-r, r]) for (const dy of [-r, r]) for (const dx of [-r, r]) pos.push(x + dx, y + dy, dz);
    for (const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]]) {
      tri.push(off+a,off+b,off+c,off+c,off+d,off+a);
    }
  }
  return {nome:'Camera',tipo:'mio',pos,tri};
}

test('Lo spazio fra quattro gusci separati resta esterno e ciascun lume rimane aperto', () => {
  const centri = [[-3,0],[3,0],[0,3],[0,-3]];
  const v = V.costruisci(centri.map(([x,y])=>guscio(x,y)),.075);
  for (const [x,y] of centri) {
    assert.equal(v.campiona(x,y,0),V.SANGUE);
    assert.equal(v.campiona(x,y,.8),V.PARETE);
  }
  assert.equal(v.campiona(0,0,0),V.ESTERNO);
});

test('L’ispessimento usa la distanza tridimensionale dal miocardio e conserva il lume centrale', () => {
  const v=V.costruisci([guscio(0,0)],.04,{endocardio:true});
  assert.equal(v.ispessito(0,0,0,.2),false);
  for(const p of [[.5,0,0],[0,-.5,0],[0,0,.5],[.47,.49,.5]]) {
    assert.equal(v.campiona(...p),V.SANGUE);
    assert.equal(v.ispessito(...p,.2),true);
  }
  assert.equal(v.ispessito(1.05,0,0,.2),false);
});
