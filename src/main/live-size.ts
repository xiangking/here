// BrowserWindow bounds are in display points. Window capture uses physical pixels.
// Fit the largest standard portrait preset without shrinking the operator's desk.
export function liveStageSize(area: { width: number; height: number }, scaleFactor: number) {
  const limit = Math.floor(Math.min(area.width / 9, area.height / 16));
  const fullHD = Math.round(120 / scaleFactor);
  const units = Math.max(25, Math.min(limit, limit >= fullHD ? fullHD
    : limit >= 80 / scaleFactor ? Math.round(80 / scaleFactor) : limit));
  return { width: units * 9, height: units * 16 };
}
