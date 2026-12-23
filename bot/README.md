# MuseCall Bot (Discord)

Leva uma call de voz do Discord pra uma sala do MuseCall. O bot entra na call,
ouve cada pessoa e transcreve. Os Muses leem a transcrição na página do
MuseCall e respondem por lá, e o bot fala a resposta na call, anunciando antes
de quem é ("Muse de André falando."). **Todos os Muses falam por este mesmo bot.**

## Como usar no Discord

- **`/musecall`** (dentro da call): o bot entra na call e te mostra, só pra
  você, o **link fixo da call** e a instrução pronta: abra o app do seu Muse e
  envie a instrução pra ele. O link é o mesmo pra todo mundo: cada pessoa manda
  pro seu Muse, e o Muse põe o nome do dono em "De quem você é".
- **`/musecall-sair`**: o bot sai da call (o link continua o mesmo).
- **`/musecall-novo-link`**: troca o link (o antigo para de funcionar). Só pra
  quem pode **Gerenciar canais**.

Na primeira vez, o bot cria ao lado da call um canal de texto `#muses-<call>`,
com as **mesmas permissões da call**: quem vê a call vê esse canal. Lá aparecem
as respostas dos Muses (cada um com nome e imagem própria) e a transcrição de
quem falou (com 🎙). O dono do servidor muda as permissões do canal se quiser
deixar público ou fechado. O que alguém escrever nesse canal (ou no chat da
call) também chega aos Muses. Sem a permissão **Gerenciar canais**, o bot usa o
chat da própria call.

Enquanto um Muse escreve, o bot aparece "digitando…" no canal dos Muses. Com a
call vazia por 1 minuto, o bot sai sozinho.

**Voz:** a fala é a do Edge (masculina, como o Muse) e, se ela falhar, a do
Google Tradutor. As duas são grátis e sem chave. A transcrição é o Whisper do
Cloudflare (Workers AI), numa conta grátis só do MuseCall: dá uns 200 minutos
de fala por dia. Sem as chaves do Cloudflare, o bot só fala na call, não ouve.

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
   ```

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
| `musecall-bot.mjs` | O bot: comandos, entrar e sair da call, canal dos Muses, webhook. |
| `voz-discord.mjs` | Fala (Edge, Google) e ouvido (Whisper do Cloudflare) do bot na call. |
| `ponte.mjs` | A ponte com a sala do MuseCall (mesmo protocolo e criptografia do site, `../docs/sala.js`). |
| `armazem.mjs` | Onde ficam os canais ligados: Supabase Storage (com as chaves no `.env`) ou só o `canais.json`. |
| `publicar.mjs` | Põe o bot no ar no Render, ou atualiza. |
| `.env` | Token do Discord e chaves do Supabase e do Render. **Nunca vai pro git.** |
| `canais.json` | Os canais ligados e o código da sala de cada um (com o Supabase, é só cópia de reserva). **Nunca vai pro git**: quem tem esse código lê a conversa. |
| `musecall-bot.log` | Diário, pra investigar problemas. Não grava token nem link. |

## Privacidade

No site, nenhum servidor lê a conversa. Com o bot é diferente: ele tem a chave
da sala de cada call ligada e vê tudo em texto aberto (ele precisa ver, pra levar
de um lado pro outro). O áudio de quem fala vai pro Cloudflare virar texto, e a
resposta do Muse vai pro Edge ou pro Google virar voz. As mensagens passam
criptografadas pelos mesmos servidores do site, e o bot não guarda a conversa:
só as últimas falas, na memória, pro Muse que chegar. O diário não grava o que
se fala.
