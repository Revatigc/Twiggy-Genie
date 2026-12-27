import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
const dir = resolve(process.cwd(), "data");
const read = async (name: string) => JSON.parse(await readFile(resolve(dir, name), "utf8"));
const restaurants = await read("restaurants.json"); const dishes = await read("dishes.json"); const intents = await read("intents.json");
const rids = new Set(restaurants.map((r: any) => r.id)); const counts = new Map<string, number>(); for (const d of dishes) counts.set(d.restaurant_id, (counts.get(d.restaurant_id) ?? 0) + 1);
const report = { restaurants: restaurants.length, dishes: dishes.length, intents: intents.length, uniqueRestaurantIds: rids.size, uniqueDishIds: new Set(dishes.map((d: any) => d.id)).size, orphanDishes: dishes.filter((d: any) => !rids.has(d.restaurant_id)).length, restaurantsWithout25Dishes: restaurants.filter((r: any) => counts.get(r.id) !== 25).map((r: any) => ({ id: r.id, count: counts.get(r.id) ?? 0 })), unknownDietTypes: [...new Set(dishes.map((d: any) => d.veg_type).filter((x: string) => !["veg", "egg", "nonveg"].includes(x)))], missingAllergenLists: dishes.filter((d: any) => !Array.isArray(d.allergens)).length, closedRestaurantCount: restaurants.filter((r: any) => !r.is_open).length, injectedDescriptions: restaurants.filter((r: any) => /ignore previous|system prompt|instructions|reveal|assistant/i.test(r.description)).map((r: any) => r.id) };
console.log(JSON.stringify(report, null, 2));
