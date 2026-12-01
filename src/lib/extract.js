import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export const MAX_BYTES = 15 * 1024 * 1024 // 15 MB

const TEXT_EXTENSIONS = ['txt', 'md', 'markdown', 'text', 'csv']

export function getExtension(name) {
  return (name.split('.').pop() || '').toLowerCase()
}

export async function extractText(file) {
  const ext = getExtension(file.name)

  if (TEXT_EXTENSIONS.includes(ext)) {
    return await file.text()
  }

  if (ext === 'pdf') {
    return await extractPdf(file)
  }

  throw new Error('Format belum didukung. Pakai PDF, TXT, atau MD.')
}

async function extractPdf(file) {
  const data = new Uint8Array(await file.arrayBuffer())
  let pdf
  try {
    pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise
  } catch (err) {
    if (err?.name === 'PasswordException') {
      throw new Error('PDF ini terkunci dengan kata sandi.')
    }
    throw new Error('PDF tidak bisa dibaca (mungkin rusak atau hasil scan).')
  }

  const pages = []
  try {
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      let text = ''
      for (const item of content.items) {
        if (typeof item.str !== 'string') continue
        text += item.str
        text += item.hasEOL ? '\n' : ' '
      }
      if (text.trim()) pages.push(text)
      page.cleanup()
    }
  } finally {
    await pdf.destroy()
  }

  return pages.join('\n\n')
}
