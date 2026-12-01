"""Local static server for HypoDash (serves whatever sits next to this file).

Same job as `python -m http.server`, with one difference: every response is
sent with `Cache-Control: no-store`, so an edited style.css or game script
appears on a plain reload instead of coming from the browser cache.

    python serve.py          -> http://127.0.0.1:8123/
    python serve.py 9000     -> any other port

Python 3 only, no dependencies. Stop with Ctrl+C.
"""

import errno
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

HOST = "127.0.0.1"
ROOT = os.path.dirname(os.path.abspath(__file__))

# POSIX calls it EADDRINUSE, Windows reports WinError 10048 (WSAEADDRINUSE).
ADDRESS_IN_USE = {errno.EADDRINUSE, 10048}


def parse_port(value):
    """Default 8123; anything unusable exits with one clear line."""
    if value is None:
        return 8123
    if not value.strip():
        sys.exit("No port value given. Use 1-65535, or leave it out for 8123.")
    try:
        port = int(value)
    except ValueError:
        port = 0
    if not 0 < port < 65536:
        sys.exit(
            "Port %r is not a valid port number. Use 1-65535, "
            "or leave it out for 8123." % value
        )
    return port


PORT = parse_port(sys.argv[1] if len(sys.argv) > 1 else None)


class NoStoreHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class DevServer(ThreadingHTTPServer):
    # With SO_REUSEADDR set, Windows lets a second socket quietly share a port
    # that is already listening, so a busy port would never report an error.
    # Keep it off there; keep it on POSIX, where it only allows a quick restart
    # past sockets left in TIME_WAIT.
    allow_reuse_address = sys.platform != "win32"


def main():
    try:
        httpd = DevServer((HOST, PORT), partial(NoStoreHandler, directory=ROOT))
    except OSError as exc:
        if exc.errno in ADDRESS_IN_USE or getattr(exc, "winerror", 0) in ADDRESS_IN_USE:
            sys.exit(
                "Port %d is already in use. Stop that server, or run: "
                "python serve.py %d" % (PORT, PORT + 1)
            )
        raise

    with httpd:
        print("HypoDash dev server on http://%s:%d/ (no-store)" % (HOST, PORT), flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
