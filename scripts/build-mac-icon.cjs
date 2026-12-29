const { execFileSync } = require("node:child_process");
const { mkdirSync, mkdtempSync, rmSync } = require("node:fs");
const { join } = require("node:path");

// Finder misreads the small representations in the auto-converted PNG.
// Supply an Apple-encoded ICNS for both standard and Retina displays.
module.exports = ({ electronPlatformName, packager }) => {
  if (electronPlatformName !== "darwin" && electronPlatformName !== "mas") return;
  const source = join(packager.projectDir, "src/renderer/public/assets/icon.png");
  const output = join(packager.projectDir, "dist/mac");
  mkdirSync(output, { recursive: true });
  execFileSync("swiftc", ["-O", join(packager.projectDir, "native/DouyinEnd.swift"), "-o", join(output, "douyin-end")]);
  const temp = mkdtempSync(join(output, "icon-"));
  try {
    const iconset = join(temp, "here.iconset");
    mkdirSync(iconset);
    for (const size of [16, 32, 128, 256, 512]) {
      for (const scale of [1, 2]) {
        const pixels = String(size * scale);
        const name = `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`;
        execFileSync("sips", ["-z", pixels, pixels, source, "--out", join(iconset, name)]);
      }
    }
    execFileSync("iconutil", ["-c", "icns", iconset, "-o", join(output, "icon.icns")]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
};
