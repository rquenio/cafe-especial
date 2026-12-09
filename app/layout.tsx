import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Café Especial — Pedido mensal",
  description: "Pedido coletivo mensal de café entre amigos. Escolha, pague o Pix e envie o comprovante.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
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
