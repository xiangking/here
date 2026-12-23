import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";

const require = createRequire(import.meta.url);
const { getFileMatchers } = require("app-builder-lib/out/fileMatcher");
const { build } = require("../package.json");

test("Electron bundles the backend without local environment files", () => {
  const [backend] = getFileMatchers(build, "extraResources", resolve("release/resources"), {
    defaultSrc: process.cwd(),
    globalOutDir: resolve("release"),
    macroExpander: (value: string) => value,
    customBuildOptions: {},
  });
  const filter = backend.createFilter();
  const included = (name: string) => filter(join(backend.from, name), { isDirectory: () => false });
  expect(included("rpc_bridge.py")).toBe(true);
  for (const file of [".env", ".env.local", "config/.env", "config/.env.production"]) {
    expect(included(file)).toBe(false);
  }
});
