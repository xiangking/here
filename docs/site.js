const $ = (selector) => document.querySelector(selector)
const languageCode = zh ? "zh" : "en"
const menu = $(".menu")
const audio = $("audio")
const video = $("video")
const dialog = $("dialog")
const sound = $(".sound")
const wave = $(".wave")

function toggleMenu(open) {
  menu.setAttribute("aria-expanded", open)
  $("header").classList.toggle("expanded", open)
}

menu.onclick = () => toggleMenu(menu.getAttribute("aria-expanded") !== "true")
document.addEventListener("click", (e) => {
  if (!e.target.closest(".menu")) toggleMenu(false)
})
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") toggleMenu(false)
})

// RMS levels sampled from each recording, in playback order.
const levels = zh
  ? [
      3, 18, 13, 14, 25, 21, 20, 19, 19, 19, 17, 3, 4, 3, 23, 20, 15, 18, 15, 16, 23, 23, 21, 20, 18, 12, 21,
      21, 22, 19, 10, 5, 11, 19, 20, 17, 18, 19, 4, 17, 19, 18, 20, 22, 21, 17, 19, 16, 10, 13, 19, 19, 16,
      18, 16, 10,
    ]
  : [
      3, 3, 14, 18, 9, 8, 23, 25, 24, 19, 14, 11, 6, 3, 3, 3, 4, 4, 19, 15, 6, 16, 19, 11, 15, 17, 18, 5, 10,
      19, 14, 15, 11, 14, 20, 15, 17, 14, 8, 4, 3, 3, 3, 3, 3, 3, 17, 18, 13, 12, 14, 20, 19, 10, 3, 3,
    ]
for (const h of levels) {
  const bar = document.createElement("i")
  bar.style.height = h + "px"
  wave.append(bar)
}
audio.src = "assets/demo/reply-" + languageCode + ".m4a"
$("time").textContent = zh ? "0:12" : "0:05"
audio.ontimeupdate = () => {
  const progress = audio.ended ? 0 : audio.currentTime / audio.duration
  wave.style.setProperty("--progress", progress * 100 + "%")
}
audio.onplay = () => sound.setAttribute("aria-pressed", "true")
audio.onpause = () => sound.setAttribute("aria-pressed", "false")
sound.onclick = () => (audio.paused ? audio.play().catch(() => showCall(languageCode)) : audio.pause())

const choices = document.querySelectorAll("[data-call]")
function showCall(code) {
  audio.pause()
  if (!dialog.open) dialog.showModal()
  for (const choice of choices) choice.setAttribute("aria-pressed", choice.dataset.call === code)
  const src = "assets/demo/here-live-" + code
  video.poster = src + ".jpg"
  video.src = src + ".mp4"
  video.play().catch(() => {
    video.controls = true
  })
}
for (const btn of document.querySelectorAll("[data-watch]")) btn.onclick = () => showCall(languageCode)
for (const choice of choices) choice.onclick = () => showCall(choice.dataset.call)
$(".close").onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
dialog.onclose = () => video.pause()

$(".call img").src = "assets/demo/here-live-" + languageCode + ".jpg"
$(".scroll").setAttribute("aria-label", zh ? "下滑探索" : "Scroll to explore")
const chapters = document.querySelectorAll(".moments details")
const photos = document.querySelectorAll(".photo")
chapters.forEach((chapter, i) => {
  chapter.ontoggle = () => {
    if (!chapter.open) return
    photos.forEach((photo, j) => {
      photo.hidden = j !== i
    })
    chapters.forEach((other) => {
      if (other !== chapter) other.open = false
    })
  }
})
