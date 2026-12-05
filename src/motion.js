export const CENTER = Object.freeze({ x: 0, y: 0, z: 0 })
const AXES = ['x', 'y', 'z']
const HOLD_MS = 240
const CALIBRATION_FRAMES = 5

export function clamp(value, min = -1, max = 1) {
  return Math.min(max, Math.max(min, value))
}

function cutoffAlpha(cutoff, seconds) {
  return 1 / (1 + 1 / (2 * Math.PI * cutoff * seconds))
}

function measure(eyes) {
  if (!eyes) return null
  const { left, right, aspect } = eyes
  const span = Math.hypot(right.x - left.x, (right.y - left.y) / aspect, right.z - left.z)
  if (!Number.isFinite(span) || span < 0.028 || span > 0.8) return null
  return { x: 1 - left.x - right.x, y: 1 - left.y - right.y, z: Math.log(span) }
}

export function headMotion() {
  let neutral = null
  let last = null
  let pendingJump = null
  let calibration = []
  let input = { ...CENTER }
  let output = { ...CENTER }
  let speed = { ...CENTER }

  function recenter(now) {
    neutral = last && now - last.time < HOLD_MS ? last.position : null
    pendingJump = null
    calibration = []
    input = { ...CENTER }
    output = { ...CENTER }
    speed = { ...CENTER }
  }

  return {
    sample(eyes, time) {
      const position = measure(eyes)
      if (!position) return

      const gap = last ? time - last.time : Infinity
      if (gap <= 0) return
      if (last && gap < HOLD_MS) {
        const jump = Math.hypot(position.x - last.position.x, position.y - last.position.y)
        const confirmed = pendingJump && time - pendingJump.time < 130
          && Math.hypot(position.x - pendingJump.x, position.y - pendingJump.y) < 0.12
        if (jump > 0.28 && !confirmed) {
          pendingJump = { ...position, time }
          return
        }
      }

      pendingJump = null
      last = { position, time }
      if (!neutral) {
        if (gap > HOLD_MS) calibration = []
        calibration.push(position)
        if (calibration.length < CALIBRATION_FRAMES) return
        neutral = Object.fromEntries(AXES.map((axis) => [
          axis, calibration.reduce((sum, sample) => sum + sample[axis], 0) / calibration.length,
        ]))
        calibration = []
      }

      const next = {
        x: clamp((position.x - neutral.x) * 1.28),
        y: clamp((position.y - neutral.y) * 1.18),
        z: clamp((neutral.z - position.z) * 2.6),
      }

      if (gap > HOLD_MS) {
        input = next
        output = { ...next }
        speed = { ...CENTER }
        return
      }

      const seconds = clamp(gap / 1000, 1 / 120, 0.1)
      const derivativeAlpha = cutoffAlpha(3, seconds)
      for (const axis of AXES) {
        const delta = (next[axis] - input[axis]) / seconds
        speed[axis] += (delta - speed[axis]) * derivativeAlpha
        const cutoff = (axis === 'z' ? 1.25 : 1.7) + 1.5 * Math.abs(speed[axis])
        output[axis] += (next[axis] - output[axis]) * cutoffAlpha(cutoff, seconds)
      }
      input = next
    },

    pose(now) {
      if (!neutral || !last || now - last.time > HOLD_MS) return null
      const lead = 0.022 * clamp(1 - (now - last.time) / 130, 0, 1)
      return {
        x: clamp(output.x + clamp(speed.x * lead, -0.05, 0.05)),
        y: clamp(output.y + clamp(speed.y * lead, -0.05, 0.05)),
        z: output.z,
      }
    },

    get calibrated() { return neutral !== null },
    recenter,
    reset() {
      last = null
      recenter(0)
    },
  }
}

export function tiltMotion() {
  let neutral = null
  const angleDelta = (value, base) => ((value - base + 540) % 360) - 180

  return {
    sample({ beta, gamma }) {
      if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null
      neutral ??= { beta, gamma }
      const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180
      const horizontal = angleDelta(gamma, neutral.gamma)
      const vertical = angleDelta(beta, neutral.beta)
      return {
        x: clamp((horizontal * Math.cos(angle) - vertical * Math.sin(angle)) / 25),
        y: clamp((-vertical * Math.cos(angle) - horizontal * Math.sin(angle)) / 25),
        z: 0,
      }
    },
    recenter() { neutral = null },
  }
}
