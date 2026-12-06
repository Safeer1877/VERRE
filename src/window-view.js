import { CENTER, clamp } from './motion.js'

const VERSION = '1.12.1'
const SDK_URL = 'https://static.sketchfab.com/api/sketchfab-viewer-1.12.1.js'
const FRAME_INTERVAL = 1000 / 32
const LOOK_DISTANCE = 3.5
const MAX_SETBACK = 0.24
const CAMERA_TIMEOUT = 4500
const ANNOTATION_TIMEOUT = 750
const VIEWER_INTRO_MS = 4000
const ROTATION_SETTLE_MS = 1300

function loadSdk() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SDK_URL
    script.async = true

    function fail() {
      clearTimeout(timeout)
      script.remove()
      reject(new Error('The Sketchfab Viewer API could not load'))
    }

    const timeout = setTimeout(fail, 12_000)
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timeout)
      if (typeof window.Sketchfab === 'function') resolve(window.Sketchfab)
      else fail()
    }
    document.head.append(script)
  })
}

function startViewer(Sketchfab, frame, reportProgress) {
  const modelId = new URL(frame.dataset.src).pathname.split('/')[2]
  const client = new Sketchfab(VERSION, frame)

  return new Promise((resolve, reject) => {
    let settled = false
    let geometry = 0
    let textures = 0

    function fail() {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      reject(new Error('The Sketchfab loft could not initialize'))
    }

    function updateProgress() {
      if (!settled) reportProgress(Math.min(98, Math.round(geometry * 65 + textures * 35)))
    }

    const timeout = setTimeout(fail, 60_000)
    client.init(modelId, {
      autostart: 1,
      preload: 1,
      camera: 0,
      ui_controls: 0,
      ui_infos: 0,
      ui_hint: 0,
      ui_annotations: 0,
      annotations_visible: 0,
      annotation_tooltip_visible: 0,
      dnt: 1,
      success(api) {
        if (settled) return
        api.addEventListener('modelLoadProgress', (event) => {
          geometry = Math.max(geometry, Number(event?.progress ?? event) || 0)
          updateProgress()
        })
        api.addEventListener('textureLoadProgress', (event) => {
          textures = Math.max(textures, Number(event?.progress ?? event) || 0)
          updateProgress()
        })
        api.addEventListener('viewerready', () => {
          const readyAt = performance.now()
          api.getCameraLookAt((error, camera) => {
            if (settled) return
            if (error || !camera?.position || !camera?.target) {
              fail()
              return
            }
            settled = true
            clearTimeout(timeout)
            resolve({ api, camera, readyAt })
          })
        })
        api.start()
      },
      error: fail,
    })
  })
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function unit(vector) {
  const length = Math.hypot(...vector)
  return vector.map((value) => value / length)
}

function frameCamera(frame) {
  const aspect = frame.clientWidth / Math.max(frame.clientHeight, 1)
  const portrait = clamp((1.25 - aspect) / 0.8, 0, 1)
  const wide = clamp((aspect - 1.65) / 0.6, 0, 1)
  return {
    portrait: aspect < 1,
    fov: Math.round(65 + portrait * 22 - wide * 4),
    setback: 0.16 + portrait * 0.04,
    pitch: -0.1 * portrait,
    horizontalTravel: 0.86 - portrait * 0.12,
    verticalTravel: 0.46 - portrait * 0.06,
  }
}

function cameraCommand(send) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('The Sketchfab camera stopped responding')), CAMERA_TIMEOUT)
    send((error) => {
      clearTimeout(timeout)
      if (error) reject(error)
      else resolve()
    })
  })
}

function clearAnnotations(api) {
  return new Promise((resolve) => {
    const timeout = setTimeout(resolve, ANNOTATION_TIMEOUT)

    function finish() {
      clearTimeout(timeout)
      resolve()
    }

    try {
      api.removeAllAnnotations(finish)
    } catch {
      finish()
    }
  })
}

export async function openWindow(frame, { reportProgress, reportFailure, onPose }) {
  const Sketchfab = await loadSdk()
  const { api, camera, readyAt } = await startViewer(Sketchfab, frame, reportProgress)

  await clearAnnotations(api)
  // Keep the loader visible until Sketchfab's temporary startup controls fade.
  const introRemaining = readyAt + VIEWER_INTRO_MS - performance.now()
  if (introRemaining > 0) await new Promise((resolve) => setTimeout(resolve, introRemaining))

  const { position, target } = camera
  const forward = unit(target.map((value, axis) => value - position[axis]))
  const right = unit(cross(forward, [0, 0, 1]))
  const up = cross(right, forward)
  // Aim into the room so the near furniture moves against the far walls.
  const aim = position.map((value, axis) => value + forward[axis] * LOOK_DISTANCE)
  const lastPose = { ...CENTER }
  let framing = frameCamera(frame)
  let renderedFraming
  let sentAt = -Infinity
  let inFlight = false
  let available = true
  let rotationTimer

  async function applyCamera(pose, profile) {
    const side = pose.x * profile.horizontalTravel
    const height = pose.y * profile.verticalTravel
    const lateral = right.map((value, axis) => value * side + up[axis] * height)
    // Keep the camera on the room side of the curtain throughout head movement.
    const depth = profile.setback + pose.z * (pose.z > 0 ? MAX_SETBACK - profile.setback : 0.64)
    const eye = position.map((value, axis) => value + lateral[axis] - forward[axis] * depth)
    const lookAt = aim.map((value, axis) => value + lateral[axis] * 0.14)
    lookAt[2] += profile.pitch

    if (profile.fov !== renderedFraming?.fov) {
      await cameraCommand((done) => api.setFov(profile.fov, done))
    }
    await cameraCommand((done) => api.setCameraLookAt(eye, lookAt, 0, done))
    renderedFraming = profile
    onPose(pose)
  }

  await applyCamera(CENTER, framing)
  const resize = new ResizeObserver(() => {
    const next = frameCamera(frame)
    if (next.portrait !== framing.portrait) {
      // Sketchfab holds its old render size briefly after the iframe rotates.
      frame.setAttribute('data-rotating', '')
      clearTimeout(rotationTimer)
      rotationTimer = setTimeout(() => frame.removeAttribute('data-rotating'), ROTATION_SETTLE_MS)
    }
    framing = next
  })
  resize.observe(frame)

  return {
    setPose(pose) {
      const now = performance.now()
      if (!available || inFlight || now - sentAt < FRAME_INTERVAL) return
      const moved = Math.hypot(pose.x - lastPose.x, pose.y - lastPose.y, pose.z - lastPose.z)
      if (moved < 0.001 && framing === renderedFraming) return

      Object.assign(lastPose, pose)
      sentAt = now
      inFlight = true
      applyCamera(lastPose, framing).catch(() => {
        available = false
        resize.disconnect()
        clearTimeout(rotationTimer)
        frame.removeAttribute('data-rotating')
        reportFailure()
      }).finally(() => {
        inFlight = false
      })
    },
  }
}
