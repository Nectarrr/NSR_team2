"""Serve the presentation and browser-based validation workspace on loopback."""

import errno
import json
import os
import re
from functools import partial
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Thread
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent
DECK = ROOT / 'docs' / 'CDR'
LAB = ROOT / 'MRCC-Validation'
HOST = '127.0.0.1'
RUN_ID = r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
RUN_PAGE = re.compile(rf'/run/{RUN_ID}')
RUN_FILE = re.compile(rf'/_runs/({RUN_ID})')
POLAR_PAGE = re.compile(rf'/polar/{RUN_ID}/(.*)')

LAB_PUBLIC = {'app.mjs', 'style.css', 'polar-lab.css', 'worker.mjs'}
POLAR_PUBLIC = {'style.css', 'ui.mjs', 'icons.mjs', 'mission-ui.mjs', 'maps/coast.json', 'case.json', 'c-048.json'}
TYPES = {
    '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.mjs': 'text/javascript',
}


class DeckHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, validation_url, **kwargs):
        self.validation_url = validation_url
        super().__init__(*args, directory=str(DECK), **kwargs)

    def send_head(self):
        path = urlsplit(self.path).path
        if path in ('/validation', '/validation/', '/validation/index.html'):
            self.send_response(302)
            self.send_header('Location', self.validation_url)
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            return None
        return super().send_head()


class ValidationHandler(BaseHTTPRequestHandler):
    def __init__(self, *args, run_dir, **kwargs):
        self.run_dir = run_dir
        super().__init__(*args, **kwargs)

    def send_bytes(self, data, media_type):
        self.send_response(200)
        self.send_header('Content-Type', media_type + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(data)

    def log_request(self, code='-', size='-'):
        if not (self.path.startswith('/_runs') and code in (200, 204)):
            super().log_request(code, size)

    def send_file(self, file):
        try:
            data = file.read_bytes()
        except (FileNotFoundError, IsADirectoryError):
            self.send_error(404)
            return
        self.send_bytes(data, TYPES[file.suffix])

    def store_allowed(self):
        address = f'{HOST}:{self.server.server_port}'
        origin = f'http://{address}'
        if (self.headers.get('Host') == address
                and self.headers.get('Origin', origin) == origin
                and self.headers.get('X-MRCC-Run-Store') == '1'):
            return True
        self.send_error(403)
        return False

    def fetch_runs(self, path):
        if not self.store_allowed():
            return
        if match := RUN_FILE.fullmatch(path):
            self.send_file(self.run_dir / (match[1] + '.json'))
        elif path == '/_runs':
            files = [file for file in self.run_dir.glob('*.json') if re.fullmatch(RUN_ID, file.stem)]
            files.sort(key=lambda file: file.stat().st_mtime_ns, reverse=True)
            self.send_bytes(b'[' + b','.join(file.read_bytes() for file in files) + b']', 'application/json')
        else:
            self.send_error(404)

    def do_PUT(self):
        match = RUN_FILE.fullmatch(urlsplit(self.path).path)
        if not match:
            self.send_error(404)
            return
        if not self.store_allowed():
            return
        if self.headers.get_content_type() != 'application/json':
            self.send_error(415)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 10_000_000:
                self.send_error(413)
                return
            data = self.rfile.read(length)
            record = json.loads(data)
            if not isinstance(record, dict) or record.get('id') != match[1]:
                raise ValueError('Record ID does not match')
        except (ValueError, UnicodeError):
            self.send_error(400, 'Invalid exercise record')
            return

        temporary = NamedTemporaryFile(dir=self.run_dir, delete=False)
        temp_file = Path(temporary.name)
        try:
            with temporary:
                temporary.write(data)
            temp_file.replace(self.run_dir / (match[1] + '.json'))
        finally:
            temp_file.unlink(missing_ok=True)
        self.send_response(204)
        self.end_headers()

    def serve_polar(self, name):
        polar = LAB / 'Polar-Dispatch'
        if not name:
            index = (polar / 'public' / 'index.html').read_text(encoding='utf-8')
            index = index.replace('href="/style.css"', 'href="./style.css"><link rel="stylesheet" href="/polar-lab.css"')
            index = index.replace('src="/ui.mjs"', 'src="./ui.mjs"')
            index = index.replace('<body>', '<body class="validation-copy">')
            index = index.replace('<main id="app"', '<section id="mission-updates" aria-label="Mission updates" hidden></section><main id="app"')
            self.send_bytes(index.encode('utf-8'), 'text/html')
        elif name == 'client.mjs':
            self.send_file(LAB / 'public' / 'polar-client.mjs')
        elif name in POLAR_PUBLIC:
            self.send_file(polar / 'public' / name)
        elif re.fullmatch(r'[a-z-]+\.mjs', name):
            self.send_file(polar / 'lib' / name)
        else:
            self.send_error(404)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/' or path == '/results' or RUN_PAGE.fullmatch(path):
            self.send_file(LAB / 'public' / 'index.html')
        elif path[1:] in LAB_PUBLIC:
            self.send_file(LAB / 'public' / path[1:])
        elif path == '/coast.json':
            self.send_file(LAB / 'Polar-Dispatch' / 'public' / 'maps' / 'coast.json')
        elif match := POLAR_PAGE.fullmatch(path):
            self.serve_polar(match[1])
        elif re.fullmatch(r'/_source/(?:lab|Polar-Dispatch/lib)/[a-z-]+\.mjs', path):
            self.send_file(LAB / path.removeprefix('/_source/'))
        elif path in ('/_source/Polar-Dispatch/C-048.json', '/_source/Polar-Dispatch/NSR-109.json'):
            self.send_file(LAB / path.removeprefix('/_source/'))
        elif path == '/_runs' or RUN_FILE.fullmatch(path):
            self.fetch_runs(path)
        else:
            self.send_error(404)

    do_HEAD = do_GET


def bind(port, handler):
    try:
        return ThreadingHTTPServer((HOST, port), handler)
    except OSError as error:
        if error.errno not in (errno.EADDRINUSE, 10048):
            raise
        return ThreadingHTTPServer((HOST, 0), handler)


def main():
    run_dir = Path(os.environ.get('MRCC_RUN_DIR', LAB / 'data' / 'runs'))
    run_dir.mkdir(parents=True, exist_ok=True)
    with bind(4182, partial(ValidationHandler, run_dir=run_dir)) as validation:
        validation_url = f'http://{HOST}:{validation.server_port}/'
        with bind(8765, partial(DeckHandler, validation_url=validation_url)) as deck:
            thread = Thread(target=validation.serve_forever, daemon=True)
            thread.start()
            print(f'Presentation  http://{HOST}:{deck.server_port}/index.html#/1', flush=True)
            print(f'Validation    {validation_url}', flush=True)
            print('Keep this terminal open while viewing. Press Ctrl+C to stop.', flush=True)
            try:
                deck.serve_forever()
            except KeyboardInterrupt:
                pass
            finally:
                validation.shutdown()
                thread.join()


if __name__ == '__main__':
    main()
