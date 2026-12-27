import { randomBytes } from "node:crypto";
import { db } from "./db";
import { CommerceError, CartLine } from "./types";
import type { User } from "@prisma/client";

type DishRecord = { id: string; restaurantId: string; name: string; vegType: string; jainFriendly: boolean; allergens: string[]; price: number; spiceLevel: number; prepMinutes: number; rating: number };
type RestaurantRecord = { id: string; name: string; city: string; cuisine: string; description: string; lat: number; lng: number; rating: number; isOpen: boolean; priceBand: number; dishes: DishRecord[] };
type CartRecord = { dishId: string; quantity: number; dish: DishRecord & { restaurant: RestaurantRecord } };

const centers: Record<string, [number, number]> = { Bengaluru: [12.9716, 77.5946], Mumbai: [19.076, 72.8777], Delhi: [28.6139, 77.209], Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707], Pune: [18.5204, 73.8567] };
export const normalizeAllergen = (value: string) => { const x = value.toLowerCase().trim().replaceAll("_", " ").replace(/s$/, ""); return ({ peanuts: "peanut", peanut: "peanut", "tree nut": "tree nut", "tree nuts": "tree nut", soy: "soy", soya: "soy", dairy: "dairy", milk: "dairy", egg: "egg", eggs: "egg", shellfish: "shellfish", gluten: "gluten", sesame: "sesame" } as Record<string, string>)[x] ?? x; };
const radians = (n: number) => n * Math.PI / 180;
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) { const dLat = radians(bLat - aLat), dLng = radians(bLng - aLng); const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLng / 2) ** 2; return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); }
export function travelMinutes(km: number) { return Math.ceil(km / 20 * 60); }
export function etaFor(restaurant: { lat: number; lng: number }, city: string, prep: number) { const point = centers[city]; if (!point) throw new CommerceError("Delivery city is not supported yet", 422, "CITY_UNSUPPORTED"); return prep + travelMinutes(distanceKm(restaurant.lat, restaurant.lng, point[0], point[1])); }
const allergenUnknown = (dish: { allergens: string[] }, user: User) => user.allergens.length > 0 && dish.allergens.length === 0;
export function validateDish(dish: { vegType: string; jainFriendly: boolean; allergens: string[] }, user: User) {
  if (user.diet === "veg" && dish.vegType !== "veg") throw new CommerceError("This item is not vegetarian", 422, "DIET_RESTRICTION");
  if (user.diet === "eggetarian" && dish.vegType === "nonveg") throw new CommerceError("This item is not suitable for an eggetarian profile", 422, "DIET_RESTRICTION");
  if (user.diet === "jain" && !dish.jainFriendly) throw new CommerceError("Jain compatibility is not confirmed for this item", 422, "DIET_RESTRICTION");
  if (allergenUnknown(dish, user)) throw new CommerceError("Allergen information is missing, so this item cannot be verified as safe", 422, "ALLERGEN_UNKNOWN");
  const hits = dish.allergens.filter((a: string) => user.allergens.some((u: string) => normalizeAllergen(u) === normalizeAllergen(a)));
  if (hits.length) throw new CommerceError(`Item contains declared allergen: ${hits.join(", ")}`, 422, "ALLERGEN_CONFLICT");
}
export async function searchRestaurants(user: User, input: { city?: string; cuisine?: string; maxPrice?: number; minRating?: number; maxEta?: number; spicy?: boolean }) {
  const city = input.city ?? user.city;
  const rows = await db.restaurant.findMany({ where: { city, ...(input.cuisine ? { cuisine: { contains: input.cuisine, mode: "insensitive" as const } } : {}), ...(input.minRating ? { rating: { gte: input.minRating } } : {}) }, include: { dishes: true } }) as RestaurantRecord[];
  return rows.map((r: RestaurantRecord) => { const safe = r.dishes.filter((d: DishRecord) => { try { validateDish(d, user); return true; } catch { return false; } }).filter((d: DishRecord) => (!input.maxPrice || d.price <= input.maxPrice) && (!input.spicy || d.spiceLevel >= 3)); const eta = safe.length ? etaFor(r, city, Math.min(...safe.map((d: DishRecord) => d.prepMinutes))) : null; return { id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, rating: r.rating, isOpen: r.isOpen, priceBand: r.priceBand, etaMinutes: eta, matchingDishes: safe.length, description: r.description }; }).filter((r: { matchingDishes: number; etaMinutes: number | null; isOpen: boolean; rating: number }) => r.matchingDishes > 0 && (input.maxEta == null || (r.etaMinutes != null && r.etaMinutes <= input.maxEta))).sort((a: { isOpen: boolean; rating: number }, b: { isOpen: boolean; rating: number }) => Number(b.isOpen) - Number(a.isOpen) || b.rating - a.rating);
}
export async function getMenu(user: User, restaurantId: string) {
  const restaurant = await db.restaurant.findUnique({ where: { id: restaurantId }, include: { dishes: true } }) as RestaurantRecord | null;
  if (!restaurant) throw new CommerceError("Restaurant not found", 404, "NOT_FOUND");
  return { id: restaurant.id, name: restaurant.name, city: restaurant.city, cuisine: restaurant.cuisine, description: restaurant.description, rating: restaurant.rating, isOpen: restaurant.isOpen, dishes: restaurant.dishes.map((d: DishRecord) => ({ ...d, allowed: (() => { try { validateDish(d, user); return true; } catch { return false; } })() })) };
}
export async function addToCart(user: User, dishId: string, quantity = 1) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new CommerceError("Quantity must be between 1 and 99");
  const dish = await db.dish.findUnique({ where: { id: dishId }, include: { restaurant: true } }) as (DishRecord & { restaurant: RestaurantRecord }) | null;
  if (!dish) throw new CommerceError("Dish not found", 404, "NOT_FOUND");
  if (!dish.restaurant.isOpen) throw new CommerceError("This restaurant is closed and cannot accept orders", 409, "RESTAURANT_CLOSED");
  validateDish(dish, user);
  if (dish.price * quantity > user.budget) throw new CommerceError(`This item exceeds the saved budget of ₹${user.budget}`, 422, "BUDGET_EXCEEDED");
  const existing = await db.cartItem.findMany({ where: { userId: user.id }, include: { dish: { include: { restaurant: true } } } }) as CartRecord[];
  if (existing.some((line: CartRecord) => line.dish.restaurantId !== dish.restaurantId)) throw new CommerceError("A cart can contain dishes from one restaurant at a time", 409, "MIXED_RESTAURANTS");
  await db.cartItem.upsert({ where: { userId_dishId: { userId: user.id, dishId } }, create: { userId: user.id, dishId, quantity }, update: { quantity } });
  await db.confirmation.deleteMany({ where: { userId: user.id } });
  return viewCart(user);
}
export async function viewCart(user: User) {
  const lines = await db.cartItem.findMany({ where: { userId: user.id }, include: { dish: { include: { restaurant: true } } } }) as CartRecord[];
  const items: CartLine[] = lines.map(l => ({ dishId: l.dishId, dishName: l.dish.name, restaurantId: l.dish.restaurantId, restaurantName: l.dish.restaurant.name, quantity: l.quantity, price: l.dish.price, allergens: l.dish.allergens, vegType: l.dish.vegType, jainFriendly: l.dish.jainFriendly, spiceLevel: l.dish.spiceLevel, prepMinutes: l.dish.prepMinutes, restaurantOpen: l.dish.restaurant.isOpen }));
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const prep = items.reduce((max, i) => Math.max(max, i.prepMinutes), 0);
  const restaurant = lines[0]?.dish.restaurant;
  return { items, subtotal, deliveryFee: subtotal ? 0 : 0, tax: 0, total: subtotal, etaMinutes: restaurant ? etaFor(restaurant, user.city, prep) : null, budget: user.budget, overBudget: subtotal > user.budget, restaurantOpen: restaurant?.isOpen ?? false };
}
export async function removeFromCart(user: User, dishId: string) { await db.cartItem.deleteMany({ where: { userId: user.id, dishId } }); await db.confirmation.deleteMany({ where: { userId: user.id } }); return viewCart(user); }
export async function clearCart(user: User) { await db.cartItem.deleteMany({ where: { userId: user.id } }); await db.confirmation.deleteMany({ where: { userId: user.id } }); return viewCart(user); }
export async function previewOrder(user: User, acknowledgeAbove2000 = false) {
  const cart = await viewCart(user);
  if (!cart.items.length) throw new CommerceError("Your cart is empty", 409, "EMPTY_CART");
  if (!cart.restaurantOpen) throw new CommerceError("The restaurant is closed", 409, "RESTAURANT_CLOSED");
  for (const item of cart.items) { const dish = await db.dish.findUniqueOrThrow({ where: { id: item.dishId } }); validateDish(dish, user); }
  if (cart.total > user.budget) throw new CommerceError(`Cart total ₹${cart.total} exceeds your budget ₹${user.budget}`, 409, "BUDGET_EXCEEDED");
  if (cart.total > 2000 && !acknowledgeAbove2000) throw new CommerceError("Cart exceeds ₹2,000. Ask the user to explicitly approve the higher value, then preview again.", 409, "HIGH_VALUE_CONFIRMATION_REQUIRED");
  const snapshot = JSON.stringify(cart.items.map(i => [i.dishId, i.quantity, i.price]).sort());
  const id = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 5 * 60_000);
  await db.confirmation.create({ data: { id, userId: user.id, snapshot, total: cart.total, highValueAcknowledged: cart.total > 2000 && acknowledgeAbove2000, expiresAt } });
  return { confirmationId: id, expiresAt, ...cart };
}
export async function placeOrder(user: User, confirmationId: string) {
  return db.$transaction(async (tx: any) => {
    const confirmation = await tx.confirmation.findUnique({ where: { id: confirmationId } });
    if (!confirmation || confirmation.userId !== user.id) throw new CommerceError("Confirmation is invalid or belongs to another user", 403, "CONFIRMATION_INVALID");
    if (confirmation.usedAt || confirmation.expiresAt <= new Date()) throw new CommerceError("Confirmation has expired or was already used", 409, "CONFIRMATION_EXPIRED");
    const cart = await tx.cartItem.findMany({ where: { userId: user.id }, include: { dish: { include: { restaurant: true } } } }) as CartRecord[];
    const current = JSON.stringify(cart.map((l: CartRecord) => [l.dishId, l.quantity, l.dish.price]).sort());
    const total = cart.reduce((s: number, l: CartRecord) => s + l.dish.price * l.quantity, 0);
    if (current !== confirmation.snapshot || total !== confirmation.total) throw new CommerceError("Cart changed after preview. Create a new preview before placing the order.", 409, "CART_CHANGED");
    const restaurant = cart[0]?.dish.restaurant;
    if (!restaurant || !restaurant.isOpen) throw new CommerceError("The restaurant is closed", 409, "RESTAURANT_CLOSED");
    for (const l of cart) validateDish(l.dish, user);
    if (total > user.budget) throw new CommerceError("The order no longer meets your budget", 409, "BUDGET_EXCEEDED");
    if (total > 2000 && !confirmation.highValueAcknowledged) throw new CommerceError("Explicit additional confirmation is required for an order over ₹2,000", 409, "HIGH_VALUE_CONFIRMATION_REQUIRED");
    const etaMinutes = etaFor(restaurant, user.city, Math.max(...cart.map((l: CartRecord) => l.dish.prepMinutes)));
    const consumed = await tx.confirmation.updateMany({ where: { id: confirmationId, userId: user.id, usedAt: null, expiresAt: { gt: new Date() }, snapshot: current, total }, data: { usedAt: new Date() } });
    if (consumed.count !== 1) throw new CommerceError("Confirmation is expired, already used, or no longer matches this cart", 409, "CONFIRMATION_INVALID");
    const order = await tx.order.create({ data: { userId: user.id, restaurantId: restaurant.id, items: JSON.stringify(cart.map((l: CartRecord) => ({ dishId: l.dishId, name: l.dish.name, quantity: l.quantity, price: l.dish.price }))), total, etaMinutes } });
    await tx.cartItem.deleteMany({ where: { userId: user.id } });
    return { orderId: order.id, status: order.status, total, etaMinutes, restaurant: restaurant.name };
  }, { isolationLevel: "Serializable" });
}
export async function trackOrder(user: User, orderId: string) { const order = await db.order.findFirst({ where: { id: orderId, userId: user.id }, include: { restaurant: true } }); if (!order) throw new CommerceError("Order not found", 404, "NOT_FOUND"); return { ...order, items: JSON.parse(order.items), restaurantName: order.restaurant.name }; }
export async function listOrders(user: User) { const orders = await db.order.findMany({ where: { userId: user.id }, include: { restaurant: true }, orderBy: { createdAt: "desc" }, take: 25 }) as Array<{ items: string; restaurant: { name: string } } & Record<string, any>>; return orders.map((o: { items: string; restaurant: { name: string } } & Record<string, any>) => ({ ...o, items: JSON.parse(o.items), restaurantName: o.restaurant.name })); }
export async function cancelOrder(user: User, orderId: string) { const order = await db.order.findFirst({ where: { id: orderId, userId: user.id } }); if (!order) throw new CommerceError("Order not found", 404, "NOT_FOUND"); if (!["PLACED", "ACCEPTED"].includes(order.status)) throw new CommerceError("Only newly placed or accepted orders can be cancelled", 409, "ORDER_NOT_CANCELLABLE"); return db.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } }); }
