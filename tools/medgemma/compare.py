"""Confronta due report sugli stessi esempi, conserva gli errori per la revisione clinica."""
import argparse
import json
from pathlib import Path

def compare(base, candidate):
    def keyed(report):
        rows={r["id"]:r for r in report["cases"]}
        if len(rows)!=len(report["cases"]):
            raise ValueError("ID duplicati nel report")
        return rows
    a,b=keyed(base),keyed(candidate)
    if a.keys()!=b.keys() or not a:
        raise ValueError("I set di valutazione differiscono o sono vuoti")
    report={"base":base["model"],"candidato":candidate["model"],"per_compito":{},"regressioni":[],"revisione_clinica":[]}
    for id_,old in a.items():
        new=b[id_]
        if (old["digest"],old["expected"],old["task"])!=(new["digest"],new["expected"],new["task"]):
            raise ValueError("Esempi o ground truth diversi: "+id_)
        s,t=old["score"],new["score"]
        if s is None and t is None:
            report["revisione_clinica"].append({"id":id_,"atteso":old["expected"],"base":old["prediction"],"candidato":new["prediction"]})
            continue
        if type(s) is not bool or type(t) is not bool:
            raise ValueError("Criterio di valutazione diverso: "+id_)
        entry=report["per_compito"].setdefault(old["task"],{"esempi":0,"base_corretti":0,"candidato_corretti":0})
        entry["esempi"]+=1;entry["base_corretti"]+=s;entry["candidato_corretti"]+=t
        if s and not t:report["regressioni"].append(id_)
    return report

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for name in ("base","candidate","output"):p.add_argument(name,type=Path)
    opt=p.parse_args()
    result=compare(json.loads(opt.base.read_text()),json.loads(opt.candidate.read_text()))
    with opt.output.open("x") as f:json.dump(result,f,ensure_ascii=False,indent=2)
