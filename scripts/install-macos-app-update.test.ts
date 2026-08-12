// @effect-diagnostics nodeBuiltinImport:off globalTimers:off - Integration tests exercise the standalone zsh installer and its subprocess timing directly.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { describe, expect, it } from "vite-plus/test";

const script = new URL("./install-macos-app-update.zsh", import.meta.url).pathname;

describe.runIf(NodeFS.existsSync("/usr/libexec/PlistBuddy"))("macOS app update installer", () => {
  it("allows only one replacement transaction per target", async () => {
    const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3-installer-lock-"));
    const staged = NodePath.join(root, "Staged.app");
    const target = NodePath.join(root, "Target.app");
    const trash = NodePath.join(root, "Trash");
    const bin = NodePath.join(root, "bin");
    const bundleId = "dev.t3.test-installer";
    const version = "1.2.3";
    for (const app of [staged, target]) {
      NodeFS.mkdirSync(NodePath.join(app, "Contents"), { recursive: true });
    }
    NodeFS.mkdirSync(bin);
    NodeFS.writeFileSync(NodePath.join(target, "original.txt"), "original");
    NodeChildProcess.execFileSync("/usr/libexec/PlistBuddy", [
      "-c",
      `Add :CFBundleIdentifier string ${bundleId}`,
      "-c",
      `Add :CFBundleShortVersionString string ${version}`,
      NodePath.join(staged, "Contents", "Info.plist"),
    ]);

    const shim = (name: string, body: string) => {
      const path = NodePath.join(bin, name);
      NodeFS.writeFileSync(path, `#!/bin/zsh\n${body}\n`);
      NodeFS.chmodSync(path, 0o755);
    };
    shim("codesign", "exit 0");
    shim("lsappinfo", "exit 1");
    shim("open", "exit 0");
    shim(
      "ditto",
      'touch "$INSTALL_STARTED"; while [[ ! -e "$INSTALL_RELEASE" ]]; do sleep 0.05; done; /usr/bin/ditto "$@"',
    );

    const env = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      INSTALL_STARTED: NodePath.join(root, "started"),
      INSTALL_RELEASE: NodePath.join(root, "release"),
      T3_INSTALLER_TRASH_ROOT: trash,
    };
    const first = NodeChildProcess.spawn(script, [staged, target, bundleId, version], {
      env,
      stdio: "ignore",
    });
    for (let attempt = 0; attempt < 200 && !NodeFS.existsSync(env.INSTALL_STARTED); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(NodeFS.existsSync(env.INSTALL_STARTED)).toBe(true);

    const second = NodeChildProcess.spawnSync(script, [staged, target, bundleId, version], {
      env,
      encoding: "utf8",
    });
    NodeFS.writeFileSync(env.INSTALL_RELEASE, "release");
    const firstStatus = await new Promise<number | null>((resolve) => first.on("exit", resolve));

    expect(second.status).toBe(75);
    expect(second.stderr).toContain("another update is already installing");
    expect(firstStatus).toBe(0);
    expect(NodeFS.existsSync(`${target}.update-lock`)).toBe(false);
  });

  it.each(["INT", "TERM", "HUP"])(
    "restores the previous app after %s during replacement",
    async (signal) => {
      const root = NodeFS.mkdtempSync(
        NodePath.join(NodeOS.tmpdir(), `t3-installer-${signal.toLowerCase()}-`),
      );
      const staged = NodePath.join(root, "Staged.app");
      const target = NodePath.join(root, "Target.app");
      const trash = NodePath.join(root, "Trash");
      const bin = NodePath.join(root, "bin");
      const bundleId = "dev.t3.test-installer";
      const version = "1.2.3";
      for (const app of [staged, target]) {
        NodeFS.mkdirSync(NodePath.join(app, "Contents"), { recursive: true });
      }
      NodeFS.mkdirSync(bin);
      NodeFS.writeFileSync(NodePath.join(target, "original.txt"), "original");
      NodeChildProcess.execFileSync("/usr/libexec/PlistBuddy", [
        "-c",
        `Add :CFBundleIdentifier string ${bundleId}`,
        "-c",
        `Add :CFBundleShortVersionString string ${version}`,
        NodePath.join(staged, "Contents", "Info.plist"),
      ]);

      const shim = (name: string, body: string) => {
        const path = NodePath.join(bin, name);
        NodeFS.writeFileSync(path, `#!/bin/zsh\n${body}\n`);
        NodeFS.chmodSync(path, 0o755);
      };
      shim("codesign", "exit 0");
      shim("lsappinfo", "exit 1");
      shim("open", "exit 0");
      shim("ditto", `kill -${signal} "$PPID"; sleep 0.2; exit 1`);

      const child = NodeChildProcess.spawn(script, [staged, target, bundleId, version], {
        env: {
          ...process.env,
          PATH: `${bin}:${process.env.PATH}`,
          T3_INSTALLER_TRASH_ROOT: trash,
        },
        stdio: "ignore",
      });
      const status = await new Promise<number | null>((resolve) => child.on("exit", resolve));

      expect(status).not.toBe(0);
      expect(NodeFS.readFileSync(NodePath.join(target, "original.txt"), "utf8")).toBe("original");
    },
  );

  it("reports the preserved backup when restoration fails", async () => {
    const root = NodeFS.mkdtempSync(
      NodePath.join(NodeOS.tmpdir(), "t3-installer-restore-failure-"),
    );
    const staged = NodePath.join(root, "Staged.app");
    const target = NodePath.join(root, "Target.app");
    const trash = NodePath.join(root, "Trash");
    const bin = NodePath.join(root, "bin");
    const bundleId = "dev.t3.test-installer";
    const version = "1.2.3";
    for (const app of [staged, target]) {
      NodeFS.mkdirSync(NodePath.join(app, "Contents"), { recursive: true });
    }
    NodeFS.mkdirSync(bin);
    NodeFS.writeFileSync(NodePath.join(target, "original.txt"), "original");
    NodeChildProcess.execFileSync("/usr/libexec/PlistBuddy", [
      "-c",
      `Add :CFBundleIdentifier string ${bundleId}`,
      "-c",
      `Add :CFBundleShortVersionString string ${version}`,
      NodePath.join(staged, "Contents", "Info.plist"),
    ]);

    const shim = (name: string, body: string) => {
      const path = NodePath.join(bin, name);
      NodeFS.writeFileSync(path, `#!/bin/zsh\n${body}\n`);
      NodeFS.chmodSync(path, 0o755);
    };
    shim("codesign", "exit 0");
    shim("lsappinfo", "exit 1");
    shim("open", "exit 0");
    shim("ditto", "exit 1");
    shim(
      "mv",
      'if [[ "$1" == *.backup-*.app && "$2" == "$TARGET_APP" ]]; then exit 1; fi\n/bin/mv "$@"',
    );

    const child = NodeChildProcess.spawn(script, [staged, target, bundleId, version], {
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        TARGET_APP: target,
        T3_INSTALLER_TRASH_ROOT: trash,
      },
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    const status = await new Promise<number | null>((resolve) => child.on("exit", resolve));
    const backupPath = `${trash}/${target
      .split("/")
      .at(-1)
      ?.replace(/\.app$/, "")}.backup-`;

    expect(status).toBe(70);
    expect(stderr).toContain("rollback could not restore the previous app");
    expect(stderr).toContain(backupPath);
    expect(stderr).not.toContain("the previous app was restored\n");
  });
});
