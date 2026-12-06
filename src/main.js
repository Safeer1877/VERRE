import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './site.css'
import './residences.css'
import './residences.js'
import { startCamera } from './camera.js'
import { CENTER, clamp, headMotion, tiltMotion } from './motion.js'

const experience = document.querySelector('#experience')
const viewport = experience.querySelector('.viewport')
const frame = experience.querySelector('#window')
const wordmark = experience.querySelector('#title')
const controls = experience.querySelector('.controls')
const exploreEmbed = experience.querySelector('#explore-embed')
const tracking = document.querySelector('#tracking')
const cameraLabel = document.querySelector('#camera-label')
const tiltButton = document.querySelector('#tilt')
const recenter = document.querySelector('#recenter')
const message = document.querySelector('#tracking-status')
const loadingCamera = document.querySelector('#loading-camera')
const sceneProgress = document.querySelector('#scene-progress')
const progress = document.querySelector('#progress')
const sceneStatus = document.querySelector('#scene-status')
const handheld = matchMedia('(pointer: coarse) and (hover: none)').matches
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const head = headMotion()
const tilt = tiltMotion()
const pointer = { ...CENTER }
const eye = { ...CENTER }
let tiltPose = CENTER
let drag = null
let session = null
let view = null
let previousTime = 0
let viewIsVisible = true
let animationFrame = 0

function announce(text, visible = false) {
  if (message.textContent !== text) message.textContent = text
  message.classList.toggle('visually-hidden', !visible)
}

function renderControls() {
  const active = session?.phase === 'active'
  const camera = session?.kind === 'camera'
  const cameraActive = camera && active
  const cameraPending = camera && !active && (!session.automatic || session.phase !== 'requesting')
  const cameraAction = cameraActive ? 'Turn camera off' : cameraPending ? 'Cancel camera setup' : 'Enable camera'
  tracking.setAttribute('aria-label', cameraAction)
  tracking.title = cameraAction
  tracking.toggleAttribute('data-live', cameraActive)
  tracking.classList.toggle('icon-control', cameraActive || cameraPending)
  cameraLabel.hidden = cameraActive || cameraPending

  const tiltOn = session?.kind === 'tilt'
  const tiltAction = tiltOn ? (active ? 'Turn phone tilt off' : 'Cancel phone tilt setup') : 'Enable phone tilt'
  tiltButton.hidden = !handheld
  tiltButton.setAttribute('aria-label', tiltAction)
  tiltButton.title = tiltAction
  tiltButton.toggleAttribute('data-live', tiltOn && active)

  recenter.hidden = !active
}

function stopTracking() {
  const previous = session
  session = null
  previous?.controller.abort()
  head.reset()
  resetTilt()
  Object.assign(pointer, CENTER)
  announce('')
  renderControls()
}

function releaseCamera() {
  if (session?.kind !== 'camera') return
  loadingCamera.hidden = true
  stopTracking()
}

function trackingProblem(kind, error) {
  if (kind === 'tilt') return 'Tilt is unavailable. Drag to look around.'
  if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
    return 'Allow camera access in your browser’s site settings, then try again.'
  }
  if (error.name === 'NotFoundError') return 'No camera was found.'
  if (error.name === 'NotReadableError') return 'The camera is busy. Close other apps using it and try again.'
  if (error.name === 'NotSupportedError') return 'Camera access needs HTTPS or localhost.'
  return 'Camera tracking is unavailable.'
}

async function startTilt(current) {
  const { signal } = current.controller
  const orientation = window.DeviceOrientationEvent
  if (!orientation) throw new Error('No orientation sensor')
  if (typeof orientation.requestPermission === 'function') {
    const permission = await orientation.requestPermission()
    if (permission !== 'granted') throw new Error('Motion access was declined')
  }
  signal.throwIfAborted()

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('No orientation readings')), 2400)
    signal.addEventListener('abort', () => {
      clearTimeout(timeout)
      reject(signal.reason)
    }, { once: true })

    window.addEventListener('deviceorientation', (event) => {
      const next = tilt.sample(event)
      if (!next) return
      tiltPose = next
      clearTimeout(timeout)
      resolve()
    }, { signal })
  })
}

async function startTracking(kind, automatic = false) {
  stopTracking()
  const current = { kind, automatic, controller: new AbortController(), phase: 'requesting' }
  const { signal } = current.controller
  session = current
  renderControls()

  function onFailure(error) {
    if (session !== current) return
    loadingCamera.hidden = true
    stopTracking()
    if (!automatic) announce(trackingProblem(kind, error), true)
  }

  try {
    if (kind === 'tilt') {
      await startTilt(current)
    } else {
      await startCamera({
        signal,
        canSample: () => viewIsVisible && experience.dataset.scene === 'live' && session === current,
        onSample: head.sample,
        onAccess() {
          loadingCamera.hidden = true
          current.phase = 'preparing'
          renderControls()
        },
        onFailure,
      })
    }
    if (session !== current) return

    current.phase = 'active'
    renderControls()
  } catch (error) {
    onFailure(error)
  }
}

tracking.addEventListener('click', () => {
  const waitingForStartupPermission = session?.automatic && session.phase === 'requesting'
  if (session?.kind === 'camera' && !waitingForStartupPermission) stopTracking()
  else void startTracking('camera')
})

tiltButton.addEventListener('click', () => {
  if (session?.kind === 'tilt') stopTracking()
  else void startTracking('tilt')
})

recenter.addEventListener('click', () => {
  Object.assign(pointer, CENTER)
  if (session?.kind === 'tilt') {
    resetTilt()
  } else {
    head.recenter(performance.now())
  }
})

