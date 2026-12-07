# Phinx

A bot do Mestre, em discord.js 14. Toca as trilhas do **Crimson Dawn** no canal de voz e responde no chat: educada e próxima com o Mestre, seca e estritamente profissional com todo o resto.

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
- Quem entra no painel com outra conta também toca músicas do próprio computador no Discord: o navegador envia o arquivo para a Phinx na hora do play (e as duas próximas já vão adiantadas). Ela guarda os envios por 3 dias desde o último uso, no máximo 2 GB, em `PHINX_ENVIOS` (padrão: pasta temporária do sistema). Arquivos de até 300 MB (`PHINX_ENVIO_MAX_MB`).
- Spotify só toca no computador (o Spotify não permite transmitir pela Phinx).
- O painel manda a playlist inteira. A Phinx troca de música com crossfade, respeita início, fim e trecho em loop de cada trilha, e segue sozinha para a próxima.

### Rolagens no Discord

Na **Mesa de dados** do painel, troque para **Discord** e escolha o canal. As rolagens aparecem lá num cartão. O olho liga a rolagem secreta. A Phinx precisa de permissão para **ver o canal**, **enviar mensagens** e **inserir links** nele.

O arquivo `dados.js` é gerado a partir do rolador do Crimson Dawn (o comando está na primeira linha dele). Não edite à mão.

A ponte com o painel fica em `http://127.0.0.1:3131` e só aceita conexões do próprio PC. Se quiser uma senha, preencha `PHINX_KEY` aqui e no `.env.local` do Crimson Dawn.

### Hospedar a Phinx

Numa hospedagem, ponha `PHINX_HOST=0.0.0.0` (ela só abre a ponte assim com `PHINX_KEY` preenchida), `PAINEL_URL` com o endereço do painel, e no painel `PHINX_URL` com o endereço dela e a mesma `PHINX_KEY`. Os envios de áudio passam pelo painel, então nada muda para quem usa.

## Contas do painel

Cada pessoa com conta no Crimson Dawn pode ligar o próprio Discord a ela: no painel, menu da conta, **Vincular ao Discord** gera um código de 6 letras que vale 10 minutos. No Discord, mande `>vincular CÓDIGO` em qualquer canal onde a Phinx esteja (ela apaga a mensagem, se tiver permissão de gerenciar mensagens).

A partir daí a Phinx sabe de qual conta vem cada comando:

- No chat, as rolagens levam o nome da conta no rodapé, e os comandos de voz ficam liberados para quem tem conta vinculada.
- Pelo painel, as rolagens enviadas ao Discord saem com o nome da conta, a lista de canais mostra os servidores dessa pessoa, e o "chamar" entra no canal de voz dela.

A Phinx lê as contas em `PAINEL_URL` (padrão `http://127.0.0.1:3000`). Se o painel usar outra porta, ajuste no `.env`. Com `PHINX_KEY` preenchida aqui e no Crimson Dawn, o painel só entrega as contas para quem souber a senha; sem ela, só para pedidos do próprio PC.

## Comandos (prefixo `>`)

O Mestre (`MESTRE_ID`) manda em tudo e recebe o tratamento de sempre. Quem tem conta vinculada também usa a voz, com respostas secas e profissionais. Sem conta vinculada, só dados, `>help`, `>conta` e `>vincular`.

| Comando | O que faz |
| --- | --- |
| `>help` | Ajuda (diferente para o Mestre e para os outros) |
| `>join` / `>leave` | Entra ou sai do seu canal de voz |
| `>play <link do YouTube>` | Toca o áudio do link |
| `>next` | Pula para a próxima da playlist (com crossfade) |
| `>pause` / `>resume` / `>stop` | Controla o que está tocando |
| `>volume <0-100>` | Ajusta o volume |
| `>tocando` | Diz o que está tocando |
| `>r <dados> [nome]` | Rola dados no canal, como `>r 2d20kh1+5 ataque` ou `>r 6x4d6dl1`. Lobisomem: `>r 7w2dif3`, `>r furia`. Assimilação: `>r as3+2`, `>r as3+2!`; o cartão traz um botão por dado e quem rolou escolhe os que ficam (sem escolha em 15 minutos, ficam os melhores). Qualquer um pode (`>roll` e `>rolar` também) |
| `>vincular CÓDIGO` | Liga o Discord de quem mandou à conta do painel que gerou o código |
| `>conta` | Diz a qual conta do painel este Discord está ligado |
| `ping`, `marco`, `bumerangue` | As brincadeiras de sempre |

## Onde fica cada coisa

`phinx.js` só liga as peças. O resto está em `src/`:

| Arquivo | O que tem |
| --- | --- |
| `config.js` | Variáveis do `.env` |
| `personalidade.js` | Falas (do Mestre e formais), ajuda e brincadeiras |
| `contas.js` | Contas do painel vinculadas ao Discord |
| `cliente.js` | Cliente do Discord e erro com código HTTP |
| `audio.js` | ffmpeg/yt-dlp por faixa e o mixer com crossfade |
| `voz.js` | Canal de voz, playlist e o que está tocando |
| `rolagens.js` | Leitura do `>r` e cartão das rolagens |
| `comandos.js` | Comandos com `>` |
| `ponte.js` | Ponte HTTP com o painel |
