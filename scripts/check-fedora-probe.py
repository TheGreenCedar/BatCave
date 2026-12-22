"""Disposable CI runner only. Report test traffic counts, never unrelated PIDs."""
import os
from pathlib import Path
import subprocess
import sys
import threading

sys.path.insert(0, "/helper")
import fedora_helper as helper

print(os.uname().release)
subprocess.run(["rpm", "-q", "bpftrace"], check=True)
program = helper.select_probe(Path("/probe/linux-network-attribution.bt").read_text())
assert program
print([line for line in program.splitlines() if line.startswith(("kprobe:", "tracepoint:"))])
for path in Path("/sys/kernel/tracing/events/sock").glob("sock_*_length/format"):
    print(path, path.read_text()[:650])
with subprocess.Popen([helper.TRACE, "-q", "-B", "line", "-e", program, "8192"],
                      stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                      env=helper.ENV, text=True) as proc:
    timer = threading.Timer(25, proc.kill)
    timer.start()
    try:
        rx = tx = 0
        for line in proc.stdout:
            parts = line.strip().split()
            if not line.startswith("BATCAVE_NETWORK_"):
                print("diagnostic:", line.strip()[:300])
            elif parts[0] in ("BATCAVE_NETWORK_PROTOCOL", "BATCAVE_NETWORK_INTERVAL"):
                print(line.strip(), "verified bytes", rx, tx)
                if rx >= 7 and tx >= 7:
                    break
                assert helper.loopback()
            elif parts[0] in ("BATCAVE_NETWORK_RX", "BATCAVE_NETWORK_TX") and int(parts[2]) == os.getpid():
                if parts[0] == "BATCAVE_NETWORK_RX":
                    rx += int(parts[3])
                else:
                    tx += int(parts[3])
        assert rx >= 7 and tx >= 7, (rx, tx, proc.poll())
    finally:
        timer.cancel()
        proc.terminate()
