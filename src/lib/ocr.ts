import { BASE_PATH } from './base'

/** Reads the text in an image, on this device. The engine (about 4 MB) and the German and English
    language data are loaded from the app's own files the first time, not from another server. */
export async function readText(image: Blob): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(['deu', 'eng'], 1, { workerPath: `${BASE_PATH}/ocr/worker.min.js`, corePath: `${BASE_PATH}/ocr/core`, langPath: `${BASE_PATH}/ocr/lang`, gzip: true, workerBlobURL: false })
  try {
    const { data } = await worker.recognize(image)
    return data.text
  } finally {
    await worker.terminate()
  }
}
