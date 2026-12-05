import libraryUrl from '../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs?url'
import simdLoader from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'
import simdBinary from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'
import basicLoader from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url'
import basicBinary from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url'

const CAPTURE_WIDTH = 384
const FRAME_INTERVAL_MS = 28
const localUrl = (path) => new URL(path, location.href).href
const workerUrl = localUrl(import.meta.env.BASE_URL + 'assets/vision-worker.js')
const files = {
  simd: { wasmLoaderPath: localUrl(simdLoader), wasmBinaryPath: localUrl(simdBinary) },
  basic: { wasmLoaderPath: localUrl(basicLoader), wasmBinaryPath: localUrl(basicBinary) },
}
const options = {
  baseOptions: { modelAssetPath: localUrl(import.meta.env.BASE_URL + 'assets/face-landmarker.task'), delegate: 'CPU' },
  runningMode: 'VIDEO',
  numFaces: 1,
  minFaceDetectionConfidence: 0.55,
  minFacePresenceConfidence: 0.55,
  minTrackingConfidence: 0.55,
}

async function workerDetector(signal) {
  const worker = new Worker(workerUrl)
  let pending

  function close() {
    worker.terminate()
    pending?.reject(new Error('Camera worker closed'))
    signal.removeEventListener('abort', close)
  }

  signal.addEventListener('abort', close, { once: true })
  worker.onmessage = ({ data }) => {
    if (data.ok) pending?.resolve(data.eyes)
    else pending?.reject(new Error(data.message))
  }
  worker.onerror = (event) => {
    event.preventDefault()
    pending?.reject(new Error(event.message || 'Camera worker could not run'))
  }

  function request(message, transfer = [], deadline = 1500) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => pending?.reject(new Error('Camera worker timed out')), deadline)
      const settle = (callback) => (value) => {
        clearTimeout(timer)
        pending = null
        callback(value)
      }
      pending = { resolve: settle(resolve), reject: settle(reject) }
      try {
        worker.postMessage(message, transfer)
      } catch (error) {
        message.frame?.close()
        pending.reject(error)
      }
    })
  }

  try {
    signal.throwIfAborted()
    await request({ type: 'init', library: localUrl(libraryUrl), files, options }, [], 15_000)
    signal.throwIfAborted()
  } catch (error) {
    close()
    throw error
  }

  return {
    close,
    async detect(video, time) {
      const width = Math.min(CAPTURE_WIDTH, video.videoWidth)
      const frame = await createImageBitmap(video, {
        resizeWidth: width,
        resizeHeight: Math.max(1, Math.round(width * video.videoHeight / video.videoWidth)),
        resizeQuality: 'low',
      })
      if (signal.aborted) {
        frame.close()
        signal.throwIfAborted()
      }
      return request({ type: 'frame', frame, time }, [frame])
    },
  }
}

async function mainThreadDetector(signal) {
  const { FaceLandmarker, FilesetResolver } = await import(/* @vite-ignore */ libraryUrl)
  signal.throwIfAborted()
  const simd = await FilesetResolver.isSimdSupported()
  const landmarker = await FaceLandmarker.createFromOptions(simd ? files.simd : files.basic, options)

  const close = () => {
    signal.removeEventListener('abort', close)
    landmarker.close()
  }
  if (signal.aborted) {
    close()
    signal.throwIfAborted()
  }
  signal.addEventListener('abort', close, { once: true })

  return {
    close,
    detect(video, time) {
      const landmarks = landmarker.detectForVideo(video, time).faceLandmarks[0]
      return landmarks?.[33] && landmarks?.[263]
        ? { left: landmarks[33], right: landmarks[263], aspect: video.videoWidth / video.videoHeight }
        : null
    },
  }
}

export async function startCamera({ signal, canSample, onAccess, onSample, onFailure }) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException('Camera access requires HTTPS or localhost', 'NotSupportedError')
  }

  const video = document.createElement('video')
  video.className = 'camera-feed'
  video.muted = true
  video.playsInline = true
  video.setAttribute('aria-hidden', 'true')

  let stream
  let detector
  let nextFrame
  let busy = false
  let mainThread = typeof createImageBitmap !== 'function' || typeof Worker !== 'function'
  let lastFrame = -Infinity
  let lastVideoTime = -1
  const videoCallback = typeof video.requestVideoFrameCallback === 'function'

  function stop() {
    if (nextFrame != null) {
      if (videoCallback) video.cancelVideoFrameCallback(nextFrame)
      else cancelAnimationFrame(nextFrame)
    }
    stream?.getTracks().forEach((track) => track.stop())
    video.srcObject = null
    video.remove()
    signal.removeEventListener('abort', stop)
  }

  async function detect(time) {
    busy = true
    lastFrame = time
    lastVideoTime = video.currentTime
    try {
      const eyes = await detector.detect(video, time)
      if (!signal.aborted) onSample(eyes, time)
    } catch (error) {
      if (signal.aborted) return
      if (mainThread) {
        onFailure(error)
        return
      }
      detector.close()
      mainThread = true
      try {
        detector = await mainThreadDetector(signal)
      } catch (fallbackError) {
        if (!signal.aborted) onFailure(fallbackError)
      }
    } finally {
      busy = false
    }
  }

  function frame(time) {
    if (signal.aborted) return
    if (!busy && !document.hidden && canSample() && video.readyState >= 2 && video.videoWidth > 0
      && video.currentTime !== lastVideoTime && time - lastFrame >= FRAME_INTERVAL_MS) {
      void detect(time)
    }
    nextFrame = videoCallback ? video.requestVideoFrameCallback(frame) : requestAnimationFrame(frame)
  }

  signal.addEventListener('abort', stop, { once: true })
  try {
    signal.throwIfAborted()
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 },
        frameRate: { ideal: 30, max: 60 },
      },
      audio: false,
    })
    signal.throwIfAborted()
    onAccess()
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (!signal.aborted) onFailure(new Error('The camera stopped'))
    }, { once: true })
    document.body.append(video)
    video.srcObject = stream
    await video.play()
    signal.throwIfAborted()

    if (!mainThread) {
      try {
        detector = await workerDetector(signal)
      } catch {
        signal.throwIfAborted()
        mainThread = true
      }
    }
    if (mainThread) detector = await mainThreadDetector(signal)
    signal.throwIfAborted()
    frame(performance.now())
  } catch (error) {
    detector?.close()
    stop()
    throw error
  }
}
