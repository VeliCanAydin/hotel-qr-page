import { NextResponse } from 'next/server'
import { getPublicAllergens } from '@/lib/content'

export async function GET(request: Request) {
  const locale = new URL(request.url).searchParams.get('locale') ?? 'en'
  const items = await getPublicAllergens(locale)
  return NextResponse.json(items)
}
