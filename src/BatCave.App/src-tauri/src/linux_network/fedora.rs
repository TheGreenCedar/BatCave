//! Explicit, session-only Fedora setup. Nothing in the sampling retry path can
//! authorize a process or install a package.
use super::*;
use std::{fs, path::Path};

pub(crate) fn available() -> bool {
    fs::read_to_string("/etc/os-release").is_ok_and(|os| {
        os.lines()
            .any(|line| matches!(line, "ID=fedora" | "ID=\"fedora\""))
    })
}

fn helper_command() -> Command {
    // No webview values, user files, shell, or writable helper paths cross
    // this boundary. -I -S excludes user imports and Python startup hooks.
    let source = format!(
        "{}\nsys.exit(run({:?}, {:?}, {:?}, {:?}, {}))\n",
        include_str!("fedora_helper.py"),
        (
            bpftrace_script(KPROBES, false),
            bpftrace_script(KPROBES, true)
        ),
        (
            bpftrace_script(SOCKET_EVENTS, false),
            bpftrace_script(SOCKET_EVENTS, true)
        ),
        MIN_BPFTRACE_VERSION,
        DELETE_RETURNS_BOOL,
        BPFTRACE_SOFT_MAP_KEYS,
    );
    let mut command = Command::new("/usr/bin/pkexec");
    command
        .env_clear()
        .env("PATH", "/usr/sbin:/usr/bin")
        .current_dir("/")
        .args([
            "--disable-internal-agent",
            "/usr/bin/python3",
            "-I",
            "-S",
            "-c",
            &source,
        ]);
    command
}

#[derive(Clone, Debug, Default)]
pub(crate) struct FedoraSetup {
    gate: Arc<Mutex<()>>,
    pending: Arc<Mutex<Option<LinuxNetworkAttributionMonitor>>>,
}

impl FedoraSetup {
    pub(crate) fn enable(
        &self,
        check: impl Fn(bool) -> Result<(), &'static str>,
    ) -> Result<(), &'static str> {
        let _guard = self.gate.try_lock().map_err(|_| "busy")?;
        if !available()
            || !["/usr/bin/python3", "/usr/bin/pkexec", "/usr/bin/dnf"]
                .iter()
                .all(|p| Path::new(p).is_file())
        {
            return Err("unsupported");
        }
        if fs::read_to_string("/proc/self/status").is_ok_and(|s| {
            s.lines().any(|line| {
                line.strip_prefix("NoNewPrivs:")
                    .is_some_and(|v| v.trim() == "1")
            })
        }) {
            return Err("restricted_launch");
        }
        check(true)?;
        ensure_map_insert_reserve().map_err(|_| "unsupported")?;
        if self.pending.lock().map_err(|_| "busy")?.is_some() {
            return Err("busy");
        }
        let monitor =
            verified_monitor(helper_command(), Duration::from_secs(300), || check(false))?;
        check(false)?;
        *self.pending.lock().map_err(|_| "busy")? = Some(monitor);
        Ok(())
    }

    pub(super) fn in_progress(&self) -> bool {
        self.gate.try_lock().is_err()
    }

    pub(super) fn take(&self) -> Option<LinuxNetworkAttributionMonitor> {
        self.pending.lock().ok()?.take()
    }
}

