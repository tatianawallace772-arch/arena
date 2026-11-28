#!/usr/bin/env python3
"""
Lightweight, zero-dependency Linux PTY bridge for Gingerbread Starr Nova's AI IDE.
Uses Python 3 stdlib (pty, termios, fcntl, select) to run a genuine interactive bash shell.

Protocol on stdin (newline-delimited frames from Node.js):
  I:<base64>          -> raw keystrokes/data written to PTY master
  R:<cols>:<rows>     -> resize PTY window (TIOCSWINSZ + SIGWINCH)
  K                   -> terminate shell cleanly

Stdout emits raw bytes directly from the PTY master.
"""

import base64
import fcntl
import os
import pty
import select
import signal
import struct
import sys
import termios


def set_winsize(fd: int, rows: int, cols: int) -> None:
    rows = max(4, min(rows, 500))
    cols = max(10, min(cols, 500))
    winsize = struct.pack("HHHH", rows, cols, 0, 0)
    fcntl.ioctl(fd, termios.TIOCSWINSZ, winsize)


def main() -> None:
    cwd = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
    cols = int(sys.argv[2]) if len(sys.argv) > 2 else 100
    rows = int(sys.argv[3]) if len(sys.argv) > 3 else 28
    shell = os.environ.get("SHELL", "/bin/bash")
    if not os.path.exists(shell):
        shell = "/bin/bash" if os.path.exists("/bin/bash") else "/bin/sh"

    master_fd, slave_fd = pty.openpty()
    set_winsize(slave_fd, rows, cols)

    pid = os.fork()
    if pid == 0:
        # Child process: become session leader with controlling TTY
        os.setsid()
        os.close(master_fd)
        fcntl.ioctl(slave_fd, termios.TIOCSCTTY, 0)
        os.dup2(slave_fd, 0)
        os.dup2(slave_fd, 1)
        os.dup2(slave_fd, 2)
        if slave_fd > 2:
            os.close(slave_fd)

        try:
            os.chdir(cwd)
        except OSError:
            pass

        env = os.environ.copy()
        env["TERM"] = "xterm-256color"
        env["COLORTERM"] = "truecolor"
        env["LANG"] = env.get("LANG", "C.UTF-8")
        # Festive Gingerbread Starr Nova bash prompt
        env["PS1"] = (
            "\\[\\e[38;5;214m\\]★ \\[\\e[1;38;5;48m\\]nova"
            "\\[\\e[0;38;5;180m\\]@\\[\\e[1;38;5;221m\\]gingerbread"
            "\\[\\e[0m\\]:\\[\\e[1;38;5;116m\\]\\w\\[\\e[0m\\]\\$ "
        )
        # Prevent bashrc from overriding our nice prompt while staying interactive
        args = [shell, "--norc", "-i"] if shell.endswith("bash") else [shell, "-i"]
        os.execvpe(shell, args, env)

    # Parent process: relay between stdin protocol and master_fd
    os.close(slave_fd)
    stdin_fd = sys.stdin.fileno()
    stdout_fd = sys.stdout.fileno()

    # Non-blocking reads on master_fd and stdin_fd
    for fd in (master_fd, stdin_fd):
        flags = fcntl.fcntl(fd, fcntl.F_GETFL)
        fcntl.fcntl(fd, fcntl.F_SETFL, flags | os.O_NONBLOCK)

    in_buf = b""
    running = True

    def handle_term(_signum, _frame):
        nonlocal running
        running = False

    signal.signal(signal.SIGTERM, handle_term)
    signal.signal(signal.SIGINT, handle_term)

    try:
        while running:
            rlist, _, _ = select.select([master_fd, stdin_fd], [], [], 0.25)

            if master_fd in rlist:
                try:
                    data = os.read(master_fd, 16384)
                    if not data:
                        break
                    # Write all bytes to stdout_fd
                    view = memoryview(data)
                    written = 0
                    while written < len(data):
                        n = os.write(stdout_fd, view[written:])
                        written += n
                except OSError:
                    break

            if stdin_fd in rlist:
                try:
                    chunk = os.read(stdin_fd, 16384)
                    if not chunk:
                        break
                    in_buf += chunk
                    while b"\n" in in_buf:
                        line, in_buf = in_buf.split(b"\n", 1)
                        if not line:
                            continue
                        if line.startswith(b"I:"):
                            try:
                                payload = base64.b64decode(line[2:])
                                os.write(master_fd, payload)
                            except Exception:
                                pass
                        elif line.startswith(b"R:"):
                            try:
                                parts = line[2:].decode("ascii").split(":")
                                c = int(parts[0])
                                r = int(parts[1])
                                set_winsize(master_fd, r, c)
                                try:
                                    os.killpg(os.getpgid(pid), signal.SIGWINCH)
                                except Exception:
                                    pass
                            except Exception:
                                pass
                        elif line == b"K":
                            running = False
                            break
                except OSError:
                    break

            # Check if child exited
            wpid, _ = os.waitpid(pid, os.WNOHANG)
            if wpid == pid:
                # Drain any remaining PTY output
                try:
                    while True:
                        tail = os.read(master_fd, 16384)
                        if not tail:
                            break
                        os.write(stdout_fd, tail)
                except OSError:
                    pass
                break
    finally:
        try:
            os.close(master_fd)
        except OSError:
            pass
        try:
            os.killpg(os.getpgid(pid), signal.SIGTERM)
        except Exception:
            try:
                os.kill(pid, signal.SIGTERM)
            except Exception:
                pass
        try:
            os.waitpid(pid, 0)
        except Exception:
            pass


if __name__ == "__main__":
    main()
