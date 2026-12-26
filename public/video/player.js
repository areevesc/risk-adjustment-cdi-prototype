// The two cuts share a timebase. Keep the playhead and the viewer's choice of
// playback speed when switching between the phone and landscape versions.
const screenMode = window.matchMedia('(orientation: landscape)')
const video = document.querySelector('video')
const download = document.querySelector('.download')
const chapter = document.querySelector('select')
const sizes = { phone: '45 MB', wide: '47 MB' }
let pending, edition
function restore() {
  if (!pending || video.readyState < 1) return
  const { time, playing, rate } = pending
  pending = null
  video.playbackRate = rate
  if (time !== video.currentTime) video.currentTime = Math.min(time, video.duration)
  if (playing) video.play().catch(() => {})
}
function rotate() {
  if (document.fullscreenElement || video.webkitDisplayingFullscreen) return
  const wide = screenMode.matches
  const name = wide ? 'Aster-CDI-wide.mp4' : 'Aster-CDI.mp4'
  if (edition === name) return
  if (edition && !pending)
    pending = { time: video.currentTime, playing: !video.paused && !video.ended, rate: video.playbackRate }
  edition = name
  document.body.classList.toggle('wide', wide)
  video.width = wide ? 1920 : 1080
  video.height = wide ? 1080 : 1920
  video.poster = (wide ? 'poster-wide.jpg' : 'poster.jpg') + '?v=care26'
  download.href = name + '?v=care26'
  download.download = name
  download.querySelector('span').textContent = wide ? sizes.wide : sizes.phone
  video.preload = 'metadata'
  if (video.src !== download.href) video.src = download.href
  else video.load()
}
function openLinkedChapter() {
  const target = Array.from(chapter.options).find((o) => o.dataset.chapter === location.hash.slice(1))
  if (!target) return
  pending = { time: Number(target.value), playing: !video.paused, rate: video.playbackRate }
  restore()
}
window.addEventListener('hashchange', openLinkedChapter)
video.addEventListener('loadedmetadata', restore)
document.addEventListener('fullscreenchange', rotate)
video.addEventListener('webkitendfullscreen', rotate)
if (screenMode.addEventListener) screenMode.addEventListener('change', rotate)
else screenMode.addListener(rotate)
chapter.addEventListener('change', () => {
  if (chapter.value === '') return
  if (location.protocol !== 'file:')
    history.replaceState(null, '', '#' + chapter.selectedOptions[0].dataset.chapter)
  pending = { time: Number(chapter.value), playing: true, rate: video.playbackRate }
  chapter.selectedIndex = 0
  restore()
  if (pending) video.play().catch(() => {})
})
document.querySelector('.picker').hidden = false
openLinkedChapter()
rotate()
