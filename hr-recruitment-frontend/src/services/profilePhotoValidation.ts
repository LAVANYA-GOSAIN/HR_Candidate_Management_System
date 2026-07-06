import { FilesetResolver, FaceDetector } from '@mediapipe/tasks-vision'

let detector: FaceDetector | null = null

export interface ProfilePhotoValidationResult {
  faceDetected: boolean
  faceCount: number
  confidence: number
  faceVisible: boolean
  imageQuality: 'GOOD' | 'LOW'
}

export async function validateProfilePhoto(file: File): Promise<ProfilePhotoValidationResult> {
  // 1. Initialize detector if not already cached
  if (!detector) {
    const vision = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm'
    )
    detector = await FaceDetector.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
        delegate: 'CPU'
      },
      runningMode: 'IMAGE'
    })
  }

  // 2. Load the File into an HTMLImageElement
  const imageUrl = URL.createObjectURL(file)
  const img = new Image()
  img.src = imageUrl

  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = () => reject(new Error('Failed to load image file.'))
  })

  // Clean up object URL
  URL.revokeObjectURL(imageUrl)

  // 3. Perform detection
  const result = detector.detect(img)
  const detections = result.detections || []
  const faceCount = detections.length
  const faceDetected = faceCount === 1

  let confidence = 0
  let faceVisible = false
  let imageQuality: 'GOOD' | 'LOW' = 'LOW'

  if (faceCount > 0) {
    // Primary face: the one with the highest confidence score
    const bestFace = detections.reduce((best, curr) => {
      const bestScore = best.categories?.[0]?.score || 0
      const currScore = curr.categories?.[0]?.score || 0
      return currScore > bestScore ? curr : best
    }, detections[0])

    confidence = bestFace.categories?.[0]?.score || 0
    
    // Check keypoints (eyes, nose, mouth)
    const keypoints = bestFace.keypoints || []
    faceVisible = keypoints.length >= 4 // Eyes, nose, mouth visible

    if (confidence > 0.6 && faceVisible) {
      imageQuality = 'GOOD'
    }
  }

  return {
    faceDetected,
    faceCount,
    confidence,
    faceVisible,
    imageQuality
  }
}
