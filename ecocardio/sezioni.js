/* Geometria condivisa dal localizzatore e dal settore Eco. Coordinate dell'atlante. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EcoSezioni = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub = (a,b) => a.map((x,i)=>x-b[i]);
  const unit = a => { const l=Math.hypot(...a); return a.map(x=>x/l); };
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const index = (a,i) => [a[i],a[i+1],a[i+2]];
  const minC = -.08, maxC = 1.2;

  // In deforma() lo spostamento assiale è lineare in c, il quadrato del
  // fattore radiale è affine in c. Si ricavano i coefficienti dallo stesso
  // campo utilizzato da lembi e reperi, anche nei quadri dilatato e acinetico.
  function movimento(mesh, G, deforma) {
    const n=mesh.nv, pos=new Float32Array(3*n), base=new Float64Array(3*n);
    const radial=new Float64Array(3*n), axial=new Float64Array(n), factor=new Float64Array(n);
    const axis=G.aC || G.axb, origin=G.oC || G.apice, ed=[0,0,0], es=[0,0,0];
    for(let i=0;i<n;i++) {
      const j=i*3, p=index(mesh.pos,j);
      deforma(G,p,0,ed); deforma(G,p,1,es);
      base.set(ed,j);
      const w=sub(ed,origin), z=dot(w,axis), dz=dot(sub(es,ed),axis);
      axial[i]=dz;
      let r2=0, prod=0;
      for(let k=0;k<3;k++) {
        const r=w[k]-axis[k]*z;
        radial[j+k]=r; r2+=r*r; prod+=r*(es[k]-ed[k]-axis[k]*dz);
      }
      const scale=r2>1e-20 ? 1+prod/r2 : 1;
      factor[i]=scale*scale-1;
    }
    const current={pos,tri:mesh.tri,nv:n};
    let previous=NaN;
    function aggiorna(c) {
      if(c===previous)return current;
      previous=c;
      for(let i=0,j=0;i<n;i++,j+=3) {
        const dr=Math.sqrt(Math.max(0,1+factor[i]*c))-1, dz=axial[i]*c;
        for(let k=0;k<3;k++)pos[j+k]=base[j+k]+dr*radial[j+k]+dz*axis[k];
      }
      return current;
    }
    // Scarta solo facce che rimangono interamente dallo stesso lato per
    // l'intero ciclo. Gli estremi radiali e assiali sono limitati separatamente.
    function candidati(P) {
      const sides=new Int8Array(n), dir=dot(P.n,axis), offset=dot(P.o,P.n);
      for(let i=0,j=0;i<n;i++,j+=3) {
        const d=base[j]*P.n[0]+base[j+1]*P.n[1]+base[j+2]*P.n[2]-offset;
        const r=radial[j]*P.n[0]+radial[j+1]*P.n[1]+radial[j+2]*P.n[2];
        const z=axial[i]*dir, a=r*(Math.sqrt(1+minC*factor[i])-1), b=r*(Math.sqrt(1+maxC*factor[i])-1);
        if(d+Math.min(z*minC,z*maxC)+Math.min(a,b)>1e-5)sides[i]=1;
        else if(d+Math.max(z*minC,z*maxC)+Math.max(a,b)<-1e-5)sides[i]=-1;
      }
      const result=[], tri=mesh.tri;
      for(let j=0;j<tri.length;j+=3) {
        const a=tri[j],b=tri[j+1],c=tri[j+2];
        if(!sides[a] || sides[a]!==sides[b] || sides[a]!==sides[c])result.push(a,b,c);
      }
      return new Uint32Array(result);
    }
    return {aggiorna,candidati};
  }

  // Approssimazione geometrica delle superfici, con commissure condivise.
  // Due lembi mitralici e tre lembi per le altre valvole. Nessun salto di
  // rappresentazione quando un taglio longitudinale diventa trasversale.
  function lembi(v) {
    const n=v.n, r=v.r, center=v.c;
    const ref=v.avanti ? sub(v.avanti,center) : v.cus && v.cus.length ? sub(v.cus[0],center) : (Math.abs(n[0])<.8?[1,0,0]:[0,1,0]);
    const ex=unit(ref.map((x,i)=>x-dot(ref,n)*n[i])), ey=cross(n,ex);
    const count=v.nome==='mitrale'?2:3, cols=16, rows=5, leaves=[];
    const angles=v.tipo==='sl' && v.cus?.length===3 ? v.cus.map(p=>{const d=sub(p,center);return Math.atan2(dot(d,ey),dot(d,ex));}).sort((a,b)=>a-b) : Array.from({length:count},(_,i)=>i*2*Math.PI/count);
    const boundaries=angles.map((a,i)=>(a+(i?angles[i-1]:angles.at(-1)-2*Math.PI))/2);
    for(let leaf=0;leaf<count;leaf++) {
      const left=boundaries[leaf], right=leaf+1<count?boundaries[leaf+1]:boundaries[0]+2*Math.PI;
      const closed=[],open=[],tri=[];
      for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++) {
        const u=col/cols,t=row/rows,a=left+(right-left)*u;
        const hinge=[Math.cos(a),Math.sin(a)], edge=u<=.5?left:right;
        const side=Math.abs(2*u-1), belly=Math.sin(Math.PI*u);
        // Coaptazione mitralica lungo una linea, semilunari e tricuspide su tre raggi.
        const tip=[Math.cos(edge)*side,Math.sin(edge)*side];
        if(count===2)tip[0]-=.14*(1-side);
        // Sospensione semilunare: nadir al centro della cuspide e
        // commissure più alte. L'inserzione resta la stessa nelle due pose.
        const semi=v.tipo==='sl', inserzione=semi?.47*side*side:.075*Math.cos(2*a);
        const bordoChiuso=semi?.35+.12*side:.20*(1-side)+.075*side*Math.cos(2*edge);
        const hClosed=(1-t)*inserzione+t*bordoChiuso+.18*Math.sin(Math.PI*t)*belly;
        const hOpen=inserzione*(1-t*belly)+t*belly*(semi?.82:leaf===0?1.1:.87);
        const openRad=1-(semi?.18:.23)*t*belly;
        for(let k=0;k<3;k++) {
          closed.push(center[k]+r*((hinge[0]*(1-t)+tip[0]*t)*ex[k]+(hinge[1]*(1-t)+tip[1]*t)*ey[k]+hClosed*n[k]));
          open.push(center[k]+r*(openRad*(hinge[0]*ex[k]+hinge[1]*ey[k])+hOpen*n[k]));
        }
        if(row<rows&&col<cols) {
          const i=row*(cols+1)+col, j=i+cols+1;
          tri.push(i,j,i+1,i+1,j,j+1);
        }
      }
      leaves.push({cols,rows,chiuso:new Float32Array(closed),aperto:new Float32Array(open),pos:new Float32Array(open.length),tri:new Uint32Array(tri),nv:open.length/3});
    }
    return leaves;
  }
  function animaLembo(leaf,G,c,opening,deforma) {
    const p=[0,0,0],q=[0,0,0];
    for(let j=0;j<leaf.pos.length;j+=3) {
      for(let k=0;k<3;k++)p[k]=leaf.chiuso[j+k]+opening*(leaf.aperto[j+k]-leaf.chiuso[j+k]);
      deforma(G,p,c,q);leaf.pos.set(q,j);
    }
  }

  // Riempi solo pareti delimitate da due anelli effettivamente annidati.
  // Un anello isolato può essere il lume di un vaso intersecato.
  function regioniParete(catene,P,miocardio=()=>true){
    const loops=catene.filter(c=>c.chiusa && c.p.length>=9).map(ch=>{
      const xy=[];let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,area=0;
      for(let j=0;j<ch.p.length;j+=3){
        const v=sub(index(ch.p,j),P.o),x=dot(v,P.u),y=dot(v,P.d);
        xy.push([x,y]);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      for(let i=0,j=xy.length-1;i<xy.length;j=i++)area+=xy[j][0]*xy[i][1]-xy[i][0]*xy[j][1];
      return {ch,xy,left,right,top,bottom,area:Math.abs(area),parent:null,children:[]};
    }).sort((a,b)=>a.area-b.area);
    function inside(poly,x,y){
      let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const a=poly[j],b=poly[i];if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
      }return hit;
    }
    function crosses(a,b,c,d){
      const turn=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
      return turn(a,b,c)*turn(a,b,d)<0 && turn(c,d,a)*turn(c,d,b)<0;
    }
    for(const b of loops)for(const a of loops){
      if(a.area<=b.area || b.left<=a.left || b.right>=a.right || b.top<=a.top || b.bottom>=a.bottom)continue;
      if(!inside(a.xy,...b.xy[0]))continue;
      // Un contorno concavo può intersecare quello interno anche quando ne contiene il primo vertice.
      const crossing=b.xy.some((p,i)=>{const q=b.xy[(i+1)%b.xy.length];
        return a.xy.some((r,j)=>{const s=a.xy[(j+1)%a.xy.length];
          return Math.max(p[0],q[0])>=Math.min(r[0],s[0]) && Math.min(p[0],q[0])<=Math.max(r[0],s[0]) &&
            Math.max(p[1],q[1])>=Math.min(r[1],s[1]) && Math.min(p[1],q[1])<=Math.max(r[1],s[1]) && crosses(p,q,r,s);
        });});
      if(!crossing){b.parent=a;a.children.push(b);break;}
    }
    return loops.filter(a=>!a.parent && a.children.length && miocardio(a.ch) && a.children.some(b=>miocardio(b.ch)))
      .map(a=>{const inner=[];function visit(n){for(const child of n.children){inner.push(child.ch);visit(child);}}visit(a);return {outer:a.ch,inner};});
  }
  // Griglia nel piano immagine. Gli estremi coincidenti alle giunzioni sono leciti.
  // Livello 0 = indeterminato, 1 = tessuto, -1 = spazio libero, 2 = spazio
  // libero racchiuso da due interfacce dello stesso organo lungo entrambi gli assi.
  function scansioni(w,h,diametroVasale=Infinity){
    const rows=Array.from({length:h},()=>[]),cols=Array.from({length:w},()=>[]);
    const diagonali=Array.from({length:w+h-1},()=>[]),antidiagonali=Array.from({length:w+h-1},()=>[]);
    function inserisci(lines,p,q,a,b,sign,owner){
      if(p===q)return;
      const lo=Math.max(0,Math.ceil(Math.min(p,q)-.5)),end=Math.min(lines.length,Math.ceil(Math.max(p,q)-.5));
      for(let i=lo;i<end;i++)lines[i].push([a+(b-a)*(i+.5-p)/(q-p),sign,owner]);
    }
    function aggiungi(x,y,u,v,owner){
      inserisci(rows,y,v,x,u,Math.sign(v-y),owner);
      inserisci(cols,x,u,y,v,Math.sign(x-u),owner);
      inserisci(diagonali,y-x+w-.5,v-u+w-.5,x,u,Math.sign(v-y-u+x),owner);
      inserisci(antidiagonali,y+x-.5,v+u-.5,x,u,Math.sign(v-y+u-x),owner);
    }
    function leggi(lines,limit,write,scala=1){
      for(let line=0;line<lines.length;line++){
        const events=lines[line];events.sort((a,b)=>a[0]-b[0]);let last=null;
        for(let j=0;j<events.length;){
          const e=events[j++];let sign=e[1],id=e[2];
          // Superfici coincidenti, cuspidi tangenti e cuciture non forzano una parità.
          while(j<events.length && events[j][0]-e[0]<.015){const q=events[j++];if(q[1]!==sign)sign=0;if(q[2]!==id)id=0;}
          if(last && sign && last[1]===-sign){
            // Un vaso con una sola superficie rappresenta il contorno del sangue.
            // Una corda larga fra due facce dello stesso vaso non è parete miocardica.
            const stesso=id!==0 && id===last[2];
            const lumeVaso=stesso && id<0 && (e[0]-last[0])*scala>diametroVasale;
            const kind=lumeVaso || sign<0?-1:(id>0 && last[2]>0?1:0);
            const owner=kind<0 && stesso?Math.abs(id):0;
            const lo=Math.max(0,Math.ceil(last[0]-.5)),end=Math.min(limit,Math.ceil(e[0]-.5));
            for(let n=lo;n<end;n++)write(line,n,kind,owner);
          }
          last=[e[0],sign,id];
        }
      }
    }
    function applica(mask){
      const result=new Int8Array(w*h),voti=new Int8Array(w*h);
      const primoLume=new Uint16Array(w*h),confermaLume=new Uint8Array(w*h);
      function vota(x,y,kind,owner){
        if(y<0 || y>=h)return;
        const i=y*w+x;voti[i]+=kind;
        if(!owner)return;
        if(primoLume[i]===owner)confermaLume[i]=1;
        else if(!primoLume[i])primoLume[i]=owner;
      }
      leggi(rows,w,(y,x,kind,id)=>vota(x,y,kind,id));
      leggi(cols,h,(x,y,kind,id)=>vota(x,y,kind,id));
      leggi(diagonali,w,(l,x,kind,id)=>vota(x,l-w+1+x,kind,id),Math.SQRT2);
      leggi(antidiagonali,w,(l,x,kind,id)=>vota(x,l-x,kind,id),Math.SQRT2);
      // Un solo intervallo fra superfici aperte non basta per tracciare un muro
      // rettilineo fino al margine di una riga. Le zone ambigue restano al contorno locale.
      for(let i=0;i<result.length;i++){
        if(voti[i]>=2){mask[i]=1;result[i]=1;}
        else if(voti[i]<=-2){mask[i]=0;result[i]=confermaLume[i]?2:-1;}
      }
      return result;
    }
    return {aggiungi,applica};
  }
  function incrociPropri(paths,cellSize=12){
    const cells=new Map(),events=[];
    for(const points of paths)for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],tested=new Set();
      for(let y=Math.floor(Math.min(a[1],b[1])/cellSize);y<=Math.floor(Math.max(a[1],b[1])/cellSize);y++)
        for(let x=Math.floor(Math.min(a[0],b[0])/cellSize);x<=Math.floor(Math.max(a[0],b[0])/cellSize);x++){
          const key=x+','+y,bin=cells.get(key)||[];
          for(const other of bin){
            if(tested.has(other))continue;tested.add(other);
            const [c,d]=other,sx=d[0]-c[0],sy=d[1]-c[1],det=dx*sy-dy*sx;
            if(Math.abs(det)<1e-7)continue;
            const rx=c[0]-a[0],ry=c[1]-a[1],t=(rx*sy-ry*sx)/det,u=(rx*dy-ry*dx)/det;
            if(t>1e-5 && t<1-1e-5 && u>1e-5 && u<1-1e-5)events.push([a[0]+t*dx,a[1]+t*dy]);
          }
        }
      const segment=[a,b];
      for(let y=Math.floor(Math.min(a[1],b[1])/cellSize);y<=Math.floor(Math.max(a[1],b[1])/cellSize);y++)
        for(let x=Math.floor(Math.min(a[0],b[0])/cellSize);x<=Math.floor(Math.max(a[0],b[0])/cellSize);x++){
          const key=x+','+y;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(segment);
        }
    }
    return events;
  }
  function paretiAnnidate(catene,P){return regioniParete(catene,P).flatMap(r=>[r.outer,...r.inner]);}
  // La normale a un anello deformato è perpendicolare alle tangenti deformate.
  function anelloAttuale(v,G,c,deforma){
    const t=unit(cross(v.n,Math.abs(v.n[0])<.8?[1,0,0]:[0,1,0])),b=cross(v.n,t);
    const centro=deforma(G,v.c,c,[]), tangent=d=>{
      const sample=k=>deforma(G,v.c.map((a,i)=>a+k*d[i]*.2*v.r),c,[]);
      return sub(sample(1),sample(-1));
    };
    const deformPoint=p=>deforma(G,p,c,[]);
    return {...v,c:centro,n:unit(cross(tangent(t),tangent(b))),avanti:v.avanti&&deformPoint(v.avanti),cus:v.cus?.map(deformPoint)};
  }
  function visibile(x,z,P,mezzo,ombre) {
    const r=Math.hypot(x,z),ang=Math.atan2(x,z);
    if(z<=0 || r>P.prof || Math.abs(ang)>=mezzo)return false;
    if(!ombre)return true;
    const bin=Math.min(ombre.length-1,Math.floor((ang+mezzo)/(2*mezzo)*ombre.length));
    return r<=ombre[bin];
  }
  return {scansioni,movimento,lembi,animaLembo,incrociPropri,paretiAnnidate,regioniParete,anelloAttuale,visibile};
});