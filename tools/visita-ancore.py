"""blender -b -t 1 --factory-startup --python-exit-code 1 -P tools/visita-ancore.py
Controllo geometrico indipendente sui dati non modificati del manichino a riposo.
Nessuna inferenza sui reperi del singolo paziente o sulla loro validità clinica.
"""
import json, struct, math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
buf = Path('paziente-corpo.bin').read_bytes()
assert buf[:4] == b'ISOP'
base = 8 + struct.unpack_from('<I',buf,4)[0]
h = json.loads(buf[8:base])
def rows(block,fmt,n):
    i,count = block
    return list(struct.iter_unpack('<'+str(n)+fmt,buf[base+i:base+i+count]))
faces = rows(h['gruppi']['pelle'],'H',3)+rows(h['gruppi']['camice'],'H',3)
for variant,data in h['varianti'].items():
    xyz = rows(data['pos'],'f',3)
    joints = dict(zip(h['ossa'],map(Vector,rows(data['giunti'],'f',3))))
    surface = BVHTree.FromPolygons(xyz,faces,all_triangles=True)
    contacts = []
    for side in ['R','L']:
        for start,end,upslope in [('lowerarm01','wrist',1),('lowerleg01','foot',0)]:
            center = joints[start+'.'+side].lerp(joints[end+'.'+side],.70)
            d = Vector((0,upslope,1)).normalized()
            point,n,idx,dist = surface.ray_cast(center+1.1*d,-d)
            assert point is not None and 0<dist<1.1,(variant,side,start,dist)
            contacts.append(idx)
    for x,y in [(450,325),(530,325),(570,357),(610,389),(687,389),(758,389)]:
        angle = math.pi*(x-490)/536
        d = Vector((math.sin(angle),0,math.cos(angle)))
        point,n,idx,dist = surface.ray_cast((0,3.8+(325-y)*.007,0),d)
        assert point is not None and 0<dist<3,(variant,x,point)
        assert n.dot(d)>0,(variant,x,'normale verso interno')
        contacts.append(idx)
    assert len(set(contacts))==10
    print(variant,len(xyz),'vertici · 10 intersezioni distinte',contacts)
