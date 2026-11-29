import re
from http.server import BaseHTTPRequestHandler
from api.riro_core import DEFAULT_RIRO_URL, fetch_page, read_json, riro_login, send_json, strip_html


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        send_json(self, 204, {})

    def do_POST(self):
        payload = read_json(self)
        try:
            base, opener, _ = riro_login(
                payload.get("riroUrl", DEFAULT_RIRO_URL),
                payload.get("id", ""),
                payload.get("pw", ""),
                payload.get("userType", "1"),
            )
            detail_url = str(payload.get("url") or "")
            if not detail_url.startswith(base + "/"):
                raise ValueError("허용되지 않은 주소입니다.")
            raw_html = fetch_page(opener, detail_url, f"{base}/")
            bm = re.search(
                r'<div[^>]*class=["\'][^"\']*(?:rd_board_view|board_view|view_con|view_content|memo|content_wrap)[^"\']*["\'][^>]*>([\s\S]*?)</div>',
                raw_html,
                flags=re.I,
            )
            text = strip_html(bm.group(1)) if bm else strip_html(raw_html)
            send_json(self, 200, {"ok": True, "content": text[:3500]})
        except Exception as e:
            send_json(self, 500, {"ok": False, "error": str(e)})
