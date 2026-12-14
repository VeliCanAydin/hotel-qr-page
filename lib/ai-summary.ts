import 'server-only'
import { z } from 'zod'
import type { WeeklyAiSummary } from '@/lib/insights'

const aiSummaryOutputSchema = z.object({
  executiveBrief: z.string().trim().min(10).max(800),
  topPraise: z.array(z.string().trim().min(2).max(160)).max(3),
  topComplaints: z.array(z.string().trim().min(2).max(160)).max(3),
  recommendedActions: z.array(z.string().trim().min(2).max(200)).max(3),
})

export type AnonymizedGuestComment = {
  type: 'feedback' | 'complaint'
  rating?: number
  tripType?: string
  category?: string
  positive?: string
  negative?: string
  message?: string
}

const SYSTEM_PROMPT = `Lüks bir tatil köyü için kısa ve net raporlama yapan bir otelcilik operasyon analistisin.
Verilen anonimleştirilmiş misafir yorumlarını ve şikayetlerini (İngilizce, Türkçe, Almanca veya Rusça olabilir) doğal ve profesyonel Türkçe olarak JSON formatında özetle.
Asla veri uydurma ve kişisel bilgi ekleme.
YALNIZCA aşağıdaki şemaya tam uyan geçerli bir JSON döndür (JSON anahtar adlarını aynen koru):
{
  "executiveBrief": "Genel misafir memnuniyetini ve temel operasyonel çıkarımı özetleyen 2-3 kısa Türkçe cümle.",
  "topPraise": ["en fazla 3 kısa övgü teması (Türkçe)"],
  "topComplaints": ["en fazla 3 kısa tekrarlayan şikayet teması (Türkçe)"],
  "recommendedActions": ["otel personelinin bu hafta uygulayabileceği en fazla 3 somut ve pratik aksiyon (Türkçe)"]
}`

export async function generateWeeklyAiSummary(input: {
  weekKey: string
  comments: AnonymizedGuestComment[]
  statsSummary: string
}): Promise<{ summary: WeeklyAiSummary } | { error: string }> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim()
  const openaiKey = process.env.OPENAI_API_KEY?.trim()

  if (!geminiKey && !openaiKey) {
    return {
      error:
        'AI yorum özeti yapılandırılmamış. .env.local dosyasına GEMINI_API_KEY veya OPENAI_API_KEY ekleyin.',
    }
  }

  // Strip to anonymized, bounded snippets (max 80 entries, 400 chars each) to keep token cost negligible.
  const trimmedComments = input.comments.slice(0, 80).map((item) => ({
    type: item.type,
    ...(typeof item.rating === 'number' ? { rating: item.rating } : {}),
    ...(item.tripType ? { tripType: item.tripType } : {}),
    ...(item.category ? { category: item.category } : {}),
    ...(item.positive ? { positive: item.positive.trim().slice(0, 400) } : {}),
    ...(item.negative ? { negative: item.negative.trim().slice(0, 400) } : {}),
    ...(item.message ? { message: item.message.trim().slice(0, 400) } : {}),
  }))

  if (trimmedComments.length === 0) {
    return {
      error: 'Son 7 günde özetlenecek yazılı misafir yorumu veya şikayet bulunamadı.',
    }
  }

  const userPrompt = `Operational snapshot:\n${input.statsSummary}\n\nAnonymized guest comments (${trimmedComments.length}):\n${JSON.stringify(trimmedComments)}`

  try {
    let rawJsonText = ''
    let provider: 'gemini' | 'openai'

    if (geminiKey) {
      provider = 'gemini'
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2,
              maxOutputTokens: 700,
            },
          }),
          signal: AbortSignal.timeout(25_000),
        }
      )
      if (!res.ok) {
        console.error('[ai-summary] Gemini HTTP error:', res.status)
        return { error: `AI özet isteği başarısız oldu (${res.status}).` }
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    } else {
      provider = 'openai'
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          temperature: 0.2,
          max_tokens: 700,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(25_000),
      })
      if (!res.ok) {
        console.error('[ai-summary] OpenAI HTTP error:', res.status)
        return { error: `AI özet isteği başarısız oldu (${res.status}).` }
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      rawJsonText = data.choices?.[0]?.message?.content ?? ''
    }

    const parsedJson = JSON.parse(rawJsonText)
    const validated = aiSummaryOutputSchema.parse(parsedJson)

    return {
      summary: {
        weekKey: input.weekKey,
        generatedAt: new Date().toISOString(),
        provider,
        reviewCount: trimmedComments.length,
        ...validated,
      },
    }
  } catch (err) {
    console.error('[ai-summary] generation error:', err)
    return { error: 'AI özeti şu anda oluşturulamadı. Lütfen tekrar deneyin.' }
  }
}
