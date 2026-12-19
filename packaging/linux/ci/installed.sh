#!/usr/bin/env bash
# Executed only inside a fresh offline runner container with one read-only package.
set -euo pipefail
[[ $# == 3 && -f /.dockerenv && $EUID == 0 && -f /candidate.$1 ]] || exit 2
kind=$1 version=$2 commit=$3
case "$kind" in
  rpm)
    dnf -y --disable-repo='*' --setopt=install_weak_deps=False install /candidate.rpm
    rpm -V batcave-monitor
    ;;
  deb)
    dpkg -i /candidate.deb
    dpkg-query -W batcave-monitor
    ;;
  *) exit 2 ;;
esac
id=dev.batcave.monitor
paths=(/usr/bin/batcave-monitor /usr/bin/batcave-monitor-cli
  "/usr/share/applications/$id.desktop" "/usr/share/metainfo/$id.metainfo.xml")
for size in 32 64 128 256; do
  paths+=("/usr/share/icons/hicolor/${size}x${size}/apps/$id.png")
done
for file in "${paths[@]}"; do test -s "$file"; done
desktop-file-validate "${paths[2]}"
appstreamcli validate --no-net "${paths[3]}"

# Run both installed entry points without root privileges or a display.
home=$(mktemp -d)
chown nobody "$home"
cd "$home"
as_user=(runuser -u nobody -- env HOME="$home" XDG_DATA_HOME="$home/data" BATCAVE_CURRENT_USER_PERSISTENCE_PROOF=1)
for phase in initialize restart; do
  "${as_user[@]}" /usr/bin/batcave-monitor --current-user-persistence-proof --phase "$phase" > "$phase.json"
done
python3 - "$kind" "$version" "$commit" <<'PY'
import json, sys
kind, version, commit = sys.argv[1:]
for phase in ['initialize', 'restart']:
    with open(phase + '.json') as f:
        receipt = json.load(f)
    assert receipt['install_kind'] == kind, receipt
    assert receipt['release_identity'] == {'app_version': version, 'source_commit_sha': commit}, receipt
    assert receipt['phase'] == phase and not receipt['persistence_warning_present'], receipt
    assert receipt['settings'] == {'theme':'ember','history_point_limit':180}, receipt
    print(kind, version, commit, phase, 'verified')
PY
"${as_user[@]}" /usr/bin/batcave-monitor-cli --benchmark --warmup-ticks 1 --ticks 2 --repeats 1 --sleep-ms 1000 --strict --max-p95-ms 10000
settings="$home/data/BatCaveMonitor/settings.json"
test -s "$settings"
cp "$settings" saved.json
case "$kind" in
  rpm)
    rpm -e batcave-monitor
    if rpm -q batcave-monitor; then exit 1; fi
    ;;
  deb)
    dpkg --purge batcave-monitor
    if dpkg-query -W batcave-monitor; then exit 1; fi
    ;;
esac
for file in "${paths[@]}"; do [[ ! -e "$file" && ! -L "$file" ]]; done
cmp saved.json "$settings"
echo "Verified package removal and current-user settings retention"
