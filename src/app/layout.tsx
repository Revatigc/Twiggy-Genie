import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Twiggy Genie — Food, made effortless", description: "A thoughtful food ordering companion, built around your preferences." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
