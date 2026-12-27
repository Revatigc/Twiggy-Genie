import type { Config } from "tailwindcss";
export default { content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"], theme: { extend: { colors: { forest: "#174B35", leaf: "#237A4B", lime: "#C8F36A", ivory: "#FAF8F2", ink: "#20251F", muted: "#777D76" }, fontFamily: { sans: ["Inter", "Arial", "sans-serif"] }, boxShadow: { soft: "0 18px 50px rgba(31,47,34,.08)" } } }, plugins: [] } satisfies Config;
