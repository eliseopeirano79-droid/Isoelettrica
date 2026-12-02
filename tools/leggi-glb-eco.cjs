'use strict';
const fs=require('node:fs'),path=require('node:path'),E=require('../eco.js');
function carica(nome){
  const bytes=fs.readFileSync(path.join(__dirname,'../prototipo-cuore',nome)),len=bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.subarray(20,20+len)),bin=bytes.subarray(28+len);
  function leggi(id){
    const a=doc.accessors[id],view=doc.bufferViews[a.bufferView];
    const T={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    return new T(bin.buffer,bin.byteOffset+(view.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
  }
  return doc.nodes.filter(n=>n.mesh!==undefined).map(n=>{
    const p=doc.meshes[n.mesh].primitives[0],nome=n.extras?.sourceName||n.name.replaceAll('_',' ');
    return {...E.salda(leggi(p.attributes.POSITION),leggi(p.indices)),nome,tipo:E.tipoDi(nome),layer:n.extras?.layer,asseEtichetta:n.extras?.ecoTrunkAxis};
  });
}
module.exports=carica;
