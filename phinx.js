/**
 * Phinx — a bot ácida do Mestre.
 *
 * Duas funções:
 *  1. Responder no Discord com comandos de prefixo ">" (educada com o Mestre, ácida com o resto).
 *  2. Tocar as trilhas do Crimson Dawn no canal de voz. O painel fala com ela por uma ponte HTTP
 *     que só aceita conexões do próprio PC (127.0.0.1).
 *
 * Rodar:  npm install  →  copiar .env.example para .env  →  npm start
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
} from "@discordjs/voice";
import { ActivityType, Client, Events, GatewayIntentBits } from "discord.js";
import ffmpegPath from "ffmpeg-static";

const TOKEN = process.env.DISCORD_TOKEN?.trim();
const MESTRE = process.env.MESTRE_ID?.trim() || "390612539043741696";
const PORT = Number(process.env.PHINX_PORT) || 3131;
const KEY = process.env.PHINX_KEY?.trim() || "";
const YTDLP = process.env.YTDLP_PATH?.trim() || "yt-dlp";
const PREFIX = ">";

// ─────────────────────────── Personalidade ───────────────────────────

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const isMestre = (id) => id === MESTRE;

const FALAS = {
  pronta: "Estou pronta para servi-lo, Mestre.",
  naoBrinco: ["Não to afim de brincar com você.", "Vai brincar com outro bot.", "Não."],
  semPermissao: [
    "Você não manda em mim. Só o Mestre manda.",
    "Quem você pensa que é pra me dar ordem?",
    "Engraçado você achando que eu ia te obedecer.",
    "Pede pro Mestre. Talvez ele tenha paciência com você. Eu não tenho.",
  ],
  semCanalMestre: "Desculpe, Mestre, mas você poderia entrar em um canal de áudio, por favor?",
  semCanalOutro: "Você tem que estar num canal de áudio pra eu entrar, sua anta.",
  entrei: "Cheguei, Mestre. Pode mandar a trilha.",
  sai: "Me retiro, Mestre.",
  naoEstou: ["Sair pra onde, criatura? Eu nem to na conversa.", "Eu nem to aí, gênio."],
  naoEstouMestre: "Desculpe, Mestre, mas eu não estou em sua conversa.",
  parei: "Silêncio, como pedido, Mestre.",
  nadaTocando: "Perdão, Mestre, mas eu não estou tocando nada.",
  linkRuim: "Perdão, Mestre, mas preciso de um link do YouTube ou do nome de um arquivo.",
  desconhecidoMestre: "Perdão, Mestre, mas eu não conheço esse comando. Use **>help** e eu te lembro do que sei fazer.",
  desconhecidoOutro: [
    "Quer me pedir as coisas e nem sabe como. Usa **>help** e deixa de ser burro.",
    "Esse comando só existe na sua cabeça. **>help**, anda.",
  ],
};

const HELP_MESTRE = [
  "**Comandos, Mestre:**",
  "`>join` entro no seu canal de voz",
  "`>leave` saio do canal",
  "`>play <link do YouTube>` toco o áudio do link",
  "`>pause` · `>resume` · `>stop` controlo o que está tocando",
  "`>volume <0-100>` ajusto o volume",
  "`>tocando` digo o que está tocando",
  "Pelo Crimson Dawn, a aba Trilhas me controla direto, com saída **Discord**.",
].join("\n");

const HELP_OUTROS = [
  "**O que eu faço:** obedeço o Mestre. Só isso.",
  "`>help` mostra essa bagaça aqui.",
  "Música, canal de voz e o resto? Pede pro Mestre. Se ele quiser, eu toco. Se você pedir, eu ignoro.",
].join("\n");

// ─────────────────────────── Voz ───────────────────────────

const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
/** @type {{ kind: "file"|"local"|"youtube", ref: string, title: string, volume: number, loop: boolean } | null} */
let current = null;
let resource = null;
let procs = [];
let ytdlpOk = null;

function killProcs() {
  for (const p of procs) {
    try {
      p.kill("SIGKILL");
    } catch {}
  }
  procs = [];
}

/** Áudio cru (PCM 48 kHz estéreo) saindo do ffmpeg, vindo de um arquivo ou do yt-dlp. */
function makeStream(track) {
  const ffArgs = ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-f", "s16le", "-ar", "48000", "-ac", "2", "pipe:1"];
  if (track.kind === "youtube") {
    const yt = spawn(YTDLP, ["-f", "bestaudio/best", "--no-playlist", "-q", "-o", "-", track.ref], { stdio: ["ignore", "pipe", "pipe"] });
    const ff = spawn(ffmpegPath, ffArgs, { stdio: ["pipe", "pipe", "pipe"] });
    yt.stdout.pipe(ff.stdin);
    yt.on("error", (e) => console.error("[yt-dlp]", e.message));
    ff.stdin.on("error", () => {});
    procs = [yt, ff];
    return ff.stdout;
  }
  const args = ffArgs.slice();
  args[args.indexOf("pipe:0")] = track.ref;
  const ff = spawn(ffmpegPath, args, { stdio: ["ignore", "pipe", "pipe"] });
  procs = [ff];
  return ff.stdout;
}

