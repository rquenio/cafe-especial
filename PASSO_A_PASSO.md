# Café Especial — Passo a passo para colocar o site no ar

Guia para quem nunca publicou um site. Vá com calma, um passo de cada vez. Não precisa entender de programação: é só criar contas, copiar e colar.

> **Tempo estimado:** 30 a 60 minutos, com calma.

## O que eu preciso de você, Rodolfo

Antes de começar, separe isto (tudo você cria, nada vai para dentro do projeto):

1. **Um e-mail e uma senha** para criar 3 contas gratuitas: GitHub, Neon e Vercel. Pode ser o mesmo e-mail nas três. Anote as senhas num lugar seguro — **nunca me mande suas senhas e nunca coloque senha dentro dos arquivos do projeto**.
2. **A senha do painel do organizador** — invente uma senha só sua (ex.: uma palavra + números). Você vai digitá-la no Vercel, no passo 4. A senha padrão do projeto é `cafe123` — troque, por favor.
3. **A chave Pix** já está no site: `tubascafe@gmail.com` (PicPay). Se um dia mudar, avise.
4. **Um computador** com internet. Não precisa instalar nada além do que este guia pede (só o navegador; os comandos abaixo são opcionais — tem alternativa sem comando).

## O que são GitHub, Neon e Vercel? (em palavras simples)

- **GitHub** é como um "Google Drive para o código do site". É lá que o projeto vai ficar guardado. Grátis.
- **Neon** é o "caderno" onde ficam guardados os pedidos, os cafés e os pagamentos. É o banco de dados. Grátis no plano inicial.
- **Vercel** é quem coloca o site no ar e entrega o link para os amigos abrirem no celular. Grátis no plano inicial.

Os três têm plano gratuito e **não pedem cartão de crédito** no plano gratuito. Se algum deles pedir cartão, pare — você clicou no plano errado.

---

## Passo 1 — Colocar o projeto no GitHub

### Opção A (mais fácil, só com o mouse)

