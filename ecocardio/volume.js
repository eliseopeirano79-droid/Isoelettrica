/* Volumi di parete e sangue nello spazio di riferimento dell'atlante Eco. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EcoVolume = factory();
})(typeof self === 'undefined' ? this : self, function() {
  'use strict';
  const ESTERNO=0, SANGUE=1, PARETE=2;
  // La ricostruzione dell'albero aortico è una superficie singola. Le cave,
  // le vene polmonari e il tronco polmonare hanno pareti interne ed esterne.
  const superficieAortica = nome => /^(Ascending aorta|Aortic arch|Aorta thoracica|Truncus brachiocephalicus|Arteria (carotis|subclavia))/.test(nome);

  function costruisci(meshes, passo) {
    const pareti=meshes.filter(m=>['mio','atrio','vaso'].includes(m.tipo));
    const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    for(const m of pareti)for(let j=0;j<m.pos.length;j++){
      const k=j%3;min[k]=Math.min(min[k],m.pos[j]);max[k]=Math.max(max[k],m.pos[j]);
    }
    const origine=min.map(x=>x-2.137*passo);
    const dims=max.map((v,i)=>Math.ceil((v-origine[i])/passo)+3);
    const stride=[1,dims[0],dims[0]*dims[1]], size=stride[2]*dims[2];
    const labels=new Uint8Array(size), distanza=new Int8Array(size).fill(120);
    function classifica(parti,vaso) {
      if(!parti.length)return;
      const voti=new Int8Array(size).fill(-3), racchiuso=new Uint8Array(size);
      for(let k=0;k<3;k++){
        const u=(k+1)%3,v=(k+2)%3,nu=dims[u],nv=dims[v],lines=new Array(nu*nv);
        for(const {pos,tri} of parti){
          const pts=new Float64Array(pos.length);
          for(let j=0;j<pos.length;j++)pts[j]=(pos[j]-origine[j%3])/passo;
          for(let t=0;t<tri.length;t+=3){
            const a=tri[t]*3,b=tri[t+1]*3,c=tri[t+2]*3;
            const x=pts[a+u],y=pts[a+v],z=pts[a+k];
            const bx=pts[b+u]-x,by=pts[b+v]-y,cx=pts[c+u]-x,cy=pts[c+v]-y,det=bx*cy-by*cx;
            if(Math.abs(det)<1e-10)continue;
            const x0=Math.ceil(x+Math.min(0,bx,cx)),x1=Math.floor(x+Math.max(0,bx,cx));
            const y0=Math.ceil(y+Math.min(0,by,cy)),y1=Math.floor(y+Math.max(0,by,cy));
            const bz=pts[b+k]-z,cz=pts[c+k]-z;
            for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
              const p=((i-x)*cy-(j-y)*cx)/det,q=(bx*(j-y)-by*(i-x))/det;
              if(p<0 || q<0 || p+q>1)continue;
              const at=j*nu+i;
              (lines[at] || (lines[at]=[])).push(z+p*bz+q*cz);
            }
          }
        }
        for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
          const hits=lines[j*nu+i];
          if(!hits || hits.length<2)continue;
          hits.sort((a,b)=>a-b);
          let n=0;
          for(const z of hits)if(!n || z-hits[n-1]>1e-5)hits[n++]=z;
          const partenza=i*stride[u]+j*stride[v],step=stride[k];
          if(!vaso)for(let q=0;q<n;q++){
            const z=hits[q],end=Math.min(dims[k]-1,Math.floor(z+2));
            for(let h=Math.max(0,Math.ceil(z-2));h<=end;h++){
              const at=partenza+h*step;
              distanza[at]=Math.min(distanza[at],Math.round(60*Math.abs(h-z)));
            }
          }
          // Una linea con un numero dispari di incroci passa per un'apertura
          // dell'atlante. L'ingresso da +infinito e da -infinito discordano.
          // Non può decidere il materiale, ma delimita ancora l'inviluppo.
          for(let p=0;p<n-1;p++){
            const stop=Math.ceil(hits[p+1]),sign=p%2===0?1:-1;
            for(let h=Math.ceil(hits[p]),idx=partenza+h*step;h<stop;h++,idx+=step){
              racchiuso[idx]++;
              if(n%2!==0)voti[idx]++;
              else if(sign>0)voti[idx]+=2;
            }
          }
        }
      }
      for(let i=0;i<size;i++){
        if(vaso){if(voti[i]>0 && labels[i]!==PARETE)labels[i]=SANGUE;}
        else if(voti[i]>0)labels[i]=PARETE;
        else if(racchiuso[i]>=2)labels[i]=SANGUE;
      }
    }
    classifica(pareti.filter(m=>!superficieAortica(m.nome)),false);
    classifica(pareti.filter(m=>superficieAortica(m.nome)),true);
    // Distanza firmata alla parete. I tagli radenti richiedono l'intersezione
    // subvoxel: un voto binario sugli otto vertici sposterebbe il bordo.
    for(let i=0;i<size;i++)if(labels[i]!==PARETE)distanza[i]=-distanza[i];
    const nx=dims[0],ny=dims[1],nz=dims[2],sz=stride[2],inv=1/passo;
    function campiona(x,y,z) {
      const a=(x-origine[0])*inv,b=(y-origine[1])*inv,c=(z-origine[2])*inv;
      const i=Math.floor(a),j=Math.floor(b),k=Math.floor(c);
      if(i<0||j<0||k<0||i+1>=nx||j+1>=ny||k+1>=nz)return ESTERNO;
      const p=i+j*nx+k*sz,fx=a-i,fy=b-j,fz=c-k;
      const l0=labels[p],l1=labels[p+1],l2=labels[p+nx],l3=labels[p+nx+1],
        l4=labels[p+sz],l5=labels[p+sz+1],l6=labels[p+sz+nx],l7=labels[p+sz+nx+1];
      if(l0===l1 && l0===l2 && l0===l3 && l0===l4 && l0===l5 && l0===l6 && l0===l7)return l0;
      function peso(l){
        const low=((l0===l)*(1-fx)+(l1===l)*fx)*(1-fy)+((l2===l)*(1-fx)+(l3===l)*fx)*fy;
        const high=((l4===l)*(1-fx)+(l5===l)*fx)*(1-fy)+((l6===l)*(1-fx)+(l7===l)*fx)*fy;
        return low*(1-fz)+high*fz;
      }
      const riga=p=>(1-fx)*distanza[p]+fx*distanza[p+1];
      const piano=p=>(1-fy)*riga(p)+fy*riga(p+nx);
      if((1-fz)*piano(p)+fz*piano(p+sz)>0)return PARETE;
      return peso(SANGUE)>peso(ESTERNO)?SANGUE:ESTERNO;
    }
    return {campiona};
  }
  return {costruisci,superficieAortica,ESTERNO,SANGUE,PARETE};
});
