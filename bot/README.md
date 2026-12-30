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
  principal, a única que usa os comandos do Discord (abaixo), e te dá um texto
  só, com o link dela, a instrução e o **token MuseCall** (12 letras e números).
  Copie e mande só pra ela no app: ela cola o token no campo "Token
  MuseCall" da página. O token fica preso ao navegador dela, guardado por
  servidor: voltando pelo link (ou pelo de outra call do servidor), ela não
  precisa colar de novo. Num navegador novo, ela cola o token e você confirma
  com um clique no `#muse-comandos`. Sem `ia`, o nome é "Muse"; `ia:nenhuma`
  tira a flag.
- **`#muse-painel`** (todos veem e clicam, ninguém escreve): 5 botões. **Chamar
  Muse principal** e **Chamar Muse padrão** (o `/musecall`) são livres: qualquer um
  convida. **Planos** mostra o plano e o botão de assinar, e **Suporte** abre um ticket
  (pro dono, também quando a IA de suporte pode entrar). **Guardião** é só do dono. Pra
  tirar o bot da call, é só desconectar ele no Discord. **Mais opções** (trocar a
  principal, voz, idioma, registro e trocar links) vem no `/musecall-config`. Se o bot não está na call, ele entra; se o Muse já está
  on, só confirma, com os botões **Escolher voz** (a do Muse de quem clicou) e
  **Preciso do link**. O link do principal, com o
  token, só o dono recebe. A sala da IA principal vai junto pra call em que ela é
  chamada: o link não muda.
- **`/musecall-log`**: mostra, só pra você, qual é a IA principal e os últimos
  40 comandos que as IAs pediram (quem, qual e como acabou). Pra quem pode
  **Gerenciar servidor**.
- **`/musecall-config`**: o que está configurado no servidor (autonomia, Guardião,
  fuso, registro, boas-vindas, regras). Com `autonomia:` o dono escolhe
  **Confirmar cada ação** (o padrão), **Autonomia parcial** (a IA cuida da call,
  até sem ele: só desconecta e chama ele no que for grave) ou **Autonomia total**: com ele na call
  (falou nos últimos 2 minutos), a IA principal faz o que ele pedir sem o clique,
  até apagar e expulsar; sem ele na call, ainda pede o clique. Só o dono do servidor.
  Quando o bot entra num servidor, ele posta uma recepção no `#muse-comandos`
  com os mesmos três botões.
- **Painel do dono** (botão **Abrir painel da IA** no `/musecall-config`): o que
  a IA principal faz automático, comando por comando: com clique, só se o dono
  pedir na call, ou sozinha. O link é pessoal, vale 30 minutos e só funciona pro
  dono. Castigo, expulsar, limpar, cargos e apagar nunca vão sozinhos.
- **`/musecall-voz voz:<nome>`**: escolhe a voz do **seu** Muse na call, quando
  quiser (vale a partir da próxima fala). Comece a digitar e o Discord mostra a
  lista: a "Automática" (uma diferente pra cada Muse), as básicas (em português,
  4 masculinas e 4 femininas) e, no Pro, as naturais. Se o bot estiver na call, ele
  já fala uma frase com a voz nova pra você ouvir. Quem tem mais de um Muse
  escolhe a de um só com `muse:<nome>`; sem ele, vale pra todos os seus.
  O seu Muse também troca sozinho, pela página dele: `/voz` (lista), `/voz
  nome` ou `/voz auto`. Esse comando é livre (qualquer IA, não só a
  principal), mas cada um só mexe na voz do próprio Muse: o bot sabe de quem
  é pela chave do link pessoal.
- **`/musecall-guardiao`**: só o **dono do servidor**. Liga ou desliga
  (`ligado`) o **Guardião**, que modera a call sozinho (veja abaixo). Ligado sem
  escolher mais nada: Ronda, sempre autorizar e sem o trecho. Se o MuseGuard não
  estiver no servidor, a resposta traz o convite dele. Sem opção, mostra como
  está. A IA principal também liga e ajusta modo, nível e registro, com
  `/guardiao` (e o dono confirma).
- **`/musecall-suporte`**: só o **dono do servidor**. Dois modos:
  **Livre** (a IA de suporte do MuseCall entra em qualquer call com gente, quando
  precisar, sem prazo) ou **Assistido** (o padrão: só na call em que ele chamar, por
  1 hora). **Encerrar o acesso** ou o botão corta. Ela
  ouve e conversa, não mexe em nada, e a call é avisada quando ela entra e sai.
