const { Arch } = require("builder-util");
const buildLive = require("./build-live.cjs");
const buildMacIcon = require("./build-mac-icon.cjs");

module.exports = context => {
  buildLive(context.electronPlatformName, Arch[context.arch]);
  buildMacIcon(context);
};
