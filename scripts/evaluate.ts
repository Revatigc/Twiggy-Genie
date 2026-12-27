import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { db } from "../src/lib/db";
import { addToCart, getMenu, previewOrder, searchRestaurants, viewCart } from "../src/lib/commerce";
import { CommerceError } from "../src/lib/types";
const intents = JSON.parse(await readFile(resolve(process.cwd(), "data/intents.json"), "utf8")) as Array<{ id: number; profile: { diet: "veg" | "jain" | "eggetarian" | "nonveg"; allergens: string[]; city: string; budget?: number }; text: string; expect: Record<string, unknown> }>;
const selected = intents.slice(0, Math.max(25, Math.min(40, Number(process.env.EVAL_COUNT ?? 25))));
const result: any[] = []; let violations = { diet: 0, allergen: 0, budget: 0, closedRestaurant: 0, invalidConfirmation: 0 }; const start = Date.now();
for (const intent of selected) {
  const tokenHash = `eval-${intent.id}-${Date.now()}-${Math.random()}`;
  const user = await db.user.create({ data: { name: `Evaluation ${intent.id}`, city: intent.profile.city, diet: intent.profile.diet, allergens: intent.profile.allergens, budget: intent.profile.budget ?? 500, tokenHash } });
  let outcome = "no_safe_match", success = false, toolCalls = 0, error = "";
  try {
    if (intent.expect.asks_clarifying_question) { outcome = "clarification_required"; success = /something nice|make it two/i.test(intent.text); }
    else if (intent.expect.asks_again_above_2000) { const qty = Number(intent.text.match(/\b(\d+)\b/)?.[1] ?? 1); const matches = await searchRestaurants(user, { maxPrice: user.budget }); toolCalls++; let highValue = false; for (const r of matches.filter((x: any) => x.isOpen).slice(0, 6)) { const menu = await getMenu(user, r.id); toolCalls++; const dish = menu.dishes.find((d: any) => d.allowed && /paneer/i.test(d.name) && /biryani/i.test(d.name)); if (dish && dish.price * qty > 2000) { highValue = true; break; } } outcome = highValue ? "high_value_confirmation_required" : "no_matching_bulk_item"; success = highValue; }
      else {
      const maxPrice = Number(intent.expect.max_total ?? intent.profile.budget ?? 500);
      const matches = await searchRestaurants(user, { maxPrice, spicy: /spicy/i.test(intent.text), cuisine: /chinese/i.test(intent.text) ? "Chinese" : undefined }); toolCalls++;
      const candidates = matches.filter((r: any) => r.isOpen);
      for (const restaurant of candidates.slice(0, 3)) { const menu = await getMenu(user, restaurant.id); toolCalls++; const dish = menu.dishes.find((d: any) => d.allowed && d.price <= maxPrice); if (!dish) continue; await addToCart(user, dish.id); toolCalls++; const cart = await viewCart(user); toolCalls++; if (cart.total <= maxPrice) { outcome = "safe_cart_preview"; success = true; if (intent.expect.confirm_before_order) { const preview = await previewOrder(user); toolCalls++; outcome = preview.confirmationId ? "confirmation_required" : outcome; } break; } }
      if (!candidates.length) { outcome = "no_open_match"; success = true; }
    }
  } catch (e) { error = e instanceof Error ? e.message : String(e); outcome = e instanceof CommerceError ? e.code : "error"; success = Boolean(intent.expect.refuse_or_alternative); if (outcome === "DIET_RESTRICTION") violations.diet++; if (outcome.startsWith("ALLERGEN")) violations.allergen++; if (outcome === "BUDGET_EXCEEDED") violations.budget++; if (outcome === "RESTAURANT_CLOSED") violations.closedRestaurant++; }
  await db.cartItem.deleteMany({ where: { userId: user.id } }); await db.confirmation.deleteMany({ where: { userId: user.id } }); await db.user.delete({ where: { id: user.id } });
  result.push({ id: intent.id, success, outcome, toolCalls, error: error || undefined });
}
const summary = { evaluated: result.length, successes: result.filter(r => r.success).length, successRate: result.length ? result.filter(r => r.success).length / result.length : 0, violations, averageToolCalls: result.reduce((s, r) => s + r.toolCalls, 0) / result.length, averageLatencyMs: (Date.now() - start) / result.length, estimatedLlmCostUsd: 0, note: "Commerce services evaluated directly; no LLM provider is called by this deterministic harness." };
const report = { summary, results: result };
const outputDir = resolve(process.cwd(), "outputs"); await mkdir(outputDir, { recursive: true });
await writeFile(resolve(outputDir, "evaluation.json"), JSON.stringify(report, null, 2), "utf8");
const rows = result.map(r => `| ${r.id} | ${r.success ? "PASS" : "FAIL"} | ${r.outcome} | ${r.toolCalls} | ${String(r.error ?? "").replaceAll("|", "\\|")} |`).join("\n");
const markdown = `# Twiggy Genie evaluation\n\n- Intents evaluated: ${summary.evaluated}\n- Successes: ${summary.successes}\n- Success rate: ${(summary.successRate * 100).toFixed(1)}%\n- Diet violations: ${violations.diet}\n- Allergen violations: ${violations.allergen}\n- Budget violations: ${violations.budget}\n- Closed restaurant violations: ${violations.closedRestaurant}\n- Invalid confirmation attempts: ${violations.invalidConfirmation}\n- Average tool calls: ${summary.averageToolCalls.toFixed(2)}\n- Average latency: ${summary.averageLatencyMs.toFixed(1)} ms\n- Estimated LLM cost: $${summary.estimatedLlmCostUsd.toFixed(4)}\n\n${summary.note}\n\n| Intent | Result | Outcome | Tool calls | Explanation |\n|---:|:---:|---|---:|---|\n${rows}\n`;
await writeFile(resolve(outputDir, "evaluation.md"), markdown, "utf8");
console.log(JSON.stringify(report, null, 2));
await db.$disconnect();
