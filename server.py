"""Servidor local do Faroeste FC: serve o site e guarda os dados em um banco SQLite (faroeste.db).

Uso:  python3 server.py [porta]      (padrão: 8000)
"""
import json
import os
import sqlite3
import sys
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

AQUI = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(AQUI, "public")
DB = os.path.join(AQUI, "faroeste.db")


def conectar():
    con = sqlite3.connect(DB)
    con.execute(
        "CREATE TABLE IF NOT EXISTS estado ("
        "id INTEGER PRIMARY KEY CHECK (id = 1), dados TEXT NOT NULL, atualizado TEXT NOT NULL)"
    )
    return con


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SITE, **kwargs)

    def _json(self, codigo, obj):
        corpo = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        caminho = self.path.split("?")[0]
        if caminho == "/api/state":
            con = conectar()
            linha = con.execute("SELECT dados FROM estado WHERE id = 1").fetchone()
            con.close()
            return self._json(200, {"data": json.loads(linha[0]) if linha else None})
        super().do_GET()

    def do_POST(self):
        if self.path.split("?")[0] != "/api/login":
            return self.send_error(404)
        self._json(200, {"ok": True})  # local: sem senha

    def do_PUT(self):
        if self.path.split("?")[0] != "/api/state":
            return self.send_error(404)
        try:
            tamanho = int(self.headers.get("Content-Length", 0))
            dados = json.loads(self.rfile.read(tamanho).decode("utf-8"))
            if not isinstance(dados, dict) or "players" not in dados or "sundays" not in dados:
                raise ValueError("formato inválido")
        except (ValueError, UnicodeDecodeError) as e:
            return self._json(400, {"erro": str(e)})
        con = conectar()
        with con:
            con.execute(
                "INSERT INTO estado (id, dados, atualizado) VALUES (1, ?, ?) "
                "ON CONFLICT(id) DO UPDATE SET dados = excluded.dados, atualizado = excluded.atualizado",
                (json.dumps(dados, ensure_ascii=False), datetime.now().isoformat(timespec="seconds")),
            )
        con.close()
        self._json(200, {"ok": True})


if __name__ == "__main__":
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    conectar().close()
    print(f"Faroeste FC em http://localhost:{porta}  (banco: {DB})")
    ThreadingHTTPServer(("127.0.0.1", porta), Handler).serve_forever()