function startTrack(track) {
  killProcs();
  const stream = makeStream(track);
  resource = createAudioResource(stream, { inputType: StreamType.Raw, inlineVolume: true });
  resource.volume?.setVolume(Math.max(0, Math.min(1, track.volume / 100)));
  player.play(resource);
  current = track;
}

/** Diminui o volume aos poucos antes de trocar ou parar, para não cortar seco. */
async function fadeOut(ms = 700) {
  const v = resource?.volume;
  if (!v || player.state.status !== AudioPlayerStatus.Playing) return;
  const from = v.volume;
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    v.setVolume(from * (1 - i / steps));
    await new Promise((r) => setTimeout(r, ms / steps));
  }
}

player.on(AudioPlayerStatus.Idle, () => {
  if (current?.loop) startTrack(current);
  else {
    current = null;
    killProcs();
  }
});
player.on("error", (e) => console.error("[voz]", e.message));

function findMestreVoice() {
  for (const g of client.guilds.cache.values()) {
    const vs = g.voiceStates.cache.get(MESTRE);
    if (vs?.channel) return vs.channel;
  }
  return null;
}

function currentConnection() {
  for (const g of client.guilds.cache.values()) {
    const c = getVoiceConnection(g.id);
    if (c) return { connection: c, guild: g };
  }
  return null;
}

async function join(channel) {
  const conn = joinVoiceChannel({
    channelId: channel.id,
    guildId: channel.guild.id,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: true,
  });
  await entersState(conn, VoiceConnectionStatus.Ready, 15_000);
  conn.subscribe(player);
  return conn;
}

async function leave() {
  await fadeOut(400);
  current = null;
  player.stop(true);
  killProcs();
  currentConnection()?.connection.destroy();
}

function checkYtdlp() {
  return new Promise((resolve) => {
    const p = spawn(YTDLP, ["--version"], { stdio: "ignore" });
    p.on("error", () => resolve(false));
    p.on("exit", (code) => resolve(code === 0));
  });
}

// ─────────────────────────── Discord ───────────────────────────

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

client.once(Events.ClientReady, (c) => {
  console.log(`${FALAS.pronta} (${c.user.tag})`);
  c.user.setActivity("o Mestre", { type: ActivityType.Listening });
});

const JOGOS = { ping: "pong!", marco: "polo!", bumerangue: "eugnaremub!" };

client.on(Events.MessageCreate, async (msg) => {
  if (msg.author.bot) return;
  const mestre = isMestre(msg.author.id);
  const texto = msg.content.trim();

  if (JOGOS[texto.toLowerCase()]) return void msg.reply(mestre ? JOGOS[texto.toLowerCase()] : pick(FALAS.naoBrinco));
  if (!texto.startsWith(PREFIX)) return;

  const [cmd, ...rest] = texto.slice(PREFIX.length).trim().split(/\s+/);
  const arg = rest.join(" ");
  const comando = (cmd ?? "").toLowerCase();

  if (comando === "help") return void msg.reply(mestre ? HELP_MESTRE : HELP_OUTROS);

  const deVoz = ["join", "leave", "play", "pause", "resume", "stop", "volume", "tocando"];
  if (deVoz.includes(comando) && !mestre) return void msg.reply(pick(FALAS.semPermissao));

  try {
    switch (comando) {
      case "join": {
        const ch = msg.member?.voice.channel;
        if (!ch) return void msg.reply(FALAS.semCanalMestre);
        await join(ch);
        return void msg.reply(FALAS.entrei);
      }
      case "leave": {
        if (!currentConnection()) return void msg.reply(FALAS.naoEstouMestre);
        await leave();
        return void msg.reply(FALAS.sai);
      }
      case "play": {
        if (!/^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(arg)) return void msg.reply(FALAS.linkRuim);
        const ch = msg.member?.voice.channel;
        if (!currentConnection()) {
          if (!ch) return void msg.reply(FALAS.semCanalMestre);
          await join(ch);
        }
        await fadeOut();
        startTrack({ kind: "youtube", ref: arg, title: arg, volume: 80, loop: false });
        return void msg.react("🩸").catch(() => {});
      }
      case "pause":
        player.pause();
        return void msg.react("⏸️").catch(() => {});
      case "resume":
        player.unpause();
        return void msg.react("▶️").catch(() => {});
      case "stop":
        if (!current) return void msg.reply(FALAS.nadaTocando);
        await fadeOut();
        current = null;
        player.stop(true);
        killProcs();
        return void msg.reply(FALAS.parei);
      case "volume": {
        const v = Math.max(0, Math.min(100, Number(arg)));
        if (!Number.isFinite(v)) return void msg.reply("Um número de 0 a 100, Mestre.");
        if (current) current.volume = v;
        resource?.volume?.setVolume(v / 100);
        return void msg.reply(`Volume em ${v}, Mestre.`);
      }
      case "tocando":
        return void msg.reply(current ? `Tocando **${current.title}**, Mestre.` : FALAS.nadaTocando);
      default:
        return void msg.reply(mestre ? FALAS.desconhecidoMestre : pick(FALAS.desconhecidoOutro));
    }
  } catch (e) {
    console.error(e);
    return void msg.reply(mestre ? "Perdão, Mestre, algo deu errado. O erro está no terminal." : "Quebrei. Culpa sua, com certeza.");
  }
});

