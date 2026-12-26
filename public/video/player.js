// Keep one media element and one file, including through rotation and fullscreen.
const video = document.querySelector('video')
const picker = document.querySelector('select')
const errorMessage = document.querySelector('.error')
let pendingTime = null

function seek() {
  if (pendingTime === null || video.readyState < 1) return
  video.currentTime = Math.min(pendingTime, video.duration)
  pendingTime = null
}

function openLinkedChapter() {
  const id = location.hash.slice(1)
  const target = Array.from(picker.options).find((item) => item.dataset.chapter === id)
  if (target) {
    pendingTime = Number(target.value)
    seek()
  }
}

picker.addEventListener('change', () => {
  if (!picker.value) return
  if (location.protocol !== 'file:') {
    history.replaceState(null, '', '#' + picker.selectedOptions[0].dataset.chapter)
  }
  pendingTime = Number(picker.value)
  picker.selectedIndex = 0
  seek()
  // In landscape on phones, the menu sits just below the full-height player.
  if (video.getBoundingClientRect().top < -1) video.scrollIntoView({ block: 'start' })
  // Request playback inside the gesture so touch browsers can enable audio.
  video.play().catch(() => {
    if (video.error) errorMessage.hidden = false
  })
})
window.addEventListener('hashchange', openLinkedChapter)
video.addEventListener('loadedmetadata', seek)
video.addEventListener('error', () => {
  errorMessage.hidden = false
})
if (video.error) errorMessage.hidden = false
document.querySelector('.picker').hidden = false
openLinkedChapter()