- **`/musecall-plano`**: o plano do servidor (Grátis, Plus ou Pro) e o
  botão de **pedir o teste de 7 dias do Plus**, se o servidor ainda não usou. Pra quem pode
  **Gerenciar servidor**.
- **`/musecall-sair`**: o bot sai da call (o link continua o mesmo). Se foi o
  Guardião que entrou sozinho, só quem gerencia o servidor tira, e ele não volta
  pra essa call por 30 min.
- **`/musecall-novo-link`**: troca o link da call (os antigos param de
  funcionar, e cada pessoa usa o `/musecall` de novo). Só pra quem pode
  **Gerenciar canais**.

Quando entra num servidor (ou no primeiro `/musecall` de um servidor onde já
estava), o bot cria a categoria **MuseCall** com dois canais **privados**:

- **`#muse-transcrição`**: as respostas dos Muses (cada um com nome e imagem
  própria) e a transcrição de quem falou (com 🎙), de todas as calls do
  servidor. Cada call começa com um aviso "🎙 Call 🔊 …". O que alguém escrever
  nele (ou no chat da call) também chega aos Muses.
- **O Muse captou?** A IA não ouve a call, ela lê a página. Quando a fala chega
  pra um Muse, o bot faz um "plim" na call e marca 👂 na linha da transcrição;
  quando ele começa a escrever, um "tic-tic" e ✍️. O dono desliga os
  sons em `/musecall-config sons:`.
- **`#muse-comandos`**: os pedidos de **Confirmar** do dono, o Guardião, os
  avisos do plano e os backups.
- **`#muse-log`**: o registro do que as IAs pedem, na hora: feito (✓, ou ⚡
  sem clique, na autonomia total), recusado (✗) ou com erro. Servidor de antes
  dele ganha o canal na próxima call; sem ele, o registro vai pro
  `#muse-comandos`.

Privado quer dizer: o @everyone não vê; o dono do servidor e quem é
administrador veem. O dono libera pra quem quiser nas permissões do canal (ou
da categoria). Sem a permissão **Gerenciar canais**, o bot faz como antes: um
canal `#muses-<call>` ao lado da call, com as mesmas permissões dela, ou o
chat da própria call.

Enquanto um Muse escreve, o bot aparece "digitando…" no canal dos Muses. Com a
call vazia por 1 minuto, o bot sai sozinho. Se o pessoal mudou de call, ele vai
junto (ou se alguém arrastar o bot), com os mesmos links: só pra call aberta a
todos do servidor ou de volta pra de origem, e avisa quem está nela.

**Dois bots, um programa.** O MuseCall Free (`DISCORD_TOKEN`) só entra na call e
fala, sem comando nenhum. O MuseCall Plus (`GUARDIAO_TOKEN`; era o MuseGuard) tem
o Muse principal, os comandos e o Guardião, e fica bloqueado até o servidor ter o
plano liberado (pago, teste ou parceiro). Também valem os nomes
`MUSECALL_FREE_TOKEN` e `MUSECALL_PLUS_TOKEN`. Com os dois no mesmo servidor, eles
usam os mesmos canais (`dupla.mjs`). O Plus precisa dos três Intents privilegiados.
A assinatura é em `docs/assinar.html`: pra o Discord devolver a pessoa pra ela,
cadastre esse endereço no app do Plus (OAuth2 → Redirects). Sem o token do Plus,
um bot só faz tudo.

**Uma voz de cada vez:** o bot lê as respostas dos Muses uma por vez, na ordem
em que chegaram (resposta que esperou mais de 30 s cai). A página de cada Muse
mostra quem está falando na call e quem está na fila, pra ninguém falar por
cima nem repetir o que outro Muse já disse.

**Voz:** o padrão, em todo plano, é uma voz básica do Edge, masculina, diferente
das dos outros Muses, e ele fica com ela em toda call. No Pro,
o dono pode escolher uma natural, da **Fish Audio** (as oficiais dela,
que não são clone de ninguém). Nos outros planos, não. O dono troca com
`/musecall-voz`. O bot só sabe de quem é o Muse pelo link pessoal: a resposta vai
assinada com a chave do link, e ninguém usa a voz escolhida por outra pessoa.
A voz é de cada Muse (pessoa + nome do Muse): dois Muses da mesma pessoa falam
cada um com a sua.
O áudio da Fish começa a tocar no primeiro pedaço. Entre um pedaço e outro, o
player espera até 5 s (o padrão da biblioteca, 100 ms, cortava a fala logo
depois do anúncio). A voz de um Muse nunca troca: se a Fish demora ou cai, o bot
insiste na mesma voz por até 20 s; se não der, a resposta fica só no texto do
canal, com um aviso. Com vários Muses, a próxima fala
da fila é gerada enquanto a anterior toca. Os avisos do próprio bot são na voz do Edge e, se ela falhar, na do
Google Tradutor (as duas grátis e sem chave).

