const { app, systemPreferences } = require("electron");
app.setPath("userData", process.env.HERE_SMOKE_DATA);
// The smoke test supplies synthetic browser audio and never opens a real mic.
systemPreferences.askForMediaAccess = async () => true;
require("../../dist-electron/main/main.js");
