'use server'

import { and, eq, sql } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { db } from '@/lib/db'
import { contentTranslations } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth'
import { CONTENT_TAGS } from '@/lib/cache-tags'
import { LOCALES, type Locale } from '@/i18n/routing'
import { TRANSLATABLE_ENTITIES, type TranslatableEntityType } from '@/lib/i18n-entities'
import { getTranslationEntriesQuery, type TranslationSourceRow } from '@/lib/queries/admin-content'

export type { TranslationSourceRow }

const PAGE_HREF = '/dashboard/content/translations'
const TARGET_LOCALES = LOCALES.filter((locale) => locale !== 'en')

function assertEntityType(entityType: string): asserts entityType is TranslatableEntityType {
  if (!(entityType in TRANSLATABLE_ENTITIES)) {
    throw new Error(`Unknown translatable entity type: ${entityType}`)
  }
}

function assertTargetLocale(locale: string): asserts locale is Locale {
  if (!(TARGET_LOCALES as readonly string[]).includes(locale)) {
    throw new Error(`Unsupported target locale: ${locale}`)
  }
}

/** Client-callable wrapper when the admin Translations UI switches entity/locale. */
export async function getTranslationEntries(
  entityType: string,
  locale: string,
): Promise<TranslationSourceRow[]> {
  return getTranslationEntriesQuery(entityType, locale)
}

export type TranslationChange = {
  entityId: string
  field: string
  value: string
}

/**
 * Bulk-save edited cells for one entity type + locale. Empty values delete the
 * row (guest falls back to English); non-empty values upsert. Ends by
 * invalidating the shared translations cache tag so every locale refreshes.
 */
export async function saveTranslations(
  entityType: string,
  locale: string,
  changes: TranslationChange[],
): Promise<void> {
  await requireAdmin(PAGE_HREF)
  assertEntityType(entityType)
  assertTargetLocale(locale)

  const allowedFields: readonly string[] = TRANSLATABLE_ENTITIES[entityType].fields
  for (const change of changes) {
    if (!allowedFields.includes(change.field)) {
      throw new Error(`Field "${change.field}" is not translatable for ${entityType}`)
    }
  }

  const deletions = changes.filter((change) => change.value.trim() === '')
  const upserts = changes.filter((change) => change.value.trim() !== '')

  for (const change of deletions) {
    await db
      .delete(contentTranslations)
      .where(
        and(
          eq(contentTranslations.entityType, entityType),
          eq(contentTranslations.entityId, change.entityId),
          eq(contentTranslations.locale, locale),
          eq(contentTranslations.field, change.field),
        ),
      )
  }

  if (upserts.length > 0) {
    await db
      .insert(contentTranslations)
      .values(
        upserts.map((change) => ({
          entityType,
          entityId: change.entityId,
          locale,
          field: change.field,
          value: change.value,
        })),
      )
      .onConflictDoUpdate({
        target: [
          contentTranslations.entityType,
          contentTranslations.entityId,
          contentTranslations.locale,
          contentTranslations.field,
        ],
        set: {
          value: sql`excluded.value`,
          updatedAt: new Date(),
        },
      })
  }

  updateTag(CONTENT_TAGS.translations)
}
