export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type UserProfile = { id: string; name: string; email: string | null; city: string; budget: number; diet: Diet; allergens: string[]; address: string | null };
export type CartLine = { dishId: string; dishName: string; restaurantId: string; restaurantName: string; quantity: number; price: number; allergens: string[]; vegType: string; jainFriendly: boolean; spiceLevel: number; prepMinutes: number; restaurantOpen: boolean };
export class CommerceError extends Error { constructor(message: string, readonly status = 400, readonly code = "INVALID_REQUEST") { super(message); } }
