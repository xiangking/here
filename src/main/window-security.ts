import { pathToFileURL } from "node:url";

function decodePath(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * The only document that may drive the desktop IPC surface.
 *
 * In development that is the Vite dev server origin; in a packaged build it is
 * the bundled renderer entry file. Everything else - remote pages, other
 * local files, about:blank, iframes from other origins - is untrusted.
 */
export function isApplicationUrl(rawUrl: string, devServerUrl: string | undefined, entryPath: string): boolean {
  let url: URL;
  try {
    url = new URL(String(rawUrl || ""));
  } catch {
    return false;
  }
  if (devServerUrl) {
    let dev: URL;
    try {
      dev = new URL(devServerUrl);
    } catch {
      return false;
    }
    return (dev.protocol === "http:" || dev.protocol === "https:") && url.protocol === dev.protocol && url.origin === dev.origin;
  }
  if (url.protocol !== "file:") return false;
  const entry = new URL(pathToFileURL(entryPath));
  return url.host === entry.host && decodePath(url.pathname) === decodePath(entry.pathname);
}
