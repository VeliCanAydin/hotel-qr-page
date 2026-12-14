// Single source of truth for which DB content is translatable. Pure constant,
// safe to import from both server and client (the admin Translations page reads
// it too). Each key is the `entityType` stored in content_translations; `fields`
// are the translatable columns (base columns stay English). Only human-readable
// text lives here — colours, icons, times, prices, ids are never translated.
//
// `singleton: true` marks single-row tables (id is always 1); their translation
// rows use entityId '1'.
//
// NOTE: menu_template_item is intentionally NOT listed here. Template items are
// an internal, deterministic home for menu-item translations so they survive
// menu-template apply (which recreates menu_items with fresh ids). See
// lib/actions/menu-templates.ts + lib/translations.ts (copyTranslationsBatch).
export const TRANSLATABLE_ENTITIES = {
  hotel_info: {
    label: 'Otel Bilgileri',
    singleton: true,
    fields: ['cancellationPolicy', 'aboutText'],
  },
  beach_pools_info: {
    label: 'Plaj ve Havuzlar',
    singleton: true,
    fields: [
      'beachDescription',
      'beachNotes',
      'mainPoolDescription',
      'indoorPoolDescription',
      'kidsPoolDescription',
      'generalNotes',
    ],
  },
  spa_service: {
    label: 'Spa Hizmetleri',
    fields: ['name', 'description', 'tags'],
  },
  wellness_service: {
    label: 'Wellness Hizmetleri',
    fields: ['name', 'description'],
  },
  restaurant: {
    label: 'Restoranlar',
    fields: ['name', 'cuisine', 'description'],
  },
  menu_item: {
    label: 'Menü Ürünleri',
    fields: ['name', 'description'],
  },
  bar: {
    label: 'Barlar',
    fields: ['name', 'description', 'highlights'],
  },
  bar_menu_item: {
    label: 'Bar Menü Ürünleri',
    // priceText is translatable for the "Bottle/Şişe/Flasche" word in paired prices
    fields: ['name', 'description', 'priceText'],
  },
  bar_menu_category: {
    label: 'Bar Menü Kategorileri',
    fields: ['label'],
  },
  room_service_item: {
    label: 'Oda Servisi Ürünleri',
    fields: ['name', 'description'],
  },
  event: {
    label: 'Etkinlikler',
    fields: ['title', 'description', 'location'],
  },
  nearby_guide_item: {
    label: 'Yakın Çevre Rehberi',
    fields: ['name', 'note', 'distance', 'eta'],
  },
  kids_service: {
    label: 'Çocuk Kulübü — Hizmetler',
    fields: ['title', 'description'],
  },
  kids_service_item: {
    label: 'Çocuk Kulübü — Hizmet Detayları',
    fields: ['trigger', 'content'],
  },
  kids_activity: {
    label: 'Çocuk Kulübü — Aktiviteler',
    fields: ['event'],
  },
  menu_category: {
    label: 'Menü Kategorileri',
    fields: ['label'],
  },
  room_service_category: {
    label: 'Oda Servisi Kategorileri',
    fields: ['label'],
  },
  allergen: {
    label: 'Alerjenler',
    fields: ['label'],
  },
} as const

export type TranslatableEntityType = keyof typeof TRANSLATABLE_ENTITIES

/** entityType used internally to persist menu-item translations on a template. */
export const MENU_TEMPLATE_ITEM_ENTITY = 'menu_template_item'
