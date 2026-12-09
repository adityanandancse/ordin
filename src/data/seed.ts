import type {
  Article,
  ArticleUnit,
  Contact,
  Godown,
  Inward,
  InwardLine,
  Photo,
  RetailOrder,
  Roll,
  RollMovement,
  Tenant,
  User,
  WholesaleOrder,
} from '@/domain'
import { summarizeMovements } from '@/domain'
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

/* ------------------------------------------------------------------ *
 * Tenant ids
 * ------------------------------------------------------------------ */
const T_WHOLESALE = 'tenant-wholesale-co'
const T_RETAIL = 'tenant-boutique'
const T_BOTH = 'tenant-both-ltd'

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
          movements.push({ id: nextMvId(), type: 'hold', qty: Math.min(20, Math.max(1, Math.round(qty * 0.2))), at: addDays(date, 2), note: 'Reserved for party' })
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

export function buildSeed(): Database {
  const tenants: Tenant[] = [
    {
      ...aud(T_WHOLESALE, T_WHOLESALE),
      name: 'Demo Wholesale Co',
      businessType: 'wholesale',
      modules: ['core', 'stock', 'wholesale'],
      city: 'Surat',
      settings: { stock: { companyShortName: 'DWC', labelWidthMm: 50, labelHeightMm: 25 } },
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
      settings: { stock: { companyShortName: 'DBL', labelWidthMm: 50, labelHeightMm: 25 } },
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
    // Demo Wholesale Co — parties / suppliers / agent
    { ...aud(T_WHOLESALE, 'c-wc-1'), name: 'Gokul Textiles', kind: 'party', phone: '+91 98250 11223', city: 'Rajkot', state: 'Gujarat', gstin: '24AABCG1234K1Z5', balance: 125000 },
    { ...aud(T_WHOLESALE, 'c-wc-2'), name: 'Shree Balaji Fabrics', kind: 'party', phone: '+91 99099 44556', city: 'Indore', state: 'Madhya Pradesh', gstin: '23AADCS7788L1Z2', balance: 0 },
    { ...aud(T_WHOLESALE, 'c-wc-3'), name: 'Maa Ambe Trading', kind: 'party', phone: '+91 97250 77889', city: 'Surat', state: 'Gujarat', balance: 48200 },
    { ...aud(T_WHOLESALE, 'c-wc-4'), name: 'Vraj Spinning Mills', kind: 'supplier', phone: '+91 94260 33110', city: 'Surat', state: 'Gujarat', gstin: '24AAFCV2211P1Z9' },
    { ...aud(T_WHOLESALE, 'c-wc-5'), name: 'Kiran Commission Agency', kind: 'agent', phone: '+91 90990 10101', city: 'Rajkot' },
    { ...aud(T_WHOLESALE, 'c-wc-6'), name: 'Riddhi Siddhi Mills', kind: 'supplier', phone: '+91 95120 44220', city: 'Surat', state: 'Gujarat', gstin: '24AAGCR5566Q1Z4' },
    { ...aud(T_WHOLESALE, 'c-wc-7'), name: 'Laxmi Synthetics', kind: 'supplier', phone: '+91 93270 88112', city: 'Bhilwara', state: 'Rajasthan', gstin: '08AAHCL9090R1Z1' },
    // Demo Boutique — customers
    { ...aud(T_RETAIL, 'c-bo-1'), name: 'Priya Deshmukh', kind: 'customer', phone: '+91 98200 55667', city: 'Mumbai' },
    { ...aud(T_RETAIL, 'c-bo-2'), name: 'Sneha Iyer', kind: 'customer', phone: '+91 99300 22115', city: 'Thane' },
    { ...aud(T_RETAIL, 'c-bo-3'), name: 'Rohan Kapoor', kind: 'customer', phone: '+91 98191 00443', city: 'Mumbai' },
    // Demo Both Ltd — mixed book
    { ...aud(T_BOTH, 'c-bl-1'), name: 'Navrang Saree Centre', kind: 'party', phone: '+91 79400 12345', city: 'Ahmedabad', state: 'Gujarat', gstin: '24AAACN9988M1Z7', balance: 76500 },
    { ...aud(T_BOTH, 'c-bl-2'), name: 'Anjali Trivedi', kind: 'customer', phone: '+91 98980 66778', city: 'Ahmedabad' },
    { ...aud(T_BOTH, 'c-bl-3'), name: 'Deccan Handlooms', kind: 'supplier', phone: '+91 94220 88990', city: 'Solapur', state: 'Maharashtra', gstin: '27AAECD3344N1Z8' },
    { ...aud(T_BOTH, 'c-bl-4'), name: 'Surana Textiles', kind: 'supplier', phone: '+91 99790 55443', city: 'Ahmedabad', state: 'Gujarat', gstin: '24AAJCS7788T1Z3' },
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
    supplierIds: ['c-wc-4', 'c-wc-6', 'c-wc-7'],
    articles: wcArticles,
  })
  const blStock = buildStockFor({
    tenantId: T_BOTH,
    idPrefix: 'bl',
    godownIds: ['g-bl-1', 'g-bl-2'],
    supplierIds: ['c-bl-3', 'c-bl-4'],
    articles: blArticles,
  })

  const rolls: Roll[] = [...wcStock.rolls, ...blStock.rolls]
  const inwards: Inward[] = [...wcStock.inwards, ...blStock.inwards]

  const wholesaleOrders: WholesaleOrder[] = [
    {
      ...aud(T_WHOLESALE, 'wo-wc-1'),
      number: 'WO-1042',
      partyId: 'c-wc-1',
      status: 'pending_approval',
      bookedBy: 'Imran Shaikh',
      lines: [
        { id: 'wol-1', articleId: 'a-wc-1', meters: 300, ratePerMeter: 85 },
        { id: 'wol-2', articleId: 'a-wc-3', meters: 150, ratePerMeter: 110 },
      ],
      notes: 'Diwali restock — deliver before 20th.',
    },
    {
      ...aud(T_WHOLESALE, 'wo-wc-2'),
      number: 'WO-1043',
      partyId: 'c-wc-2',
      status: 'approved',
      bookedBy: 'Imran Shaikh',
      lines: [{ id: 'wol-3', articleId: 'a-wc-2', meters: 500, ratePerMeter: 62 }],
    },
    {
      ...aud(T_BOTH, 'wo-bl-1'),
      number: 'WO-2201',
      partyId: 'c-bl-1',
      status: 'cutting',
      bookedBy: 'Arjun Verma',
      lines: [{ id: 'wol-4', articleId: 'a-bl-1', meters: 200, ratePerMeter: 240 }],
    },
  ]

  const retailOrders: RetailOrder[] = [
    {
      ...aud(T_RETAIL, 'ro-bo-1'),
      number: 'RO-501',
      customerId: 'c-bo-1',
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
      customerId: 'c-bo-2',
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
      customerId: 'c-bl-2',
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
    photos,
    processedRequests: {},
    rollSeq: {
      [T_WHOLESALE]: wcStock.lastSeq,
      [T_BOTH]: blStock.lastSeq,
    },
  }
}
