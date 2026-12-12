import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadEnvFiles } from "../../src/config/loadEnv.js";

describe("loadEnvFiles", () => {
  const createdDirs: string[] = [];
  const testKey = "KATA_TEST_ROOT_ENV_VAR";

  afterEach(() => {
    Reflect.deleteProperty(process.env, testKey);
    for (const dir of createdDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads root .env when cwd is a workspace subdirectory without its own .env", () => {
    const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "kata-env-"));
    createdDirs.push(tmpRoot);

    const workspaceCwd = path.join(tmpRoot, "backend");
    const moduleDir = path.join(workspaceCwd, "src", "config");
    mkdirSync(moduleDir, { recursive: true });
    writeFileSync(path.join(tmpRoot, ".env"), `${testKey}=loaded_from_root\n`, "utf8");

    loadEnvFiles(workspaceCwd, moduleDir);

    expect(process.env[testKey]).toBe("loaded_from_root");
  });
});
