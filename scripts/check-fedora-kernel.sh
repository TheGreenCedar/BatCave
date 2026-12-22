#!/usr/bin/env bash
# Run the same collector test with Fedora's kernel and tracing filesystem.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true ]]
cd "$RUNNER_TEMP/network"
sudo apt-get update -qq
sudo apt-get install -qy --no-install-recommends qemu-system-x86 cpio
docker build -t fedora-kernel - <<'DOCKER'
FROM fedora-trace
RUN dnf -y --setopt=install_weak_deps=False install kernel-core iproute util-linux-core && dnf clean all
DOCKER
root=$(mktemp -d)
container=$(docker create fedora-kernel)
trap 'docker rm "$container" >/dev/null' EXIT
docker export "$container" | tar -C "$root" -xf -
kernel=$(find "$root/usr/lib/modules" -name vmlinuz -type f -print -quit)
test -s "$kernel"
cp "$kernel" vmlinuz
cp target/debug/fedora-probe "$root/check"
cat > "$root/batcave-init" <<'INIT'
#!/bin/bash
set -ex
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
mkdir -p /run /dev /proc /sys
mount -t devtmpfs devtmpfs /dev
exec </dev/console >/dev/console 2>&1
mount -t proc proc /proc
trap 'echo b >/proc/sysrq-trigger' EXIT
mount -t sysfs sysfs /sys
mount -t debugfs debugfs /sys/kernel/debug
mount -t tracefs tracefs /sys/kernel/tracing
mount -t bpf bpf /sys/fs/bpf
mkdir -p "/usr/lib/modules/$(uname -r)"
ip link set lo up
uname -r
rpm -q bpftrace
if ! /check; then
  # Keep the VM failure actionable even if the protocol only reports the
  # compiler summary before the app closes its pipe.
  set +e
  ls -ld /tmp /sys/kernel/btf/vmlinux
  cat /sys/kernel/tracing/events/sock/sock_{send,recv}_length/format
  bpftrace --info
  bpftrace --dry-run -e 'BEGIN { printf("start"); }'
  bpftrace --dry-run -e 'tracepoint:sock:sock_send_length,tracepoint:sock:sock_recv_length { @bytes[args.family, args.flags] = sum(args.ret); }'
  bpftrace --dry-run -e 'rawtracepoint:sock_send_length,rawtracepoint:sock_recv_length { @events[pid] = count(); }'
  exit 1
fi
echo BATCAVE_FEDORA_OK
INIT
chmod +x "$root/batcave-init"
# Exclude modules and cached packages. All probes and loopback are built in.
(cd "$root"; find . \( -path ./usr/lib/modules -o -path ./run -o -path ./boot -o ! -readable \) -prune -o -print0 | cpio -o --null -H newc --owner=0:0) > image.cpio
# The guest has no network adapter, shared filesystem or disk.
accelerator=(-accel tcg -cpu max)
launcher=()
if [[ -c /dev/kvm ]]; then
  launcher=(sudo -n runuser -u "$(id -un)" -g kvm --)
  accelerator=(-accel kvm -cpu host)
fi
timeout 180 "${launcher[@]}" qemu-system-x86_64 "${accelerator[@]}" -m 4096 -smp 2 -nic none -nographic -no-reboot \
  -kernel vmlinuz -initrd image.cpio -append 'rdinit=/batcave-init console=ttyS0 panic=1 quiet' | tee guest.log
grep -q '^BATCAVE_FEDORA_OK' guest.log
