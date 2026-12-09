import type {
  Article,
  Contact,
  Godown,
  Photo,
  RetailOrder,
  Roll,
  Tenant,
  User,
} from '@/domain'
import type { Database } from './mock/store'
import type { WholesaleOrder } from '@/domain'

/**
 * Deterministic demo data. Everything here is invented — no real business
 * names. Three tenants showcase different module combinations.
 */

const T0 = '2026-12-01T09:00:00.000Z'

/** Stamp a record with audit fields (version 1, fixed seed timestamps). */
function aud(tenantId: string, id: string) {
  return { id, tenantId, version: 1, createdAt: T0, updatedAt: T0 }
}

/* ------------------------------------------------------------------ *
 * Tenant ids
 * ------------------------------------------------------------------ */
const T_WHOLESALE = 'tenant-wholesale-co'
const T_RETAIL = 'tenant-boutique'
const T_BOTH = 'tenant-both-ltd'

export function buildSeed(): Database {
  const tenants: Tenant[] = [
    {
      ...aud(T_WHOLESALE, T_WHOLESALE),
      name: 'Demo Wholesale Co',
      businessType: 'wholesale',
      modules: ['core', 'stock', 'wholesale'],
      city: 'Surat',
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
    {
      ...aud(T_WHOLESALE, 'c-wc-1'),
      name: 'Gokul Textiles',
      kind: 'party',
      phone: '+91 98250 11223',
      city: 'Rajkot',
      state: 'Gujarat',
      gstin: '24AABCG1234K1Z5',
      balance: 125000,
    },
    {
      ...aud(T_WHOLESALE, 'c-wc-2'),
      name: 'Shree Balaji Fabrics',
      kind: 'party',
      phone: '+91 99099 44556',
      city: 'Indore',
      state: 'Madhya Pradesh',
      gstin: '23AADCS7788L1Z2',
      balance: 0,
    },
    {
      ...aud(T_WHOLESALE, 'c-wc-3'),
      name: 'Maa Ambe Trading',
      kind: 'party',
      phone: '+91 97250 77889',
      city: 'Surat',
      state: 'Gujarat',
      balance: 48200,
    },
    {
      ...aud(T_WHOLESALE, 'c-wc-4'),
      name: 'Vraj Spinning Mills',
      kind: 'supplier',
      phone: '+91 94260 33110',
      city: 'Surat',
      state: 'Gujarat',
    },
    {
      ...aud(T_WHOLESALE, 'c-wc-5'),
      name: 'Kiran Commission Agency',
      kind: 'agent',
      phone: '+91 90990 10101',
      city: 'Rajkot',
    },
    // Demo Boutique — customers
    {
      ...aud(T_RETAIL, 'c-bo-1'),
      name: 'Priya Deshmukh',
      kind: 'customer',
      phone: '+91 98200 55667',
      city: 'Mumbai',
    },
    {
      ...aud(T_RETAIL, 'c-bo-2'),
      name: 'Sneha Iyer',
      kind: 'customer',
      phone: '+91 99300 22115',
      city: 'Thane',
    },
    {
      ...aud(T_RETAIL, 'c-bo-3'),
      name: 'Rohan Kapoor',
      kind: 'customer',
      phone: '+91 98191 00443',
      city: 'Mumbai',
    },
    // Demo Both Ltd — mixed book
    {
      ...aud(T_BOTH, 'c-bl-1'),
      name: 'Navrang Saree Centre',
      kind: 'party',
      phone: '+91 79400 12345',
      city: 'Ahmedabad',
      state: 'Gujarat',
      gstin: '24AAACN9988M1Z7',
      balance: 76500,
    },
    {
      ...aud(T_BOTH, 'c-bl-2'),
      name: 'Anjali Trivedi',
      kind: 'customer',
      phone: '+91 98980 66778',
      city: 'Ahmedabad',
    },
    {
      ...aud(T_BOTH, 'c-bl-3'),
      name: 'Deccan Handlooms',
      kind: 'supplier',
      phone: '+91 94220 88990',
      city: 'Solapur',
      state: 'Maharashtra',
    },
  ]

  const godowns: Godown[] = [
    {
      ...aud(T_WHOLESALE, 'g-wc-1'),
      name: 'Ring Road Godown',
      location: 'Ring Road, Surat',
      inCharge: 'Bhavesh Rana',
    },
    {
      ...aud(T_WHOLESALE, 'g-wc-2'),
      name: 'Sachin GIDC Godown',
      location: 'Sachin GIDC, Surat',
      inCharge: 'Bhavesh Rana',
    },
    {
      ...aud(T_BOTH, 'g-bl-1'),
      name: 'Narol Main Godown',
      location: 'Narol, Ahmedabad',
      inCharge: 'Salim Ansari',
    },
    {
      ...aud(T_BOTH, 'g-bl-2'),
      name: 'Vatva Overflow Godown',
      location: 'Vatva GIDC, Ahmedabad',
      inCharge: 'Salim Ansari',
    },
  ]

  const articles: Article[] = [
    {
      ...aud(T_WHOLESALE, 'a-wc-1'),
      code: 'DN-4521',
      name: 'Floral Rayon Print',
      quality: 'Rayon 14kg',
      color: 'Teal',
      widthInInches: 44,
      ratePerMeter: 85,
    },
    {
      ...aud(T_WHOLESALE, 'a-wc-2'),
      code: 'DN-7788',
      name: 'Cotton Cambric',
      quality: 'Cotton 60s',
      color: 'White',
      widthInInches: 48,
      ratePerMeter: 62,
    },
    {
      ...aud(T_WHOLESALE, 'a-wc-3'),
      code: 'DN-3310',
      name: 'Georgette Digital Print',
      quality: 'Georgette',
      color: 'Maroon',
      widthInInches: 44,
      ratePerMeter: 110,
    },
    {
      ...aud(T_BOTH, 'a-bl-1'),
      code: 'BL-1001',
      name: 'Banarasi Silk Blend',
      quality: 'Silk Blend',
      color: 'Royal Blue',
      widthInInches: 44,
      ratePerMeter: 240,
    },
    {
      ...aud(T_BOTH, 'a-bl-2'),
      code: 'BL-1002',
      name: 'Chanderi Cotton',
      quality: 'Chanderi',
      color: 'Mustard',
      widthInInches: 46,
      ratePerMeter: 150,
    },
  ]

  const rolls: Roll[] = [
    {
      ...aud(T_WHOLESALE, 'r-wc-1'),
      articleId: 'a-wc-1',
      godownId: 'g-wc-1',
      lotNo: 'LOT-2411-A',
      barcode: 'RWC0001',
      lengthMeters: 120,
      status: 'in_stock',
    },
    {
      ...aud(T_WHOLESALE, 'r-wc-2'),
      articleId: 'a-wc-1',
      godownId: 'g-wc-1',
      lotNo: 'LOT-2411-A',
      barcode: 'RWC0002',
      lengthMeters: 118,
      status: 'reserved',
    },
    {
      ...aud(T_WHOLESALE, 'r-wc-3'),
      articleId: 'a-wc-2',
      godownId: 'g-wc-2',
      lotNo: 'LOT-2409-C',
      barcode: 'RWC0003',
      lengthMeters: 95,
      status: 'in_stock',
    },
    {
      ...aud(T_WHOLESALE, 'r-wc-4'),
      articleId: 'a-wc-3',
      godownId: 'g-wc-2',
      lotNo: 'LOT-2412-B',
      barcode: 'RWC0004',
      lengthMeters: 140,
      status: 'in_stock',
    },
    {
      ...aud(T_BOTH, 'r-bl-1'),
      articleId: 'a-bl-1',
      godownId: 'g-bl-1',
      lotNo: 'BL-LOT-5501',
      barcode: 'RBL0001',
      lengthMeters: 80,
      status: 'in_stock',
    },
    {
      ...aud(T_BOTH, 'r-bl-2'),
      articleId: 'a-bl-2',
      godownId: 'g-bl-2',
      lotNo: 'BL-LOT-5520',
      barcode: 'RBL0002',
      lengthMeters: 102,
      status: 'cut',
    },
  ]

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
    wholesaleOrders,
    retailOrders,
    photos,
    processedRequests: {},
  }
}
