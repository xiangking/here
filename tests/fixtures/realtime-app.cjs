const { app, systemPreferences, safeStorage } = require("electron");
app.setPath("userData", process.env.HERE_SMOKE_DATA);
// The smoke test supplies synthetic browser audio and never opens a real mic.
systemPreferences.askForMediaAccess = async () => true;
// Isolated test profile. Avoid touching any real OS keychain.
safeStorage.isEncryptionAvailable = () => true;
safeStorage.getSelectedStorageBackend = () => "mock";
safeStorage.encryptString = value => Buffer.from(value);
safeStorage.decryptString = buffer => buffer.toString();
require("../../dist-electron/main/main.js");
