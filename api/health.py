from http.server import BaseHTTPRequestHandler
from api.riro_core import send_json


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        send_json(self, 200, {"ok": True, "runtime": "vercel-python", "school": "대원국제중학교"})
