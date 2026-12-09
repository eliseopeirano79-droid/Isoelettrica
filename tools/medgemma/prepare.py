"""Verifica provenienza, revisioni e separazione per famiglie prima di esportare i tre split."""
import argparse
import hashlib
import json
import random
from collections import Counter, defaultdict
from pathlib import Path

def read(path):
    return [json.loads(s) for s in path.read_text().splitlines() if s.strip()]

def dumps(rows):
    return "".join(json.dumps(r, ensure_ascii=False, separators=(",",":"))+"\n" for r in rows)

def split(rows, reviews):
    eligible = []
    ids = set()
    for row in rows:
        digest = hashlib.sha256(json.dumps({k:v for k,v in row.items() if k != "digest"}, ensure_ascii=False, separators=(",",":")).encode()).hexdigest()
        if row["digest"] != digest or row["id"] in ids or row["synthetic"] is not True:
            raise ValueError("Identità o impronta non valida: "+row["id"])
        ids.add(row["id"])
        review = reviews.get(row["id"])
        if review and (review.get("digest") != digest or not review.get("reviewer") or review.get("decision") not in ("approved","rejected")):
            raise ValueError("Revisione non valida: "+row["id"])
        if review and review["decision"] == "rejected":
            continue
        if row["review"] == "deterministico" and row.get("truth") or review:
            eligible.append(row)
    if set(reviews)-ids:
        raise ValueError("Revisione senza esempio corrispondente")
    # Componenti connesse: qualsiasi parentela, famiglia o coppia identica mantiene i record insieme.
    leaders = {}
    def leader(k):
        leaders.setdefault(k,k)
        while leaders[k] != k:
            leaders[k] = leaders[leaders[k]]
            k = leaders[k]
        return k
    for r in eligible:
        keys = ["family:"+r["family"], "patient:"+r["patient"],
                "pair:"+hashlib.sha256(dumps(r["messages"]).encode()).hexdigest()]
        for k in keys[1:]:
            a,b=leader(keys[0]),leader(k)
            leaders[max(a,b)] = min(a,b)
    groups=defaultdict(list)
    for r in eligible:
        groups[leader("family:"+r["family"])].append(r)
    if len(groups)<3:
        raise ValueError("Servono almeno tre famiglie indipendenti")
    keys=sorted(groups)
    random.Random(4702).shuffle(keys)
    n=max(1,round(.16*len(keys)))
    out={"train":[],"validation":[],"test":[]}
    for i,k in enumerate(keys):
        dest="test" if i<n else "validation" if i<2*n else "train"
        out[dest].extend(sorted(groups[k],key=lambda r:r["id"]))
    return out, len(rows)-len(eligible)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("candidates",type=Path);p.add_argument("output",type=Path);p.add_argument("--reviews",type=Path)
    a=p.parse_args()
    reviews=read(a.reviews) if a.reviews else []
    if len({r["id"] for r in reviews})!=len(reviews):
        p.error("Revisioni duplicate")
    splits,pending=split(read(a.candidates),{r["id"]:r for r in reviews})
    a.output.mkdir(parents=True,exist_ok=False)
    manifest={"seed":4702,"excluded":pending,"splits":{}}
    for k,rows in splits.items():
        data=dumps(rows).encode()
        (a.output/(k+".jsonl")).write_bytes(data)
        manifest["splits"][k]={"rows":len(rows),"sha256":hashlib.sha256(data).hexdigest(),
                               "families":sorted({r["family"] for r in rows}),"tasks":dict(Counter(r["task"] for r in rows))}
    (a.output/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
    print(json.dumps(manifest,ensure_ascii=False))
if __name__=="__main__":
    main()
