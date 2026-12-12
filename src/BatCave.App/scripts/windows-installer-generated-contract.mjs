import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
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
assert.match(generated, /^!include "webview2\.nsh"\r?$/mu);
assert.match(generated, /^!define INSTALLWEBVIEW2MODE "embedBootstrapper"\r?$/mu);
assert.match(
  generated,
  /^!define WEBVIEW2BOOTSTRAPPERPATH ".*\\MicrosoftEdgeWebview2Setup\.exe"\r?$/mu,
);
assert.match(generated, /^!define WEBVIEW2INSTALLERPATH ""\r?$/mu);
assert.match(generated, /^!define MINIMUMWEBVIEW2VERSION ""\r?$/mu);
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

// Exercise the actual generated instructions without installing a service or writing the registry.
if (process.argv.includes("--probe-upgrade")) {
  const upgrade = section(install, "; In-place updates skip", "; Auto close this page");
  const root = await mkdtemp(resolve(tmpdir(), "batcave-upgrade-"));
  const cached = resolve(process.env.LOCALAPPDATA, "tauri", "NSIS-3.13", "makensis.exe");
  const compiler = process.env.NSIS_PATH
    ? resolve(process.env.NSIS_PATH, "makensis.exe")
    : existsSync(cached)
      ? cached
      : "makensis.exe";
  const app = resolve(root, "BatCave Monitor");
  const lib = resolve(app, "foundry-native");
  const outside = resolve(root, "outside");
  try {
    await writeFile(
      resolve(root, "probe.nsi"),
      `
!include LogicLib.nsh
!define MAINBINARYNAME "batcave-monitor"
!define BATCAVE_INSTALL_DIR "$EXEDIR\\BatCave Monitor"
!macro BATCAVE_ABORT MESSAGE
  SetErrorLevel 1
  Abort
!macroend
Name "BatCave upgrade test"
OutFile "probe.exe"
RequestExecutionLevel user
SilentInstall silent
Var BatCaveServiceUpgrade
Var OldMainBinaryName
Section
  StrCpy $INSTDIR "\${BATCAVE_INSTALL_DIR}"
  StrCpy $OldMainBinaryName "batcave-monitor.exe"
  ${upgrade}
SectionEnd
`,
    );
    execFileSync(compiler, ["-V2", "probe.nsi"], { cwd: root });
    const run = () => execFileSync(resolve(root, "probe.exe"), [], { cwd: root, timeout: 15000 });
    await mkdir(lib, { recursive: true });
    await mkdir(resolve(app, "narratives"));
    const retired = [
      "foundry-native/Microsoft.AI.Foundry.Local.Core.dll",
      "foundry-native/onnxruntime.dll",
      "foundry-native/onnxruntime-genai.dll",
      "narratives/foundry-model.v1.json",
      "THIRD_PARTY_NOTICES.md",
    ];
    for (const file of [...retired, "narratives/keep.txt"])
      await writeFile(resolve(app, file), "data");
    run();
    for (const file of retired) assert.equal(existsSync(resolve(app, file)), false, file);
    assert.equal(await readFile(resolve(app, "narratives/keep.txt"), "utf8"), "data");
    await mkdir(outside);
    await writeFile(resolve(outside, "onnxruntime.dll"), "keep");
    await symlink(outside, lib, "junction");
    run();
    assert.equal(await readFile(resolve(outside, "onnxruntime.dll"), "utf8"), "keep");
    console.log(
      "Windows upgrade removed five retired files and preserved unrelated and redirected files.",
    );

    // Run Tauri's section with controlled registry readings and a harmless stand-in for setup.
    const webview = await readFile(resolve(generatedPath, "../webview2.nsh"), "utf8");
    const probe = webview
      .replaceAll("$TEMP", "$EXEDIR")
      .replace(
        /ReadRegStr \$Webview2Version (HKLM|HKCU) .+/gu,
        'ReadEnvStr $Webview2Version "TEST_$1"',
      )
      .replace(
        'ExecWait "$Webview2InstallerPath ${WEBVIEW2INSTALLERARGS} /install" $Webview2InstallExitCode',
        "StrCpy $Webview2InstallExitCode 0",
      );
    assert.doesNotMatch(
      probe,
      /(?:ReadRegStr \$Webview2Version|ExecWait "\$Webview2InstallerPath)/u,
    );
    // Keep Tauri's UTF-8 byte order mark at the start of its own file.
    await writeFile(resolve(root, "webview2.nsh"), probe);
    await writeFile(
      resolve(root, "webview-probe.nsi"),
      `
!include LogicLib.nsh
!include x64.nsh
!define INSTALLWEBVIEW2MODE "embedBootstrapper"
!define WEBVIEW2BOOTSTRAPPERPATH "probe.nsi"
!define MINIMUMWEBVIEW2VERSION ""
Name "WebView2 setup test"
OutFile "webview-probe.exe"
RequestExecutionLevel user
SilentInstall silent
Var UpdateMode
Section
  ReadEnvStr $UpdateMode "TEST_UPDATE"
SectionEnd
!include "webview2.nsh"
`,
    );
    execFileSync(compiler, ["-V2", "webview-probe.nsi"], { cwd: root });
    const helper = resolve(root, "MicrosoftEdgeWebview2Setup.exe");
    for (const [machine, user, update, expected] of [
      ["1", "", "0", false],
      ["", "1", "0", false],
      ["", "", "1", false],
      ["", "", "0", true],
    ]) {
      execFileSync(resolve(root, "webview-probe.exe"), [], {
        cwd: root,
        timeout: 15000,
        env: { ...process.env, TEST_HKLM: machine, TEST_HKCU: user, TEST_UPDATE: update },
      });
      assert.equal(existsSync(helper), expected, JSON.stringify({ machine, user, update }));
    }
    console.log("WebView2 helper extracted only for a fresh install with no runtime.");
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

console.log(`generated Windows installer contract passed: ${generatedPath}`);