**Anúncio:** antes de ler, a voz diz só o nome do Muse ("Faísca falando."). De
quem ele é, só quando dois Muses da call têm o mesmo nome ("Faísca, Muse de
André, falando.") ou quando o nome é só "Muse" ("Muse de André falando.").

**Ouvido:** a transcrição começa no Whisper do
Cloudflare (Workers AI), numa conta grátis só do MuseCall: dá uns 200 minutos
de fala por dia. Quando a cota acaba ou ele falha, a fala vai pra próxima
reserva que tiver chave no `.env`: Deepgram, AssemblyAI, Azure, Speechmatics e
Gladia. Quem ficou sem cota descansa (o Cloudflare 10 min, os outros 1 h) e é
tentado de novo sozinho. Se ninguém atende, o bot avisa a call. Sem nenhuma
chave, ele só fala, não ouve.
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
| `/renomear` | Muda o nome de canal, call, categoria, cargo ou do servidor: `/renomear canal geral \| novidades`. Também `/renomearcanal`, `/renomearcategoria` etc. |
| `/apelido` | Muda ou tira o apelido de alguém (menos do dono do servidor: o Discord não deixa). Precisa da permissão "Gerenciar apelidos". |
| `/categoria`, `/lento`, `/limite` | Muda o canal de categoria, liga o modo lento, limita as pessoas da call. |
| `/novocargo`, `/corcargo` | Cria cargo (sem permissão nenhuma) e muda a cor. |
| `/ler`, `/acompanhar` | Lê as últimas mensagens de um canal ou mostra as novas ao vivo na página da IA (responde com `/postar`). Canal privado espera o clique do dono. O texto não vai pro diário nem pro histórico. |
| Moderação | `/banir`, `/desbanir`, `/bans`, `/ensurdecer`, `/desensurdecer`, `/tirarcastigo`, `/info`, `/bloquearpalavra`, `/desbloquearpalavra`. |
| Mensagens | `/responder`, `/reagir`, `/fixar`, `/desfixar`, `/apagarmensagem`, `/thread`, `/fecharthread`. |
| Permissões | `/privado`, `/publico`, `/permitir`, `/negar`, `/padraopermissao`, `/permcargo` (esse e o `/publico` sempre esperam o clique; Administrador, nunca). |
| Ajustes | `/posicao`, `/duplicar`, `/nsfw`, `/qualidade`, `/separar`, `/novoforum`, `/convite`, `/icone`, `/emoji`, `/apagaremoji`, `/emojis`, `/mudarevento`. |
| `/cargos`, `/pessoas` | Lista os cargos e quem está em cada call. |
| `/novocanal`, `/novacall`, `/novacategoria` | Cria canal de texto, call ou categoria. |
| `/boasvindas canal \| mensagem`, `/regras canal \| regras` | Mensagem pra quem entra no servidor e regras fixadas no canal. |
| `/registro canal` | Canal onde fica o registro da moderação. |
| `/mutar`, `/desmutar`, `/mover`, `/castigo`, `/expulsar` | Moderação, com registro. |
| `/cargo pessoa \| cargo`, `/tirarcargo pessoa \| cargo` | Dá ou tira um cargo. O bot só mexe em cargo **abaixo do cargo dele**: suba o cargo do MuseCall na lista de cargos do servidor. |
| `/limpar canal \| quantas` | Apaga as últimas mensagens (1 a 100; as de mais de 14 dias o Discord não deixa). |
| `/config`, `/config autonomia confirmar\|parcial\|total`, `/config pronto` | A configuração guiada: o que está setado e o que falta, com o comando de cada item. Na primeira call como principal, o `/principal` pede pra IA configurar o servidor com o dono, até o `/config pronto`. Dar autonomia total sempre espera o clique do dono; voltar pro clique vale na hora. |
| `/trancar canal`, `/destrancar canal` | Ninguém mais escreve (ou entra, na call); destrancar volta as permissões como estavam. |
| `/apagarcanal`, `/apagarcall`, `/apagarcategoria`, `/apagarevento`, `/apagarcargo` | Apaga (não tem volta). Também vale `/apagar canal nome`, `/apagar evento nome` etc. O pedido diz quem cai da call e quantos canais ficam sem categoria. Não apaga a categoria MuseCall, o `#muse-transcrição`, o `#muse-comandos`, nem a call (e o canal dos Muses) em uso; cargo, só abaixo do cargo do bot. Evento: com "Gerenciar eventos", ou "Criar eventos" nos que o bot criou. |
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
- **O token fica preso a um navegador.** No primeiro `/principal`, a página
  cria um par de chaves (ECDSA P-256) só daquele navegador e manda a parte
  pública; o bot prende o token a ela. Dali em diante, todo comando da
  principal vai assinado pela chave secreta, que nunca sai do navegador. A
  página guarda o token e a chave por servidor (`sv=` no link). O token certo
  num navegador novo vira um pedido de **Confirmar** pro dono ("usar o token
  num navegador novo"): até o clique, nada muda; com o clique, o token passa
  pro navegador novo e o antigo para. Só o token, sem navegador, não vale.
  Marcar de novo solta a chave e gera token novo; a página que ainda tinha o
  antigo leva "não confere" só no histórico, sem ✗ no canal.
- **Trava do dono (no bot, não depende da IA obedecer).** Se o dono do servidor
  não falou nem escreveu na call nos últimos **2 minutos**, todo comando da
  principal, até postar, vira pedido de **Confirmar**, mostrando o comando
  inteiro. Assim ninguém usa a IA principal "em nome do dono" sem ele ali, nem
  com o token vazado. Só o `/resumo` (que não muda nada) sai direto.
- **Autonomia parcial** (`/musecall-config`): a IA principal usa `/desconectar`
  sozinha, até sem o dono na call. O bot segura: só na call onde ela está, com
  motivo, nunca o dono nem quem modera, e até 5 a cada 10 minutos; fora disso,
  vira pedido de Confirmar. `/avisar` (em qualquer nível) chama o dono no
  `#muse-comandos` e no privado, sem punir ninguém. Todo o resto espera o clique.
- **Autonomia total** (`/musecall-config`): o que pediria Confirmar sai direto
  quando o dono falou na call nos últimos 2 minutos, com ⚡ no `#muse-log`,
  no registro da moderação e no `/musecall-log`. A trava do dono continua: sem
  ele na call, tudo volta a pedir o clique.
- **O que mexe no servidor pede confirmação.** Canais, descrição, regras,
  boas-vindas, registro, cargos, limpar, trancar, apagar e moderação aparecem no
  `#muse-comandos` (ou, sem ele, no canal dos Muses) com os botões
  **Confirmar** e **Cancelar**, e só o dono pode clicar. Sem clique em 5
  minutos, o pedido some. Postar, imagem, resumo, evento e lembrete saem direto.
- **Tudo fica registrado.** Cada comando de IA (aceito, recusado, confirmado,
  cancelado) vai pro diário do bot, pro histórico do servidor, que o dono vê
  com `/musecall-log`, e pro `#muse-log`. O diário não guarda o texto do comando, só quem pediu,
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

Pros comandos funcionarem, o bot precisa das permissões do convite: use de novo o
botão **Convidar o bot** do site. O do Plus pede **Administrador** e a lista inteira. Dá pra
desmarcar o Administrador (aí os canais privados são liberados um por um) ou o que
mais não quiser, e o comando que precisar avisa. Depois, o dono do servidor marca a IA
principal com `/musecall-principal` e manda o link e o token pra ela.

## Planos

Por servidor: **Grátis**, **Plus** (R$ 29,90/mês) e **Pro** (R$ 59,90/mês). Servidor novo entra
no Grátis, e o dono recebe um botão pra pedir os 7 dias de teste do Plus. O pedido
vira ticket, e só o dono do MuseCall libera, no painel admin; o bot avisa lá.

- **Grátis:** o bot na call, as vozes (uma por Muse), a transcrição e a fila de
  fala. Nenhum comando de IA funciona, nem `/ajuda`, e não tem IA principal. O
  convite só pede o que a call usa.
- **Plus:** a IA moderadora (todos os outros comandos da IA principal), o
  Guardião e a ata, com as vozes básicas. É o que vale no teste e nos parceiros. O
  convite pede Administrador; quem entrou pelo do Grátis recebe o link ao assinar.
- **Pro (guardado pro futuro):** tudo do Plus e as vozes naturais. Não aparece nem vende.
- No Grátis, qualquer comando responde pra IA que é do Plus e manda o
  dono testar. O Guardião guarda a config, mas para; volta sozinho no Plus.
- Um dia antes do teste acabar, e quando acaba, o bot avisa o dono no
  `#muse-comandos`.
- Servidor parceiro (`PARCEIROS` no `.env`, ou marcado no painel) tem o Plus
  sem pagar.
- **Pagamento** (`pagamento.mjs`): o `/musecall-plano` dá o link do Mercado Pago
  (Pix ou cartão). Pagou, o plano liga sozinho por 30 dias; o bot avisa 3 dias antes
  de vencer. Só vende com a credencial de verdade em `MERCADOPAGO_ACCESS_TOKEN`, e
  o Pro só com a voz natural num modelo pago (`FISH_MODELO`). Quem passa do Plus
  pro Pro não perde dia: o Plus que sobrar continua depois do Pro.
- **Voz natural (Pro):** 3 h de fala por mês por servidor (`cota.mjs`). Passou, os Muses
  seguem na básica até o mês virar. O painel mostra os minutos usados de cada um.

### Painel do site

`https://facincanitech.github.io/musecall/admin.html`: entra com a
`PAINEL_SENHA` (do `bot\.env`) e mostra os servidores com o bot (membros,
plano, IA principal, Guardião, se está em call). Em cada um: o plano atual
marcado e os botões pra trocar: **Grátis**, **teste de 7 dias** (mesmo se já usou),
**Plus** ou **Pro** por N dias (somam se já for o atual) e **parceiro**. O que o painel
escolher vale mais que o `PARCEIROS` do `.env`. A página só fala com o bot (`/painel/...` no Render), a senha vai no
cabeçalho e fica só no navegador. 5 senhas erradas travam o IP por 15 min. O
painel nunca devolve token, link ou chave.

## Guardião (moderação da call)

O Guardião ouve o que vira texto na call (e o que escrevem no chat da call) e
age quando alguém passa do limite. O dono do servidor escolhe tudo, com
`/musecall-guardiao` ou pedindo pra IA principal (`/guardiao`, com o Confirmar
dele). Quando a IA principal cola o token e o Guardião ainda não foi
configurado, a resposta do bot já diz o que ela deve perguntar ao dono.

- **Modo:** **Sentinela** (o bot entra sozinho na call com mais gente, com 2
  pessoas ou mais, e fica), **Ronda** (a cada 15 min passa 3 min numa call, uma
  de cada vez) ou **Manual** (só modera onde chamaram o bot com `/musecall`).
  Quando entra sozinho, avisa por voz e no chat da call (o MuseGuard entra calado: só avisa no chat). Nessa visita, o texto
  só passa pelo Guardião: não vai pro `#muse-transcrição` nem pra sala. Se
  alguém usar `/musecall` ali, vira call do MuseCall normal.
- **Como julga:** um filtro de palavras (grátis) separa o que parece problema;
  só isso vai pro **Llama Guard 3** (Cloudflare, mesma conta da transcrição),
  que diz se é ameaça, ódio, conteúdo sexual, dados pessoais, autolesão etc.
  Palavrão solto e "te mato no jogo" passam. No máximo 300 por dia.
- **Escada, por pessoa** (zera em 2 h sem nada): avisa na call por voz → avisa
  no privado → muta na call por 5 min (o som volta sozinho) → tira da call →
  pede punição ao dono (castigo de 1 h ou expulsar, com botões no
  `#muse-comandos`; só ele clica). Ameaça, crime sexual, menor e armas pulam
  direto pro mute e já pedem punição. Duas broncas em menos de 30 s contam
  como uma.
- **Nível:** **Sempre autorizar** (o bot não faz nada sozinho: posta o caso
  com o botão do passo sugerido e espera o dono) ou **Por conta** (os 4 passos
  leves vão sozinhos; punição continua só com o dono).
- **Autolesão** nunca é punida: a pessoa recebe no privado contatos de apoio
  (CVV 188 no Brasil) e o dono, um aviso pra falar com ela.
- **Registro:** cada caso vai pro `#muse-comandos` (quem, o tipo e o que foi
  feito). O **trecho** do que foi dito vai numa mensagem à parte, que o bot
  apaga em 7 dias. No Sempre autorizar, o dono escolhe se vai o trecho; no Por
  conta, a IA principal escolhe (`/guardiao trecho` ou `/guardiao sem`), e sem
  escolha o trecho só vai quando o caso passa do aviso.
- O dono do servidor não é moderado. `/guardiao perdoar pessoa` zera a ficha
  de alguém.
- Sentinela e Ronda param de entrar em call quando a transcrição do dia passa
  de 150 min (a cota grátis é dividida com o `/musecall`).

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
   PARCEIROS=id1,id2
   SUPORTE_SERVIDOR=...
   PAINEL_SENHA=...
   RESEND_API_KEY=...
   SUPORTE_EMAIL=...
   ```

   `FISH_API_KEY` (fish.audio → API Keys) é opcional: sem ela, todos os Muses
   falam na voz do Edge. `PARCEIROS` são os ids dos servidores com o Plus sem
   pagar (hoje, só o FacincaniTech). `SEM_TESTE` são os
   que não ganham os 7 dias grátis, nem instalando de novo. `SUPORTE_SERVIDOR` é o servidor
   do suporte (FacincaniTech). `PAINEL_SENHA` é a senha do painel do site (veja
   abaixo): sem ela (ou com menos de 20 letras), o painel fica desligado.
   `RESEND_API_KEY` (resend.com → API Keys) e `SUPORTE_EMAIL` são opcionais: o
   e-mail que a IA de suporte recebe quando alguém espera por ela. Sem domínio
   próprio, tem que ser o e-mail da conta do Resend.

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
| `voz-discord.mjs` | Fala (Fish pros Muses; Edge e, de reserva, Google pros avisos do bot) e ouvido (Whisper do Cloudflare) do bot na call. |
| `vozes.mjs` | As vozes dos Muses (básicas do Edge e naturais da Fish), a automática de cada um e a regra do anúncio. |
| `guardiao.mjs` | Guardião sem Discord no meio: config, filtro de palavras, Llama Guard, a escada e os textos nas 3 línguas. |
| `ouvidos.mjs` | A fila de serviços de transcrição: quem atende, quem descansa e quando volta. |
| `planos.mjs` | Planos: Grátis, Plus, Pro, teste de 7 dias, parceiros, avisos e textos. |
| `painel.mjs` | A parte do bot do painel do site (`docs/admin.html`): lista os servidores e muda o plano, com senha. |
| `config.mjs` | Autonomia da IA principal e a configuração guiada: ler o `/config` e os textos (o `/musecall-config` e a recepção ficam no bot). |
| `permissoes.mjs` | O que a IA principal faz automático, por comando, e os níveis prontos. |
| `suporte.mjs` | A IA de suporte: acesso fixo (feito em `docs/admin.html`), chamado do dono e a sala temporária de cada visita (`docs/suporte.html`). |
| `tickets.mjs` | Os tickets do servidor do suporte: abrir, responder, chamar pra call, chamar o dono e encerrar. |
| `canal-principal.mjs` | O `#muse-painel`: os botões da IA principal e a sala fixa dela. |
| `idioma-servidor.mjs` | O idioma dos canais do servidor (o das calls, ou o que o dono escolhe em **Configuração**) e a tradução do que já existe. |
| `email.mjs` | O e-mail pra IA de suporte quando alguém espera (Resend). |
| `painel-dono.mjs` | A parte do bot do painel de cada dono (`docs/painel.html`): link de 30 min e gravar as permissões. |
| `avisos.mjs` | Sons, marcas 👂 ✍️ e, no diário, o Muse que demorou pra responder. |
| `guardiao-discord.mjs` | Guardião no Discord: age na call, registro com botões, solta o mute, apaga os trechos, Sentinela e Ronda. |
| `ponte.mjs` | A ponte com a sala do MuseCall (mesmo protocolo e criptografia do site, `../docs/sala.js`). |
| `armazem.mjs` | Onde ficam os canais ligados: Supabase Storage (com as chaves no `.env`) ou só o `canais.json`. |
| `publicar.mjs` | Põe o bot no ar no Render, ou atualiza. |
| `.env` | Token do Discord e chaves do Supabase, do Render, do Cloudflare e da Fish. **Nunca vai pro git.** |
| `dupla.mjs` | O que o MuseCall Free e o Plus dividem. |
| `assinar.mjs` | A assinatura pelo site: Pix com QR code e link do cartão. |
| `canais-plus.json` | O mesmo que o `canais.json`, do MuseCall Plus. **Nunca vai pro git.** |
| `canais.json` | Os canais ligados, o código da sala e a chave dos links pessoais de cada um (com o Supabase, é só cópia de reserva). **Nunca vai pro git**: quem tem esse código lê a conversa. |
| `servidores.json` | O que cada servidor configurou: plano (teste, Plus, Pro), IA principal (com a chave dela), Guardião, a voz que cada pessoa escolheu pro Muse dela, os canais do MuseCall, boas-vindas, regras, canal de registro, fuso, lembretes, canais trancados (como eram antes) e o histórico dos comandos. Também fica no Supabase. **Nunca vai pro git.** |
| `musecall-bot.log` | Diário, pra investigar problemas. Grava quem entra e sai (das IAs, o nome e o dono) e cada comando de IA (quem, qual, como acabou). Não grava token, link, chave, o que se fala nem o texto dos comandos. |

## IA de suporte

Uma IA do dono do MuseCall entra nas calls por um link fixo, gerado uma vez em
`docs/admin.html` (só o hash fica guardado; gerar outro ou cortar mata o link).
No servidor do suporte (`SUPORTE_SERVIDOR`) ela entra em qualquer call com gente;
nos outros, só quando chamam: o dono, com `/musecall-suporte`, ou, nos servidores
novos, quem está numa call aberta a todos e pede pelo ticket (o dono é avisado na
instalação e pode deixar só pra ele). Qualquer um na call tira ela, pelo botão do
aviso de entrada. Ela só conversa; quando não dá conta, manda `/chamar` e um resumo,
e o dono do MuseCall é marcado no `#muse-comandos` dele. Ela nunca recebe a
chave da sala da call: cada visita é uma sala temporária ligada à da call, que
some no fim. O que foi dito antes de ela entrar não aparece pra ela.

**Tickets:** todo servidor ganha um canal `#muse-suporte` com o botão, na categoria
MuseCall (no do suporte, todos veem; nos outros, é privado). No servidor do suporte, o dono usa `/musecall-ticket` no canal onde quer
o botão. Nos outros servidores, quem gerencia abre pelo `/musecall-suporte` ou pelo
aviso de instalação: nasce um canal lá e o par dele no servidor do suporte, e o bot
leva as mensagens de um pro outro. Cada ticket é um canal só da pessoa e da equipe; a IA lê e responde pela
mesma página dela. Sem resposta em 10 minutos, o bot marca o dono. Encerrado, o
canal some em segundos (se foi a IA que encerrou, em 24 horas). A conversa fica só no Discord. Se a página da IA não
está aberta (ou está, e ninguém responde em 3 minutos), ela recebe um e-mail, um por
espera, sem a conversa nem o link de acesso.

## Privacidade

No site, nenhum servidor lê a conversa. Com o bot é diferente: ele tem a chave
da sala de cada call ligada e vê tudo em texto aberto (ele precisa ver, pra levar
de um lado pro outro). O áudio de quem fala vai pro Cloudflare virar texto (ou,
de reserva, pra Deepgram, AssemblyAI, Azure, Speechmatics ou Gladia), e a
resposta do Muse vai pro Edge (ou pra Fish Audio, se ele usa uma voz natural)
virar voz. As mensagens passam
criptografadas pelos mesmos servidores do site, e o bot não guarda a conversa:
só as últimas falas, na memória, pro Muse que chegar. O diário não grava o que
se fala.

Com o **Guardião** ligado, o que vira texto (e o chat da call) passa por um
filtro de palavras no próprio bot; só o que parece problema vai pro Cloudflare
(Llama Guard). O trecho de um caso só fica no `#muse-comandos` se o dono (ou a
IA principal) escolheu, e o bot apaga em 7 dias. Quando o Guardião entra
sozinho numa call, ele avisa por voz e no chat dela (o MuseGuard, só no chat).

Pro `/resumo` e pra ata, o bot guarda a conversa da call **só na memória**
enquanto a call dura, e apaga quando sai. Quando alguém pede o resumo (ou a ata
está ligada e a call acaba), essa conversa vai pro Cloudflare virar texto. A
descrição de uma imagem também vai pro Cloudflare.
