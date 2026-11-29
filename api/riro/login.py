from http.server import BaseHTTPRequestHandler
from api.riro_core import DEFAULT_RIRO_URL, read_json, riro_login, send_json


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        send_json(self, 204, {})

    def do_POST(self):
        payload = read_json(self)
        try:
            _, _, landing = riro_login(
                payload.get("riroUrl", DEFAULT_RIRO_URL),
                payload.get("id", ""),
                payload.get("pw", ""),
                payload.get("userType", "1"),
            )
            send_json(self, 200, {"ok": True, "message": "대원국제중 리로스쿨 로그인 성공!", "landingUrl": landing})
        except Exception as e:
            send_json(self, 401, {"ok": False, "error": str(e)})