fn verified_monitor(
    command: Command,
    timeout: Duration,
    check: impl Fn() -> Result<(), &'static str>,
) -> Result<LinuxNetworkAttributionMonitor, &'static str> {
    let mut monitor =
        LinuxNetworkAttributionMonitor::spawn_inner(command, true).map_err(|_| "probe_failed")?;
    let pid = monitor.child.as_ref().ok_or("probe_failed")?.id();
    let deadline = Instant::now() + timeout;
    loop {
        check()?;
        if let Some(status) = monitor
            .child
            .as_mut()
            .ok_or("probe_failed")?
            .try_wait()
            .map_err(|_| "probe_failed")?
        {
            return Err(match status.code() {
                Some(126) => "cancelled",
                Some(127) => "permission_denied",
                Some(20) => "install_failed",
                Some(22) => "kernel_unsupported",
                _ => "probe_failed",
            });
        }
        {
            let state = monitor.shared.lock().map_err(|_| "probe_failed")?;
            if matches!(state.output_state, ReaderState::Failed(_)) {
                return Err("probe_failed");
            }
            // Quarantine releases the first interval only after a second
            // validated marker. Leave it intact for the live collector.
            if state.completed.interval_count > 0 && state.output_state == ReaderState::Running {
                // A valid but idle protocol does not prove the selected kernel
                // functions see application traffic. Require both directions.
                let rx = state
                    .completed
                    .received_by_pid
                    .get(&pid)
                    .copied()
                    .unwrap_or_default();
                let tx = state
                    .completed
                    .transmitted_by_pid
                    .get(&pid)
                    .copied()
                    .unwrap_or_default();
                if rx >= 7 && tx >= 7 {
                    drop(state);
                    return Ok(monitor);
                }
                if state.completed.interval_count >= 5 {
                    return Err("kernel_unsupported");
                }
            }
        }
        if Instant::now() >= deadline {
            return Err("timeout");
        }
        thread::sleep(Duration::from_millis(100));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Exercise the embedded Python and the exact probe argument without ever
    // invoking pkexec, DNF or bpftrace. The fake child emits the real protocol.
    fn simulated(scenario: &str) -> Command {
        let helper = helper_command();
        assert_eq!(helper.get_program(), "/usr/bin/pkexec");
        let args: Vec<_> = helper.get_args().collect();
        assert_eq!(
            &args[..5],
            &[
                "--disable-internal-agent",
                "/usr/bin/python3",
                "-I",
                "-S",
                "-c"
            ]
        );
        let source = args[5].to_str().unwrap();
        let (definitions, call) = source.split_once("\nsys.exit(run(").unwrap();
        let fixture = r#"
from types import SimpleNamespace
import io
def fake_symbols(*args):
    if args[0].startswith('/sys/kernel/tracing/'):
        if scenario == 'tracepoints':
            return io.BytesIO(b'field:__u16 family; field:int ret; field:int flags;')
        raise FileNotFoundError()
    names = b'sock_recvmsg sock_sendmsg'
    if scenario == 'installed':
        names += b' __sock_sendmsg'
    if scenario == 'unsupported':
        names = b'sock_recvmsg'
    return io.BytesIO(b''.join(b'0 T ' + name + b'\n' for name in names.split()))
open = fake_symbols
scenario = sys.argv[1]
installed = False
def fake_run(args, **options):
    global installed
    assert options['stdin'] == subprocess.DEVNULL
    if args == [TRACE, '--version']:
        if scenario == 'old' and not installed:
            return SimpleNamespace(stdout=b'bpftrace v0.21.1')
        if scenario in ('missing', 'failure') and not installed:
            raise FileNotFoundError()
        if scenario == 'legacy':
            return SimpleNamespace(stdout=b'bpftrace v0.22.0')
        return SimpleNamespace(stdout=b'bpftrace v0.26.1')
    assert scenario in ('missing', 'old', 'failure')
    assert args == ['/usr/bin/dnf', '-y', 'upgrade' if scenario == 'old' else 'install', 'bpftrace']
    installed = True
    return SimpleNamespace(returncode=int(scenario == 'failure'))

class FakeProbe:
    def __init__(self, args, **options):
        assert args[:5] == [TRACE, '-q', '-B', 'line', '-e']
        expected = sys.argv[2]
        if scenario not in ('installed', 'tracepoints'):
            expected = expected.replace(':__sock_sendmsg ', ':sock_sendmsg ')
        assert args[5] == expected and args[6:] == ['8192']
        assert loopback()
        assert options['stdin'] == subprocess.DEVNULL
        assert scenario not in ('missing', 'old') or installed
        print('BATCAVE_NETWORK_PROTOCOL 2')
        for i in range(1, 2 if scenario == 'stalled' else 7 if scenario == 'no_tx' else 3):
            print('BATCAVE_NETWORK_RX_BEGIN', i)
            print('BATCAVE_NETWORK_RX', i, 321, 400)
            print('BATCAVE_NETWORK_RX', i, os.getpid(), 7)
            print('BATCAVE_NETWORK_RX_END', i, 2, 407, 0, int(scenario == 'overflow'))
            print('BATCAVE_NETWORK_TX_BEGIN', i)
            if scenario == 'no_tx':
                print('BATCAVE_NETWORK_TX_END', i, 0, 0, 0, 0)
            else:
                print('BATCAVE_NETWORK_TX', i, os.getpid(), 7)
                print('BATCAVE_NETWORK_TX_END', i, 1, 7, 0, 0)
            print('BATCAVE_NETWORK_INTERVAL', i, flush=True)
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def poll(self): return None
    def terminate(self): pass
    def wait(self, timeout): pass

subprocess.run = fake_run
subprocess.Popen = FakeProbe
os.path.exists = lambda path: scenario == 'old'
"#;
        let mut command = Command::new("/usr/bin/python3");
        command.args([
            "-I",
            "-S",
            "-c",
            &format!("{definitions}\n{fixture}\nsys.exit(run({call}"),
            scenario,
            &bpftrace_script(
                if scenario == "tracepoints" {
                    SOCKET_EVENTS
                } else {
                    KPROBES
                },
                scenario != "legacy",
            ),
        ]);
        command
    }

    #[test]
    fn setup_recovers_exhausted_collector_and_preserves_verified_interval() {
        for scenario in ["missing", "old", "installed", "legacy", "tracepoints"] {
            let monitor =
                verified_monitor(simulated(scenario), Duration::from_secs(3), || Ok(())).unwrap();
            let mut attribution =
                LinuxNetworkAttribution::from_start_result(Err("missing".into()), Instant::now());
            attribution.state = LinuxNetworkAttributionState::Failed(FailureState::after_attempt(
                "missing".into(),
                MAX_START_ATTEMPTS,
                Instant::now(),
            ));
            *attribution.setup.pending.lock().unwrap() = Some(monitor);
            let NetworkAttributionSample::Ready { rates_by_process } = attribution.sample() else {
                panic!("missing verified interval")
            };
            assert_eq!(rates_by_process.len(), 1);
            assert_eq!(
                rates_by_process[&ObservedProcessGeneration::pid_only(321)].received_bps,
                400
            );
            assert!(matches!(
                attribution.sample(),
                NetworkAttributionSample::Held(_)
            ));
        }
    }

    #[test]
    fn supervised_probe_exits_on_pipe_close_and_is_reaped() {
        let monitor =
            verified_monitor(simulated("installed"), Duration::from_secs(3), || Ok(())).unwrap();
        let pid = monitor.child.as_ref().unwrap().id();
        let process = std::path::PathBuf::from(format!("/proc/{pid}"));
        assert!(process.exists());
        drop(monitor);
        let deadline = Instant::now() + Duration::from_secs(3);
        while process.exists() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(10));
        }
        assert!(!process.exists(), "session helper outlived its owner");
    }

    #[test]
    fn failures_never_publish_an_unverified_monitor() {
        for (scenario, expected) in [
            ("failure", "install_failed"),
            ("unsupported", "kernel_unsupported"),
            ("no_tx", "kernel_unsupported"),
            ("overflow", "probe_failed"),
            ("stalled", "timeout"),
        ] {
            assert_eq!(
                verified_monitor(simulated(scenario), Duration::from_secs(1), || Ok(()))
                    .unwrap_err(),
                expected
            );
        }
        for (status, expected) in [
            (126, "cancelled"),
            (127, "permission_denied"),
            (21, "probe_failed"),
        ] {
            let mut exit = Command::new("/bin/sh");
            exit.args(["-c", &format!("exit {status}")]);
            assert_eq!(
                verified_monitor(exit, Duration::from_secs(2), || Ok(())).unwrap_err(),
                expected
            );
        }
    }
}
