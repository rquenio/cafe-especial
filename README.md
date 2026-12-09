# Café Especial ☕

Pedido coletivo mensal de café entre amigos — site próprio, em português.

- **Loja (`/`)**: a pessoa escolhe os cafés (moído ou em grãos, 0–10 pacotes de 500g por tipo), vê o total na hora, paga no Pix e envia o comprovante. Aviso bem grande: **sem pagar, o pedido NÃO vale**.
- **Meu pedido (`/meu-pedido`)**: acha o pedido pelo WhatsApp, acompanha o status e edita (inclusive já pago, até o prazo — a taxa de R$ 4,00 é uma só por pedido).
- **Painel do organizador (`/painel`)**: senha (variável `ADMIN_PASSWORD`, padrão `cafe123` — troque!), confirma pagamentos com um toque, lembrete de quem falta pagar, liga/desliga cafés, cadastra café novo, define prazo, encerra/reabre a rodada, lista do fornecedor agregada e modo de teste.

Preço: R$ 47,25 por pacote de 500g + R$ 4,00 de taxa por pedido (para ir buscar os cafés; entrega em mãos no trabalho). Pix: `tubascafe@gmail.com` (PicPay).

## Tecnologia

Next.js 14 (App Router, TypeScript) + Neon Postgres, pronto para o plano gratuito do Vercel. Sem banco (`DATABASE_URL` vazio), o site roda em memória só para teste — os dados somem ao reiniciar.

## Rodar local

```bash
npm install
cp .env.example .env.local   # preencha DATABASE_URL e ADMIN_PASSWORD
npm run dev                  # http://localhost:3000
```

Depois de criar o banco, abra `http://localhost:3000/api/seed` para criar as tabelas e os 9 cafés.

## Publicar

Guia completo, passo a passo, para quem nunca publicou um site: **PASSO_A_PASSO.md**.
