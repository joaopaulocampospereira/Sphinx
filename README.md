# Phinx

A bot ácida do Mestre, agora em discord.js 14. Toca as trilhas do **Crimson Dawn** no canal de voz e responde no chat com o tom de sempre: educada com o Mestre, ácida com todo o resto.

## Primeira vez

1. Instale o Node 22 ou mais novo.
2. Na pasta do bot: `npm install`
3. Copie `.env.example` para `.env` e cole o token em `DISCORD_TOKEN`.
4. No [Discord Developer Portal](https://discord.com/developers/applications), abra o app do bot e, em **Bot**, ligue **Message Content Intent**. Sem isso ela não lê os comandos com `>`.
5. (Opcional) Para tocar links do YouTube no Discord: `winget install yt-dlp`.
6. `npm start`

O terminal mostra "Estou pronta para servi-lo, Mestre." quando ela entra.

## Com o Crimson Dawn

Deixe a Phinx rodando e, na aba **Trilhas** do painel, troque a saída para **Discord**. Entre num canal de voz e clique em **chamar**; ou só dê play, que ela vai atrás de você.

- Arquivos do PC e links do YouTube tocam no Discord.
- Spotify só toca no computador (o Spotify não permite transmitir pelo bot).
- O painel manda a playlist inteira. A Phinx troca de música com crossfade, respeita início, fim e trecho em loop de cada trilha, e segue sozinha para a próxima.

### Rolagens no Discord

Na **Mesa de dados** do painel, troque para **Discord** e escolha o canal. As rolagens aparecem lá num cartão. O olho liga a rolagem secreta. A Phinx precisa de permissão para **ver o canal**, **enviar mensagens** e **inserir links** nele.

O arquivo `dados.js` é gerado a partir do rolador do Crimson Dawn (o comando está na primeira linha dele). Não edite à mão.

A ponte com o painel fica em `http://127.0.0.1:3131` e só aceita conexões do próprio PC. Se quiser uma senha, preencha `PHINX_KEY` aqui e no `.env.local` do Crimson Dawn.

## Comandos (prefixo `>`)

Só o Mestre (`MESTRE_ID`) controla a voz. Qualquer outro leva patada.

| Comando | O que faz |
| --- | --- |
| `>help` | Ajuda (diferente para o Mestre e para os outros) |
| `>join` / `>leave` | Entra ou sai do seu canal de voz |
| `>play <link do YouTube>` | Toca o áudio do link |
| `>next` | Pula para a próxima da playlist (com crossfade) |
| `>pause` / `>resume` / `>stop` | Controla o que está tocando |
| `>volume <0-100>` | Ajusta o volume |
| `>tocando` | Diz o que está tocando |
| `>r <dados> [nome]` | Rola dados no canal, como `>r 2d20kh1+5 ataque` ou `>r 6x4d6dl1`. Lobisomem: `>r 7w2dif3`, `>r furia`. Assimilação: `>r as3+2`, `>r as3+2!`. Qualquer um pode (`>roll` e `>rolar` também) |
| `ping`, `marco`, `bumerangue` | As brincadeiras de sempre |

## Onde fica cada coisa

`phinx.js` só liga as peças. O resto está em `src/`:

| Arquivo | O que tem |
| --- | --- |
| `config.js` | Variáveis do `.env` |
| `personalidade.js` | Falas, ajuda e brincadeiras |
| `cliente.js` | Cliente do Discord e erro com código HTTP |
| `audio.js` | ffmpeg/yt-dlp por faixa e o mixer com crossfade |
| `voz.js` | Canal de voz, playlist e o que está tocando |
| `rolagens.js` | Leitura do `>r` e cartão das rolagens |
| `comandos.js` | Comandos com `>` |
| `ponte.js` | Ponte HTTP com o painel |
