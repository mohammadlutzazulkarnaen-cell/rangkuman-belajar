// Ringkasan ekstraktif sederhana: memilih kalimat paling padat informasi
// dari materi yang diunggah. Semua proses berjalan di browser.

const STOPWORDS = new Set(
  `ada adalah adanya agar akan antara antaranya apa apabila atas atau bagaimana
  bahkan bahwa baik banyak baru beberapa belum berada berasal berikut berisi bagi
  bagian bisa boleh buat bukan cara cukup dahulu dalam dan dapat dari daripada
  datang dengan di dia dilakukan dimana dll dst dulu enam empat hai hal hampir
  hanya harus hingga ia ini itu jadi jika juga kalian kami kamu karena ke kepada
  kedua kemudian kepada kecil kemana ketika kita kurang lagi lain lainnya lalu
  lama lebih lewat lima mana masih masing mau melalui membuat mengenai mengapa
  menjadi menurut mungkin namun nah yaitu selama selain seluruh semua sendiri
  sehingga sejak sekarang seperti serta sesuai setelah setiap sering siapa
  sesuatu sudah supaya tadi tanpa tapi telah tentang terhadap terdiri tetapi
  tiap tiga tidak tersebut untuk pun para sebuah suatu setiap berbagai oleh pada
  punya saat saja sambil sementara sebab sebagai sedang sebaiknya seharusnya
  secara serupa disini sana sini tersebut agar bahwa dgn dg tsb yg utk sdh blm
  sedang masih akan telah sedang bisa harus mari ayo silakan berikutnya
  sebelumnya adapun sementara sebenarnya tentu tentunya memang bisa dapat
  namun tetapi sementara maka bila kalau apabila sehingga sebab karena`
    .split(/\s+/)
    .filter(Boolean),
)

const CUE_WORDS = [
  'adalah',
  'yaitu',
  'merupakan',
  'meliputi',
  'terdiri',
  'mencakup',
  'penting',
  'utama',
  'kesimpulan',
  'disimpulkan',
  'pengertian',
  'definisi',
  'tujuan',
  'fungsi',
  'manfaat',
  'ciri',
  'jenis',
  'contoh',
  'prinsip',
  'sebab',
  'akibat',
  'faktor',
  'dampak',
  'proses',
  'tahap',
  'rumus',
  'dengan demikian',
  'oleh karena itu',
  'karena itu',
  'intinya',
  'ringkasnya',
]

const CUE_RE = new RegExp(`\\b(${CUE_WORDS.map((w) => w.replace(/ /g, '\\s+')).join('|')})\\b`, 'i')

const LEVELS = {
  pendek: { ratio: 0.12, min: 2, max: 4, points: 4 },
  sedang: { ratio: 0.22, min: 3, max: 8, points: 6 },
  panjang: { ratio: 0.36, min: 4, max: 14, points: 8 },
}

export function tokenize(text) {
  return (text.toLowerCase().match(/[a-zà-ÿ0-9]+/g) || []).filter(
    (t) => t.length > 3 && !STOPWORDS.has(t) && !/^\d+$/.test(t),
  )
}

function sentenceCase(text) {
  const trimmed = text.trim()
  if (!trimmed) return ''
  return trimmed
}

function splitSentences(text) {
  const blocks = text.replace(/\r/g, '').split(/\n+/)
  const sentences = []
  const seen = new Set()

  for (const raw of blocks) {
    const block = raw.replace(/[ \t]+/g, ' ').trim()
    if (!block) continue

    for (const part of block.split(/(?<=[.!?…])\s+/)) {
      const cleaned = part
        .replace(/^([-•*·▪◦]|\d{1,2}[.)])\s+/, '')
        .replace(/\s+/g, ' ')
        .trim()
      if (cleaned.split(' ').length < 4) continue
      if (!/[a-zA-Z]/.test(cleaned)) continue
      if (cleaned.length > 900) continue

      const key = cleaned.toLowerCase().slice(0, 120)
      if (seen.has(key)) continue
      seen.add(key)
      sentences.push(sentenceCase(cleaned))
    }
  }

  return sentences
}

