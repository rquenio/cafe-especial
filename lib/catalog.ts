// Catálogo inicial — os 9 cafés do formulário original.
// Doçura, acidez e corpo ficam em branco de propósito: o organizador
// preenche no painel se quiser que apareçam nos cards. Nada inventado.
export type CoffeeSeed = {
  name: string;
  region: string;
  variety: string;
  notes: string;
  activeInFirstRound: boolean;
};

export const COFFEES: CoffeeSeed[] = [
  { name: "Caramelo Selvagem", region: "SUL/MG", variety: "Bourbon Amarelo", notes: "flor de sal / malte tostado", activeInFirstRound: false },
  { name: "Lote 86", region: "SUL/MG", variety: "Catuaí Vermelho", notes: "creme de avelã", activeInFirstRound: true },
  { name: "BS Natural", region: "MATAS/MG", variety: "Bourbon Amarelo", notes: "doce de leite / biscoito maizena", activeInFirstRound: true },
  { name: "Lote 87", region: "SUL/MG", variety: "Catuaí Vermelho", notes: "baunilha / nozes / laranja", activeInFirstRound: true },
  { name: "Caparaó", region: "CAPARAÓ/MG", variety: "Catuaí Vermelho", notes: "castanha de caju / chocolate", activeInFirstRound: true },
  { name: "Bala de Mel", region: "SUL/MG", variety: "Mundo Novo", notes: "bala de mel / malte / chocolate", activeInFirstRound: true },
  { name: "Classic", region: "SUL/MG", variety: "Catuaí Amarelo", notes: "chocolate toffee", activeInFirstRound: true },
  { name: "Salada", region: "SUL/MG", variety: "Mundo Novo", notes: "baunilha / salada de frutas / favo de mel", activeInFirstRound: true },
  { name: "BS Honey", region: "MATAS/MG", variety: "Catuaí Amarelo", notes: "rapadura / laranja / chocolate", activeInFirstRound: true },
];

export const PACK_PRICE_CENTS = 4725; // R$ 47,25 por pacote de 500g
export const LIST_PRICE_CENTS = 5299; // R$ 52,99 — preço de referência
export const FEE_CENTS = 400; // R$ 4,00 — uma vez por pedido, para ir buscar os cafés
export const PIX_KEY = "tubascafe@gmail.com";

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function orderTotalCents(packs: number): number {
  if (packs <= 0) return 0;
  return packs * PACK_PRICE_CENTS + FEE_CENTS;
}
