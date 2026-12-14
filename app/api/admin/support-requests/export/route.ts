import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import ExcelJS from 'exceljs'

import { isPageAllowedForSession } from '@/lib/page-access'
import { verifyToken, SESSION_COOKIE } from '@/lib/auth'
import { getAllGuestSupportRequestsForExport } from '@/lib/queries/admin-operations'

const REQUEST_TYPE_LABELS: Record<string, string> = {
  support: 'Destek',
  complaint: 'Şikayet',
}

const REQUEST_STATUS_LABELS: Record<string, string> = {
  open: 'Açık',
  'in-progress': 'İşlemde',
  resolved: 'Çözüldü',
}

export async function GET() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value

  if (!token) {
    return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 })
  }

  const session = await verifyToken(token)
  if (!session || session.roleName === 'guest') {
    return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 })
  }

  if (!(await isPageAllowedForSession(session, '/dashboard/guests/support-requests'))) {
    return NextResponse.json({ error: 'Erişim reddedildi' }, { status: 403 })
  }

  const requests = await getAllGuestSupportRequestsForExport()

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Destek Talepleri')

  sheet.columns = [
    { header: 'ID', key: 'id', width: 8 },
    { header: 'Misafir Adı', key: 'guestName', width: 24 },
    { header: 'Oda No', key: 'roomNumber', width: 12 },
    { header: 'Tür', key: 'requestType', width: 12 },
    { header: 'Kategori', key: 'issueCategory', width: 20 },
    { header: 'Konu', key: 'subject', width: 30 },
    { header: 'Mesaj', key: 'message', width: 50 },
    { header: 'Durum', key: 'status', width: 12 },
    { header: 'Personel Yanıtı', key: 'staffResponse', width: 50 },
    { header: 'Yanıtlayan', key: 'staffResponseBy', width: 24 },
    { header: 'Yanıt Tarihi', key: 'staffResponseAt', width: 24 },
    { header: 'Oluşturma Tarihi', key: 'createdAt', width: 24 },
  ]

  requests.forEach((r) => {
    sheet.addRow({
      id: r.id,
      guestName: r.guestName,
      roomNumber: r.roomNumber,
      requestType: REQUEST_TYPE_LABELS[r.requestType] ?? r.requestType,
      issueCategory: r.issueCategory,
      subject: r.subject,
      message: r.message,
      status: REQUEST_STATUS_LABELS[r.status] ?? r.status,
      staffResponse: r.staffResponse,
      staffResponseBy: r.staffResponseBy,
      staffResponseAt: r.staffResponseAt ? new Date(r.staffResponseAt).toLocaleString('tr-TR') : '',
      createdAt: r.createdAt ? new Date(r.createdAt).toLocaleString('tr-TR') : '',
    })
  })

  const buffer = await workbook.xlsx.writeBuffer()

  return new Response(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="destek-talepleri.xlsx"',
    },
  })
}
