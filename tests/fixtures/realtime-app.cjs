const { app, systemPreferences, safeStorage } = require("electron");
app.setPath("userData", process.env.HERE_SMOKE_DATA);
// The smoke test supplies synthetic browser audio and never opens a real mic.
systemPreferences.askForMediaAccess = async () => true;
// Isolated test profile. Avoid touching any real OS keychain.
safeStorage.isEncryptionAvailable = () => true;
safeStorage.getSelectedStorageBackend = () => "mock";
safeStorage.encryptString = value => Buffer.from(value);
safeStorage.decryptString = buffer => buffer.toString();
if (process.env.HERE_TEST_LIVE_END === "1") {
  const { LiveRoom } = require("../../dist-electron/main/live-room.js");
  const { PassThrough } = require("node:stream");
  LiveRoom.prototype.startReader = (_resources, room) => {
    if (room !== "123456") throw Error("Unexpected room");
    const stdout = new PassThrough();
    const publish = event => stdout.write(JSON.stringify(event) + "\n");
    app.on("fixture-room", publish);
    publish({ event: "live_status", status: "offline", live: false });
    return Object.assign(new (require("node:events").EventEmitter)(), {
      stdout,
      kill() { app.off("fixture-room", publish); stdout.end(); this.emit("close"); },
    });
  };
  // Keep this fixture entirely isolated from the real broadcasting app.
  const mate = require("../../dist-electron/main/live-end.js");
  const { dialog } = require("electron");
  const started = Math.floor(Date.now() / 1000) - 180;
  systemPreferences.isTrustedAccessibilityClient = () => true;
  dialog.showMessageBox = async () => ({ response: 1 });
  mate.runMate = async (_packaged, args) => {
    if (args[0] === "inspect") return { status: "live", pid: 101, started, elapsed: 180, account: "模拟主播" };
    if (JSON.stringify(args) !== JSON.stringify(["end", "101", String(started), "模拟主播"])) throw Error("Unexpected target");
    return { status: "ended" };
  };
}
require("../../dist-electron/main/main.js");
