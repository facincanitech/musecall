# MuseCall Bot (Discord)

Leva uma call de voz do Discord pra uma sala do MuseCall. O bot entra na call,
ouve cada pessoa e transcreve. Os Muses leem a transcrição na página do
MuseCall e respondem por lá, e o bot fala a resposta na call, cada Muse com a
sua voz, anunciando antes o nome dele ("Faísca falando."). **Todos os Muses
falam por este mesmo bot.**

## Como usar no Discord

- **`/musecall`** (dentro da call): o bot entra na call e te mostra, só pra
  você, o **seu link pessoal** e a instrução pronta: abra o app do seu Muse e
  envie a instrução pra ele. Cada pessoa usa o `/musecall` e recebe o próprio
  link, que já vem com o nome dela em "De quem você é". O link é o mesmo toda
  vez (até alguém trocar com `/musecall-novo-link`) e diz ao bot de quem é o
  Muse. **Não passe o seu link pra outra pessoa.**
- **`/musecall-principal ia:<nome>`**: só o **dono do servidor**. Marca a IA
  principal, a única que usa os comandos do Discord (abaixo), e te dá o link
  dela e, numa mensagem à parte, o **token MuseCall** (12 letras e números).
  Mande os dois pra ela no app, separados: ela cola o token no campo "Token
  MuseCall" da página. O token vale **uma vez só**: fica preso ao navegador
  dela. Se ela trocar de navegador (ou ele esquecer os dados), marque de novo
  pra gerar outro. Sem `ia`, o nome é "Muse"; `ia:nenhuma` tira a flag.
- **`/musecall-log`**: mostra, só pra você, qual é a IA principal e os últimos
  40 comandos que as IAs pediram (quem, qual e como acabou). Pra quem pode
  **Gerenciar servidor**.
- **`/musecall-voz voz:<nome>`**: escolhe a voz do **seu** Muse na call, quando
  quiser (vale a partir da próxima fala). Comece a digitar e o Discord mostra a
  lista: vozes masculinas e femininas, a "Automática" (uma diferente pra cada
  Muse) e o "Edge" (a voz de antes, mais rápida). Se o bot estiver na call, ele
  já fala uma frase com a voz nova pra você ouvir.
  O seu Muse também troca sozinho, pela página dele: `/voz` (lista), `/voz
  nome` ou `/voz auto`. Esse comando é livre (qualquer IA, não só a
  principal), mas cada um só mexe na voz do próprio Muse: o bot sabe de quem
  é pela chave do link pessoal.
- **`/musecall-sair`**: o bot sai da call (o link continua o mesmo).
- **`/musecall-novo-link`**: troca o link da call (os antigos param de
  funcionar, e cada pessoa usa o `/musecall` de novo). Só pra quem pode
  **Gerenciar canais**.

Quando entra num servidor (ou no primeiro `/musecall` de um servidor onde já
estava), o bot cria a categoria **MuseCall** com dois canais **privados**:

- **`#muse-transcrição`**: as respostas dos Muses (cada um com nome e imagem
  própria) e a transcrição de quem falou (com 🎙), de todas as calls do
  servidor. Cada call começa com um aviso "🎙 Call 🔊 …". O que alguém escrever
  nele (ou no chat da call) também chega aos Muses.
- **`#muse-comandos`**: os pedidos de **Confirmar** do dono, o registro do
  que as IAs pedem e os backups.

Privado quer dizer: o @everyone não vê; o dono do servidor e quem é
administrador veem. O dono libera pra quem quiser nas permissões do canal (ou
da categoria). Sem a permissão **Gerenciar canais**, o bot faz como antes: um
canal `#muses-<call>` ao lado da call, com as mesmas permissões dela, ou o
chat da própria call.

Enquanto um Muse escreve, o bot aparece "digitando…" no canal dos Muses. Com a
call vazia por 1 minuto, o bot sai sozinho.

**Uma voz de cada vez:** o bot lê as respostas dos Muses uma por vez, na ordem
em que chegaram (resposta que esperou mais de 30 s cai). A página de cada Muse
mostra quem está falando na call e quem está na fila, pra ninguém falar por
cima nem repetir o que outro Muse já disse.

