/**
 * Phinx — a bot do Mestre.
 *
 * Duas funções:
 *  1. Responder no Discord com comandos de prefixo ">" (educada com o Mestre, seca e profissional com o resto).
 *  2. Tocar a playlist do Crimson Dawn no canal de voz, com crossfade, minutagem e trechos em loop.
 *     O painel fala com ela por uma ponte HTTP que só aceita conexões do próprio PC (127.0.0.1).
 *
 * Código em src/: config, personalidade (falas), audio (ffmpeg e mixer), voz (canal e playlist),
 * rolagens (embeds de dados), escolha (botões para manter dados na Assimilação), contas (contas do painel vinculadas), comandos (">") e ponte (HTTP com o painel).
 *
 * Rodar:  npm install  →  copiar .env.example para .env  →  npm start
 */
import { ActivityType, Events } from "discord.js";
import { client } from "./src/cliente.js";
import { onMessage } from "./src/comandos.js";
import { onEscolha } from "./src/escolha.js";
import { TOKEN } from "./src/config.js";
import { FALAS } from "./src/personalidade.js";
import { abrirPonte } from "./src/ponte.js";
import { checarYtdlp, leave } from "./src/voz.js";

client.once(Events.ClientReady, (c) => {
  console.log(`${FALAS.pronta} (${c.user.tag})`);
  c.user.setActivity("o Mestre", { type: ActivityType.Listening });
});
client.on(Events.MessageCreate, onMessage);
client.on(Events.InteractionCreate, onEscolha);

abrirPonte();

checarYtdlp().then((ok) => {
  if (!ok) console.log("yt-dlp não encontrado: arquivos do PC tocam, links do YouTube no Discord não.");
});

if (!TOKEN) {
  console.error("Falta o DISCORD_TOKEN no arquivo .env. Copie o .env.example para .env e cole o token do bot.");
} else {
  client.login(TOKEN).catch((e) => console.error("Não consegui entrar no Discord:", e.message));
}

const shutdown = async () => {
  await leave().catch(() => {});
  await client.destroy();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
