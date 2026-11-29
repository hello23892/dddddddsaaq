from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
from api.riro_core import DEFAULT_RIRO_URL, read_json, riro_login, send_json, sync_all_boards


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        send_json(self, 204, {})

    def do_POST(self):
        payload = read_json(self)
        try:
            max_age = int(payload.get("maxAgeDays") or 30)
            base, opener, _ = riro_login(
                payload.get("riroUrl", DEFAULT_RIRO_URL),
                payload.get("id", ""),
                payload.get("pw", ""),
                payload.get("userType", "1"),
            )
            notices, assignments, todos, bstats, fstats = sync_all_boards(base, opener, max_age)
            send_json(
                self,
                200,
                {
                    "ok": True,
                    "notices": notices,
                    "assignments": assignments,
                    "todos": todos,
                    "discoveredBoards": bstats,
                    "excludedOutdatedCount": fstats["excludedOutdated"],
                    "noticesCount": len(notices),
                    "assignmentsCount": len(assignments),
                    "todosCount": len(todos),
                    "syncedAt": datetime.now(timezone.utc).isoformat(),
                },
            )
        except Exception as e:
            send_json(self, 500, {"ok": False, "error": str(e)})
