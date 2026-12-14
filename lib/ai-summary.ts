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

const SYSTEM_PROMPT = `You are a concise hospitality operations analyst for a luxury resort.
Summarize the provided anonymized guest reviews and complaints (which may be in English, Turkish, German, or Russian) into English JSON.
Never invent data or include personal information.
Return ONLY valid JSON matching this exact schema:
{
  "executiveBrief": "2-3 short sentences summarizing overall guest sentiment and key operational takeaway.",
  "topPraise": ["up to 3 concise praise themes"],
  "topComplaints": ["up to 3 concise recurring complaint themes"],
  "recommendedActions": ["up to 3 specific, practical actions hotel staff can take this week"]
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
        'AI comment summary is not configured. Add GEMINI_API_KEY or OPENAI_API_KEY to .env.local.',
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
      error: 'No written guest comments or complaints were found in the last 7 days to summarize.',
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
        return { error: `AI summary request failed (${res.status}).` }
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
        return { error: `AI summary request failed (${res.status}).` }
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
    return { error: 'Could not generate AI summary right now. Please try again.' }
  }
}
