import { describe, expect, it } from "vitest";
import { isApplicationUrl } from "../src/main/window-security";

const ENTRY = "/Applications/here/dist/renderer/index.html";

describe("renderer origin policy", () => {
  it("allows only the packaged renderer entry", () => {
    expect(isApplicationUrl("file:///Applications/here/dist/renderer/index.html", undefined, ENTRY)).toBe(true);
    expect(isApplicationUrl("file:///Applications/here/dist/renderer/index.html#/history", undefined, ENTRY)).toBe(true);
    expect(isApplicationUrl("file:///Applications/here/dist/renderer/other.html", undefined, ENTRY)).toBe(false);
    expect(isApplicationUrl("file:///tmp/evil.html", undefined, ENTRY)).toBe(false);
  });

  it("blocks remote pages and non-http schemes", () => {
    expect(isApplicationUrl("https://example.com/", undefined, ENTRY)).toBe(false);
    expect(isApplicationUrl("http://127.0.0.1:5180/", undefined, ENTRY)).toBe(false);
    expect(isApplicationUrl("about:blank", undefined, ENTRY)).toBe(false);
    expect(isApplicationUrl("here-local://asset/token", undefined, ENTRY)).toBe(false);
    expect(isApplicationUrl("javascript:alert(1)", undefined, ENTRY)).toBe(false);
    expect(isApplicationUrl("", undefined, ENTRY)).toBe(false);
  });

  it("allows only the configured dev server origin in development", () => {
    const dev = "http://127.0.0.1:5180";
    expect(isApplicationUrl("http://127.0.0.1:5180/", dev, ENTRY)).toBe(true);
    expect(isApplicationUrl("http://127.0.0.1:5180/settings", dev, ENTRY)).toBe(true);
    expect(isApplicationUrl("http://127.0.0.1:5181/", dev, ENTRY)).toBe(false);
    expect(isApplicationUrl("blob:http://127.0.0.1:5180/c2df", dev, ENTRY)).toBe(false);
    expect(isApplicationUrl("https://evil.test/", dev, ENTRY)).toBe(false);
  });

  it("does not throw on malformed escapes", () => {
    expect(isApplicationUrl("file:///Applications/here/dist/renderer/%ZZ.html", undefined, ENTRY)).toBe(false);
  });
});
