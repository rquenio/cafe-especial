import "./globals.css";
import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";

// Visual v2: Fraunces nos títulos (cara de cafeteria), Inter no texto.
const fraunces = Fraunces({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-fraunces" });
const inter = Inter({ subsets: ["latin"], weight: ["400", "600", "800"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Café Especial — Pedido mensal",
  description: "Pedido coletivo mensal de café entre amigos. Escolha, pague o Pix e envie o comprovante.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${fraunces.variable} ${inter.variable}`}>
      <body>
        <header className="topbar">
          <a href="/">☕ Café Especial</a>
          <nav>
            <a href="/">Loja</a>
            <a href="/meu-pedido">Meu pedido</a>
            <a href="/painel">Painel do organizador</a>
          </nav>
        </header>
        <main>{children}</main>
        <footer>Pedido coletivo mensal de café — pagamento por Pix, pedido só vale depois do pagamento.</footer>
      </body>
    </html>
  );
}