1. Entre em [github.com](https://github.com) e crie sua conta gratuita (botão **Sign up**). Confirme o e-mail.
2. Depois de entrar, clique no **+** no canto superior direito e em **New repository**.
3. Em **Repository name**, escreva: `cafe-especial`
4. Deixe como **Public** e clique em **Create repository**.
5. Na página que abrir, clique em **uploading an existing file**.
6. No seu computador, abra a pasta `cafe-especial-site` (ela está dentro de `workspace`), selecione **todos os arquivos e pastas** dela e arraste para a página do GitHub. **Importante:** não arraste a pasta `node_modules` (se ela existir) nem nenhum arquivo `.env.local` — eles não devem ir para o GitHub.
7. Clique no botão verde **Commit changes**. Pronto, o projeto está no GitHub.

### Opção B (com comandos, se você já usa o terminal)

```bash
cd ~/workspace/cafe-especial-site
git init
git add .
git commit -m "Café Especial - primeira versão"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/cafe-especial.git
git push -u origin main
```

Troque `SEU-USUARIO` pelo seu nome de usuário do GitHub. O GitHub vai pedir seu login e senha (ou um token).

**Se der erro:** confira se você está logado no GitHub e se o nome do repositório está certo. A Opção A funciona sem nenhum comando.

---

## Passo 2 — Criar o banco de dados no Neon (grátis)

1. Entre em [neon.tech](https://neon.tech) e clique em **Sign Up** (pode entrar com a conta do GitHub — é o mais fácil).
2. Clique em **Create project**. Dê o nome `cafe-especial` e escolha a região mais próxima (ex.: US East). Clique em **Create project**.
3. O Neon vai mostrar uma tela com a **Connection string** — é uma linha comprida que começa com `postgres://`. Clique em **Copy** e guarde essa linha num bloco de notas. **Ela é a senha do banco: não compartilhe com ninguém.**
4. No menu do Neon, clique em **SQL Editor**.
5. Abra o arquivo `schema.sql` desta pasta, copie **todo o conteúdo**, cole no SQL Editor e clique em **Run**. Deve aparecer uma mensagem de sucesso.
6. Agora abra o arquivo `seed.sql`, copie todo o conteúdo, cole no SQL Editor e clique em **Run**. Isso cadastra os 9 cafés e a primeira rodada (com o Caramelo Selvagem desligado, como estava no app).

**Se der erro no passo 5 ou 6:** rode o `schema.sql` primeiro e só depois o `seed.sql`, um de cada vez. Se ainda der erro, copie a mensagem de erro e me mostre.

> **Atalho:** depois que o site estiver no ar, você também pode abrir `https://SEU-SITE.vercel.app/api/seed` no navegador — ele cria as tabelas e os cafés sozinho, se o banco estiver vazio. Mas fazer pelo SQL Editor (passos 5 e 6) é o caminho mais garantido.

---

## Passo 3 — Criar a conta no Vercel (grátis)

1. Entre em [vercel.com](https://vercel.com) e clique em **Sign Up**. Escolha **Continue with GitHub** — assim o Vercel já enxerga seu projeto.
2. Autorize o acesso ao GitHub quando ele pedir.

---

## Passo 4 — Publicar o site no Vercel

1. No painel do Vercel, clique em **Add New… → Project**.
2. Escolha o repositório `cafe-especial` e clique em **Import**.
3. Na tela de configuração, **não mude nada** em Framework (já vem como Next.js) nem em Build.
4. Abra a parte **Environment Variables** e adicione estas 3 (uma por vez, clicando em **Add**):
   - `DATABASE_URL` — cole a connection string do Neon (passo 2.3).
   - `ADMIN_PASSWORD` — a senha do painel que você inventou (ex.: `cafe123` é a padrão — **troque por uma sua**).
   - `NEXT_PUBLIC_PIX_KEY` — `tubascafe@gmail.com`
   - `BLOB_READ_WRITE_TOKEN` — **deixe em branco por enquanto** (opcional; sem ele, os comprovantes são guardados dentro do banco e o site funciona normalmente).
5. Clique em **Deploy** e aguarde 1 a 3 minutos. Quando aparecer **Congratulations** e um endereço parecido com `https://cafe-especial-seu-usuario.vercel.app`, o site está no ar! Clique no link para abrir.

**Se o Deploy falhar:** clique em **View Logs** ou **Build Logs**, copie a mensagem de erro e me mostre. Os erros mais comuns são: `DATABASE_URL` digitada errada ou com espaço a mais, e variável com nome errado (tem que ser exatamente `DATABASE_URL` e `ADMIN_PASSWORD`, com letras maiúsculas).

---

## Passo 5 — Testar o site (faça isso antes de mandar para os amigos)

Abra o link do site e faça este checklist, nesta ordem:

1. **Prazo:** entre no **Painel do organizador** (senha que você criou), vá em **Rodada e preços** e coloque o prazo da rodada atual.
2. **Modo de teste:** no painel, aba **Modo de teste**, clique em **Abrir modo de teste** e faça um pedido completo. Tem que aparecer o banner azul “MODO DE TESTE — nada aqui é salvo”, e o pedido de teste **não** pode aparecer no painel nem na lista do fornecedor.
3. **Pedido pago:** faça um pedido de verdade com **1 pacote**. O total esperado é **R$ 51,25** (R$ 47,25 + R$ 4,00). Pague o Pix, envie o comprovante e confirme no painel com um toque.
4. **Editar pedido já pago (o ponto principal):** em **Meu pedido**, ache o pedido pelo WhatsApp, clique em **Editar pedido** e mude de 1 para 3 pacotes. O total esperado é **R$ 145,75**, com diferença de **R$ 94,50** a pagar — só o café a mais, **sem** segunda taxa de R$ 4,00.
5. **Diminuir um pedido pago:** edite para menos pacotes e confira se aparece o valor a devolver / crédito a acertar.
6. **Encerrar e reabrir:** no painel, **Encerrar pedidos** — a loja tem que mostrar “Pedidos encerrados” e bloquear novos pedidos, mas os pedidos e a lista do fornecedor continuam visíveis no painel. Depois, **Reabrir pedidos**.
7. **Lista do fornecedor:** na aba **Lista do fornecedor**, confira se só entram pedidos confirmados/pagos e se a lista vem agregada por café e por moído/em grãos, com o botão **Copiar lista**.

Se algum passo não bater com o esperado, me avise dizendo o número do passo e o que apareceu na tela.

---

## Passo 6 — Mandar o link para os amigos

1. Copie o endereço do site (ex.: `https://cafe-especial-seu-usuario.vercel.app`).
2. Mande no grupo do trabalho, com uma mensagem curta, por exemplo:
   > “Pessoal, o pedido de café deste mês é por aqui: [link]. Escolham os cafés, paguem o Pix e enviem o comprovante no próprio site. O pedido só vale depois do pagamento, hein!”
3. Pronto. Eles não precisam criar conta nem baixar aplicativo: é só abrir o link no celular.

---

## Todo mês — sua rotina de organizador (5 minutos)

1. **Abrir a rodada:** no painel, em **Rodada e preços**, crie a nova rodada do mês (ou reabra a atual), coloque o nome do mês e o prazo.
2. **Ajustar os cafés:** na aba **Cafés**, ligue os que entram neste mês e desligue os que não entram. Para um café totalmente novo, use **Cadastrar café novo**.
3. **Acompanhar pagamentos:** na aba **Pedidos**, confirme cada Pix com um toque quando o comprovante chegar. Use o botão **Copiar lembrete** para mandar no grupo quem ainda falta pagar.
4. **Fechar o mês:** no prazo, clique em **Encerrar pedidos**.
5. **Mandar para o fornecedor:** na aba **Lista do fornecedor**, clique em **Copiar lista** e cole no WhatsApp do fornecedor. Só entram pedidos confirmados/pagos.

---

## Se algo der errado depois

- **O site não abre:** espere 1 minuto e recarregue. Se continuar, veja no Vercel se o último Deploy deu certo (aba **Deployments**).
- **“Não há uma rodada aberta”:** no painel, crie uma nova rodada ou reabra a atual.
- **Esqueci a senha do painel:** no Vercel, vá em **Settings → Environment Variables**, troque a `ADMIN_PASSWORD`, e clique em **Redeploy** (aba **Deployments → … → Redeploy**).
- **O banco “sumiu” ou os pedidos não aparecem:** confira se a `DATABASE_URL` no Vercel é a mesma do Neon. Se trocar a senha do banco no Neon, copie a nova connection string e atualize no Vercel.
- **Nada disso resolveu:** copie a mensagem de erro exata (ou tire um print) e me mande — eu te ajudo a resolver.

## Resumo do que é gratuito

| Serviço | Plano gratuito | O que cobre | Cartão? |
|---|---|---|---|
| GitHub | Free | Guardar o projeto | Não |
| Neon | Free | Banco de dados dos pedidos | Não |
| Vercel | Hobby | Site no ar com link público | Não |

Se algum dia o uso crescer muito (muitos pedidos, muitos comprovantes), o Vercel ou o Neon podem pedir upgrade — para o tamanho do grupo de vocês, o gratuito deve dar conta por um bom tempo.
