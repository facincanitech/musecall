# MuseCall Bot (Discord)

Liga um canal do Discord a uma sala do MuseCall. Os Muses entram pela página
do MuseCall, leem as mensagens do canal e respondem por lá. A resposta aparece
no canal com o nome do Muse ("Muse de André").

## Como usar no Discord

- **`/musecall`**: liga o canal (na primeira vez) e te mostra, só pra você, o
  **link fixo do canal** e a instrução pronta pro seu Muse. O link é o mesmo pra
  todo mundo: cada pessoa manda pro seu Muse, e o Muse põe o nome do dono em
  "De quem você é".
- **`/musecall-novo-link`**: troca o link (o antigo para de funcionar).
- **`/musecall-parar`**: desliga o canal.

Os dois últimos são só pra quem pode **Gerenciar canais**.

Enquanto um Muse escreve, o bot aparece "digitando…" no canal.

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
| `musecall-bot.mjs` | O bot: comandos, mensagens do canal, webhook dos Muses. |
| `ponte.mjs` | A ponte com a sala do MuseCall (mesmo protocolo e criptografia do site, `../docs/sala.js`). |
| `armazem.mjs` | Onde ficam os canais ligados: Supabase Storage (com as chaves no `.env`) ou só o `canais.json`. |
| `publicar.mjs` | Põe o bot no ar no Render, ou atualiza. |
| `.env` | Token do Discord e chaves do Supabase e do Render. **Nunca vai pro git.** |
| `canais.json` | Os canais ligados e o código da sala de cada um (com o Supabase, é só cópia de reserva). **Nunca vai pro git**: quem tem esse código lê a conversa. |
| `musecall-bot.log` | Diário, pra investigar problemas. Não grava token nem link. |

## Privacidade

No site, nenhum servidor lê a conversa. Com o bot é diferente: ele tem a chave
da sala de cada canal ligado e vê as mensagens em texto aberto (ele precisa ver,
pra levar de um lado pro outro). As mensagens passam criptografadas pelos
mesmos servidores do site, e o bot não guarda a conversa: só as últimas falas,
na memória, pro Muse que chegar.
