import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const generatedPath = resolve(process.argv[2] ?? "src-tauri/target/release/nsis/x64/installer.nsi");
const generated = await readFile(generatedPath, "utf8");

function section(source, start, end) {
  const startIndex = source.indexOf(start);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(startIndex, -1, `missing ${start}`);
  assert.notEqual(endIndex, -1, `missing ${end}`);
  return source.slice(startIndex, endIndex);
}

assert.match(generated, /!include ".*\\windows\\nsis-hooks\.nsh"/u);
assert.doesNotMatch(
  generated,
  /Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\batcave-monitor\.exe/iu,
  "generated NSIS must delegate App Paths ownership to the native provisioner",
);
assert.doesNotMatch(
  generated,
  /shortcut|\.lnk|\$SMPROGRAMS|\$DESKTOP|MUI_(?:PAGE_)?STARTMENU|MUI_FINISHPAGE_SHOWREADME|\/DELETEAPPDATA/iu,
  "the installer must leave shared links to the native provisioner and keep data deletion interactive",
);

const install = section(generated, "\nSection Install", "SectionEnd");
assert.doesNotMatch(install, /batcave-monitor-cli\.exe|batcave-verify-updater-signature\.exe/iu);
assert.match(
  install,
  /File \/a "\/oname=batcave-collector-service\.exe" ".*\\batcave-collector-service\.exe"/u,
);
const preinstall = install.indexOf("!insertmacro NSIS_HOOK_PREINSTALL");
const copy = install.indexOf('File "${MAINBINARYSRCPATH}"');
const postinstall = install.indexOf("!insertmacro NSIS_HOOK_POSTINSTALL");
assert.ok(
  preinstall >= 0 && preinstall < copy && copy < postinstall,
  "native service hooks must bracket the installed executable",
);

const uninstall = section(generated, "\nSection Uninstall", "SectionEnd");
const preuninstall = uninstall.indexOf("!insertmacro NSIS_HOOK_PREUNINSTALL");
const remove = uninstall.indexOf('Delete "$INSTDIR\\${MAINBINARYNAME}.exe"');
const cleanup = uninstall.search(
  /\$\{If\} \$UpdateMode <> 1\s+!insertmacro DeleteAppUserModelId\s+\$\{EndIf\}/u,
);
assert.ok(
  preuninstall >= 0 && preuninstall < remove && remove < cleanup,
  "the native uninstaller must run before removal and preserve jump lists during updates",
);
assert.equal(generated.match(/!insertmacro DeleteAppUserModelId/gu)?.length, 1);

console.log(`generated Windows installer contract passed: ${generatedPath}`);
