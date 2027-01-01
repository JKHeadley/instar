"""Run the Linux bootstrap with a private PATH, local archive server and controlling tty."""
import errno
import hashlib
import http.server
import os
from pathlib import Path
import pty
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile
import threading

source = Path("scripts/instar-linux.sh").read_text()
case = sys.argv[1]
signal.alarm(25)


def script(path, program):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("#!/bin/sh\n" + program + "\n")
    path.chmod(0o700)


def tools(directory, version):
    script(directory / "node", "echo v" + version)
    script(directory / "npm", "echo 10.0.0")
    script(directory / "npx", """
if [ "$1" = --version ]; then echo 10.0.0; exit 0; fi
if [ "$RESUMING" = yes ]; then
    [ "$#" = 3 ] && [ "$1 $2 $3" = "instar@latest install --resume" ] || exit 11
    [ "$(command -v node)" = "${0%/*}/node" ] || exit 12
    echo resumed
    exit 0
fi
[ -t 0 ] && [ -t 1 ] && [ -t 2 ] || exit 7
[ "$#" = 2 ] && [ "$1" = instar@latest ] && [ "$2" = install ] || exit 8
[ "$(command -v node)" = "${0%/*}/node" ] || exit 9
read -r reply && [ "$reply" = next ] || exit 10
echo handed-off
exit 37""")


def launch(*args, piped=False, answer="y\nnext\n", status=1, **extra):
    env = dict(HOME=str(home), PATH=str(bin_dir), **extra)
    if piped:
        reader, writer = os.pipe()
    pid, master = pty.fork()
    if pid == 0:
        os.chdir(root)
        if piped:
            os.close(writer)
            os.dup2(reader, 0)
            os.execve("/bin/sh", ["sh", "-s", "--", *args], env)
        os.execve("/bin/sh", ["sh", str(installer), *args], env)
    if piped:
        os.close(reader)
        with os.fdopen(writer, "wb") as stream:
            stream.write(installer.read_bytes() + b"\nn\n")
    output = bytearray()
    try:
        while True:
            try:
                chunk = os.read(master, 4096)
            except OSError as error:
                if error.errno == errno.EIO:
                    break
                raise
            if not chunk:
                break
            output.extend(chunk)
            if answer and b"Type y and press Enter to continue, or press Enter to stop: " in output:
                os.write(master, answer.encode())
                answer = ""
    finally:
        os.close(master)
    result = os.waitpid(pid, 0)[1]
    transcript = output.decode()
    assert os.WIFEXITED(result) and os.WEXITSTATUS(result) == status, (result, transcript)
    if status == 37:
        assert "handed-off" in transcript
    return transcript


