import { getBarMenuAdmin } from '@/lib/queries/admin-services'
import BarsClient from './bars-client'

export default async function BarsPage() {
  const { bars, items, categories, templatesByBar } = await getBarMenuAdmin()

  return (
    <BarsClient
      initialBars={bars}
      initialItems={items}
      initialCategories={categories}
      initialTemplatesByBar={templatesByBar}
    />
  )
}
