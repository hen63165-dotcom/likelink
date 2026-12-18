// Independent of scoring. Never rewrite or recover a damaged sheet automatically.
import { createHash } from 'node:crypto'
import { sheetText } from '../../research/lib/edgeSeal.js'

export function verifyEdgeBook(book, expected = null) {
  const valid = obj => obj && typeof obj === 'object' && !Array.isArray(obj)
  if (!valid(book) || !Object.keys(book).length) throw Error('invalid or empty edge book')
  if (expected && Object.keys(book).length !== Object.keys(expected).length) throw Error('edge count mismatch')
  for (const [d,s] of Object.entries(book)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || new Date(d).toISOString().slice(0,10)!==d || d!==s?.d ||
        !valid(s.lists) || (expected && s.sha!==expected[d]?.sha)) throw Error('edge day mismatch')
    const base = new Map()
    for (const name of ['short','rank','random']) {
      const picks = s.lists[name], ids = new Set()
      if (!Array.isArray(picks) || picks.length>20) throw Error('edge list invalid')
      for (const {id,base:n} of picks) {
        if (typeof id!=='string' || !id || /[|\r\n]/.test(id) || ids.has(id) ||
            !Number.isFinite(n) || n<10 || (base.has(id) && base.get(id)!==n)) throw Error('edge pick invalid')
        ids.add(id)
        base.set(id,n)
      }
    }
    const actual = createHash('sha256').update(sheetText(d,s.lists)).digest('hex')
    if (s.sha!==actual) throw Error('edge content mismatch')
  }
  return true
}

// Main-only checkpoints copied from successful keep logs, runs 50177324503 and 50252258565.
// They must not be regenerated from a downloaded book. Later dates need their own external receipts.
const known = Object.freeze({
  "2026-12-17": "b2affa3d1a14960f74439d2d0642e7acb1976cf8d3f84057aad43fee417aacb0",
  "2026-12-18": "2fce4fa9b25555e0a2db395c18a450b45dfa8312a5c323dc36fa93060e0415c8"
})
export function requireCheckpoints(book) {
  for (const [day,sha] of Object.entries(known)) if (book?.[day]?.sha!==sha) throw Error('missing or changed public checkpoint')
}
