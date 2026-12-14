import { getRestaurantMenuAdmin } from '@/lib/queries/admin-services'
import RestaurantClient from './restaurant-client'

export default async function RestaurantPage() {
  const { restaurants, menuItems, templatesByRestaurant, categories } = await getRestaurantMenuAdmin()

  return (
    <RestaurantClient
      initialRestaurants={restaurants}
      initialMenuItems={menuItems}
      initialTemplatesByRestaurant={templatesByRestaurant}
      initialCategories={categories}
    />
  )
}