function resetTilt() {
  tiltPose = CENTER
  tilt.recenter()
}

if (screen.orientation) screen.orientation.addEventListener('change', resetTilt)
else window.addEventListener('orientationchange', resetTilt)

viewport.addEventListener('pointerdown', (event) => {
  if (controls.hidden || !event.isPrimary || event.button !== 0) return
  drag = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    start: { ...pointer },
    started: event.pointerType !== 'touch',
  }
  viewport.setPointerCapture(event.pointerId)
})

viewport.addEventListener('pointermove', (event) => {
  if (drag?.id === event.pointerId) {
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.started && Math.abs(dx) <= Math.max(6, Math.abs(dy))) return
    drag.started = true
    pointer.x = clamp(drag.start.x + 2.6 * dx / viewport.clientWidth)
    if (event.pointerType !== 'touch') pointer.y = clamp(drag.start.y - 2.6 * dy / viewport.clientHeight)
  } else if (event.pointerType === 'mouse' && !reducedMotion.matches) {
    const { left, top, width, height } = viewport.getBoundingClientRect()
    pointer.x = clamp(2 * (event.clientX - left) / width - 1)
    pointer.y = clamp(1 - 2 * (event.clientY - top) / height)
  }
})

viewport.addEventListener('lostpointercapture', () => { drag = null })

viewport.addEventListener('keydown', (event) => {
  if (controls.hidden || event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return
  const horizontal = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
  const vertical = event.shiftKey ? Number(event.key === 'ArrowUp') - Number(event.key === 'ArrowDown') : 0
  if (!horizontal && !vertical) return
  event.preventDefault()
  pointer.x = clamp(pointer.x + horizontal * 0.17)
  pointer.y = clamp(pointer.y + vertical * 0.17)
})

function setEmbedInteraction(exploring) {
  experience.toggleAttribute('data-embed-interaction', exploring)
  exploreEmbed.setAttribute('aria-pressed', exploring)
  frame.tabIndex = exploring ? 0 : -1
}

exploreEmbed.addEventListener('click', () => {
  if (experience.dataset.scene === 'poster') openEmbed()
  const exploring = !experience.hasAttribute('data-embed-interaction')
  setEmbedInteraction(exploring)
  if (exploring) frame.focus({ preventScroll: true })
})

window.addEventListener('pagehide', () => stopTracking())
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseCamera()
})

function animate(now) {
  animationFrame = 0
  if (!viewIsVisible || experience.dataset.scene !== 'live') return
  let target = pointer
  let timeConstant = 82
  if (session?.phase === 'active') {
    if (session.kind === 'tilt') {
      target = tiltPose
      timeConstant = 48
    } else {
      const tracked = head.pose(now)
      if (tracked) {
        target = tracked
        timeConstant = 34
        announce('')
      } else {
        announce(head.calibrated ? 'Move back into view to resume tracking.' : 'Look toward the screen to center the view.')
      }
    }
  }

  const delta = Math.min(64, now - (previousTime || now))
  previousTime = now
  const alpha = reducedMotion.matches ? 1 : 1 - Math.exp(-delta / timeConstant)
  eye.x += (target.x - eye.x) * alpha
  eye.y += (target.y - eye.y) * alpha
  eye.z += (target.z - eye.z) * alpha
  view.setPose(eye)
  animationFrame = requestAnimationFrame(animate)
}

function resumeView() {
  if (animationFrame || !viewIsVisible || experience.dataset.scene !== 'live') return
  previousTime = 0
  animationFrame = requestAnimationFrame(animate)
}

const visibility = new IntersectionObserver(([entry]) => {
  viewIsVisible = entry.intersectionRatio >= 0.05
  if (!viewIsVisible) {
    releaseCamera()
    if (experience.hasAttribute('data-embed-interaction')) setEmbedInteraction(false)
  }
  resumeView()
}, { threshold: 0.05 })
visibility.observe(experience)

function showScene(scene, status) {
  const live = scene === 'live'
  experience.dataset.scene = scene
  controls.hidden = !live
  viewport.tabIndex = live ? 0 : -1
  exploreEmbed.hidden = live
  sceneStatus.textContent = status
  if (live) {
    renderControls()
    resumeView()
  } else {
    stopTracking()
  }
}

function openEmbed() {
  const url = new URL(frame.dataset.src)
  url.searchParams.set('autostart', '1')
  frame.src = url.href
  showScene('embed', 'You can explore the loft using the Sketchfab viewer.')
}

function showPoster() {
  setEmbedInteraction(false)
  frame.removeAttribute('src')
  showScene('poster', 'A still view of the loft is available.')
}

function reportProgress(value) {
  if (value === 0) return
  sceneProgress.value = value
  sceneProgress.parentElement.style.setProperty('--load-progress', value / 100)
  progress.textContent = value + '%'
}

// Paint the loading screen before asking the browser for camera permission.
await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
if (viewIsVisible && !document.hidden) void startTracking('camera', true)
else loadingCamera.hidden = true

try {
  const { openWindow } = await import('./window-view.js')
  view = await openWindow(frame, {
    reportProgress,
    reportFailure: showPoster,
    onPose(pose) {
      const x = (-pose.x * 4.5).toFixed(2)
      const y = (pose.y * 10).toFixed(2)
      const scale = (1 - pose.z * 0.045).toFixed(4)
      wordmark.style.setProperty('--wordmark-transform', `translate3d(${x}%, ${y}%, 0) scale(${scale})`)
    },
  })
  reportProgress(100)
  showScene('live', 'The loft is ready.')
} catch (error) {
  console.warn('Sketchfab camera controls unavailable', error)
  showPoster()
}
