import { execFileSync, spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const script = new URL("./install-macos-app-update.zsh", import.meta.url).pathname;

describe.runIf(process.platform === "darwin")("macOS app update installer", () => {
  it.each(["INT", "TERM", "HUP"])(
    "restores the previous app after %s during replacement",
    async (signal) => {
      const root = mkdtempSync(join(tmpdir(), `t3-installer-${signal.toLowerCase()}-`));
      const staged = join(root, "Staged.app");
      const target = join(root, "Target.app");
      const trash = join(root, "Trash");
      const bin = join(root, "bin");
      const bundleId = "dev.t3.test-installer";
      const version = "1.2.3";
      for (const app of [staged, target]) {
        mkdirSync(join(app, "Contents"), { recursive: true });
      }
      mkdirSync(bin);
      writeFileSync(join(target, "original.txt"), "original");
      execFileSync("/usr/libexec/PlistBuddy", [
        "-c",
        `Add :CFBundleIdentifier string ${bundleId}`,
        "-c",
        `Add :CFBundleShortVersionString string ${version}`,
        join(staged, "Contents", "Info.plist"),
      ]);

      const shim = (name: string, body: string) => {
        const path = join(bin, name);
        writeFileSync(path, `#!/bin/zsh\n${body}\n`);
        chmodSync(path, 0o755);
      };
      shim("codesign", "exit 0");
      shim("lsappinfo", "exit 1");
      shim("open", "exit 0");
      shim("ditto", `kill -${signal} "$PPID"; sleep 0.2; exit 1`);

      const child = spawn(script, [staged, target, bundleId, version], {
        env: {
          ...process.env,
          PATH: `${bin}:${process.env.PATH}`,
          T3_INSTALLER_TRASH_ROOT: trash,
        },
        stdio: "ignore",
      });
      const status = await new Promise<number | null>((resolve) => child.on("exit", resolve));

      expect(status).not.toBe(0);
      expect(readFileSync(join(target, "original.txt"), "utf8")).toBe("original");
    },
  );

  it("reports the preserved backup when restoration fails", async () => {
    const root = mkdtempSync(join(tmpdir(), "t3-installer-restore-failure-"));
    const staged = join(root, "Staged.app");
    const target = join(root, "Target.app");
    const trash = join(root, "Trash");
    const bin = join(root, "bin");
    const bundleId = "dev.t3.test-installer";
    const version = "1.2.3";
    for (const app of [staged, target]) {
      mkdirSync(join(app, "Contents"), { recursive: true });
    }
    mkdirSync(bin);
    writeFileSync(join(target, "original.txt"), "original");
    execFileSync("/usr/libexec/PlistBuddy", [
      "-c",
      `Add :CFBundleIdentifier string ${bundleId}`,
      "-c",
      `Add :CFBundleShortVersionString string ${version}`,
      join(staged, "Contents", "Info.plist"),
    ]);

    const shim = (name: string, body: string) => {
      const path = join(bin, name);
      writeFileSync(path, `#!/bin/zsh\n${body}\n`);
      chmodSync(path, 0o755);
    };
    shim("codesign", "exit 0");
    shim("lsappinfo", "exit 1");
    shim("open", "exit 0");
    shim("ditto", "exit 1");
    shim(
      "mv",
      'if [[ "$1" == *.backup-*.app && "$2" == "$TARGET_APP" ]]; then exit 1; fi\n/bin/mv "$@"',
    );

    const child = spawn(script, [staged, target, bundleId, version], {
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
