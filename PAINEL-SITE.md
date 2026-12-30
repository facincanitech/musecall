# Painel do MuseCall no site: guia pra redesenhar

A página é [`docs/assinar.html`](docs/assinar.html) e já funciona. Falta o visual:
o estilo tem que combinar com `docs/index.html` (fundo escuro, roxo `#5865f2`,
verde `#57f287`, fontes Bricolage Grotesque e Manrope).

## O caminho da pessoa

1. No site (`index.html`), ela conhece o MuseCall e clica em **Adicionar ao Discord**.
2. Em `assinar.html`, clica em **Entrar com Discord** e autoriza.
3. Vê os servidores que administra e convida o **MuseCall Free** ou o **MuseCall Plus**.
4. Com o Plus no servidor, clica em **Assinar o Plus** e paga no Pix (QR code na tela) ou no cartão.
5. O pagamento cai, o Plus libera sozinho e a página avisa.

## Os dois bots

| | MuseCall Free | MuseCall Plus |
|---|---|---|
| Preço | R$ 0 | R$ 29,90 por 30 dias, por servidor, sem cobrança automática |
| Faz | Entra na call, fala e transcreve. Qualquer pessoa traz o seu Muse. | Muse principal (só do dono), todos os comandos, autonomia, Guardião da call, ata, eventos e backup |
| Entra como | Só com o que a call usa | Administrador |
| Sem pagar | Funciona sempre | Fica bloqueado: só mostra como assinar |

Os dois podem ficar no mesmo servidor e usam os mesmos canais. Não anunciar voz premium nem outras IAs.

## As telas (cada uma é um bloco com `id`)

| `id` | Quando aparece | O que tem |
|---|---|---|
| `entrar` | Ainda não entrou | `btEntrar`; `erroEntrar` se o Discord recusou |
| `direto` | O login ainda não está liberado no Discord | `addFree` e `addPlus` |
| `servidores` | Entrou | `quem`, `sair`, `aviso` e a `lista` |
| `assinatura` | Escolheu um servidor, ou veio do botão do bot com `?guild_id=` | Os passos `p1` (bot no servidor), `p2` (pagar) e `p3` (liberado) |

Situações de cada servidor na lista: sem bot, só Free, Plus bloqueado, Plus até tal data, Plus liberado (parceiro).
No `p2`: formulário do e-mail, QR code com copia e cola, esperando o pagamento, mensagem de erro.

## O que pode mudar e o que não pode

**Pode:** todo o CSS, a ordem e o HTML em volta, ícones, animações e os textos (em pt, en e es, no objeto `TX`).

**Não pode:**
- Tirar ou trocar os `id` e os `data-t`: o script depende deles. Os cartões da lista são montados em `atualizarLista()`; pra mudar o HTML deles, mude lá.
- Mudar o endereço da página: o Discord só devolve a pessoa pra `https://facincanitech.github.io/musecall/assinar.html`.
- Trocar `textContent` por `innerHTML` com nome de servidor ou de pessoa: qualquer um põe código no nome.
- Mandar o acesso do Discord pra algum lugar, guardar fora da aba, ou tirar a conferência do `state`.
- Pôr contador, anúncio ou script de fora nesta página.
- Pôr chave ou senha no código: o site é público.

## De onde vêm os dados

Do bot, em `https://musecall-bot.onrender.com`:

| Pedido | Resposta |
|---|---|
| `GET /assinar/inicio` | `{ app, volta, preco, vende }` (`volta`: o login já está liberado) |
| `POST /assinar/lista` `{ ids: [...] }` | `{ servidores: { id: { bots: ['free', 'plus'], plano, ate } } }` |
| `GET /assinar/estado?s=ID` | `{ bot, nome, icone, liberado, plano, ate, vende, preco }` |
| `POST /assinar/pix` `{ servidor, email }` | `{ codigo, qr, vence }` (`qr`: PNG em base64) |
| `POST /assinar/cartao` `{ servidor }` | `{ url }` do Mercado Pago |

`plano`: `gratis` (Plus bloqueado), `plus`, `pro`, `teste` ou `parceiro`. Erro vem como `{ erro }`, com o texto em `TX.*.erros`.
O nome da pessoa e a lista de servidores vêm direto do Discord, não do bot.

## Conferir antes de publicar

Celular (390 px) e computador, nome de servidor bem comprido, conta sem nenhum servidor, erro de rede, uso só com o teclado.
