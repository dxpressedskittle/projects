"""Run from any directory using Python 3.11+."""
import argparse
import functools
import http.server
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import ipaddress

site = Path(__file__).resolve().parent
root = site.parent
server = root / "Chess-server"
scanner = root / "Python" / "Scanner"
bun = shutil.which("bun") or root / ".bun-tools/node_modules/@oven/bun-linux-x64/bin/bun"
env = root / ".scanner" if (root / ".scanner/pyvenv.cfg").exists() else scanner / "venv"
python = env / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def run(folder, *args):
    subprocess.run(args, cwd=folder, check=True)


def serve(port):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(site))
    return http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)


def chess(port, host):
    address = ipaddress.IPv4Address(host)
    if not address.is_private or address.is_unspecified or address.is_link_local:
        sys.exit("Use the host computer's private LAN IPv4 address")
    if not Path(bun).is_file():
        sys.exit("Bun missing. Install Bun 1.4.2 and reopen the terminal.")
    run(server, bun, "install", "--frozen-lockfile")
    subprocess.run([bun, "run", "src/index.ts"], cwd=server, check=True,
                   env=dict(os.environ, PORT=str(port), CHESS_HOST=str(address)))


def prepare():
    if not python.exists():
        run(scanner, sys.executable, "-m", "venv", str(env))
    stamp = env / "installed.txt"
    requirements = (scanner / "requirements.txt").read_bytes()
    if not stamp.exists() or stamp.read_bytes() != requirements:
        run(scanner, python, "-m", "pip", "install", "-r", "requirements.txt")
        stamp.write_bytes(requirements)


def create(kind, name):
    if not re.fullmatch("[a-z][a-z0-9-]*", name):
        sys.exit("Use lowercase letters, digits and hyphens, starting with a letter.")
    folder = root / "experiments" / name
    folder.mkdir(parents=True, exist_ok=False)
    filename, source, command = {
        "python": ("main.py", 'print("Ready")', "python main.py"),
        "web": ("index.html", '<!doctype html><title>Demo</title><h1>Ready</h1>',
                "python -m http.server 3100 --bind 127.0.0.1"),
        "bun": ("index.ts", 'console.log("Ready")', "bun run index.ts"),
    }[kind]
    for path, content in [(filename, source), ("README.md", f"# {name}\n\nRun `{command}`"),
                          (".gitignore", ".venv/\n__pycache__/\nnode_modules/\n.env")]:
        (folder / path).write_text(content + "\n", encoding="utf8")
    print(folder, command, sep="\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    for name in ("web", "chess"):
        cmd = sub.add_parser(name)
        cmd.add_argument("--port", type=int, default=3100)
        if name == "chess":
            cmd.add_argument("--host", default="127.0.0.1")
    sub.add_parser("check")
    sub.add_parser("doctor")
    cmd = sub.add_parser("scan")
    cmd.add_argument("--camera", type=int, default=1)
    cmd.add_argument("--debug", action="store_true")
    cmd = sub.add_parser("new")
    cmd.add_argument("kind", choices=["python", "web", "bun"])
    cmd.add_argument("name")
    a = parser.parse_args()
    if a.action == "doctor":
        print("Python", sys.executable, sys.version.split()[0], "Scanner", python, python.exists())
        print("Bun", bun, Path(bun).is_file())
        for tool in ("git", "node", "npm", "code", "pwsh"):
            print(tool, shutil.which(tool))
        if os.name == "nt":
            for tool in ("python", "py", "git", "node", "bun", "wsl", "pycharm64"):
                subprocess.run(["where.exe", tool])
            for key in ("OneDrive", "OneDriveCommercial", "OneDriveConsumer"):
                if os.getenv(key) and site.is_relative_to(Path(os.environ[key]).resolve()):
                    print("This checkout is under", key)
        for folder in (site, server, scanner.parent):
            if not folder.is_dir():
                print("Missing", folder)
                continue
            print(folder, flush=True)
            run(folder, "git", "status", "-sb")
    elif a.action == "new":
        create(a.kind, a.name)
    elif a.action == "web":
        with serve(a.port) as http:
            print(f"http://127.0.0.1:{a.port}/", flush=True)
            http.serve_forever()
    elif a.action == "chess":
        chess(a.port, a.host)
    elif a.action == "scan":
        prepare()
        run(scanner, python, "Main.py", "--camera", str(a.camera), *(["--debug"] if a.debug else []))
    else:
        for script in ("arrows.js", "bots.js", "script.js"):
            run(site, "node", "--check", "Games/Chess/" + script)
        run(server, bun, "install", "--frozen-lockfile")
        run(server, bun, "run", "tsc", "--noEmit")
        run(server, bun, "test")
        prepare()
        run(scanner, python, "-m", "pip", "check")
        run(scanner, python, "check_qr.py")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
