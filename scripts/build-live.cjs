const { execFileSync } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");

function buildLive(platform, arch) {
  const goos = { darwin: "darwin", win32: "windows", linux: "linux" }[platform];
  const goarch = { x64: "amd64", arm64: "arm64" }[arch];
  if (!goos || !goarch) throw new Error(`Unsupported live build: ${platform}-${arch}`);
  const output = join(__dirname, "../dist/live", platform + "-" + arch);
  mkdirSync(output, { recursive: true });
  const binary = join(output, platform === "win32" ? "here-live.exe" : "here-live");
  execFileSync("go", ["build", "-mod=readonly", "-trimpath", "-ldflags=-s -w", "-o", binary, "."], {
    cwd: join(__dirname, "../native/live"),
    env: { ...process.env, CGO_ENABLED: "0", GOOS: goos, GOARCH: goarch },
    stdio: "inherit",
  });
}

if (require.main === module) buildLive(process.platform, process.arch);
module.exports = buildLive;
