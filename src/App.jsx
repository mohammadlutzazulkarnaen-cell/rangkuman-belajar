import { useEffect, useMemo, useRef, useState } from 'react'
import { extractText, getExtension, MAX_BYTES } from './lib/extract.js'
import { summarize } from './lib/summarize.js'

const STORAGE_KEY = 'paham.materi.v1'
const MAX_ITEMS = 20
const MAX_TEXT = 400_000

const LEVEL_LABEL = {
  pendek: 'Pendek',
  sedang: 'Sedang',
  panjang: 'Panjang',
}

function readLibrary() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.id && item.text) : []
  } catch {
    return []
  }
}

function formatSize(bytes) {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatNumber(value) {
  return new Intl.NumberFormat('id-ID').format(value || 0)
}

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function titleFromName(name) {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export default function App() {
  const [items, setItems] = useState(readLibrary)
  const [activeId, setActiveId] = useState(() => readLibrary()[0]?.id ?? null)
  const [level, setLevel] = useState('sedang')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copied, setCopied] = useState(false)
  const inputRef = useRef(null)
  const copyTimer = useRef(null)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
      setNotice((current) =>
        current.startsWith('Penyimpanan lokal penuh') ? '' : current,
      )
    } catch {
      setNotice('Penyimpanan lokal penuh — materi lama bisa hilang saat tab ditutup.')
    }
  }, [items])

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
    }
  }, [])

  const active = useMemo(
    () => items.find((item) => item.id === activeId) ?? null,
    [items, activeId],
  )

  const result = useMemo(
    () => (active ? summarize(active.text, level) : null),
    [active, level],
  )

  async function handleFiles(fileList) {
    const files = Array.from(fileList || [])
    if (!files.length) return

    setBusy(true)
    setError('')
    setNotice('')

    const added = []
    const problems = []

    for (const file of files) {
      try {
        if (file.size > MAX_BYTES) {
          throw new Error('file lebih dari 15 MB')
        }

        const ext = getExtension(file.name)
        if (!['pdf', 'txt', 'md', 'markdown', 'text', 'csv'].includes(ext)) {
          throw new Error('format belum didukung (pakai PDF, TXT, atau MD)')
        }

        const text = (await extractText(file)).replace(/\u0000/g, '').trim()
        if (!text) {
          throw new Error('tidak ada teks yang bisa dibaca (PDF hasil scan perlu OCR)')
        }

        added.push({
          id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
          name: file.name,
          ext,
          size: file.size,
          createdAt: Date.now(),
          text: text.slice(0, MAX_TEXT),
        })
      } catch (err) {
        problems.push(`${file.name}: ${err.message}`)
      }
    }

    if (added.length) {
      setItems((prev) => [...added, ...prev].slice(0, MAX_ITEMS))
      setActiveId(added[0].id)
    }
    if (problems.length) setError(problems.join(' · '))
    setBusy(false)
  }

  function removeItem(id) {
    setItems((prev) => {
      const next = prev.filter((item) => item.id !== id)
      if (id === activeId) setActiveId(next[0]?.id ?? null)
      return next
    })
  }

  async function copySummary() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.summary)
      setCopied(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 1800)
    } catch {
      setNotice('Browser memblokir akses clipboard. Salin manual dari teks ringkasan.')
    }
  }

  function onDrop(event) {
    event.preventDefault()
    setDragging(false)
    handleFiles(event.dataTransfer.files)
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">P</span>
          <div>
            <h1>
              Paham<span className="dot">.</span>
            </h1>
            <p>Unggah materi, baca rangkumannya.</p>
          </div>
        </div>
        <span className="topbar-note">Berjalan di browser · tanpa akun</span>
      </header>

      <div className="shell">
        <aside className="sidebar">
          <div
            className={`dropzone${dragging ? ' is-dragging' : ''}`}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                inputRef.current?.click()
              }
            }}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            role="button"
            tabIndex={0}
            aria-label="Unggah materi"
          >
            <span className="drop-icon" aria-hidden="true">
              +
            </span>
            <strong>{busy ? 'Membaca materi…' : 'Tarik file ke sini'}</strong>
            <span className="drop-sub">atau klik untuk pilih file</span>
            <small>PDF, TXT, MD · maks 15 MB</small>
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            hidden
            accept=".pdf,.txt,.md,.markdown,.csv,text/plain,application/pdf"
            onChange={(event) => {
              handleFiles(event.target.files)
              event.target.value = ''
            }}
          />

          {error && <p className="alert">{error}</p>}
          {notice && <p className="alert alert-muted">{notice}</p>}

          {items.length > 0 && (
            <section className="library">
              <div className="library-head">
                <span>Materi tersimpan</span>
                <span className="count">{items.length}</span>
              </div>
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`file-row${item.id === activeId ? ' is-active' : ''}`}
                      onClick={() => setActiveId(item.id)}
                    >
                      <span className="file-tag">{item.ext.toUpperCase()}</span>
                      <span className="file-meta">
                        <span className="file-name">{titleFromName(item.name)}</span>
                        <span className="file-sub">{formatDate(item.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>

        <main className="content">
          {!active && (
            <section className="empty">
              <h2>Belum ada materi.</h2>
              <p>
                Unggah catatan, slide, atau modul kuliahmu. Sistem akan membaca isinya, lalu
                menyusun ringkasan, poin penting, dan kata kunci — semuanya di browser ini, tanpa
                dikirim ke mana pun.
              </p>
              <ol>
                <li>
                  <span>1</span> Pilih file PDF, TXT, atau MD.
                </li>
                <li>
                  <span>2</span> Teks materi dibaca otomatis.
                </li>
                <li>
                  <span>3</span> Ringkasan muncul beserta poin pentingnya.
                </li>
              </ol>
            </section>
          )}

          {active && result && (
            <article className="doc">
              <div className="doc-head">
                <div>
                  <p className="kicker">
                    {active.ext.toUpperCase()} · {formatSize(active.size)} ·{' '}
                    {formatNumber(result.stats.words)} kata
                  </p>
                  <h2>{titleFromName(active.name)}</h2>
                </div>
                <div className="doc-actions">
                  <button type="button" className="btn" onClick={copySummary}>
                    {copied ? 'Tersalin' : 'Salin ringkasan'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => removeItem(active.id)}
                  >
                    Hapus
                  </button>
                </div>
              </div>

              <div className="toolbar">
                <span className="toolbar-label">Panjang ringkasan</span>
                <div className="segmented">
                  {Object.keys(LEVEL_LABEL).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={level === key ? 'is-on' : ''}
                      onClick={() => setLevel(key)}
                    >
                      {LEVEL_LABEL[key]}
                    </button>
                  ))}
                </div>
                <span className="toolbar-meta">{result.coverage}% teks asli</span>
              </div>

              <section className="block">
                <h3>
                  <span className="num">01</span> Ringkasan
                </h3>
                <p className="summary">{result.summary}</p>
              </section>

              {result.points.length > 0 && (
                <section className="block">
                  <h3>
                    <span className="num">02</span> Poin penting
                  </h3>
                  <ul className="points">
                    {result.points.map((point, index) => (
                      <li key={`${index}-${point.slice(0, 24)}`}>{point}</li>
                    ))}
                  </ul>
                </section>
              )}

              {result.keywords.length > 0 && (
                <section className="block">
                  <h3>
                    <span className="num">03</span> Kata kunci
                  </h3>
                  <div className="chips">
                    {result.keywords.map((keyword) => (
                      <span className="chip" key={keyword}>
                        {keyword}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              <div className="stats">
                <div>
                  <span className="stat-value">{formatNumber(result.stats.words)}</span>
                  <span className="stat-label">kata</span>
                </div>
                <div>
                  <span className="stat-value">{formatNumber(result.stats.sentences)}</span>
                  <span className="stat-label">kalimat</span>
                </div>
                <div>
                  <span className="stat-value">{result.stats.minutes}</span>
                  <span className="stat-label">menit baca</span>
                </div>
                <div>
                  <span className="stat-value">{formatSize(active.size)}</span>
                  <span className="stat-label">ukuran file</span>
                </div>
              </div>

              <p className="footnote">
                Ringkasan dibuat otomatis dengan memilih kalimat paling padat informasi dari
                materimu. Teks asli tetap utuh dan tidak diubah.
              </p>
            </article>
          )}
        </main>
      </div>
    </div>
  )
}
