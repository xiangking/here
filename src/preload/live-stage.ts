import { ipcRenderer } from "electron";
import type { LiveStage } from "../shared/live";

// The audience window has no desktop bridge or access to the control panel.
ipcRenderer.on("stage:setup", (_event, stage: LiveStage) => {
  const media = document.querySelector(stage.video ? "video" : "img")!;
  media.classList.remove("is-hidden");
  media.src = stage.src;
  document.querySelector("strong")!.textContent = stage.name;
});
ipcRenderer.on("stage:speaking", (_event, active: boolean) => {
  document.querySelector("#live-stage")!.classList.toggle("is-speaking", active);
});
