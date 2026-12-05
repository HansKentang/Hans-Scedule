"""
Preview server for Havën Schedule on http://localhost:8000/.

Reuses serve_local.Handler (gzip, no-store HTML caching) and adds /health so
the machine's watchdog polling /health gets a 200 instead of a 404 and no
longer restarts the server every 30 seconds.
"""

import http.server
import socketserver
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import serve_local  # noqa: E402

PORT = int(os.environ.get('HAVEN_PREVIEW_PORT', '8000'))
HOST = os.environ.get('HAVEN_PREVIEW_HOST', '')  # '' binds dual-stack like http.server


class HealthHandler(serve_local.Handler):
    def do_GET(self):
        if self.path.split('?')[0] in ('/health', '/healthz'):
            body = b'{"ok": true}\n'
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)
            return
        return super().do_GET()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    try:
        httpd = Server((HOST, PORT), HealthHandler)
    except OSError as err:
        print('[error] could not bind %s:%s -> %s' % (HOST or 'all', PORT, err))
        print('        something else is already using that port.')
        return 1
    print('Havën Schedule preview running at http://localhost:%s/' % PORT)
    print('Health check:  http://localhost:%s/health' % PORT)
    print('Press Ctrl+C to stop.')
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nstopped.')
    finally:
        httpd.server_close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
