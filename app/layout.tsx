import "./globals.css";
import Link from "next/link";
import KeyBar from "@/components/KeyBar";

export const metadata = { title: "Inventory & Promotion Optimizer" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <header className="top no-print">
          <div className="brand">📦 Inventory &amp; Promotion Optimizer</div>
          <nav>
            <Link href="/">Dashboard</Link>
            <Link href="/insights">Token Infographic</Link>
          </nav>
          <KeyBar />
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
