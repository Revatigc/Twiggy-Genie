import type { User } from "@prisma/client";
import { addToCart, cancelOrder, getMenu, placeOrder, previewOrder, searchRestaurants, trackOrder, viewCart } from "./commerce";
export const toolDefinitions = {
  search_restaurants: { description: "Find restaurants and safe matching dishes using the authenticated user's profile.", inputSchema: { city: "string?", cuisine: "string?", maxPrice: "number?", minRating: "number?", maxEta: "number?", spicy: "boolean?" } },
  get_menu: { description: "Get a restaurant menu with server-computed dietary compatibility.", inputSchema: { restaurantId: "string" } },
  add_to_cart: { description: "Add a dish after server-side availability, diet, allergen and budget checks.", inputSchema: { dishId: "string", quantity: "integer?" } },
  view_cart: { description: "View the authenticated user's cart and calculated delivery estimate.", inputSchema: {} },
  preview_order: { description: "Create an expiring, user-bound confirmation ID for the exact current cart.", inputSchema: {} },
  place_order: { description: "Place an order only with a valid confirmation ID returned by preview_order.", inputSchema: { confirmationId: "string" } },
  track_order: { description: "Track an order owned by the authenticated user.", inputSchema: { orderId: "string" } },
  cancel_order: { description: "Cancel an owned order while it is still placed or accepted.", inputSchema: { orderId: "string" } }
};
export async function runTool(user: User, name: string, args: Record<string, unknown>) {
  switch (name) {
    case "search_restaurants": return searchRestaurants(user, args as Parameters<typeof searchRestaurants>[1]);
    case "get_menu": return getMenu(user, String(args.restaurantId ?? ""));
    case "add_to_cart": return addToCart(user, String(args.dishId ?? ""), Number(args.quantity ?? 1));
    case "view_cart": return viewCart(user);
    case "preview_order": return previewOrder(user);
    case "place_order": return placeOrder(user, String(args.confirmationId ?? ""));
    case "track_order": return trackOrder(user, String(args.orderId ?? ""));
    case "cancel_order": return cancelOrder(user, String(args.orderId ?? ""));
    default: throw new Error("Unknown tool");
  }
}
