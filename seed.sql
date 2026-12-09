-- Café Especial — dados iniciais (rode DEPOIS do schema.sql,
-- ou simplesmente abra /api/seed no site, que faz tudo sozinho).
-- Só cadastra se o banco estiver vazio.

INSERT INTO settings (id, pix_key, pack_price_cents, fee_cents, list_price_cents)
VALUES (1, 'tubascafe@gmail.com', 4725, 400, 5299)
ON CONFLICT (id) DO NOTHING;

INSERT INTO coffees (name, region, variety, notes, sweetness, acidity, body, active_catalog, sort_order) VALUES
  ('Caramelo Selvagem', 'SUL/MG', 'Bourbon Amarelo', 'flor de sal / malte tostado', '', '', '', TRUE, 0),
  ('Lote 86', 'SUL/MG', 'Catuaí Vermelho', 'creme de avelã', '', '', '', TRUE, 1),
  ('BS Natural', 'MATAS/MG', 'Bourbon Amarelo', 'doce de leite / biscoito maizena', '', '', '', TRUE, 2),
  ('Lote 87', 'SUL/MG', 'Catuaí Vermelho', 'baunilha / nozes / laranja', '', '', '', TRUE, 3),
  ('Caparaó', 'CAPARAÓ/MG', 'Catuaí Vermelho', 'castanha de caju / chocolate', '', '', '', TRUE, 4),
  ('Bala de Mel', 'SUL/MG', 'Mundo Novo', 'bala de mel / malte / chocolate', '', '', '', TRUE, 5),
  ('Classic', 'SUL/MG', 'Catuaí Amarelo', 'chocolate toffee', '', '', '', TRUE, 6),
  ('Salada', 'SUL/MG', 'Mundo Novo', 'baunilha / salada de frutas / favo de mel', '', '', '', TRUE, 7),
  ('BS Honey', 'MATAS/MG', 'Catuaí Amarelo', 'rapadura / laranja / chocolate', '', '', '', TRUE, 8)
ON CONFLICT DO NOTHING;

INSERT INTO rounds (label, deadline, status) VALUES ('Rodada atual', NULL, 'open');

-- Na primeira rodada, o Caramelo Selvagem fica DESLIGADO e os outros 8 ligados.
INSERT INTO round_coffees (round_id, coffee_id, active)
SELECT r.id, c.id, CASE WHEN c.name = 'Caramelo Selvagem' THEN FALSE ELSE TRUE END
FROM rounds r, coffees c WHERE r.label = 'Rodada atual'
ON CONFLICT DO NOTHING;
