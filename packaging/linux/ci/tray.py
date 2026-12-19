"""Host BatCave's Linux tray on a private session bus and drive its exported menu."""

import sys
import time
from pathlib import Path

import dbus
import dbus.service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib


WATCHER = "org.kde.StatusNotifierWatcher"
PATH = "/StatusNotifierWatcher"
ITEM = "org.kde.StatusNotifierItem"
MENU = "com.canonical.dbusmenu"
LABELS = {"show": "Show BatCave", "hide": "Hide BatCave", "quit": "Quit"}


class Watcher(dbus.service.Object):
    """Minimal combined watcher and host for the isolated Xvfb desktop."""

    def __init__(self, bus):
        self.items = set()
        super().__init__(dbus.service.BusName(WATCHER, bus, do_not_queue=True), PATH)

    @dbus.service.method(WATCHER, in_signature="s", out_signature="", sender_keyword="sender")
    def RegisterStatusNotifierItem(self, service, sender):
        # AppIndicator registers an object path on its unique sender name.
        if service.startswith("/"):
            address = sender + service
        else:
            address = self.connection.get_name_owner(service) + "/StatusNotifierItem"
        self.items.add(address)
        print("Registered", address, flush=True)

    @dbus.service.method(dbus.PROPERTIES_IFACE, in_signature="s", out_signature="a{sv}")
    def GetAll(self, interface):
        active = [i for i in self.items if self.connection.name_has_owner(i.split("/", 1)[0])]
        return {
            "RegisteredStatusNotifierItems": dbus.Array(active, signature="s"),
            "IsStatusNotifierHostRegistered": True,
            "ProtocolVersion": dbus.Int32(0),
        }

    @dbus.service.method(dbus.PROPERTIES_IFACE, in_signature="ss", out_signature="v")
    def Get(self, interface, name):
        return self.GetAll(interface)[name]


def inspect_menu(bus, action):
    watcher = bus.get_object(WATCHER, PATH)
    props = dbus.Interface(watcher, dbus.PROPERTIES_IFACE).GetAll(WATCHER, timeout=3)
    if action == "ready":
        return
    items = props["RegisteredStatusNotifierItems"]
    if len(items) != 1:
        raise ValueError(f"Expected one live tray item, got {items}")
    name, _, path = items[0].partition("/")
    item = bus.get_object(name, "/" + path)
    props = dbus.Interface(item, dbus.PROPERTIES_IFACE).GetAll(ITEM, timeout=3)
    if props["Status"] != "Active":
        raise ValueError(f"Inactive tray item: {props['Status']}")
    icon = Path(props["IconName"])
    if not icon.is_absolute():
        icon = Path(props["IconThemePath"]) / (icon.name + ".png")
    with icon.open("rb") as png:
        if png.read(8) != b"\x89PNG\r\n\x1a\n":
            raise ValueError(f"Invalid tray PNG: {icon}")
    menu = dbus.Interface(bus.get_object(name, props["Menu"]), MENU)
    _, layout = menu.GetLayout(0, 1, ["label", "enabled", "visible"], timeout=3)
    buttons = {
        attrs["label"].replace("_", ""): item_id
        for item_id, attrs, _ in layout[2]
        if "label" in attrs and attrs.get("enabled", True) and attrs.get("visible", True)
    }
    if not set(LABELS.values()).issubset(buttons):
        raise ValueError(f"Expected BatCave menu actions, got {buttons}")
    print(f"{props['Id']} {icon} menu: {list(buttons)}")
    return menu, buttons


def main(action):
    DBusGMainLoop(set_as_default=True)
    bus = dbus.SessionBus()
    if action == "serve":
        watcher = Watcher(bus)
        GLib.MainLoop().run()
        return
    if action not in ("ready", "registered", *LABELS):
        sys.exit(f"Unknown tray command: {action}")

    deadline = time.monotonic() + 30
    while True:
        try:
            result = inspect_menu(bus, action)
            break
        except (dbus.DBusException, KeyError, OSError, ValueError) as error:
            if time.monotonic() >= deadline:
                sys.exit(f"Tray {action} failed: {error}")
            time.sleep(0.2)
    # Only retry discovery. Never risk delivering a click twice.
    if action in LABELS:
        menu, buttons = result
        menu.Event(buttons[LABELS[action]], "clicked", dbus.Int32(0), dbus.UInt32(0), timeout=5)
        print(f"Activated {LABELS[action]}")


if __name__ == "__main__":
    main(sys.argv[1])
