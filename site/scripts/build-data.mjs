// Merge the two verified research task outputs into one clean data/brokers.json.
// Reads result.brokers[] from both files, dedupes by normalized broker name,
// derives per-broker boolean flags used by the UI filters, and preserves the
// verified flag + source_url. Does NOT fabricate any fee.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

// Optional local research outputs, passed as a path-delimited list in BROKER_SOURCES.
const SOURCES = (process.env.BROKER_SOURCES ?? '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean)

/** Short display name — strip the parenthetical legal-entity suffix. */
function shortName(raw) {
  return String(raw).replace(/\s*\(.*$/s, '').replace(/\s*—.*$/s, '').trim()
}

/** discount | full-service — normalized from the free-form type string. */
function normType(raw) {
  const t = String(raw).toLowerCase().trim()
  // The leading word of the type string is the broker's own primary self-description.
  if (t.startsWith('discount')) return 'discount'
  if (t.startsWith('full')) return 'full-service'
  // Kotak/SBI describe themselves as bank-backed/full-service running a discount plan.
  if (/full[-\s]?service|bank[-\s]?backed|bank-based/.test(t)) return 'full-service'
  if (t.includes('discount')) return 'discount'
  return 'discount'
}

/** true if a fee string clearly reads as zero for the primary retail case. */
function isZero(v) {
  if (!v) return false
  const s = String(v).toLowerCase()
  if (/not found|unverified|could not/.test(s)) return false
  // Read the whole leading amount: 0.20% and ₹0.50 are positive fees.
  const amount = /^(?:₹\s*|rs\.?\s*)?(\d+(?:\.\d+)?)(?=$|\s|%|[+,/])/i.exec(s.trim())
  return amount ? Number(amount[1]) === 0 : /^(?:zero|free|nil)\b/i.test(s.trim())
}

/** true if the string looks like "not found" / unverified for this field. */
function isUnverified(v) {
  if (!v) return true
  return /not found|unverified|could not|not disclosed|not stated|not verifiable/i.test(String(v))
}

/** Pull a leading numeric annual % from the mtf string for sort-by-lowest-MTF. */
function mtfLowPct(v) {
  if (!v) return null
  const s = String(v)
  // collect all "NN.NN% p.a." or "NN% per annum" occurrences
  const re = /(\d{1,2}(?:\.\d{1,2})?)\s*%\s*(?:p\.?a\.?|per\s*annum|annum|per\s*year|\/\s*year)/gi
  const vals = []
  let m
  while ((m = re.exec(s))) vals.push(parseFloat(m[1]))
  if (!vals.length) return null
  return Math.min(...vals)
}

const seen = new Map()
for (const src of SOURCES) {
  let raw
  try {
    raw = readFileSync(src, 'utf8')
  } catch (error) {
    // An explicitly configured set must be complete before replacing existing data.
    throw new Error('Could not read a configured broker source; existing data was not changed', { cause: error })
  }
  const j = JSON.parse(raw)
  const list = j?.result?.brokers ?? j?.brokers ?? []
  for (const b of list) {
    const name = shortName(b.broker)
    const key = name.toLowerCase()
    if (seen.has(key)) continue // dedupe — first occurrence wins
    const rec = {
      broker: name,
      broker_full: b.broker,
      type: normType(b.type),
      type_note: b.type,
      account_opening: b.account_opening ?? 'not found',
      amc: b.amc ?? 'not found',
      delivery_brokerage: b.delivery_brokerage ?? 'not found',
      intraday_brokerage: b.intraday_brokerage ?? 'not found',
      fno_brokerage: b.fno_brokerage ?? 'not found',
      mtf_interest: b.mtf_interest ?? 'not found',
      mtf_leverage: b.mtf_leverage ?? 'not found',
      dp_sell: b.dp_sell ?? 'not found',
      pledge: b.pledge ?? 'not found',
      other_fees: b.other_fees ?? 'not found',
      promo_plan: b.promo_plan ?? 'not found',
      source_url: (b.source_url ?? '').split(/\s|;/)[0] || '',
      source_url_full: b.source_url ?? '',
      verified: b.verified ?? 'unverified',
      // derived flags / sort keys
      flags: {
        zero_amc: isZero(b.amc),
        zero_delivery: isZero(b.delivery_brokerage),
        amc_unverified: isUnverified(b.amc),
        delivery_unverified: isUnverified(b.delivery_brokerage),
        mtf_unverified: isUnverified(b.mtf_interest),
      },
      mtf_low_pct: mtfLowPct(b.mtf_interest),
    }
    seen.set(key, rec)
  }
}

const brokers = [...seen.values()].sort((a, b) => a.broker.localeCompare(b.broker))

if (!brokers.length) {
  // No research sources on this machine (e.g. CI): keep the committed data.
  console.log('no sources loaded — keeping existing data/brokers.json unchanged')
  process.exit(0)
}

const out = {
  generated: new Date().toISOString().slice(0, 10),
  count: brokers.length,
  note: 'Rates are time-sensitive and change frequently — always verify on the broker\'s own site. Statutory charges (STT/CTT, stamp duty, exchange transaction, SEBI turnover, GST) are set by regulators/exchanges and are identical across brokers. General information, not investment advice.',
  brokers,
}

mkdirSync(resolve(root, 'data'), { recursive: true })
const staging = mkdtempSync(resolve(root, 'data/.brokers-'))
try {
  const temporary = resolve(staging, 'brokers.json')
  writeFileSync(temporary, JSON.stringify(out, null, 2) + '\n', { flag: 'wx' })
  renameSync(temporary, resolve(root, 'data/brokers.json'))
} finally {
  rmSync(staging, { recursive: true, force: true })
}
console.log(`Wrote ${brokers.length} brokers → data/brokers.json`)
const unver = brokers.filter((b) => b.verified !== 'official').map((b) => b.broker)
console.log('Fully-unverified brokers:', unver.length ? unver.join(', ') : '(none)')
const fieldGaps = brokers
  .filter((b) => b.flags.mtf_unverified || b.flags.delivery_unverified || b.flags.amc_unverified)
  .map((b) => b.broker)
console.log('Brokers with >=1 unverified key field:', [...new Set(fieldGaps)].join(', '))