// ─────────────────────────── Ponte com o Crimson Dawn ───────────────────────────

const AUDIO_EXT = [".mp3", ".ogg", ".oga", ".opus", ".wav", ".flac", ".m4a", ".aac", ".webm"];

function status() {
  const conn = currentConnection();
  const mv = client.isReady() ? findMestreVoice() : null;
  const ch = conn ? conn.guild.channels.cache.get(conn.connection.joinConfig.channelId) : null;
  return {
    online: client.isReady(),
    user: client.user?.tag,
    voice: conn ? { guild: conn.guild.name, channel: ch?.name ?? "?" } : null,
    mestreVoice: mv ? { guild: mv.guild.name, channel: mv.name } : null,
    playing: current ? { kind: current.kind, title: current.title } : null,
    paused: player.state.status === AudioPlayerStatus.Paused,
    volume: current?.volume ?? null,
    ytdlp: ytdlpOk,
  };
}

async function ensureVoice() {
  if (currentConnection()) return;
  const ch = findMestreVoice();
  if (!ch) throw Object.assign(new Error("Entre num canal de voz primeiro, Mestre. Eu vou atrás."), { code: 409 });
  await join(ch);
}

const routes = {
  "GET /status": async () => status(),
  "POST /join": async () => {
    if (!client.isReady()) throw Object.assign(new Error("Ainda estou acordando."), { code: 503 });
    await ensureVoice();
    return status();
  },
  "POST /leave": async () => {
    await leave();
    return status();
  },
  "POST /play": async (b) => {
    if (!client.isReady()) throw Object.assign(new Error("Ainda estou acordando."), { code: 503 });
    const kind = b.kind === "local" || b.kind === "file" ? "local" : b.kind === "youtube" ? "youtube" : null;
    if (!kind) throw Object.assign(new Error("Só toco arquivos do PC e links do YouTube."), { code: 400 });
    const ref = String(b.ref ?? "");
    if (kind === "local") {
      if (!path.isAbsolute(ref) || !AUDIO_EXT.includes(path.extname(ref).toLowerCase()) || !existsSync(ref)) {
        throw Object.assign(new Error("Arquivo de áudio não encontrado."), { code: 400 });
      }
    } else {
      if (!/^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(ref)) throw Object.assign(new Error("Link do YouTube inválido."), { code: 400 });
      ytdlpOk ??= await checkYtdlp();
      if (!ytdlpOk) throw Object.assign(new Error("Para tocar YouTube no Discord, instale o yt-dlp (winget install yt-dlp) e reinicie a Phinx."), { code: 424 });
    }
    await ensureVoice();
    await fadeOut();
    startTrack({ kind, ref, title: String(b.title || path.basename(ref)), volume: Number(b.volume) || 80, loop: !!b.loop });
    return status();
  },
  "POST /stop": async () => {
    await fadeOut();
    current = null;
    player.stop(true);
    killProcs();
    return status();
  },
  "POST /pause": async () => (player.pause(), status()),
  "POST /resume": async () => (player.unpause(), status()),
  "POST /volume": async (b) => {
    const v = Math.max(0, Math.min(100, Number(b.volume) || 0));
    if (current) current.volume = v;
    resource?.volume?.setVolume(v / 100);
    return status();
  },
};

const server = http.createServer(async (req, res) => {
  const send = (code, data) => {
    res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
  };
  if (KEY && req.headers["x-phinx-key"] !== KEY) return send(401, { error: "Senha da ponte errada (PHINX_KEY)." });
  const route = routes[`${req.method} ${req.url?.split("?")[0]}`];
  if (!route) return send(404, { error: "Rota desconhecida" });
  let body = {};
  if (req.method === "POST") {
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > 64_000) return send(413, { error: "Pedido grande demais" });
      chunks.push(c);
    }
    try {
      body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
    } catch {
      return send(400, { error: "JSON inválido" });
    }
  }
  try {
    send(200, { ok: true, ...(await route(body)) });
  } catch (e) {
    send(e.code && e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message ?? "Erro", ...status() });
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`Ponte com o Crimson Dawn em http://127.0.0.1:${PORT}`));

// ─────────────────────────── Início ───────────────────────────

checkYtdlp().then((ok) => {
  ytdlpOk = ok;
  if (!ok) console.log("yt-dlp não encontrado: arquivos do PC tocam, links do YouTube no Discord não.");
});

if (!TOKEN) {
  console.error("Falta o DISCORD_TOKEN no arquivo .env. Copie o .env.example para .env e cole o token do bot.");
} else {
  client.login(TOKEN).catch((e) => console.error("Não consegui entrar no Discord:", e.message));
}

const shutdown = async () => {
  await leave().catch(() => {});
  killProcs();
  await client.destroy();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
