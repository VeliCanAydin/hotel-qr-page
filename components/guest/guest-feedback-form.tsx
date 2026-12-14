'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import {
  Star,
  BrushCleaning,
  UsersRound,
  Bed,
  UtensilsCrossed,
  Send,
  CheckCircle2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { createGuestFeedback } from '@/lib/actions/feedback'

const CATEGORIES = [
  { key: 'cleanliness', icon: BrushCleaning },
  { key: 'staff', icon: UsersRound },
  { key: 'comfort', icon: Bed },
  { key: 'food', icon: UtensilsCrossed },
] as const

type CategoryKey = (typeof CATEGORIES)[number]['key']
type CategoryRatings = Record<CategoryKey, number | null>

const EMPTY_CATEGORIES: CategoryRatings = {
  cleanliness: null,
  staff: null,
  comfort: null,
  food: null,
}

function StarRating({
  value,
  onChange,
  size = 'lg',
  allowClear = false,
}: {
  value: number | null
  onChange: (v: number) => void
  size?: 'lg' | 'sm'
  allowClear?: boolean
}) {
  const [hover, setHover] = useState(0)
  const activeValue = hover || value || 0

  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          aria-pressed={allowClear ? value === star : undefined}
          className={cn(
            'transition-transform hover:scale-110 active:scale-95',
            size === 'lg' ? 'size-10' : 'size-6'
          )}
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(star)}
        >
          <Star
            className={cn(
              'w-full h-full transition-colors',
              activeValue >= star
                ? 'fill-yellow-400 text-yellow-400'
                : 'text-muted-foreground/30'
            )}
          />
        </button>
      ))}
    </div>
  )
}

export function GuestFeedbackForm({
  guestName,
  roomNumber,
  stayFrom,
  stayTo,
}: {
  guestName: string
  roomNumber: string
  stayFrom?: string
  stayTo?: string
}) {
  const t = useTranslations('portal')
  const tErrors = useTranslations('errors')
  const [overall, setOverall] = useState(0)
  const [categories, setCategories] = useState<CategoryRatings>(EMPTY_CATEGORIES)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (overall === 0 || submitting) return

    setSubmitting(true)
    try {
      const result = await createGuestFeedback({
        guestName,
        roomNumber,
        stayFrom,
        stayTo,
        overallRating: overall,
        cleanlinessRating: categories.cleanliness,
        staffRating: categories.staff,
        comfortRating: categories.comfort,
        valueRating: null,
        foodRating: categories.food,
        positive: overall >= 4 ? comment : '',
        negative: overall <= 3 ? comment : '',
        npsScore: null,
        consent: false,
      })

      if ('error' in result) {
        toast.error(tErrors.has(result.error) ? tErrors(result.error) : tErrors('generic'))
        return
      }

      setSubmitted(true)
    } catch {
      toast.error(tErrors('generic'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleReset = () => {
    setOverall(0)
    setCategories(EMPTY_CATEGORIES)
    setComment('')
    setSubmitted(false)
  }

  if (submitted) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="rounded-full bg-green-100 dark:bg-green-900/30 p-4">
            <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">{t('thankYou')}</p>
            <p className="text-sm text-muted-foreground max-w-[240px]">
              {t('thankYouDesc')}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleReset}>
            {t('submitAnother')}
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Guest context */}
      <p className="text-xs text-muted-foreground">
        {t('submittingAs', { name: guestName, room: roomNumber })}
      </p>

      {/* Overall rating */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t('overallExperience')}</CardTitle>
          <CardDescription>{t('overallDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center pb-6">
          <StarRating value={overall} onChange={setOverall} />
        </CardContent>
      </Card>

      {overall > 0 && (
        <>
          {/* Category ratings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('rateByCategory')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {CATEGORIES.map(({ key, icon: Icon }) => {
                const value = categories[key]
                return (
                  <div key={key} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="text-sm truncate">{t(`fbCategories.${key}`)}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StarRating
                        size="sm"
                        allowClear
                        value={value}
                        onChange={(star) =>
                          setCategories((prev) => ({
                            ...prev,
                            [key]: prev[key] === star ? null : star,
                          }))
                        }
                      />
                      <span className="text-xs font-medium text-muted-foreground w-6 text-right tabular-nums">
                        {value ? `${value}/5` : '—'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>

          {/* Comment */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('anyComments')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label htmlFor="comment" className="sr-only">{t('anyComments')}</Label>
                <Textarea
                  id="comment"
                  placeholder={t('commentPlaceholder')}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={4}
                />
              </div>
            </CardContent>
          </Card>

          <Button
            type="submit"
            className="w-full"
            disabled={submitting || overall === 0}
          >
            {submitting ? (
              <span className="flex items-center gap-2">
                <span className="animate-spin">⏳</span>
                {t('submitting')}
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Send className="size-4" />
                {t('submitFeedback')}
              </span>
            )}
          </Button>
        </>
      )}
    </form>
  )
}
