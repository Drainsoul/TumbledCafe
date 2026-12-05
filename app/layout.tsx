import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-sans-face",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-heading-face",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Tumbled Cafe",
    template: "%s · Tumbled Cafe",
  },
  description:
    "Order coffee, tea, pastries and meals from Tumbled Cafe for delivery, pickup or at your table. A demo store: no real payments.",
  openGraph: {
    title: "Tumbled Cafe",
    description: "Order coffee, tea, pastries and meals for delivery, pickup or at your table.",
    type: "website",
    siteName: "Tumbled Cafe",
  },
};

export const viewport: Viewport = {
  themeColor: "#b84326",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
