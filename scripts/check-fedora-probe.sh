#!/usr/bin/env bash
# Exercise the production monitor with a real tracer on an isolated CI runner.
# Build without Tauri so neither the desktop nor a display runs as root.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true ]]
src=$PWD/src/BatCave.App/src-tauri
out=$RUNNER_TEMP/network
mkdir -p "$out/src"
cp -r "$src/bpftrace" "$out/"
cp -r "$src/src/"{linux_network,linux_network.rs,network_attribution.rs} "$out/src/"
cd "$out"
cat > Cargo.toml <<'TOML'
[package]
name = "fedora-probe"
version = "0.0.0"
edition = "2021"
[dependencies]
libc = "=0.2.191"
TOML
cat > src/main.rs <<'RS'
#![allow(dead_code)]
mod contracts { pub struct ProcessSample {pub pid: String, pub start_time_ms: u64} }
mod network_attribution;
mod linux_network;
fn main() { linux_network::fedora::live_check(); }
RS
cat >> src/linux_network/fedora.rs <<'RS'

pub fn live_check() {
    use std::net::UdpSocket;
    use std::path::PathBuf;
    use std::os::unix::net::UnixDatagram;
    // Start at the point immediately after polkit grants authorization.
    let mut cmd = Command::new("/usr/bin/python3");
    cmd.args(helper_command().get_args().skip(2));
    let mut monitor = verified_monitor(cmd, Duration::from_secs(30), || Ok(())).unwrap();
    let helper_pid = monitor.child.as_ref().unwrap().id();
    println!("Helper passed the two-way loopback check");
    let _ = monitor.sample();
    let local = UnixDatagram::pair().unwrap();
    local.0.send(&[0; 100]).unwrap();
    local.1.recv(&mut [0; 100]).unwrap();
    for addr in ["127.0.0.1:0", "[::1]:0"] {
        let udp = UdpSocket::bind(addr).unwrap();
        udp.connect(udp.local_addr().unwrap()).unwrap();
        udp.send(&[0; 32]).unwrap();
        udp.peek(&mut [0; 32]).unwrap();
        udp.recv(&mut [0; 32]).unwrap();
        udp.set_nonblocking(true).unwrap();
        assert!(udp.recv(&mut [0; 1]).is_err());
    }
    let mut totals = (0, 0);
    let deadline = Instant::now() + Duration::from_secs(6);
    while Instant::now() < deadline {
        thread::sleep(Duration::from_millis(100));
        match monitor.sample() {
            NetworkAttributionSample::Ready { rates_by_process } => {
                assert!(!rates_by_process.contains_key(&ObservedProcessGeneration::pid_only(helper_pid)));
                if let Some(rate) = rates_by_process.get(&ObservedProcessGeneration::pid_only(std::process::id())) {
                    totals.0 += rate.received_bps;
                    totals.1 += rate.transmitted_bps;
                }
            }
            NetworkAttributionSample::Held(_) => (),
            _ => panic!("collector failed"),
        }
    }
    println!("Application bytes (RX, TX): {totals:?}");
    assert_eq!(totals, (64, 64));
    drop(monitor);
    let child = PathBuf::from(format!("/proc/{helper_pid}"));
    let deadline = Instant::now() + Duration::from_secs(4);
    while child.exists() && Instant::now() < deadline {
        thread::sleep(Duration::from_millis(25));
    }
    assert!(!child.exists(), "supervised tracer outlived the session");
    println!("Helper exited and was reaped");
}
RS
# Surface the reader's rejected diagnostics in this isolated test binary.
sed -i '/^    let line = line.trim();$/i\    if !is_protocol_line(line) { eprintln!("Tracer: {line}"); }' src/linux_network.rs
sed -i '/if !message.is_empty() .* !is_protocol_line(message) {/a\                    eprintln!("Tracer: {message}");' src/linux_network.rs
cargo +stable build
docker build -t fedora-trace - <<'DOCKER'
FROM registry.fedoraproject.org/fedora:45
RUN dnf -y install bpftrace python3
DOCKER
timeout 60 docker run --rm --network none --pid host --privileged \
  -v /sys/kernel/tracing:/sys/kernel/tracing:ro \
  -v "$out/target/debug/fedora-probe:/check:ro" \
  fedora-trace bash -ec 'uname -r; rpm -q bpftrace; /check'
