import type {
  Article,
  ArticleUnit,
  Contact,
  ContactKind,
  Godown,
  HoldAllocation,
  Inward,
  InwardLine,
  OrderEvent,
  Photo,
  RetailOrder,
  Roll,
  RollMovement,
  StockHold,
  Tenant,
  User,
  WholesaleOrder,
  WholesaleOrderLine,
} from '@/domain'
import { rollAvailable, summarizeMovements } from '@/domain'
import type { Database } from './mock/store'

/**
 * Deterministic demo data. Everything here is invented — no real business
 * names. Three tenants showcase different module combinations.
 */

const T0 = '2026-12-01T09:00:00.000Z'

/** Stamp a record with audit fields (version 1, fixed seed timestamps). */
function aud(tenantId: string, id: string) {
  return { id, tenantId, version: 1, createdAt: T0, updatedAt: T0 }
}

/** Add whole days to an ISO timestamp (used for seeded movement dates). */
function addDays(iso: string, days: number): string {
  const d = new Date(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString()
}

/** YYYYMMDD (UTC) of an ISO timestamp — matches the repo's ref minting. */
function yyyymmdd(iso: string): string {
  const d = new Date(iso)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

/* ------------------------------------------------------------------ *
 * Tenant ids
 * ------------------------------------------------------------------ */
const T_WHOLESALE = 'tenant-wholesale-co'
const T_RETAIL = 'tenant-boutique'
const T_BOTH = 'tenant-both-ltd'

/* ------------------------------------------------------------------ *
 * Contacts (customers / suppliers / both)
 * ------------------------------------------------------------------ */
const STATE_GST: Record<string, string> = {
  Gujarat: '24',
  Maharashtra: '27',
  'Madhya Pradesh': '23',
  Rajasthan: '08',
  'West Bengal': '19',
  Telangana: '36',
  Karnataka: '29',
  'Tamil Nadu': '33',
  Delhi: '07',
  'Uttar Pradesh': '09',
}

/** A deterministic, well-formed (15-char) demo GSTIN. */
function gstinFor(state: string, i: number): string {
  const sc = STATE_GST[state] ?? '24'
  const letters = ['ABCDE', 'FGHIJ', 'KLMNO', 'PQRST', 'UVWXY', 'BCDEF', 'GHIJK'][i % 7]!
  const num = String(1000 + ((i * 137) % 9000))
  const check = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'[(i * 7) % 34]!
  return `${sc}${letters}${num}F1Z${check}`
}

/** A deterministic demo phone number. */
function phoneFor(i: number): string {
  const n = 9820000000 + i * 101011
  return `+91 ${String(n).slice(0, 5)} ${String(n).slice(5)}`
}

function emailFor(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
  return `${slug}@example.com`
}

interface ContactEntry {
  name: string
  city: string
  state: string
  creditDays?: number
  balance?: number
  withGstin?: boolean
}

function makeContacts(
  tenantId: string,
  prefix: string,
  kind: ContactKind,
  entries: ContactEntry[],
  startIndex: number,
): Contact[] {
  return entries.map((e, li) => {
    const i = startIndex + li
    const contact: Contact = {
      ...aud(tenantId, `${prefix}-${li + 1}`),
      name: e.name,
      kind,
      phone: phoneFor(i),
      email: emailFor(e.name),
      city: e.city,
      state: e.state,
    }
    if (e.withGstin !== false) contact.gstin = gstinFor(e.state, i)
    if (e.creditDays != null) contact.creditDays = e.creditDays
    if (e.balance != null) contact.balance = e.balance
    return contact
  })
}

// Demo Wholesale Co — Surat synthetics house.
const WC_CUSTOMERS: ContactEntry[] = [
  { name: 'Gokul Textiles', city: 'Rajkot', state: 'Gujarat', creditDays: 30, balance: 125000 },
  { name: 'Shree Balaji Fabrics', city: 'Indore', state: 'Madhya Pradesh', creditDays: 45, balance: 0 },
  { name: 'Maa Ambe Trading', city: 'Surat', state: 'Gujarat', creditDays: 30, balance: 48200 },
  { name: 'Navkar Sarees', city: 'Ahmedabad', state: 'Gujarat', creditDays: 30, balance: 15600 },
  { name: 'Riya Fashion Hub', city: 'Mumbai', state: 'Maharashtra', creditDays: 60, balance: 203400 },
  { name: 'Shiv Shakti Textiles', city: 'Jaipur', state: 'Rajasthan', creditDays: 30, balance: 0 },
  { name: 'Krishna Vastralaya', city: 'Nagpur', state: 'Maharashtra', creditDays: 21, balance: 67800 },
  { name: 'Mahavir Fabrics', city: 'Bhopal', state: 'Madhya Pradesh', creditDays: 30, balance: 12000 },
  { name: 'Anand Sarees', city: 'Vadodara', state: 'Gujarat', creditDays: 15, balance: 0 },
  { name: 'Deep Creation', city: 'Kolkata', state: 'West Bengal', creditDays: 45, balance: 98000 },
  { name: 'Sanghvi Textiles', city: 'Pune', state: 'Maharashtra', creditDays: 30, balance: 34500 },
  { name: 'Laxmi Fashion', city: 'Hyderabad', state: 'Telangana', creditDays: 30, balance: 0 },
]
const WC_SUPPLIERS: ContactEntry[] = [
  { name: 'Vraj Spinning Mills', city: 'Surat', state: 'Gujarat' },
  { name: 'Riddhi Siddhi Mills', city: 'Surat', state: 'Gujarat' },
  { name: 'Laxmi Synthetics', city: 'Bhilwara', state: 'Rajasthan' },
  { name: 'Surya Mills', city: 'Surat', state: 'Gujarat' },
  { name: 'Krishna Synthetics', city: 'Surat', state: 'Gujarat' },
]

// Demo Boutique — Mumbai tailoring house. Customers are individuals.
const BO_CUSTOMERS: ContactEntry[] = [
  { name: 'Priya Deshmukh', city: 'Mumbai', state: 'Maharashtra', withGstin: false },
  { name: 'Sneha Iyer', city: 'Thane', state: 'Maharashtra', withGstin: false },
  { name: 'Rohan Kapoor', city: 'Mumbai', state: 'Maharashtra', withGstin: false },
  { name: 'Ayesha Shaikh', city: 'Navi Mumbai', state: 'Maharashtra', withGstin: false },
  { name: 'Meghna Patil', city: 'Mumbai', state: 'Maharashtra', withGstin: false },
  { name: 'Kavita Rane', city: 'Thane', state: 'Maharashtra', withGstin: false },
  { name: 'Nisha Fernandes', city: 'Mumbai', state: 'Maharashtra', withGstin: false },
  { name: 'Rekha Menon', city: 'Mumbai', state: 'Maharashtra', withGstin: false },
  { name: 'Farah Khan', city: 'Mumbai', state: 'Maharashtra', withGstin: false },
  { name: 'Sunita Joshi', city: 'Kalyan', state: 'Maharashtra', withGstin: false },
  { name: 'Divya Nair', city: 'Mumbai', state: 'Maharashtra', withGstin: false },
]
const BO_SUPPLIERS: ContactEntry[] = [
  { name: 'Mumbai Fabric Mart', city: 'Mumbai', state: 'Maharashtra' },
  { name: 'Dadar Dress Material', city: 'Mumbai', state: 'Maharashtra' },
  { name: 'Reliable Trims & Linings', city: 'Mumbai', state: 'Maharashtra' },
  { name: 'Shalimar Buttons', city: 'Mumbai', state: 'Maharashtra' },
]

// Demo Both Ltd — Ahmedabad handloom house, mixed book.
const BL_CUSTOMERS: ContactEntry[] = [
  { name: 'Navrang Saree Centre', city: 'Ahmedabad', state: 'Gujarat', creditDays: 30, balance: 76500 },
  { name: 'Anjali Trivedi', city: 'Ahmedabad', state: 'Gujarat', creditDays: 0, balance: 0, withGstin: false },
  { name: 'Rangoli Textiles', city: 'Surat', state: 'Gujarat', creditDays: 30, balance: 41200 },
  { name: 'Silk Route Emporium', city: 'Jaipur', state: 'Rajasthan', creditDays: 45, balance: 0 },
  { name: 'Handloom House', city: 'Bengaluru', state: 'Karnataka', creditDays: 30, balance: 118900 },
  { name: 'Tridev Vastralaya', city: 'Vadodara', state: 'Gujarat', creditDays: 21, balance: 9800 },
  { name: 'Chennai Silks Corner', city: 'Chennai', state: 'Tamil Nadu', creditDays: 30, balance: 0 },
  { name: 'Maharani Boutique', city: 'Ahmedabad', state: 'Gujarat', creditDays: 15, balance: 23400 },
  { name: 'Pushpanjali Sarees', city: 'Rajkot', state: 'Gujarat', creditDays: 30, balance: 0 },
  { name: 'Ethnic Threads', city: 'Pune', state: 'Maharashtra', creditDays: 45, balance: 55000 },
  { name: 'Riya Mehta', city: 'Ahmedabad', state: 'Gujarat', creditDays: 0, balance: 0, withGstin: false },
  { name: 'Sabrang Fashion', city: 'Delhi', state: 'Delhi', creditDays: 30, balance: 0 },
]
const BL_SUPPLIERS: ContactEntry[] = [
  { name: 'Deccan Handlooms', city: 'Solapur', state: 'Maharashtra' },
  { name: 'Surana Textiles', city: 'Ahmedabad', state: 'Gujarat' },
  { name: 'Narmada Handloom', city: 'Maheshwar', state: 'Madhya Pradesh' },
  { name: 'Heritage Looms', city: 'Varanasi', state: 'Uttar Pradesh' },
  { name: 'Rann Crafts', city: 'Bhuj', state: 'Gujarat' },
]

/* ------------------------------------------------------------------ *
 * Article helper + catalogues
 * ------------------------------------------------------------------ */
interface ArtSpec {
  id: string
  code: string
  name: string
  brand: string
  unit: ArticleUnit
  hsn: string
  quality: string
  color?: string
  width?: number
  rate: number
}

function makeArticles(tenantId: string, specs: ArtSpec[]): Article[] {
  return specs.map((s) => ({
    ...aud(tenantId, s.id),
    code: s.code,
    name: s.name,
    brand: s.brand,
    unit: s.unit,
    hsn: s.hsn,
    quality: s.quality,
    color: s.color,
    widthInInches: s.width,
    ratePerMeter: s.rate,
  }))
}

// Demo Wholesale Co — Surat synthetics / rayon house (16 articles).
const WC_ARTICLES: ArtSpec[] = [
  { id: 'a-wc-1', code: 'DN-4521', name: 'Floral Rayon Print', brand: 'Surya Mills', unit: 'm', hsn: '5407', quality: 'Rayon 14kg', color: 'Teal', width: 44, rate: 85 },
  { id: 'a-wc-2', code: 'DN-7788', name: 'Cotton Cambric', brand: 'Navkar', unit: 'm', hsn: '5208', quality: 'Cotton 60s', color: 'White', width: 48, rate: 62 },
  { id: 'a-wc-3', code: 'DN-3310', name: 'Georgette Digital Print', brand: 'Shreenath', unit: 'm', hsn: '5407', quality: 'Georgette', color: 'Maroon', width: 44, rate: 110 },
  { id: 'a-wc-4', code: 'DN-5120', name: 'Rayon Slub Solid', brand: 'Surya Mills', unit: 'm', hsn: '5407', quality: 'Rayon Slub', color: 'Mustard', width: 44, rate: 78 },
  { id: 'a-wc-5', code: 'DN-6200', name: 'Poly Crepe Print', brand: 'Krishna Synthetics', unit: 'm', hsn: '5407', quality: 'Poly Crepe', color: 'Navy', width: 44, rate: 69 },
  { id: 'a-wc-6', code: 'DN-4040', name: 'Chiffon Floral', brand: 'Shreenath', unit: 'm', hsn: '5407', quality: 'Chiffon', color: 'Pink', width: 44, rate: 95 },
  { id: 'a-wc-7', code: 'DN-9001', name: 'Modal Satin', brand: 'Mahalaxmi', unit: 'm', hsn: '5407', quality: 'Modal', color: 'Emerald', width: 46, rate: 132 },
  { id: 'a-wc-8', code: 'DN-1150', name: 'Viscose Dobby', brand: 'Navkar', unit: 'm', hsn: '5516', quality: 'Viscose', color: 'Rust', width: 44, rate: 88 },
  { id: 'a-wc-9', code: 'DN-2260', name: 'Poly Cotton Check', brand: 'Krishna Synthetics', unit: 'm', hsn: '5208', quality: 'Poly Cotton', color: 'Grey', width: 58, rate: 74 },
  { id: 'a-wc-10', code: 'DN-7701', name: 'Rayon Foil Print', brand: 'Surya Mills', unit: 'm', hsn: '5407', quality: 'Rayon Foil', color: 'Black', width: 44, rate: 120 },
  { id: 'a-wc-11', code: 'DN-3380', name: 'Muslin Solid', brand: 'Panchal', unit: 'm', hsn: '5208', quality: 'Muslin', color: 'Ivory', width: 44, rate: 58 },
  { id: 'a-wc-12', code: 'DN-8820', name: 'Linen Blend', brand: 'Mahalaxmi', unit: 'm', hsn: '5309', quality: 'Linen Blend', color: 'Beige', width: 54, rate: 145 },
  { id: 'a-wc-13', code: 'DN-5500', name: 'Santoon Lining', brand: 'Panchal', unit: 'm', hsn: '5407', quality: 'Santoon', color: 'Cream', width: 44, rate: 42 },
  { id: 'a-wc-14', code: 'DN-6610', name: 'Dupatta Set', brand: 'Riddhi', unit: 'pcs', hsn: '6214', quality: 'Chiffon Dupatta', color: 'Assorted', rate: 180 },
  { id: 'a-wc-15', code: 'DN-9090', name: 'Readymade Kurti', brand: 'Riddhi', unit: 'pcs', hsn: '6211', quality: 'Rayon Kurti', color: 'Assorted', rate: 320 },
  { id: 'a-wc-16', code: 'DN-4455', name: 'Velvet Solid', brand: 'Krishna Synthetics', unit: 'm', hsn: '5801', quality: 'Micro Velvet', color: 'Wine', width: 44, rate: 165 },
]

// Demo Both Ltd — Ahmedabad silk / cotton handloom house (16 articles).
const BL_ARTICLES: ArtSpec[] = [
  { id: 'a-bl-1', code: 'BL-1001', name: 'Banarasi Silk Blend', brand: 'Heritage Looms', unit: 'm', hsn: '5007', quality: 'Silk Blend', color: 'Royal Blue', width: 44, rate: 240 },
  { id: 'a-bl-2', code: 'BL-1002', name: 'Chanderi Cotton', brand: 'Narmada Handloom', unit: 'm', hsn: '5208', quality: 'Chanderi', color: 'Mustard', width: 46, rate: 150 },
  { id: 'a-bl-3', code: 'BL-2001', name: 'Kota Doria', brand: 'Narmada Handloom', unit: 'm', hsn: '5208', quality: 'Kota', color: 'Sea Green', width: 46, rate: 135 },
  { id: 'a-bl-4', code: 'BL-2002', name: 'Maheshwari Silk', brand: 'Heritage Looms', unit: 'm', hsn: '5007', quality: 'Maheshwari', color: 'Magenta', width: 46, rate: 210 },
  { id: 'a-bl-5', code: 'BL-2003', name: 'Tussar Silk', brand: 'Heritage Looms', unit: 'm', hsn: '5007', quality: 'Tussar', color: 'Gold', width: 44, rate: 290 },
  { id: 'a-bl-6', code: 'BL-2004', name: 'Cotton Silk Ikat', brand: 'Sabarmati Weaves', unit: 'm', hsn: '5208', quality: 'Cotton Silk', color: 'Indigo', width: 46, rate: 175 },
  { id: 'a-bl-7', code: 'BL-2005', name: 'Bandhani Georgette', brand: 'Rann Crafts', unit: 'm', hsn: '5407', quality: 'Georgette', color: 'Red', width: 44, rate: 160 },
  { id: 'a-bl-8', code: 'BL-2006', name: 'Patola Print', brand: 'Rann Crafts', unit: 'm', hsn: '5407', quality: 'Poly Patola', color: 'Multicolour', width: 44, rate: 140 },
  { id: 'a-bl-9', code: 'BL-2007', name: 'Mangalgiri Cotton', brand: 'Sabarmati Weaves', unit: 'm', hsn: '5208', quality: 'Mangalgiri', color: 'Teal', width: 46, rate: 120 },
  { id: 'a-bl-10', code: 'BL-2008', name: 'Khadi Cotton', brand: 'Sabarmati Weaves', unit: 'm', hsn: '5208', quality: 'Khadi', color: 'Natural', width: 44, rate: 110 },
  { id: 'a-bl-11', code: 'BL-2009', name: 'Organza Embroidered', brand: 'Heritage Looms', unit: 'm', hsn: '5810', quality: 'Organza', color: 'Peach', width: 44, rate: 260 },
  { id: 'a-bl-12', code: 'BL-2010', name: 'Crepe Silk', brand: 'Rann Crafts', unit: 'm', hsn: '5007', quality: 'Crepe Silk', color: 'Wine', width: 44, rate: 195 },
  { id: 'a-bl-13', code: 'BL-2011', name: 'Dola Silk', brand: 'Heritage Looms', unit: 'm', hsn: '5007', quality: 'Dola Silk', color: 'Turquoise', width: 44, rate: 185 },
  { id: 'a-bl-14', code: 'BL-2012', name: 'Dupatta Set', brand: 'Rann Crafts', unit: 'pcs', hsn: '6214', quality: 'Bandhani Dupatta', color: 'Assorted', rate: 240 },
  { id: 'a-bl-15', code: 'BL-2013', name: 'Readymade Blouse', brand: 'Sabarmati Weaves', unit: 'pcs', hsn: '6211', quality: 'Cotton Blouse', color: 'Assorted', rate: 180 },
  { id: 'a-bl-16', code: 'BL-2014', name: 'Linen Saree', brand: 'Narmada Handloom', unit: 'm', hsn: '5309', quality: 'Linen', color: 'Slate', width: 44, rate: 230 },
]

/* ------------------------------------------------------------------ *
 * Roll + inward generation (deterministic, 40-60 rolls per stock tenant)
 * ------------------------------------------------------------------ */
interface StockResult {
  rolls: Roll[]
  inwards: Inward[]
  lastSeq: number
}

function buildStockFor(opts: {
  tenantId: string
  idPrefix: string
  godownIds: [string, string]
  supplierIds: string[]
  articles: Article[]
}): StockResult {
  const { tenantId, idPrefix, godownIds, supplierIds, articles } = opts
  const rolls: Roll[] = []
  const inwards: Inward[] = []
  const BATCH_SIZE = 3
  const BASE_DATES = [
    '2026-11-05T10:00:00.000Z',
    '2026-11-12T10:00:00.000Z',
    '2026-11-19T10:00:00.000Z',
    '2026-11-26T10:00:00.000Z',
    '2026-12-02T10:00:00.000Z',
    '2026-12-06T10:00:00.000Z',
  ]

  let seq = 0
  let mvCount = 0
  let globalRoll = 0
  const nextMvId = () => `mv-${idPrefix}-${(mvCount += 1)}`

  let batchIndex = 0
  for (let a = 0; a < articles.length; a += BATCH_SIZE) {
    const batchArticles = articles.slice(a, a + BATCH_SIZE)
    const date = BASE_DATES[batchIndex % BASE_DATES.length]!
    const godownId = godownIds[batchIndex % 2]!
    const supplierId = supplierIds[batchIndex % supplierIds.length]!
    const challanNo = `SC-${idPrefix.toUpperCase()}-${String(batchIndex + 1).padStart(3, '0')}`
    const inwardId = `inw-${idPrefix}-${batchIndex + 1}`
    const lines: InwardLine[] = []
    const createdIds: string[] = []

    batchArticles.forEach((article, li) => {
      const rollCount = 2 + ((a + li) % 4) // 2..5 rolls per article
      const qtys: number[] = []

      for (let r = 0; r < rollCount; r++) {
        globalRoll += 1
        const qty =
          article.unit === 'm'
            ? 80 + (((a + li) * 7 + r * 13) % 61) // 80..140 m
            : 8 + ((r + li) % 7) // 8..14 pcs
        qtys.push(qty)

        seq += 1
        const rollCode = `R-${String(seq).padStart(6, '0')}`
        const movements: RollMovement[] = [
          {
            id: nextMvId(),
            type: 'inward',
            qty,
            at: date,
            note: `Challan ${challanNo}`,
          },
        ]
        // Deterministic lifecycle variety across the fleet.
        if (globalRoll % 7 === 0) {
          const first = Math.round(qty * 0.6)
          movements.push({ id: nextMvId(), type: 'cut', qty: first, at: addDays(date, 3), note: 'Cut for order' })
          movements.push({ id: nextMvId(), type: 'cut', qty: qty - first, at: addDays(date, 6), note: 'Cut for order' })
        } else if (globalRoll % 5 === 0) {
          movements.push({ id: nextMvId(), type: 'cut', qty: Math.round(qty * 0.35), at: addDays(date, 4), note: 'Partial cut' })
        }
        if (globalRoll % 4 === 0) {
          movements.push({ id: nextMvId(), type: 'hold', qty: Math.min(20, Math.max(1, Math.round(qty * 0.2))), at: addDays(date, 2), note: 'Reserved for customer' })
        }

        const derived = summarizeMovements(qty, movements)
        rolls.push({
          id: `roll-${idPrefix}-${seq}`,
          tenantId,
          rollCode,
          articleId: article.id,
          godownId,
          unit: article.unit,
          lotNo: `LOT-${challanNo}-${li + 1}`,
          receivedQty: qty,
          ...derived,
          inwardDate: date,
          inwardId,
          movements,
          version: 1,
          createdAt: date,
          updatedAt: date,
        })
        createdIds.push(`roll-${idPrefix}-${seq}`)
      }

      lines.push({
        id: `${inwardId}-l${li + 1}`,
        articleId: article.id,
        unit: article.unit,
        rollQtys: qtys,
      })
    })

    inwards.push({
      id: inwardId,
      tenantId,
      supplierId,
      supplierChallanNo: challanNo,
      date,
      godownId,
      lines,
      rollIds: createdIds,
      version: 1,
      createdAt: date,
      updatedAt: date,
    })
    batchIndex += 1
  }

  return { rolls, inwards, lastSeq: seq }
}

/* ------------------------------------------------------------------ *
 * Wholesale order + hold generation
 * ------------------------------------------------------------------ */
interface OrderLineSpec {
  articleId: string
  qty: number
  rate: number
  disc?: number
  remarks?: string
}
interface OrderSpec {
  id: string
  customerId: string
  godownId: string
  status: 'draft' | 'pending_approval' | 'approved'
  date: string
  remarks?: string
  lines: OrderLineSpec[]
}

interface OrdersResult {
  orders: WholesaleOrder[]
  holds: StockHold[]
  orderSeq: Record<string, number>
}

function buildOrdersFor(opts: {
  tenantId: string
  idPrefix: string
  salesman: { id: string; name: string }
  owner: { id: string; name: string }
  rolls: Roll[]
  specs: OrderSpec[]
}): OrdersResult {
  const { tenantId, idPrefix, salesman, owner, rolls, specs } = opts
  const orders: WholesaleOrder[] = []
  const holds: StockHold[] = []
  const orderSeq: Record<string, number> = {}
  let mvCount = 0
  let holdCount = 0
  let evCount = 0
  const nextMvId = () => `mv-${idPrefix}-ord-${(mvCount += 1)}`
  const nextHoldId = () => `hold-${idPrefix}-${(holdCount += 1)}`
  const nextEvId = () => `ev-${idPrefix}-${(evCount += 1)}`

  const mintRef = (date: string): string => {
    const dp = yyyymmdd(date)
    const key = `${tenantId}:${dp}`
    const n = (orderSeq[key] ?? 0) + 1
    orderSeq[key] = n
    return `SO${dp}${String(n).padStart(3, '0')}`
  }

  /** Oldest-inward-first roll allocation, mutating chosen rolls in place. */
  const allocate = (
    articleId: string,
    godownId: string,
    qty: number,
    date: string,
    ref: string,
  ): HoldAllocation[] => {
    const candidates = rolls
      .filter((r) => r.articleId === articleId && r.godownId === godownId && rollAvailable(r) > 0)
      .sort((x, y) => x.inwardDate.localeCompare(y.inwardDate) || x.rollCode.localeCompare(y.rollCode))
    const allocations: HoldAllocation[] = []
    let remaining = qty
    for (const roll of candidates) {
      if (remaining <= 0) break
      const take = Math.min(remaining, rollAvailable(roll))
      if (take <= 0) continue
      roll.movements.push({ id: nextMvId(), type: 'hold', qty: take, at: date, note: `Allocated to ${ref}` })
      const derived = summarizeMovements(roll.receivedQty, roll.movements)
      roll.remainingQty = derived.remainingQty
      roll.heldQty = derived.heldQty
      roll.status = derived.status
      allocations.push({ rollId: roll.id, qty: take })
      remaining -= take
    }
    return allocations
  }

  for (const spec of specs) {
    const ref = mintRef(spec.date)
    const lines: WholesaleOrderLine[] = spec.lines.map((l, i) => ({
      id: `${spec.id}-l${i + 1}`,
      sNo: i + 1,
      articleId: l.articleId,
      qty: l.qty,
      unit: 'm',
      rate: l.rate,
      discountPercent: l.disc ?? 0,
      remarks: l.remarks,
    }))

    const timeline: OrderEvent[] = [
      { id: nextEvId(), type: 'created', at: spec.date, byUserId: salesman.id, byName: salesman.name },
    ]
    if (spec.status !== 'draft') {
      timeline.push({ id: nextEvId(), type: 'submitted', at: addDays(spec.date, 0), byUserId: salesman.id, byName: salesman.name })
    }
    if (spec.status === 'approved') {
      timeline.push({ id: nextEvId(), type: 'approved', at: addDays(spec.date, 1), byUserId: owner.id, byName: owner.name })
    }

    const order: WholesaleOrder = {
      ...aud(tenantId, spec.id),
      createdAt: spec.date,
      updatedAt: spec.date,
      ref,
      customerId: spec.customerId,
      orderDate: spec.date,
      godownId: spec.godownId,
      salesmanId: salesman.id,
      salesmanName: salesman.name,
      remarks: spec.remarks,
      status: spec.status,
      lines,
      timeline,
    }
    orders.push(order)

    if (spec.status === 'pending_approval') {
      for (const line of lines) {
        holds.push({
          ...aud(tenantId, nextHoldId()),
          createdAt: spec.date,
          updatedAt: spec.date,
          orderId: order.id,
          orderRef: ref,
          lineId: line.id,
          articleId: line.articleId,
          godownId: spec.godownId,
          qty: line.qty,
          status: 'open',
          allocations: [],
        })
      }
    } else if (spec.status === 'approved') {
      for (const line of lines) {
        const allocations = allocate(line.articleId, spec.godownId, line.qty, addDays(spec.date, 1), ref)
        holds.push({
          ...aud(tenantId, nextHoldId()),
          createdAt: spec.date,
          updatedAt: addDays(spec.date, 1),
          orderId: order.id,
          orderRef: ref,
          lineId: line.id,
          articleId: line.articleId,
          godownId: spec.godownId,
          qty: line.qty,
          status: 'allocated',
          allocations,
        })
      }
    }
  }

  return { orders, holds, orderSeq }
}

/* ------------------------------------------------------------------ *
 * Assembly
 * ------------------------------------------------------------------ */
export function buildSeed(): Database {
  const tenants: Tenant[] = [
    {
      ...aud(T_WHOLESALE, T_WHOLESALE),
      name: 'Demo Wholesale Co',
      businessType: 'wholesale',
      modules: ['core', 'stock', 'wholesale'],
      city: 'Surat',
      settings: {
        stock: { companyShortName: 'DWC', labelWidthMm: 50, labelHeightMm: 25 },
        wholesale: { maxDiscountPercent: 10 },
      },
    },
    {
      ...aud(T_RETAIL, T_RETAIL),
      name: 'Demo Boutique',
      businessType: 'retail',
      modules: ['core', 'retail'],
      city: 'Mumbai',
    },
    {
      ...aud(T_BOTH, T_BOTH),
      name: 'Demo Both Ltd',
      businessType: 'both',
      modules: ['core', 'stock', 'wholesale', 'retail'],
      city: 'Ahmedabad',
      settings: {
        stock: { companyShortName: 'DBL', labelWidthMm: 50, labelHeightMm: 25 },
        wholesale: { maxDiscountPercent: 10 },
      },
    },
  ]

  const users: User[] = [
    // Demo Wholesale Co
    { ...aud(T_WHOLESALE, 'u-wc-owner'), name: 'Rajesh Mehta', role: 'owner' },
    { ...aud(T_WHOLESALE, 'u-wc-mgr'), name: 'Suresh Patel', role: 'manager' },
    { ...aud(T_WHOLESALE, 'u-wc-sales'), name: 'Imran Shaikh', role: 'salesman' },
    { ...aud(T_WHOLESALE, 'u-wc-godown'), name: 'Bhavesh Rana', role: 'godown' },
    { ...aud(T_WHOLESALE, 'u-wc-acc'), name: 'Nilesh Shah', role: 'accounts' },
    // Demo Boutique
    { ...aud(T_RETAIL, 'u-bo-owner'), name: 'Farida Qureshi', role: 'owner' },
    { ...aud(T_RETAIL, 'u-bo-mgr'), name: 'Anita Rao', role: 'manager' },
    { ...aud(T_RETAIL, 'u-bo-counter'), name: 'Deepa Nair', role: 'counter' },
    { ...aud(T_RETAIL, 'u-bo-tailor'), name: 'Yusuf Khan', role: 'tailor' },
    // Demo Both Ltd
    { ...aud(T_BOTH, 'u-bl-owner'), name: 'Kiran Shah', role: 'owner' },
    { ...aud(T_BOTH, 'u-bl-mgr'), name: 'Meena Joshi', role: 'manager' },
    { ...aud(T_BOTH, 'u-bl-sales'), name: 'Arjun Verma', role: 'salesman' },
    { ...aud(T_BOTH, 'u-bl-godown'), name: 'Salim Ansari', role: 'godown' },
    { ...aud(T_BOTH, 'u-bl-acc'), name: 'Pooja Agarwal', role: 'accounts' },
    { ...aud(T_BOTH, 'u-bl-counter'), name: 'Ritu Malhotra', role: 'counter' },
    { ...aud(T_BOTH, 'u-bl-tailor'), name: 'Govind Sharma', role: 'tailor' },
  ]

  const contacts: Contact[] = [
    ...makeContacts(T_WHOLESALE, 'c-wc-cust', 'customer', WC_CUSTOMERS, 0),
    ...makeContacts(T_WHOLESALE, 'c-wc-sup', 'supplier', WC_SUPPLIERS, 20),
    ...makeContacts(T_RETAIL, 'c-bo-cust', 'customer', BO_CUSTOMERS, 40),
    ...makeContacts(T_RETAIL, 'c-bo-sup', 'supplier', BO_SUPPLIERS, 60),
    ...makeContacts(T_BOTH, 'c-bl-cust', 'customer', BL_CUSTOMERS, 80),
    ...makeContacts(T_BOTH, 'c-bl-sup', 'supplier', BL_SUPPLIERS, 100),
  ]

  const godowns: Godown[] = [
    { ...aud(T_WHOLESALE, 'g-wc-1'), name: 'Ring Road Godown', location: 'Ring Road, Surat', inCharge: 'Bhavesh Rana' },
    { ...aud(T_WHOLESALE, 'g-wc-2'), name: 'Sachin GIDC Godown', location: 'Sachin GIDC, Surat', inCharge: 'Bhavesh Rana' },
    { ...aud(T_BOTH, 'g-bl-1'), name: 'Narol Main Godown', location: 'Narol, Ahmedabad', inCharge: 'Salim Ansari' },
    { ...aud(T_BOTH, 'g-bl-2'), name: 'Vatva Overflow Godown', location: 'Vatva GIDC, Ahmedabad', inCharge: 'Salim Ansari' },
  ]

  const wcArticles = makeArticles(T_WHOLESALE, WC_ARTICLES)
  const blArticles = makeArticles(T_BOTH, BL_ARTICLES)
  const articles: Article[] = [...wcArticles, ...blArticles]

  const wcStock = buildStockFor({
    tenantId: T_WHOLESALE,
    idPrefix: 'wc',
    godownIds: ['g-wc-1', 'g-wc-2'],
    supplierIds: ['c-wc-sup-1', 'c-wc-sup-2', 'c-wc-sup-3'],
    articles: wcArticles,
  })
  const blStock = buildStockFor({
    tenantId: T_BOTH,
    idPrefix: 'bl',
    godownIds: ['g-bl-1', 'g-bl-2'],
    supplierIds: ['c-bl-sup-1', 'c-bl-sup-2'],
    articles: blArticles,
  })

  const rolls: Roll[] = [...wcStock.rolls, ...blStock.rolls]
  const inwards: Inward[] = [...wcStock.inwards, ...blStock.inwards]

  // Wholesale orders — built against the (mutable) roll fleet so that
  // approved orders' roll allocations are reflected in roll held quantities.
  const wcOrders = buildOrdersFor({
    tenantId: T_WHOLESALE,
    idPrefix: 'wc',
    salesman: { id: 'u-wc-sales', name: 'Imran Shaikh' },
    owner: { id: 'u-wc-owner', name: 'Rajesh Mehta' },
    rolls: wcStock.rolls,
    specs: [
      {
        id: 'wo-wc-1', customerId: 'c-wc-cust-1', godownId: 'g-wc-1', status: 'draft', date: '2026-12-08T06:30:00.000Z',
        remarks: 'Diwali restock — confirm shades before cutting.',
        lines: [
          { articleId: 'a-wc-1', qty: 200, rate: 85, disc: 5 },
          { articleId: 'a-wc-2', qty: 100, rate: 62 },
        ],
      },
      {
        id: 'wo-wc-2', customerId: 'c-wc-cust-4', godownId: 'g-wc-2', status: 'draft', date: '2026-12-08T07:15:00.000Z',
        lines: [{ articleId: 'a-wc-5', qty: 150, rate: 69 }],
      },
      {
        id: 'wo-wc-3', customerId: 'c-wc-cust-2', godownId: 'g-wc-1', status: 'pending_approval', date: '2026-12-09T05:10:00.000Z',
        remarks: 'Needs owner sign-off on the extra discount.',
        lines: [
          { articleId: 'a-wc-3', qty: 120, rate: 110, disc: 8 },
          { articleId: 'a-wc-9', qty: 80, rate: 74, disc: 14 },
        ],
      },
      {
        id: 'wo-wc-4', customerId: 'c-wc-cust-5', godownId: 'g-wc-2', status: 'pending_approval', date: '2026-12-09T06:00:00.000Z',
        lines: [{ articleId: 'a-wc-6', qty: 90, rate: 95 }],
      },
      {
        id: 'wo-wc-5', customerId: 'c-wc-cust-7', godownId: 'g-wc-1', status: 'pending_approval', date: '2026-12-09T08:40:00.000Z',
        remarks: 'Large order — check stock before approving.',
        lines: [{ articleId: 'a-wc-8', qty: 2000, rate: 88 }],
      },
      {
        id: 'wo-wc-6', customerId: 'c-wc-cust-3', godownId: 'g-wc-1', status: 'approved', date: '2026-12-07T05:30:00.000Z',
        lines: [{ articleId: 'a-wc-2', qty: 120, rate: 62 }],
      },
    ],
  })

  const blOrders = buildOrdersFor({
    tenantId: T_BOTH,
    idPrefix: 'bl',
    salesman: { id: 'u-bl-sales', name: 'Arjun Verma' },
    owner: { id: 'u-bl-owner', name: 'Kiran Shah' },
    rolls: blStock.rolls,
    specs: [
      {
        id: 'wo-bl-1', customerId: 'c-bl-cust-1', godownId: 'g-bl-1', status: 'draft', date: '2026-12-08T04:30:00.000Z',
        lines: [{ articleId: 'a-bl-2', qty: 100, rate: 150 }],
      },
      {
        id: 'wo-bl-2', customerId: 'c-bl-cust-3', godownId: 'g-bl-1', status: 'pending_approval', date: '2026-12-09T04:45:00.000Z',
        lines: [{ articleId: 'a-bl-1', qty: 80, rate: 240, disc: 6 }],
      },
      {
        id: 'wo-bl-3', customerId: 'c-bl-cust-5', godownId: 'g-bl-1', status: 'approved', date: '2026-12-07T04:20:00.000Z',
        lines: [{ articleId: 'a-bl-3', qty: 60, rate: 135 }],
      },
    ],
  })

  const wholesaleOrders: WholesaleOrder[] = [...wcOrders.orders, ...blOrders.orders]
  const stockHolds: StockHold[] = [...wcOrders.holds, ...blOrders.holds]
  const orderSeq: Record<string, number> = { ...wcOrders.orderSeq, ...blOrders.orderSeq }

  const retailOrders: RetailOrder[] = [
    {
      ...aud(T_RETAIL, 'ro-bo-1'),
      number: 'RO-501',
      customerId: 'c-bo-cust-1',
      status: 'stitching',
      dueDate: '2026-12-14',
      advancePaid: 1500,
      garmentLines: [
        {
          id: 'gl-1',
          garment: 'Anarkali Suit (3pc)',
          articleId: undefined,
          quantity: 1,
          measurements: { bust: 36, waist: 30, length: 52 },
          charge: 3500,
        },
      ],
    },
    {
      ...aud(T_RETAIL, 'ro-bo-2'),
      number: 'RO-502',
      customerId: 'c-bo-cust-2',
      status: 'booked',
      dueDate: '2026-12-20',
      advancePaid: 500,
      garmentLines: [
        {
          id: 'gl-2',
          garment: 'Blouse',
          quantity: 2,
          measurements: { bust: 34, shoulder: 14 },
          charge: 650,
        },
      ],
    },
    {
      ...aud(T_BOTH, 'ro-bl-1'),
      number: 'RO-3301',
      customerId: 'c-bl-cust-2',
      status: 'ready',
      dueDate: '2026-12-10',
      advancePaid: 2000,
      garmentLines: [
        {
          id: 'gl-3',
          garment: 'Kurta Set',
          articleId: 'a-bl-2',
          quantity: 1,
          measurements: { chest: 40, length: 44 },
          charge: 2800,
        },
      ],
    },
  ]

  const photos: Photo[] = [
    {
      ...aud(T_WHOLESALE, 'p-wc-1'),
      url: 'https://placehold.co/400x400?text=DN-4521',
      caption: 'Floral Rayon swatch',
      subject: 'article',
      subjectId: 'a-wc-1',
    },
    {
      ...aud(T_RETAIL, 'p-bo-1'),
      url: 'https://placehold.co/400x400?text=Anarkali',
      caption: 'Reference design',
      subject: 'retail_order',
      subjectId: 'ro-bo-1',
    },
  ]

  return {
    tenants,
    users,
    contacts,
    godowns,
    articles,
    rolls,
    inwards,
    wholesaleOrders,
    retailOrders,
    stockHolds,
    photos,
    processedRequests: {},
    rollSeq: {
      [T_WHOLESALE]: wcStock.lastSeq,
      [T_BOTH]: blStock.lastSeq,
    },
    orderSeq,
  }
}
