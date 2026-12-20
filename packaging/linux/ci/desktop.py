"""Exercise the installed GTK/WebKit application on an isolated X11 desktop."""
import json
import os
from pathlib import Path
import subprocess as sp
import time

import gi
gi.require_version("Atspi", "2.0")
gi.require_version("Gdk", "3.0")
from gi.repository import Atspi, Gdk, GLib

assert os.getuid() != 0
settings = Path.home() / ".local/share/BatCaveMonitor/settings.json"
assert not settings.exists()
tray = ["python3", "/tests/tray.py"]
theme = "Use the Ember theme family"


def capture(name):
    root = Gdk.get_default_root_window()
    Gdk.pixbuf_get_from_window(root, 0, 0, root.get_width(), root.get_height()).savev(
        f"/evidence/{name}.png", "png", [], [])


class WindowChanged(Exception):
    pass


def wait(label, check, timeout=30):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            value = check()
            if value:
                print(label)
                return value
        except (WindowChanged, GLib.Error, FileNotFoundError, json.JSONDecodeError):
            pass
        time.sleep(0.25)
    raise RuntimeError(f"Timed out waiting for {label}")


def visible_windows():
    # A disappearing X11 window can make search itself fail with BadWindow.
    # Only an error-free "no matches" result proves absence.
    search = sp.run(["xdotool", "search", "--onlyvisible", "--name", "^BatCave Monitor$"],
                    capture_output=True, text=True)
    if search.returncode == 1 and not search.stdout and not search.stderr:
        return []
    if "BadWindow" in search.stderr:
        raise WindowChanged
    if search.returncode or search.stderr:
        raise RuntimeError(f"window search failed ({search.returncode}): {search.stderr}")
    return search.stdout.split()


def window():
    ids = visible_windows()
    if not ids:
        return None
    assert len(ids) == 1, ids
    pid = int(sp.check_output(["xdotool", "getwindowpid", ids[0]]))
    assert os.readlink(f"/proc/{pid}/exe") == "/usr/bin/batcave-monitor"
    return pid


def button(label):
    pending = [Atspi.get_desktop(0)]
    while pending:
        item = pending.pop()
        if item is None:
            continue
        if item.get_name() == label and item.get_n_actions():
            return item
        pending.extend(item.get_child_at_index(i) for i in reversed(range(item.get_child_count())))
    return None


def click(label):
    control = wait(label, lambda: button(label))
    assert control.do_action(0), label


def saved():
    return settings.exists() and json.loads(settings.read_text()).get("ui_preferences", {}).get("theme") == "ember:system"


def session(phase):
    sp.run(["gio", "launch", "/usr/share/applications/dev.batcave.monitor.desktop"], check=True)
    pid = wait(f"{phase} window", window)
    print("Installed process", pid)
    wait("Rendered settings button", lambda: button("Settings"))
    time.sleep(3)  # Give the live monitor a second sample before capture.
    capture(phase)
    click("Settings")
    control = wait("Appearance controls", lambda: button(theme))
    if phase == "launch":
        assert not control.get_state_set().contains(Atspi.StateType.PRESSED)
        click(theme)
        wait("Ember persisted", saved)
    wait("Ember selected", lambda: control.get_state_set().contains(Atspi.StateType.PRESSED))
    assert saved()
    time.sleep(3)  # WebKit publishes accessible state before painting on Xvfb.
    capture(phase + "-settings")
    click("Close settings")
    sp.run(tray + ["registered"], check=True)
    sp.run(tray + ["hide"], check=True)
    wait("Hidden", lambda: visible_windows() == [])
    assert Path(f"/proc/{pid}/exe").exists()
    sp.run(tray + ["show"], check=True)
    wait("Same window restored", lambda: window() == pid)
    time.sleep(3)  # WebKit publishes accessible state before painting on Xvfb.
    capture(phase + "-restored")
    sp.run(tray + ["quit"], check=True)
    # X11 can destroy the window between search and getwindowpid during exit.
    # Wait on the known process first, then confirm the desktop is clear.
    wait("Process exited", lambda: not Path(f"/proc/{pid}").exists() or
         Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[0] == "Z")
    wait("Quit", lambda: visible_windows() == [])
    return pid


Atspi.init()
with sp.Popen(tray + ["serve"]) as watcher:
    try:
        sp.run(tray + ["ready"], check=True)
        first = session("launch")
        second = session("relaunch")
        assert first != second
    except Exception:
        capture("failure")
        raise
    finally:
        watcher.terminate()
