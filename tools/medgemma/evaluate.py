"""Confronto riproducibile con ground truth. Le risposte aperte richiedono un revisore."""
import argparse
import hashlib
import json
import re
import urllib.request
from pathlib import Path

def records(dataset, split):
    path=dataset/(split+".jsonl")
    meta=json.loads((dataset/"manifest.json").read_text())["splits"][split]
    content=path.read_bytes()
    if hashlib.sha256(content).hexdigest()!=meta["sha256"]:
        raise ValueError("Il dataset è cambiato dopo lo split")
    return [json.loads(l) for l in content.splitlines()]

def score(pred, truth):
    if not truth:
        return None
    if truth["kind"]=="parola":
        return pred.strip().casefold().rstrip(".")==truth["value"]
    m=re.fullmatch(r"\s*([-+]?\d+(?:[.,]\d+)?)\s*"+re.escape(truth["unit"])+r"\.?\s*",pred,re.I)
    return bool(m and abs(float(m[1].replace(",","."))-truth["value"])<=truth["tolerance"])

def write_report(path,rows,predict,model):
    results=[]
    for row in rows:
        prompt=row["messages"][:-1];answer=predict(prompt)
        results.append({"id":row["id"],"digest":row["digest"],"task":row["task"],"prediction":answer,
                        "expected":row["messages"][-1]["content"],"score":score(answer,row["truth"])})
    scored=[r for r in results if r["score"] is not None]
    report={"model":model,"graded":len(scored),"correct":sum(r["score"] for r in scored),
            "human_review":len(results)-len(scored),"cases":results}
    with path.open("x") as f:
        json.dump(report,f,ensure_ascii=False,indent=2)
    return {k:v for k,v in report.items() if k!="cases"}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("dataset",type=Path);p.add_argument("output",type=Path);p.add_argument("--model",required=True)
    p.add_argument("--port",type=int,default=9379);p.add_argument("--split",choices=["validation","test"],default="test")
    args=p.parse_args()
    def predict(messages):
        data=json.dumps({"model":args.model,"messages":messages,"stream":False,"temperature":0,"max_completion_tokens":384}).encode()
        req=urllib.request.Request(f"http://127.0.0.1:{args.port}/v1/chat/completions",data,{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=240) as r:
            return json.load(r)["choices"][0]["message"]["content"]
    print(write_report(args.output,records(args.dataset,args.split),predict,args.model))
if __name__=="__main__":
    main()
