"""Embedded in BatCave. Run isolated (-I -S) under polkit, never from a writable file."""
import os
import re
import select
import socket
import subprocess
import sys

TRACE = "/usr/bin/bpftrace"
ENV = {"PATH": "/usr/sbin:/usr/bin", "HOME": "/root", "LC_ALL": "C"}
INSTALL_FAILED = 20
PROBE_FAILED = 21


def client_closed(timeout):
    # BatCave only holds the pipe open. Never accept a command or data over it.
    return bool(select.select([0], [], [], timeout)[0])


def tracer_version():
    try:
        version = subprocess.run(
            [TRACE, "--version"], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, env=ENV, timeout=10, check=True,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return (0, 0, 0)
    match = re.search(rb"\bv(\d+)\.(\d+)\.(\d+)", version)
    return tuple(map(int, match.groups())) if match else (0, 0, 0)


def socket_events_available():
    for event in ("sock_send_length", "sock_recv_length"):
        try:
            with open(f"/sys/kernel/tracing/events/sock/{event}/format", "rb") as stream:
                fields = stream.read()
        except OSError:
            return False
        if not all(field in fields for field in (b" family;", b" ret;", b" flags;")):
            return False
    return True


def select_probe(kprobes, sockets):
    if socket_events_available():
        return sockets

    # Some Fedora kernels inline __sock_sendmsg. Never attach both pairs.
    symbols = set()
    with open("/proc/kallsyms", "rb") as lines:
        for line in lines:
            fields = line.split()
            if len(fields) == 3 and fields[2] in (b"__sock_sendmsg", b"sock_sendmsg", b"sock_recvmsg"):
                symbols.add(fields[2])
    if b"sock_recvmsg" not in symbols:
        return None
    if b"__sock_sendmsg" in symbols:
        return kprobes
    if b"sock_sendmsg" in symbols:
        return tuple(p.replace(":__sock_sendmsg ", ":sock_sendmsg ") for p in kprobes)
    return None


def loopback():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as local:
        local.settimeout(0.5)
        local.bind(("127.0.0.1", 0))
        local.connect(local.getsockname())
        local.sendmsg([b"BatCave"])
        return local.recvmsg(7)[0] == b"BatCave"


def run(kprobes, sockets, minimum, checked_delete_version, limit):
    os.chdir("/")
    if client_closed(0):
        return PROBE_FAILED
    probes = select_probe(kprobes, sockets)
    if not probes:
        return 22
    version = tracer_version()
    if version < minimum:
        operation = "upgrade" if os.path.exists(TRACE) else "install"
        # Let any package transaction finish even if the GUI exits mid-install.
        result = subprocess.run(
            ["/usr/bin/dnf", "-y", operation, "bpftrace"], env=ENV,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        version = tracer_version()
        if result.returncode or version < minimum:
            return INSTALL_FAILED
    if client_closed(0):
        return PROBE_FAILED
    probe = probes[1 if version >= checked_delete_version else 0]
    with subprocess.Popen(
        [TRACE, "-q", "-B", "line", "-e", probe, str(limit)], env=ENV,
        stdin=subprocess.DEVNULL, stderr=subprocess.STDOUT,
    ) as child:
        try:
            checks = 0
            while child.poll() is None:
                if client_closed(0.25):
                    return 0
                # Bound startup verification. Rust excludes this PID from rates.
                if checks < 40:
                    if not loopback():
                        return PROBE_FAILED
                    checks += 1
            return PROBE_FAILED
        finally:
            if child.poll() is None:
                child.terminate()
                try:
                    child.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait()
