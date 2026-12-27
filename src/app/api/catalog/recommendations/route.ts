import { NextResponse } from "next/server";
import restaurants from "../../../../../data/restaurants.json";
import dishes from "../../../../../data/dishes.json";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const lower = query.toLowerCase();
  const budgetMatch = lower.match(/(?:under|below|less than)\s*₹?\s*(\d+)/);
  const budget = budgetMatch ? Number(budgetMatch[1]) : 500;
  const wantsVeg = /\bveg(?:etarian)?\b/.test(lower);
  const wantsSpicy = /spicy|hot|high spice/.test(lower);
  const excludedAllergens = ["peanut", "peanuts", "tree nut", "tree_nut", "milk", "dairy", "egg", "gluten", "soy", "soya", "shellfish", "sesame"]
    .filter((word) => new RegExp(`(?:no|without|avoid)\\s+${word.replace("_", "[-_ ]?")}`, "i").test(query));

  const matches = dishes.flatMap((dish) => {
    const restaurant = restaurants.find((row) => row.id === dish.restaurant_id);
    if (!restaurant || !restaurant.is_open || restaurant.city.toLowerCase() !== "bengaluru") return [];
    if (dish.price >= budget) return [];
    if (wantsVeg && !/^veg(?:etarian)?$/i.test(dish.veg_type)) return [];
    if (wantsSpicy && dish.spice_level < 3) return [];
    const allergens = Array.isArray(dish.allergens) ? dish.allergens.map(String) : [];
    if (excludedAllergens.some((item) => allergens.some((allergen) => allergen.toLowerCase().replaceAll(" ", "_").includes(item.replaceAll(" ", "_"))))) return [];
    return [{
      id: dish.id,
      name: dish.name,
      price: dish.price,
      spiceLevel: dish.spice_level,
      vegType: dish.veg_type,
      allergens,
      prepMinutes: dish.prep_minutes,
      restaurant: { id: restaurant.id, name: restaurant.name, cuisine: restaurant.cuisine, rating: restaurant.rating },
    }];
  }).sort((a, b) => b.restaurant.rating - a.restaurant.rating || a.price - b.price).slice(0, 4);

  return NextResponse.json({ matches, budget, wantsVeg, wantsSpicy, excludedAllergens });
}
