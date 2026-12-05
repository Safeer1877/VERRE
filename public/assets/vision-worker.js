let landmarker

self.addEventListener('message', async ({ data }) => {
  const { frame, time } = data
  try {
    if (data.type === 'init') {
      // A classic worker lets MediaPipe load its WASM through importScripts.
      const { FaceLandmarker, FilesetResolver } = await import(data.library)
      const simd = await FilesetResolver.isSimdSupported()
      landmarker = await FaceLandmarker.createFromOptions(
        simd ? data.files.simd : data.files.basic,
        data.options,
      )
      self.postMessage({ ok: true })
      return
    }

    const landmarks = landmarker.detectForVideo(frame, time).faceLandmarks[0]
    const eyes = landmarks?.[33] && landmarks?.[263]
      ? { left: landmarks[33], right: landmarks[263], aspect: frame.width / frame.height }
      : null
    self.postMessage({ ok: true, eyes })
  } catch (error) {
    self.postMessage({ ok: false, message: error.message })
  } finally {
    frame?.close()
  }
})
