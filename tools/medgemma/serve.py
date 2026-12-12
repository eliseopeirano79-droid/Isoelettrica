"""Serve la PWA e inoltra solo richieste MedGemma a LiteRT-LM sul loopback del Mac."""
import argparse
import hmac
import http.client
import ipaddress
import json
import mimetypes
import secrets
import ssl
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
MODEL = "medgemma-2-e4b"
DIRS = {"atlante", "atlante-reale", "ecocardio", "prototipo-cuore", "medical-ai", "visita"}
EXT = {".html", ".js", ".mjs", ".css", ".wasm", ".webmanifest", ".json", ".glb", ".bin", ".jpg", ".jpeg", ".png", ".webp", ".svg", ".txt"}

def payload(raw):
    obj = json.loads(raw)
    if not isinstance(obj, dict):
        raise ValueError()
    msgs, tokens = obj.get("messages"), obj.get("max_tokens")
    if type(tokens) is not int or not (1 <= tokens <= 1536) or not isinstance(msgs, list) or not 1 <= len(msgs) <= 8:
        raise ValueError()
    if any(not isinstance(m, dict) or set(m) != {"role", "content"} or m["role"] not in ("system", "user", "assistant")
           or not isinstance(m["content"], str) for m in msgs) or sum(len(m["content"]) for m in msgs) > 40000:
        raise ValueError()
    return json.dumps({"model": MODEL, "messages": msgs, "max_completion_tokens": tokens, "stream": True}).encode()

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Domande, documenti, codici e risposte restano fuori dai log.

    def reply(self, code, obj):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def valid_host(self):
        return self.headers.get("Host", "") in self.server.hosts

    def authorized(self):
        origin = self.headers.get("Origin")
        if origin and origin != self.server.scheme + "://" + self.headers.get("Host", ""):
            return False
        return self.valid_host() and hmac.compare_digest(self.headers.get("X-Iso-Token", "").encode(), self.server.token.encode())

    def upstream(self):
        return http.client.HTTPConnection("127.0.0.1", self.server.runtime_port, timeout=180)

    def do_GET(self):
        if not self.valid_host():
            return self.reply(403, {})
        req = unquote(urlsplit(self.path).path)
        if req == "/medical-api/status":
            if not self.authorized():
                return self.reply(403, {})
            con = self.upstream()
            try:
                con.request("GET", "/v1/models")
                r = con.getresponse()
                if r.status != 200 or not any(m.get("id") == MODEL for m in json.loads(r.read(2**20)).get("data", [])):
                    return self.reply(503, {"error":"alias assente"})
                return self.reply(200, {"model":MODEL, "protocol":1})
            except (OSError, ValueError, http.client.HTTPException):
                return self.reply(503, {})
            finally:
                con.close()
        if req.endswith("/"):
            req += "index.html"
        file = (ROOT / req.lstrip("/")).resolve()
        is_attribution = file == ROOT / "prototipo-cuore" / "ATTRIBUZIONI.md"
        if not file.is_relative_to(ROOT) or (file.suffix.lower() not in EXT and not is_attribution) or not file.is_file():
            return self.reply(404, {})
        parts = file.relative_to(ROOT).parts
        if any(s.startswith(".") for s in parts) or (len(parts)>1 and parts[0] not in DIRS) or file.name.startswith("package"):
            return self.reply(404, {})
        self.send_response(200)
        mt = {".mjs":"text/javascript",".wasm":"application/wasm",".webmanifest":"application/manifest+json"}
        self.send_header("Content-Type", mt.get(file.suffix, mimetypes.guess_type(str(file))[0] or "application/octet-stream"))
        self.send_header("Content-Length", str(file.stat().st_size))
        self.send_header("Referrer-Policy","no-referrer")
        self.end_headers()
        try:
            with file.open("rb") as f:
                while data := f.read(256 * 1024):
                    self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_POST(self):
        if self.path != "/medical-api/chat" or not self.authorized():
            return self.reply(403, {})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 180000:
                raise ValueError()
            data = payload(self.rfile.read(size))
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {})
        if not self.server.generation.acquire(blocking=False):
            return self.reply(409, {})
        con = self.upstream()
        started = False
        try:
            con.request("POST","/v1/chat/completions",data,{"Content-Type":"application/json"})
            res = con.getresponse()
            if res.status != 200 or "text/event-stream" not in res.getheader("Content-Type", ""):
                return self.reply(502, {"error":"stream LiteRT-LM indisponibile"})
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            started = True
            while line := res.readline(262144):
                self.wfile.write(line)
                self.wfile.flush()
                if line.strip() == b"data: [DONE]":
                    break
        except (OSError,http.client.HTTPException):
            if not started:
                self.reply(503, {})
        finally:
            con.close()
            self.server.generation.release()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8770)
    parser.add_argument("--runtime-port", type=int, default=9379)
    parser.add_argument("--cert", type=Path)
    parser.add_argument("--key", type=Path)
    args = parser.parse_args()
    ip = ipaddress.IPv4Address(args.bind)
    lan = any(ip in ipaddress.ip_network(cidr) for cidr in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16"))
    if not (ip.is_loopback or lan) or (lan and not (args.cert and args.key)) or bool(args.key) != bool(args.cert):
        parser.error("Usa il loopback o un IPv4 privato con --cert e --key.")
    srv = ThreadingHTTPServer((args.bind,args.port), Handler)
    srv.hosts = {f"{ip}:{srv.server_port}"}
    if ip.is_loopback:
        srv.hosts.add(f"localhost:{srv.server_port}")
    srv.scheme = "https" if args.cert else "http"
    srv.token = secrets.token_urlsafe(24)
    srv.runtime_port = args.runtime_port
    srv.generation = threading.Lock()
    if args.cert:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(args.cert,args.key)
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    print(f"Apri {srv.scheme}://{ip}:{srv.server_port}/  ·  Codice di abbinamento: {srv.token}",flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()

if __name__ == "__main__":
    main()
