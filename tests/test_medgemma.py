"""Verifiche locali della pipeline e del protocollo verso LiteRT-LM."""
import gzip
import http.client
import json
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

TOOLS=Path(__file__).resolve().parents[1]/"tools"/"medgemma"
sys.path.insert(0,str(TOOLS))
import compare
import evaluate
import prepare
import serve

class Dataset(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with gzip.open(TOOLS/"dataset/candidati-v1.jsonl.gz","rt") as f:
            cls.rows=[json.loads(line) for line in f]

    def test_splits(self):
        splits,pending=prepare.split(self.rows,{})
        manifest=json.loads((TOOLS/"dataset/manifest-v1.json").read_text())
        self.assertEqual(pending,manifest["excluded"])
        seen={k:set() for k in ("family","patient","pair")}
        for name,rows in splits.items():
            text=prepare.dumps(rows)
            self.assertEqual(prepare.hashlib.sha256(text.encode()).hexdigest(),manifest["splits"][name]["sha256"])
            for field in seen:
                here={prepare.dumps(row["messages"]) if field=="pair" else row[field] for row in rows}
                self.assertFalse(seen[field]&here)
                seen[field].update(here)

    def test_revision(self):
        row=next(r for r in self.rows if r["review"]=="da_revisionare")
        review={"id":row["id"],"digest":row["digest"],"decision":"approved","reviewer":"revisore del test"}
        groups,_=prepare.split(self.rows,{row["id"]:review})
        self.assertIn(row["id"],[r["id"] for rows in groups.values() for r in rows])
        with self.assertRaises(ValueError):
            prepare.split(self.rows,{row["id"]:{**review,"digest":"superata"}})
        with self.assertRaises(ValueError):
            prepare.split([{**row,"source":"sostituita"}],{})

    def test_eval(self):
        row=next(r for r in self.rows if (r["truth"] or {}).get("unit")=="bpm")
        with tempfile.TemporaryDirectory() as d:
            base=Path(d)/"result.json"
            result=evaluate.write_report(base,[row],lambda p:row["messages"][-1]["content"],"fixture")
            self.assertEqual((result["correct"],result["graded"]),(1,1))
            report=json.loads(base.read_text())
            self.assertEqual(compare.compare(report,report)["regressioni"],[])
            wrong={**report,"cases":[{**report["cases"][0],"score":False}]}
            self.assertEqual(compare.compare(report,wrong)["regressioni"],[row["id"]])
            self.assertFalse(evaluate.score("125 mmHg",row["truth"]))
            with self.assertRaises(FileExistsError):
                evaluate.write_report(base,[],lambda p:"","fixture")

class Upstream(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        assert self.path=="/v1/models"
        self.send_response(200);self.end_headers()
        self.wfile.write(json.dumps({"data":[{"id":serve.MODEL}]}).encode())
    def do_POST(self):
        assert self.path=="/v1/chat/completions"
        self.server.last=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(200);self.send_header("Content-Type","text/event-stream");self.end_headers()
        self.wfile.write(b'data: {"choices":[{"delta":{"content":"fixture"}}]}\n\ndata: [DONE]\n\n')

class Proxy(unittest.TestCase):
    def setUp(self):
        self.up=ThreadingHTTPServer(("127.0.0.1",0),Upstream)
        self.server=ThreadingHTTPServer(("127.0.0.1",0),serve.Handler)
        self.server.hosts={"127.0.0.1:"+str(self.server.server_port)}
        self.server.token="codice-fixture";self.server.scheme="http"
        self.server.runtime_port=self.up.server_port;self.server.generation=threading.Lock()
        for serv in (self.up,self.server):
            threading.Thread(target=serv.serve_forever,args=(.01,),daemon=True).start()
            self.addCleanup(serv.server_close);self.addCleanup(serv.shutdown)
    def request(self,path,body=None,token="codice-fixture"):
        conn=http.client.HTTPConnection("127.0.0.1",self.server.server_port,timeout=3)
        try:
            conn.request("GET" if body is None else "POST",path,body,{"X-Iso-Token":token})
            resp=conn.getresponse();return resp.status,resp.read()
        finally:conn.close()
    def test_status(self):
        status,body=self.request("/medical-api/status")
        self.assertEqual((status,json.loads(body)["model"]),(200,serve.MODEL))
        self.assertEqual(self.request("/medical-api/status",token="")[0],403)
        self.assertEqual(self.request("/index.html")[0],200)
        self.assertEqual(self.request("/prototipo-cuore/ATTRIBUZIONI.md")[0],200)
    def test_generation(self):
        body={"messages":[{"role":"user","content":"Domanda sintetica"}],"max_tokens":64}
        status,stream=self.request("/medical-api/chat",json.dumps(body))
        self.assertEqual(status,200);self.assertIn(b"data: [DONE]",stream)
        self.assertEqual(self.up.last,{"messages":body["messages"],"max_completion_tokens":64,"model":serve.MODEL,"stream":True})
        self.assertEqual(self.request("/medical-api/chat",json.dumps({**body,"max_tokens":-1}))[0],400)
