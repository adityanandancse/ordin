import type { ArticleUnit } from '@/domain'
import { ARTICLE_UNIT_SYMBOL } from '@/domain'

/** Everything printed on one roll label. */
export interface RollLabelData {
  /** Encoded in the QR and shown large. */
  rollCode: string
  articleNo: string
  articleName?: string
  qty: number
  unit: ArticleUnit
  godown: string
  inwardDate: string
  companyShortName: string
}

export interface LabelSize {
  widthMm: number
  heightMm: number
}

const MM_TO_PT = 72 / 25.4

/** Format an ISO date as a short dd-mm-yyyy for the label. */
function shortDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const dd = String(d.getUTCDate()).padStart(2, '0')
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${dd}-${mm}-${d.getUTCFullYear()}`
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/**
 * Build a print-ready PDF (one page per label, each page sized exactly to the
 * label) and return its bytes. Browser-only: pulls in pdf-lib and qrcode
 * lazily so nothing heavy ends up in the server/SSR bundle.
 */
export async function buildLabelsPdf(
  labels: RollLabelData[],
  size: LabelSize,
): Promise<Uint8Array> {
  const [{ PDFDocument, StandardFonts, rgb }, QRCode] = await Promise.all([
    import('pdf-lib'),
    import('qrcode'),
  ])

  const pageW = size.widthMm * MM_TO_PT
  const pageH = size.heightMm * MM_TO_PT
  const margin = Math.min(pageW, pageH) * 0.06

  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const black = rgb(0, 0, 0)
  const grey = rgb(0.35, 0.35, 0.35)

  for (const label of labels) {
    const page = doc.addPage([pageW, pageH])

    // QR occupies a left square sized to the printable height.
    const qrSize = pageH - margin * 2
    const qrDataUrl = await QRCode.toDataURL(label.rollCode, {
      errorCorrectionLevel: 'M',
      margin: 0,
      width: 256,
    })
    const qrImage = await doc.embedPng(dataUrlToBytes(qrDataUrl))
    page.drawImage(qrImage, {
      x: margin,
      y: margin,
      width: qrSize,
      height: qrSize,
    })

    // Text column to the right of the QR.
    const textX = margin + qrSize + margin
    const textW = pageW - textX - margin
    let cursorY = pageH - margin

    const codeSize = Math.min(pageH * 0.22, textW * 0.26)
    cursorY -= codeSize
    page.drawText(label.rollCode, {
      x: textX,
      y: cursorY,
      size: codeSize,
      font: bold,
      color: black,
    })

    const line = (text: string, gap: number, sz: number, f = font, c = grey) => {
      cursorY -= gap
      page.drawText(text, { x: textX, y: cursorY, size: sz, font: f, color: c })
    }

    const small = Math.max(5, pageH * 0.095)
    line(label.articleNo, small * 1.5, small, bold, black)
    if (label.articleName) line(truncate(label.articleName, 22), small * 1.25, small * 0.85)
    line(`${label.qty} ${ARTICLE_UNIT_SYMBOL[label.unit]} · ${label.godown}`, small * 1.25, small * 0.85)
    line(`${shortDate(label.inwardDate)} · ${label.companyShortName}`, small * 1.25, small * 0.8)
  }

  return doc.save()
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/**
 * Build the labels PDF and open the browser print dialog via a hidden iframe,
 * so it prints straight to the (thermal) label printer the user selects.
 * Returns the object URL (also usable for a manual download/preview).
 */
export async function printRollLabels(
  labels: RollLabelData[],
  size: LabelSize,
): Promise<string> {
  const bytes = await buildLabelsPdf(labels, size)
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.src = url
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } catch {
      // Popup/iframe printing blocked — fall back to opening the PDF.
      window.open(url, '_blank')
    }
    // Clean up well after the print dialog has had time to open.
    window.setTimeout(() => {
      iframe.remove()
      URL.revokeObjectURL(url)
    }, 60_000)
  }
  document.body.appendChild(iframe)
  return url
}
