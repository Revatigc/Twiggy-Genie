import { NextResponse } from "next/server";
import restaurants from "../../../../data/restaurants.json";
import dishes from "../../../../data/dishes.json";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const city = new URL(request.url).searchParams.get("city")?.toLowerCase();
  const rows = restaurants
    .filter((r) => !city || r.city.toLowerCase() === city)
    .map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description,
      rating: r.rating,
      isOpen: r.is_open,
      matchingDishes: dishes.filter((d) => d.restaurant_id === r.id).length,
      etaMinutes: null,
    }));
  return NextResponse.json(rows);
}
