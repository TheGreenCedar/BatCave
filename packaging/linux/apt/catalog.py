"""Turn the desktop files in a dpkg-deb --fsys-tarfile stream into a DEP-11 catalog."""

import configparser
import io
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import xml.etree.ElementTree as ET


APP_ID = "dev.batcave.monitor"
META = f"usr/share/metainfo/{APP_ID}.metainfo.xml"
DESKTOP = f"usr/share/applications/{APP_ID}.desktop"
ICONS = {
    size: f"usr/share/icons/hicolor/{size}x{size}/apps/{APP_ID}.png"
    for size in (64, 128)
}


def read_assets():
    wanted = {META, DESKTOP, *ICONS.values()}
    assets = {}
    with tarfile.open(fileobj=sys.stdin.buffer, mode="r|") as archive:
        for member in archive:
            name = member.name.removeprefix("./")
            if name in wanted and member.isfile():
                assets[name] = archive.extractfile(member).read()
    if missing := wanted - assets.keys():
        raise SystemExit(f"Missing package assets: {sorted(missing)}")
    return assets


def compose(output):
    assets = read_assets()
    component = ET.fromstring(assets[META])
    desktop = configparser.ConfigParser(interpolation=None)
    desktop.read_string(assets[DESKTOP].decode())
    entry = desktop["Desktop Entry"]
    if component.findtext("id") != APP_ID or entry["Icon"] != APP_ID:
        raise SystemExit("Unexpected BatCave component or desktop icon")
    catalog = ET.Element("components", origin="batcave", version="0.16")
    catalog.append(component)
    ET.SubElement(component, "pkgname").text = "batcave-monitor"
    # AppStream 0.16 in bookworm reads developer_name instead of developer/name.
    if component.find("developer_name") is None and component.findtext("developer/name"):
        ET.SubElement(component, "developer_name").text = component.findtext("developer/name")
    categories = ET.SubElement(component, "categories")
    for name in entry["Categories"].strip(";").split(";"):
        ET.SubElement(categories, "category").text = name

    for size, path in ICONS.items():
        icon = tarfile.TarInfo(f"{APP_ID}.png")
        icon.size = len(assets[path])
        with tarfile.open(output / f"icons-{size}x{size}.tar", "w") as archive:
            archive.addfile(icon, io.BytesIO(assets[path]))
        ET.SubElement(component, "icon", type="cached", width=str(size), height=str(size)).text = icon.name

    with tempfile.TemporaryDirectory() as temp:
        source = Path(temp) / "catalog.xml"
        ET.ElementTree(catalog).write(source, encoding="utf-8", xml_declaration=True)
        subprocess.run(["appstreamcli", "convert", source, output / "Components-amd64.yml"], check=True)


if __name__ == "__main__":
    compose(Path(sys.argv[1]))
