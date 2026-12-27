import { NextResponse } from "next/server";
import restaurants from "../../../../../data/restaurants.json";
import dishes from "../../../../../data/dishes.json";

export const dynamic = "force-static";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const restaurant = restaurants.find((r) => r.id === id);
  if (!restaurant) return NextResponse.json({ error: "Restaurant not found" }, { status: 404 });
  return NextResponse.json({
    id: restaurant.id,
    name: restaurant.name,
    city: restaurant.city,
    cuisine: restaurant.cuisine,
    description: restaurant.description,
    rating: restaurant.rating,
    isOpen: restaurant.is_open,
    offlinePreview: true,
    dishes: dishes.filter((d) => d.restaurant_id === restaurant.id).map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      spiceLevel: d.spice_level,
      vegType: d.veg_type,
      allergens: d.allergens,
      prepMinutes: d.prep_minutes,
      jainFriendly: d.jain_friendly,
      allowed: false,
    })),
  });
}
