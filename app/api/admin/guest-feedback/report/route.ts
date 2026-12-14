import { format } from 'date-fns'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import ExcelJS from 'exceljs'

import { verifyToken, SESSION_COOKIE } from '@/lib/auth'
import { isPageAllowedForSession } from '@/lib/page-access'
import { getGuestFeedbacks } from '@/lib/queries/admin-operations'

const TRIP_TYPE_LABELS: Record<string, string> = {
  couple: 'Çift',
  family: 'Aile',
  solo: 'Tek',
  business: 'İş',
  friends: 'Arkadaşlar',
}

export async function GET() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value

  if (!token) return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 })

  const session = await verifyToken(token)
  if (!session || session.roleName === 'guest') {
    return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 })
  }

  if (!(await isPageAllowedForSession(session, '/dashboard/guests/feedback'))) {
    return NextResponse.json({ error: 'Erişim reddedildi' }, { status: 403 })
  }

  const feedbacks = await getGuestFeedbacks()

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Hotel QR Page'
  workbook.lastModifiedBy = 'Hotel QR Page'
  workbook.created = new Date()
  workbook.modified = new Date()
  workbook.properties.date1904 = false

  const worksheet = workbook.addWorksheet('Misafir Geri Bildirimleri', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  })

  worksheet.columns = [
    { header: 'Tarih', key: 'createdAt', width: 19 },
    { header: 'Misafir', key: 'guest', width: 20 },
    { header: 'İletişim', key: 'contact', width: 28 },
    { header: 'Seyahat Tipi', key: 'tripType', width: 14 },
    { header: 'Onay', key: 'consent', width: 10 },
    { header: 'Genel', key: 'overall', width: 10 },
    { header: 'Temizlik', key: 'cleanliness', width: 12 },
    { header: 'Personel', key: 'staff', width: 10 },
    { header: 'Konfor', key: 'comfort', width: 10 },
    { header: 'Fiyat/Performans', key: 'value', width: 16 },
    { header: 'Yemek', key: 'food', width: 10 },
    { header: 'NPS', key: 'nps', width: 8 },
    { header: 'Olumlu Not', key: 'positive', width: 34 },
    { header: 'Dikkat Gerektiren', key: 'negative', width: 34 },
    { header: 'İç Takip Notu', key: 'internal', width: 34 },
  ]

  const headerRow = worksheet.getRow(1)
  headerRow.height = 22
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1F2937' },
    }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF9CA3AF' } },
      left: { style: 'thin', color: { argb: 'FF9CA3AF' } },
      bottom: { style: 'thin', color: { argb: 'FF9CA3AF' } },
      right: { style: 'thin', color: { argb: 'FF9CA3AF' } },
    }
  })

  worksheet.addRows(
    feedbacks.map((feedback) => {
      const createdAt = feedback.createdAt ? format(feedback.createdAt, 'dd/MM/yyyy HH:mm') : '-'
      const guest = feedback.guestName?.trim() || 'Anonim'
      const contact = [feedback.roomNumber ? `Oda ${feedback.roomNumber}` : '', feedback.email].filter(Boolean).join(' · ')
      const tripTypeKey = feedback.tripType?.trim().toLowerCase() ?? ''
      const tripTypeLabel = TRIP_TYPE_LABELS[tripTypeKey] ?? (feedback.tripType?.trim() || '-')
      return {
        createdAt,
        guest,
        contact: contact || '-',
        tripType: tripTypeLabel,
        consent: feedback.consent ? 'Evet' : 'Hayır',
        overall: `${feedback.overallRating}/5`,
        cleanliness: feedback.cleanlinessRating != null ? `${feedback.cleanlinessRating}/5` : '-',
        staff: feedback.staffRating != null ? `${feedback.staffRating}/5` : '-',
        comfort: feedback.comfortRating != null ? `${feedback.comfortRating}/5` : '-',
        value: feedback.valueRating != null ? `${feedback.valueRating}/5` : '-',
        food: feedback.foodRating != null ? `${feedback.foodRating}/5` : '-',
        nps: feedback.npsScore != null ? `${feedback.npsScore}/10` : '-',
        positive: feedback.positive?.trim() || '-',
        negative: feedback.negative?.trim() || '-',
        internal: feedback.staffActionNote?.trim() || '-',
      }
    })
  )

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return

    let maxLines = 1
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      }

      const value = String(cell.value ?? '')
      const lineCount = Math.max(1, value.split(/\r?\n/).length, Math.ceil(value.length / 28))
      if (lineCount > maxLines) maxLines = lineCount
    })

    row.height = Math.min(Math.max(18, maxLines * 15), 120)
  })

  worksheet.autoFilter = {
    from: 'A1',
    to: 'O1',
  }

  worksheet.views = [{ state: 'frozen', ySplit: 1 }]

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer())

  return new Response(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="misafir-geri-bildirim-raporu.xlsx"',
    },
  })
}