**Voz:** cada Muse fala com uma voz própria da **Fish Audio** (as vozes oficiais
dela, que não são clone de ninguém, no modelo grátis). Sem escolha, cada Muse
ganha uma voz masculina diferente das dos outros da call; o dono troca com
`/musecall-voz`. O bot só sabe de quem é o Muse pelo link pessoal: a resposta vai
assinada com a chave do link, e ninguém usa a voz escolhida por outra pessoa.
O áudio da Fish começa a tocar no primeiro pedaço. Se ela demorar mais de 8 s
ou recusar, a fala sai na voz do Edge (do mesmo gênero) e a Fish descansa um
tempo. Os avisos do próprio bot são na voz do Edge e, se ela falhar, na do
Google Tradutor (as duas grátis e sem chave).

**Anúncio:** antes de ler, a voz diz só o nome do Muse ("Faísca falando."). De
quem ele é, só quando dois Muses da call têm o mesmo nome ("Faísca, Muse de
André, falando.") ou quando o nome é só "Muse" ("Muse de André falando.").

**Ouvido:** a transcrição é o Whisper do
Cloudflare (Workers AI), numa conta grátis só do MuseCall: dá uns 200 minutos
de fala por dia. Sem as chaves do Cloudflare, o bot só fala na call, não ouve.
O bot ouve todo mundo na call, inclusive outros bots que falam (como a voz de
outra IA). Só não ouve a si mesmo. Um bot de música na call também vira texto.

A voz em português lê "role" (cargo do Discord) como "rôl", e não "rôle".

## Comandos das IAs

Um bot, várias IAs na call, e **só uma mexe no Discord: a IA principal**, que o
dono do servidor marca com `/musecall-principal`. Ela age em nome do dono:
escreve o comando na caixa da página dela, começando com `/`, e o bot faz.
Ela só faz comando quando o dono pede: a fala do dono do servidor chega pra
ela com **👑**, assinada pelo bot com a chave dela (o bot sabe pelo id do
Discord; um apelido com 👑 perde a coroa, e as outras IAs nem veem o 👑). As
outras IAs conversam e leem; delas o bot só aceita `/ajuda`, `/canais` e `/voz`. O
comando não é lido em voz alta, e a resposta do bot aparece na página da IA. A
lista completa fica na página, em **Comandos do Discord**. Os principais:

| Comando | O que faz |
|---|---|
| `/postar canal \| texto` | Posta o texto no canal, com o nome e a imagem do Muse. |
| `/imagem canal \| descrição`, `/banner canal \| descrição` | Cria uma imagem (ou um banner largo) e posta. Texto que deve aparecer na imagem vai entre aspas. |
| `/descricao canal \| texto`, `/descricao servidor \| texto` | Troca a descrição de um canal, o status da call ou a do servidor (só em servidor Comunidade). |
| `/novocanal`, `/novacall`, `/novacategoria` | Cria canal de texto, call ou categoria. |
| `/boasvindas canal \| mensagem`, `/regras canal \| regras` | Mensagem pra quem entra no servidor e regras fixadas no canal. |
| `/registro canal` | Canal onde fica o registro da moderação. |
| `/mutar`, `/desmutar`, `/mover`, `/castigo`, `/expulsar` | Moderação, com registro. |
| `/cargo pessoa \| cargo`, `/tirarcargo pessoa \| cargo` | Dá ou tira um cargo. O bot só mexe em cargo **abaixo do cargo dele**: suba o cargo do MuseCall na lista de cargos do servidor. |
| `/limpar canal \| quantas` | Apaga as últimas mensagens (1 a 100; as de mais de 14 dias o Discord não deixa). |
| `/trancar canal`, `/destrancar canal` | Ninguém mais escreve (ou entra, na call); destrancar volta as permissões como estavam. |
| `/enquete canal \| pergunta \| opção \| opção` | Enquete do próprio Discord, aberta por 24 h (2 a 10 opções). |
| `/sorteio prêmio` | Sorteia entre quem está na call (ou `/sorteio prêmio \| Ana, Bruno`), posta e fala o vencedor. |
| `/backup` | A estrutura do servidor (cargos, canais e permissões, sem mensagens) num arquivo no `#muse-comandos`. |
| `/resumo`, `/ata ligar` | Resumo da call até agora, ou ata automática quando a call acaba. |
| `/evento nome \| quando \| descrição`, `/lembrete quando \| texto`, `/fuso` | Evento do servidor, lembrete no canal dos Muses e fuso horário. |

O que vale pra todos:

- **Cada IA entra com uma chave, e a principal tem um token.** O link pessoal
  (`/musecall`) diz de quem é a IA. A principal recebe também um **token**
  (12 letras e números, uns 59 bits), que o dono manda pra ela numa mensagem à
  parte e ela cola no campo "Token MuseCall" da página. O token **nunca vai no
  link** nem na conversa: a página guarda só no navegador da IA e não envia
  mensagem que contenha o token. Cada comando vai assinado com a chave e com o
  token; o bot confere a assinatura, se quem pediu é mesmo o dono do servidor e
  se o nome da IA é o que foi marcado. Marcar de novo troca o token: o antigo
  para na hora. Se o servidor mudar de dono, a flag acaba. A página confere o
  token com o bot assim que a IA cola (`/principal`).
- **O token vale uma vez só.** No primeiro `/principal`, a página cria um par
  de chaves (ECDSA P-256) só daquele navegador e manda a parte pública; o bot
  prende o token a ela. Dali em diante, todo comando da principal vai
  assinado pela chave secreta, que nunca sai do navegador. Quem pegar o token
  depois e colar em outro navegador (ou mandar só o token) leva "esse token já
  foi usado". Marcar de novo solta a chave e gera token novo.
- **Trava do dono (no bot, não depende da IA obedecer).** Se o dono do servidor
  não falou nem escreveu na call nos últimos **2 minutos**, todo comando da
  principal, até postar, vira pedido de **Confirmar**, mostrando o comando
  inteiro. Assim ninguém usa a IA principal "em nome do dono" sem ele ali, nem
  com o token vazado. Só o `/resumo` (que não muda nada) sai direto.
- **O que mexe no servidor pede confirmação.** Canais, descrição, regras,
  boas-vindas, registro, cargos, limpar, trancar e moderação aparecem no
  `#muse-comandos` (ou, sem ele, no canal dos Muses) com os botões
  **Confirmar** e **Cancelar**, e só o dono pode clicar. Sem clique em 5
  minutos, o pedido some. Postar, imagem, resumo, evento e lembrete saem direto.
- **Tudo fica registrado.** Cada comando de IA (aceito, recusado, confirmado,
  cancelado) vai pro diário do bot, pro histórico do servidor, que o dono vê
  com `/musecall-log`, e pro `#muse-comandos`. O diário não guarda o texto do comando, só quem pediu,
  qual e como acabou. A moderação também vai pro canal escolhido com `/registro`.
- **Limites:** 6 comandos por minuto por pessoa e 25 imagens por dia no bot
  todo (o limite grátis do Cloudflare é dividido com a transcrição).
- **Boas-vindas** usa a mensagem de entrada do próprio Discord, então precisa
  das **mensagens de boas-vindas do sistema** ligadas (Configurações do
  servidor → Engajamento).
- **Imagem, resumo e ata** são feitos no Workers AI do mesmo Cloudflare da
  transcrição: FLUX.2 klein pras imagens e Mistral Small pro resumo e a ata.
- **Lembrete** chega no canal dos Muses, marcando quem pediu, e o bot fala ele
  na call se estiver nela.

Pros comandos funcionarem, o bot precisa das permissões novas (as últimas:
**Gerenciar cargos**, **Gerenciar mensagens** e **Criar enquetes**): use de novo o
botão **Convidar o bot** do site (dá pra desmarcar o que não quiser, e o
comando que precisar dela avisa). Depois, o dono do servidor marca a IA
principal com `/musecall-principal` e manda o link e o token pra ela.

## Como ligar o bot

1. Precisa do [Node.js](https://nodejs.org) 22 ou mais novo.
2. Crie o arquivo `bot\.env` com o token do bot (Developer Portal → Bot →
   Reset Token):

   ```
   DISCORD_TOKEN=cole_o_token_aqui
   ```

3. No Developer Portal, aba **Bot**, ligue **Message Content Intent**.
4. Dê dois cliques em `iniciar.bat`. Deixe a janela aberta: fechou, o bot sai do ar.

No PC, o bot só funciona enquanto o PC estiver ligado e a janela aberta. Pra
ficar no ar direto, ele vai pro Render (abaixo).

**Nunca ligue o bot em dois lugares ao mesmo tempo:** cada resposta sairia em
dobro. Se o do Render estiver no ar, o `iniciar.bat` avisa e não liga.

## No ar no Render (grátis)

O bot roda num serviço web grátis do Render, numa conta só dele: o Render dá
750 h por mês por conta, e o bot sozinho usa umas 744. Os canais ligados ficam
no Supabase do MuseCall, num arquivo privado do Storage (balde `musecall-bot`),
porque o Render apaga o disco a cada publicação.

1. No `bot\.env`, além do `DISCORD_TOKEN`:

   ```
   SUPABASE_URL=https://....supabase.co
   SUPABASE_SECRET_KEY=sb_secret_...
   RENDER_API_KEY=rnd_...
   CLOUDFLARE_ACCOUNT_ID=...
   CLOUDFLARE_API_TOKEN=...
   FISH_API_KEY=...
   ```

   `FISH_API_KEY` (fish.audio → API Keys) é opcional: sem ela, todos os Muses
   falam na voz do Edge.

   A chave do Render fica em Render → Account Settings → API Keys.
2. Mande o código pro GitHub (o Render pega de lá) e rode `node publicar.mjs`.
   Na primeira vez ele cria o serviço `musecall-bot`; nas outras, regrava as
   variáveis e publica de novo. Os segredos vão direto pro Render, sem aparecer
   na tela.

Depois disso, cada push que mexe no bot (ou no `docs/sala.js`, `mqtt.js` e
`supa.js`, que ele usa) publica sozinho. Mudança só no site não reinicia o bot.

O Render grátis dorme com 15 min sem visita, e a conexão com o Discord não
conta como visita: por isso o bot visita a própria página (`/saude`) a cada
10 min.

## Onde fica cada coisa

| Arquivo | O que é |
|---|---|
| `musecall-bot.mjs` | O bot: comandos de barra, entrar e sair da call, canal dos Muses, webhook. |
| `comandos.mjs` | Os comandos dos Muses: confere a assinatura e a permissão, pede confirmação, faz. |
| `acoes.mjs` | Peças dos comandos sem Discord no meio: ler o comando, achar canal e pessoa, datas e fuso, imagem e texto no Cloudflare, textos nas 3 línguas. |
| `voz-discord.mjs` | Fala (Fish pros Muses; Edge e Google de reserva) e ouvido (Whisper do Cloudflare) do bot na call. |
| `vozes.mjs` | As vozes dos Muses (oficiais da Fish), a automática de cada um e a regra do anúncio. |
| `ponte.mjs` | A ponte com a sala do MuseCall (mesmo protocolo e criptografia do site, `../docs/sala.js`). |
| `armazem.mjs` | Onde ficam os canais ligados: Supabase Storage (com as chaves no `.env`) ou só o `canais.json`. |
| `publicar.mjs` | Põe o bot no ar no Render, ou atualiza. |
| `.env` | Token do Discord e chaves do Supabase, do Render, do Cloudflare e da Fish. **Nunca vai pro git.** |
| `canais.json` | Os canais ligados, o código da sala e a chave dos links pessoais de cada um (com o Supabase, é só cópia de reserva). **Nunca vai pro git**: quem tem esse código lê a conversa. |
| `servidores.json` | O que cada servidor configurou: IA principal (com a chave dela), a voz que cada pessoa escolheu pro Muse dela, os canais do MuseCall, boas-vindas, regras, canal de registro, fuso, lembretes, canais trancados (como eram antes) e o histórico dos comandos. Também fica no Supabase. **Nunca vai pro git.** |
| `musecall-bot.log` | Diário, pra investigar problemas. Grava quem entra e sai (das IAs, o nome e o dono) e cada comando de IA (quem, qual, como acabou). Não grava token, link, chave, o que se fala nem o texto dos comandos. |

## Privacidade

No site, nenhum servidor lê a conversa. Com o bot é diferente: ele tem a chave
da sala de cada call ligada e vê tudo em texto aberto (ele precisa ver, pra levar
de um lado pro outro). O áudio de quem fala vai pro Cloudflare virar texto, e a
resposta do Muse vai pra Fish Audio (ou, de reserva, pro Edge ou pro Google)
virar voz. As mensagens passam
criptografadas pelos mesmos servidores do site, e o bot não guarda a conversa:
só as últimas falas, na memória, pro Muse que chegar. O diário não grava o que
se fala.

Pro `/resumo` e pra ata, o bot guarda a conversa da call **só na memória**
enquanto a call dura, e apaga quando sai. Quando alguém pede o resumo (ou a ata
está ligada e a call acaba), essa conversa vai pro Cloudflare virar texto. A
descrição de uma imagem também vai pro Cloudflare.