class Release(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        requests.append(self.path)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(archive.read_bytes())

    def log_message(self, *args):
        pass  # Only the requested archive path matters.


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    home = root / "new user's home"
    home.mkdir()
    bin_dir = root / "tools"
    bin_dir.mkdir()
    for key in "awk gzip tar mkdir sha256sum mktemp mv rm".split():
        if key == "mv" and case == "stop":
            script(bin_dir / key, f'\n"{shutil.which(key)}" "$@" || exit 1\nkill -TERM "$PPID"')
        elif key == "tar" and case == "failure":
            script(bin_dir / key, f'if [ "$FAULT" = unpack ]; then exit 1; fi\nexec "{shutil.which(key)}" "$@"')
        else:
            (bin_dir / key).symlink_to(shutil.which(key))
    script(bin_dir / "uname", 'if [ "$1" = -s ]; then echo "${SYSTEM:-Linux}"; else echo "${ARCH:-x86_64}"; fi')
    script(bin_dir / "getconf", 'echo "glibc 2.39"')
    script(bin_dir / "df", """
[ "$2" = "$HOME" ] || exit 1
echo header
echo "disk 4000000 0 ${FREE:-3000000} 0% /"
""")
    installer = root / "setup.sh"
    installer.write_text(source)
    target = home / ".instar-node-v24.24.0"
    requests = []
    archive = root / "release.tar.gz"
    tools(root / "release/bin", "24.24.0")
    with tarfile.open(archive, "w:gz") as bundle:
        bundle.add(root / "release", arcname="node-v24.24.0-linux-x64")
    with http.server.HTTPServer(("127.0.0.1", 0), Release) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        script(bin_dir / "curl", f"""
[ "$1 $2 $3 $4 $5" = '-q --proto =https -fsS --output' ] || exit 2
[ "$7" = https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-x64.tar.gz ] || exit 3
if [ "$FAULT" = partial ]; then echo partial > "$6"; exit 18; fi
exec "{shutil.which('curl')}" -q -fsS -o "$6" http://127.0.0.1:{server.server_port}/release
""")
        if case == "arguments":
            for args in [("--owner",), ("--yes", "owner"), ("--help", "--yes"), ("",)]:
                assert "Usage:" in launch(*args)
            assert "Usage:" in launch("--help", status=0)
            child = subprocess.run(["/bin/sh", str(installer), "--yes"], start_new_session=True,
                                   capture_output=True, env={"HOME": str(home), "PATH": str(bin_dir)})
            assert child.returncode and b"Open a terminal" in child.stderr
            assert not list(home.iterdir())
        elif case == "preflight":
            assert "This installer needs Linux on a 64-bit Intel or AMD computer, for example Ubuntu 24.04." in launch(ARCH="aarch64")
            assert "On a Mac, use the Mac app: https://instar.sh/#download" in launch(SYSTEM="Darwin")
            assert "Setup needs 2.0 GB free in your home folder. You have 0.9 GB. Free some space and run the same command again." in launch(FREE="1000000")
            (bin_dir / "curl").rename(bin_dir / "saved-curl")
            assert "Setup needs curl. On Ubuntu, run: sudo apt install curl. Then run the same command again." in launch()
            (bin_dir / "saved-curl").rename(bin_dir / "curl")
            (bin_dir / "sha256sum").unlink()
            assert "needs sha256sum" in launch()
            tools(bin_dir, "22.13.0")
            assert "needs 1.5 GB free in your home folder. You have 1.4 GB." in launch(FREE="1572863")
            assert not list(home.iterdir())
        elif case == "reuse":
            tools(bin_dir, "22.12.0")
            tools(home / ".nvm/versions/node/v22.13.0/bin", "22.13.0")
            script(home / ".profile", "exit 11")
            out = launch(status=37, FREE="1572864")
            assert "I found Node.js 22.13.0" in out and "If a new terminal can’t find npx, use the line above to continue setup." not in out
        elif case == "consent":
            tools(bin_dir, "22.13.0")
            (bin_dir / "npx").unlink()
            for reply in ["n\n", "\n", "\x03"]:
                out = launch(piped=True, answer=reply)
                assert "working npm and npx" in out and "leave your existing copy unchanged" in out
                assert "I'll start Instar setup. It asks a few questions, including which AI you want to use." in out
                assert "Stopped. Nothing was installed." in out
            assert not list(home.iterdir())
        else:
            # Replace only the data pin in the disposable copy. No runtime override.
            checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
            installer.write_text("\n".join("digest=" + checksum if line.strip().startswith("digest=")
                                           else line for line in source.split("\n")))
            if case == "failure":
                assert "download failed" in launch("--yes", FAULT="partial")
                assert not list(home.iterdir())
                pinned = installer.read_text()
                for invalid in ("", checksum[:-1]):
                    installer.write_text(pinned.replace(checksum, invalid))
                    assert "This copy of the installer is incomplete. Download it again." in launch()
                installer.write_text(pinned)
                assert not requests and not list(home.iterdir())
                assert "I couldn't unpack Node.js. Check that you have enough free space and run the same command again." in launch(FAULT="unpack")
                assert not list(home.iterdir())
                archive.write_bytes(archive.read_bytes() + b"altered")
                assert ("The Node.js download was damaged or changed, so I deleted it. "
                        "Check your connection and run the same command again. "
                        "If it happens twice, stop and don't install it another way from the same place.") in launch()
                assert not list(home.iterdir()) and requests == ["/release", "/release"]
            elif case == "stop":
                target.mkdir()
                installed = Path(str(target) + "-1")
                out = launch()
                assert f"Stopped before setup started. Node.js is in {installed}. You can delete that folder." in out
                assert "Nothing was installed" not in out and "handed-off" not in out
                assert (installed / "bin/node").is_file() and not list(home.glob(".instar-stage.*"))
                assert requests == ["/release"]
            elif case == "retry":
                tools(bin_dir, "22.12.0")
                target.mkdir()
                out = launch(piped=True, status=37)
                assert "leave your existing copy unchanged" in out and "I’ll download Node.js 24.24.0 (about 59 MB)" in out
                lines = [line for line in out.splitlines() if line.startswith("PATH=")]
                assert len(lines) == 1 and "If setup is interrupted" in out and "If a new terminal can’t find npx, use the line above to continue setup." in out
                clean = root / "empty"
                clean.mkdir()
                resumed = subprocess.run(["/bin/sh", "-c", lines[0]], capture_output=True, text=True,
                                         env={"HOME": str(home), "PATH": str(clean), "RESUMING": "yes"})
                assert resumed.returncode == 0 and resumed.stdout.strip() == "resumed", resumed
                assert not list(target.iterdir())
                out = launch("--yes", answer="next\n", status=37)
                assert "I found Node.js 24.24.0" in out and "If a new terminal can’t find npx, use the line above to continue setup." in out
                assert requests == ["/release"] and not list(home.glob(".instar-stage.*"))
            else:
                raise ValueError(case)
        if case not in ("failure", "retry", "stop"):
            assert not requests