function jaccard(a, b) {
  const setA = new Set(tokenize(a))
  const setB = new Set(tokenize(b))
  if (!setA.size || !setB.size) return 0
  let intersection = 0
  for (const token of setA) if (setB.has(token)) intersection += 1
  return intersection / (setA.size + setB.size - intersection)
}

function scoreSentences(sentences) {
  const freq = new Map()
  for (const sentence of sentences) {
    for (const token of tokenize(sentence)) {
      freq.set(token, (freq.get(token) || 0) + 1)
    }
  }
  const maxFreq = Math.max(...freq.values(), 1)

  return sentences.map((sentence, index) => {
    const tokens = tokenize(sentence)
    const length = Math.max(tokens.length, 1)
    let sum = 0
    for (const token of tokens) sum += (freq.get(token) || 0) / maxFreq

    const position = sentences.length > 1 ? index / (sentences.length - 1) : 0
    let score = sum / Math.sqrt(length)
    score += 0.12 * (1 - position)
    if (CUE_RE.test(sentence)) score += 0.16
    if (length < 6) score -= 0.04

    return { sentence, index, score, length }
  })
}

function pickSentences(scored, count) {
  const picked = []
  const sorted = [...scored].sort((a, b) => b.score - a.score)

  for (const candidate of sorted) {
    if (picked.length >= count) break
    if (picked.some((item) => jaccard(item.sentence, candidate.sentence) > 0.6)) continue
    picked.push(candidate)
  }

  return picked.sort((a, b) => a.index - b.index)
}

function extractKeywords(sentences, max = 8) {
  const unigrams = new Map()
  const bigrams = new Map()

  for (const sentence of sentences) {
    const tokens = tokenize(sentence)
    for (let i = 0; i < tokens.length; i += 1) {
      unigrams.set(tokens[i], (unigrams.get(tokens[i]) || 0) + 1)
      if (i + 1 < tokens.length) {
        const pair = `${tokens[i]} ${tokens[i + 1]}`
        bigrams.set(pair, (bigrams.get(pair) || 0) + 1)
      }
    }
  }

  const strongPairs = [...bigrams.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([pair]) => pair)

  const singles = [...unigrams.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word)
    .filter((word) => !strongPairs.some((pair) => pair.includes(word)))

  return [...strongPairs, ...singles].slice(0, max)
}

function countWords(text) {
  return (text.match(/\S+/g) || []).length
}

export function summarize(text, level = 'sedang') {
  const config = LEVELS[level] || LEVELS.sedang
  const sentences = splitSentences(text)
  const words = countWords(text)

  const stats = {
    words,
    characters: text.length,
    sentences: sentences.length,
    paragraphs: text.split(/\n+/).filter((p) => p.trim().length > 40).length,
    minutes: Math.max(1, Math.ceil(words / 200)),
  }

  if (sentences.length === 0) {
    return {
      summary: text.trim().slice(0, 600),
      points: [],
      keywords: [],
      stats,
      coverage: 0,
    }
  }

  if (sentences.length <= 2) {
    return {
      summary: sentences.join(' '),
      points: sentences,
      keywords: extractKeywords(sentences),
      stats,
      coverage: 100,
    }
  }

  const scored = scoreSentences(sentences)
  const count = Math.min(
    config.max,
    Math.max(config.min, Math.round(sentences.length * config.ratio)),
  )
  const summarySentences = pickSentences(scored, count)

  let summary = summarySentences.map((item) => item.sentence).join(' ')
  if (!/[.!?…]["”']?$/.test(summary)) summary += '.'

  const points = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(config.points, sentences.length))
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence)

  const summaryWords = countWords(summary)
  const coverage = words > 0 ? Math.min(100, Math.round((summaryWords / words) * 100)) : 0

  return {
    summary,
    points,
    keywords: extractKeywords(sentences, level === 'pendek' ? 6 : 8),
    stats,
    coverage,
  }
}
