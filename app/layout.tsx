import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReadBuddy",
  description: "Minimal reading and annotation workspace for PDFs and webpages",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full bg-[var(--app-bg)] text-[var(--app-fg)]">{children}</body>
    </html>
  );
}
