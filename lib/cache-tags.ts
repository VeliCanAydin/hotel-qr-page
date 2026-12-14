// Cache tags for guest-facing content. The cached readers in lib/content.ts
// attach these; admin mutations invalidate them with updateTag() so guests see
// edits immediately without every page view hitting the database.
export const CONTENT_TAGS = {
  hotelInfo: 'content:hotel-info',
  restaurants: 'content:restaurants',
  menuItems: 'content:menu-items',
  // One tag for bars + their menu items/categories — they change together
  bars: 'content:bars',
  roomServiceItems: 'content:room-service-items',
  events: 'content:events',
  spaServices: 'content:spa-services',
  wellnessServices: 'content:wellness-services',
  beachPools: 'content:beach-pools',
  kidsCare: 'content:kids-care',
  nearbyGuide: 'content:nearby-guide',
  allergens: 'content:allergens',
  // Shared by every cached reader; the admin Translations page invalidates it so
  // all languages refresh at once when a translation is saved.
  translations: 'content:translations',
} as const
