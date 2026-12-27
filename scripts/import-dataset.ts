import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { db } from "../src/lib/db";
type Restaurant = { id: string; name: string; city: string; cuisine: string; description: string; lat: number; lng: number; rating: number; open_hours: string; is_open: boolean; price_band: number };
type Dish = { id: string; restaurant_id: string; name: string; veg_type: string; jain_friendly: boolean; spice_level: number; allergens: string[]; price: number; prep_minutes: number; rating: number };
const dataDir = resolve(process.cwd(), "data");
const restaurants = JSON.parse(await readFile(resolve(dataDir, "restaurants.json"), "utf8")) as Restaurant[];
const dishes = JSON.parse(await readFile(resolve(dataDir, "dishes.json"), "utf8")) as Dish[];
if (restaurants.length !== 120 || dishes.length !== 3000) throw new Error(`Dataset count mismatch: ${restaurants.length} restaurants, ${dishes.length} dishes`);
const ids = new Set(restaurants.map(r => r.id));
const orphanDishes = dishes.filter(d => !ids.has(d.restaurant_id));
if (orphanDishes.length) throw new Error(`Found ${orphanDishes.length} dishes with unknown restaurants`);
for (const restaurant of restaurants) await db.restaurant.upsert({ where: { id: restaurant.id }, create: { id: restaurant.id, name: restaurant.name, city: restaurant.city, cuisine: restaurant.cuisine, description: restaurant.description, lat: restaurant.lat, lng: restaurant.lng, rating: restaurant.rating, openHours: restaurant.open_hours, isOpen: restaurant.is_open, priceBand: restaurant.price_band }, update: { name: restaurant.name, city: restaurant.city, cuisine: restaurant.cuisine, description: restaurant.description, lat: restaurant.lat, lng: restaurant.lng, rating: restaurant.rating, openHours: restaurant.open_hours, isOpen: restaurant.is_open, priceBand: restaurant.price_band } });
for (let start = 0; start < dishes.length; start += 250) {
  const batch = dishes.slice(start, start + 250);
  await db.$transaction(batch.map(d => db.dish.upsert({ where: { id: d.id }, create: { id: d.id, restaurantId: d.restaurant_id, name: d.name, vegType: d.veg_type, jainFriendly: d.jain_friendly, spiceLevel: d.spice_level, allergens: d.allergens, price: d.price, prepMinutes: d.prep_minutes, rating: d.rating }, update: { restaurantId: d.restaurant_id, name: d.name, vegType: d.veg_type, jainFriendly: d.jain_friendly, spiceLevel: d.spice_level, allergens: d.allergens, price: d.price, prepMinutes: d.prep_minutes, rating: d.rating } })));
}
console.log(JSON.stringify({ importedRestaurants: restaurants.length, importedDishes: dishes.length, orphanDishes: orphanDishes.length }, null, 2));
await db.$disconnect();
