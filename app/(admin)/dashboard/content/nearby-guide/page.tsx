import { getNearbyGuideItems } from "@/lib/queries/admin-content"

import NearbyGuideClient from "./nearby-guide-client"


export default async function NearbyGuideAdminPage() {
  const items = await getNearbyGuideItems()
  return <NearbyGuideClient initialItems={items} />
}