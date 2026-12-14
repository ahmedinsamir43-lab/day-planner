// Copies the text-recognition engine and its language data from node_modules into public/ocr,
// so pasted screenshots are read on the device, without a request to anyone else's server.
import { cpSync, mkdirSync } from 'node:fs'

const out = 'public/ocr'
mkdirSync(`${out}/core`, { recursive: true })
mkdirSync(`${out}/lang`, { recursive: true })
cpSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`)
for (const core of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
  cpSync(`node_modules/tesseract.js-core/${core}`, `${out}/core/${core}`)
}
for (const lang of ['deu', 'eng']) {
  cpSync(`node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`, `${out}/lang/${lang}.traineddata.gz`)
}
console.log('ocr assets copied to', out)
