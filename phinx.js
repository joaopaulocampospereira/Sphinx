/**
 * Phinx — a bot ácida do Mestre.
 *
 * Duas funções:
 *  1. Responder no Discord com comandos de prefixo ">" (educada com o Mestre, ácida com o resto).
 *  2. Tocar a playlist do Crimson Dawn no canal de voz, com crossfade, minutagem e trechos em loop.
 *     O painel fala com ela por uma ponte HTTP que só aceita conexões do próprio PC (127.0.0.1).
 *
 * Rodar:  npm install  →  copiar .env.example para .env  →  npm start
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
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
import { DiceError, rollMany } from "./dados.js";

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
  dadoRuimMestre: "Perdão, Mestre, não entendi essa rolagem",
  dadoRuimOutro: ["Nem rolar dado você sabe? Tipo `>r 1d20+3`.", "Isso aí não é dado, é desespero. Tenta `>r 1d20`."],
  critMestre: ["Um crítico digno do senhor, Mestre.", "Os dados se curvam ao senhor, Mestre."],
  falhaMestre: ["Os dados acordaram de mau humor, Mestre.", "Perdão pelos dados, Mestre. Eles serão punidos."],
  critOutro: ["Até relógio parado acerta duas vezes por dia.", "Sorte. Não se acostuma.", "Aproveita, porque não vai acontecer de novo."],
  falhaOutro: ["Nem os dados acreditam em você.", "Clássico. Previsível.", "Os dados só confirmaram o que todo mundo já sabia."],
  rolouOutro: ["Rolou. Parabéns, você sabe apertar enter.", "Medíocre, como esperado.", "Hm.", "Tanto faz, sinceramente."],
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
  "`>next` pulo para a próxima da playlist",
  "`>pause` · `>resume` · `>stop` controlo o que está tocando",
  "`>volume <0-100>` ajusto o volume",
  "`>tocando` digo o que está tocando",
  "`>r <dados> [nome]` rolo dados aqui, como `>r 2d20kh1+5 ataque` ou `>r 6x4d6dl1`",
  "  Lobisomem: `>r 7w2dif3` (7 dados, 2 de Fúria, dificuldade 3) e `>r furia`",
  "  Assimilação: `>r as3+2` (Instinto 3 + Aptidão 2), `as3+2m2` mantém 2, `as3+2!` age por Instinto",
  "Pelo Crimson Dawn, a aba Trilhas me controla direto, com saída **Discord**.",
].join("\n");

const HELP_OUTROS = [
  "**O que eu faço:** obedeço o Mestre. Só isso.",
  "`>help` mostra essa bagaça aqui.",
  "`>r 1d20+5` rolo seus dados. Pelo menos isso eu deixo.",
  "Lobisomem: `>r 7w2dif3`. Assimilação: `>r as3+2` (e `!` no fim para agir por Instinto). Se nem isso você entender, desista.",
  "Música, canal de voz e o resto? Pede pro Mestre. Se ele quiser, eu toco. Se você pedir, eu ignoro.",
].join("\n");

// ─────────────────────────── Voz: mixer com crossfade ───────────────────────────
//
// O áudio de cada faixa sai do ffmpeg como PCM (48 kHz, estéreo, 16 bits). O mixer junta as faixas
// em quadros de 20 ms, cada uma com o próprio volume e envelope de fade. Assim a faixa que sai e a
// que entra tocam juntas durante o crossfade, e um trecho em loop emenda sem buraco.

const RATE = 48000;
const FRAME = 3840; // 20 ms × 2 canais × 2 bytes
const FRAME_S = 0.02;
const MAX_BUF = FRAME * 50 * 6; // ~6 s guardados por faixa
const LOW_BUF = FRAME * 50 * 3;

const AUDIO_EXT = [".mp3", ".ogg", ".oga", ".opus", ".wav", ".flac", ".m4a", ".aac", ".webm"];
const YT_RE = /^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i;

let ytdlpOk = null;
function checkYtdlp() {
  return new Promise((resolve) => {
    const p = spawn(YTDLP, ["--version"], { stdio: "ignore" });
    p.on("error", () => resolve(false));
    p.on("exit", (code) => resolve(code === 0));
  });
}

/** Duração em segundos (arquivo pelo ffmpeg, YouTube pelo yt-dlp). null se não der para saber. */
function probeDuration(track) {
  return new Promise((resolve) => {
    let out = "";
    const p =
      track.kind === "youtube"
        ? spawn(YTDLP, ["--no-playlist", "--print", "duration", "-q", track.ref], { stdio: ["ignore", "pipe", "ignore"] })
        : spawn(ffmpegPath, ["-hide_banner", "-i", track.ref], { stdio: ["ignore", "ignore", "pipe"] });
    const stream = track.kind === "youtube" ? p.stdout : p.stderr;
    stream.on("data", (d) => (out += d));
    p.on("error", () => resolve(null));
    p.on("close", () => {
      if (track.kind === "youtube") {
        const n = Number(out.trim());
        return resolve(Number.isFinite(n) && n > 0 ? n : null);
      }
      const m = out.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      resolve(m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null);
    });
    setTimeout(() => p.kill("SIGKILL"), 15000);
  });
}

class Source {
  /** @param {{qid:string, kind:"local"|"youtube", ref:string, title:string, volume:number, loop:boolean, start?:number, end?:number}} track */
  constructor(track) {
    this.track = track;
    this.vol = Math.max(0, Math.min(1, track.volume / 100));
    this.env = 0; // envelope do fade, 0 a 1
    this.target = 1;
    this.step = 1;
    this.chunks = [];
    this.buffered = 0;
    this.frames = 0; // quadros já tocados na passada atual
    this.done = false; // não vem mais áudio
    this.procs = [];
    this.stream = null;
    this.duration = track.end != null ? track.end - (track.start ?? 0) : null;
    this.advanced = false;
    this.spawn();
    if (this.duration == null && !track.loop) probeDuration(track).then((d) => d != null && (this.duration = Math.max(0, d - (track.start ?? 0))));
  }

  get position() {
    return (this.track.start ?? 0) + this.frames * FRAME_S;
  }

  spawn() {
    const t = this.track;
    const seek = t.start ? ["-ss", String(t.start)] : [];
    const len = t.end != null ? ["-t", String(Math.max(0.05, t.end - (t.start ?? 0)))] : [];
    const out = ["-f", "s16le", "-ar", String(RATE), "-ac", "2", "pipe:1"];
    const quiet = ["-hide_banner", "-loglevel", "error"];
    let ff;
    if (t.kind === "youtube") {
      const yt = spawn(YTDLP, ["-f", "bestaudio/best", "--no-playlist", "-q", "-o", "-", t.ref], { stdio: ["ignore", "pipe", "ignore"] });
      // no áudio que chega por cano, o corte acontece depois de ler (saída)
      ff = spawn(ffmpegPath, [...quiet, "-i", "pipe:0", ...seek, ...len, ...out], { stdio: ["pipe", "pipe", "ignore"] });
      yt.stdout.pipe(ff.stdin);
      yt.on("error", (e) => console.error("[yt-dlp]", e.message));
      ff.stdin.on("error", () => {});
      this.procs.push(yt, ff);
    } else {
      ff = spawn(ffmpegPath, [...quiet, ...seek, "-i", t.ref, ...len, ...out], { stdio: ["ignore", "pipe", "ignore"] });
      this.procs.push(ff);
    }
    ff.on("error", (e) => console.error("[ffmpeg]", e.message));
    const stream = ff.stdout;
    this.stream = stream;
    stream.on("data", (c) => {
      this.chunks.push(c);
      this.buffered += c.length;
      if (this.buffered > MAX_BUF) stream.pause();
    });
    stream.on("end", () => {
      this.procs = this.procs.filter((p) => p.exitCode === null && !p.killed);
      if (this.dead) return;
      // repetição: a próxima passada já começa a decodificar enquanto o fim da atual ainda toca
      if (this.track.loop) this.spawn();
      else this.done = true;
    });
  }

  /** Um quadro de 20 ms, ou null se o áudio ainda não chegou. */
  take() {
    if (this.buffered < FRAME) {
      if (!this.done || this.buffered === 0) return null;
      // sobra do fim: completa com silêncio
      const last = Buffer.alloc(FRAME);
      Buffer.concat(this.chunks).copy(last);
      this.chunks = [];
      this.buffered = 0;
      return last;
    }
    let out;
    const head = this.chunks[0];
    if (head.length >= FRAME) {
      out = head.subarray(0, FRAME);
      if (head.length === FRAME) this.chunks.shift();
      else this.chunks[0] = head.subarray(FRAME);
    } else {
      out = Buffer.alloc(FRAME);
      let filled = 0;
      while (filled < FRAME) {
        const c = this.chunks[0];
        const n = Math.min(FRAME - filled, c.length);
        c.copy(out, filled, 0, n);
        filled += n;
        if (n === c.length) this.chunks.shift();
        else this.chunks[0] = c.subarray(n);
      }
    }
    this.buffered -= FRAME;
    this.frames++;
    if (this.track.loop && this.track.end != null && this.duration && this.frames * FRAME_S >= this.duration) this.frames = 0;
    if (this.buffered < LOW_BUF && this.stream?.isPaused()) this.stream.resume();
    return out;
  }

  get finished() {
    return this.done && this.buffered === 0;
  }

  fadeTo(target, seconds) {
    this.target = target;
    const frames = Math.max(1, Math.round(seconds / FRAME_S));
    this.step = Math.abs(target - this.env) / frames || 1;
    if (seconds <= 0) this.env = target;
  }

  kill() {
    this.dead = true;
    for (const p of this.procs) {
      try {
        p.kill("SIGKILL");
      } catch {}
    }
    this.procs = [];
    this.chunks = [];
    this.buffered = 0;
  }
}

class Mixer extends Readable {
  constructor() {
    super({ highWaterMark: FRAME * 8 });
    /** @type {Source[]} */
    this.sources = [];
    this.silent = 0;
  }

  _read() {
    const acc = new Float32Array(FRAME / 2);
    for (const s of this.sources) {
      const buf = s.take();
      // envelope anda um passo por quadro, mesmo se o áudio ainda não chegou
      if (s.env < s.target) s.env = Math.min(s.target, s.env + s.step);
      else if (s.env > s.target) s.env = Math.max(s.target, s.env - s.step);
      if (!buf) continue;
      const g = s.vol * s.env * s.env; // curva suave
      if (g === 0) continue;
      for (let i = 0; i < acc.length; i++) acc[i] += buf.readInt16LE(i * 2) * g;
    }
    const out = Buffer.allocUnsafe(FRAME);
    for (let i = 0; i < acc.length; i++) out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(acc[i]))), i * 2);
    this.push(out);

    // limpeza: faixas que terminaram o fade out ou acabaram
    for (const s of this.sources.slice()) {
      if ((s.target === 0 && s.env === 0) || s.finished) {
        s.kill();
        this.sources.splice(this.sources.indexOf(s), 1);
        if (s.finished) queueMicrotask(() => onSourceFinished(s));
      }
    }
    const cur = this.sources.find((s) => s.track.qid === playlist.currentQid && s.target > 0);
    if (cur && !cur.track.loop && !cur.advanced && cur.duration != null && cur.frames * FRAME_S >= cur.duration - playlist.fade) {
      cur.advanced = true;
      queueMicrotask(() => advance(1));
    }
    // dois segundos sem nada: desliga a saída
    this.silent = this.sources.length ? 0 : this.silent + 1;
    if (this.silent === 100) queueMicrotask(stopOutput);
  }

  destroyAll() {
    for (const s of this.sources) s.kill();
    this.sources = [];
  }
}

const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
player.on("error", (e) => console.error("[voz]", e.message));
/** @type {Mixer | null} */
let mixer = null;
let resource = null;

function ensureMixer() {
  if (mixer && player.state.status !== AudioPlayerStatus.Idle) return mixer;
  mixer?.destroyAll();
  mixer = new Mixer();
  resource = createAudioResource(mixer, { inputType: StreamType.Raw });
  player.play(resource);
  return mixer;
}

function stopOutput() {
  if (mixer && mixer.sources.length) return;
  mixer?.destroyAll();
  mixer = null;
  player.stop(true);
}

/** Playlist recebida do painel (ou do >play). */
const playlist = {
  /** @type {any[]} */ tracks: [],
  /** @type {string|null} */ currentQid: null,
  fade: 2,
  repeatList: false,
};

const currentSource = () => mixer?.sources.find((s) => s.track.qid === playlist.currentQid && s.target > 0) ?? null;

/** Troca para a faixa: a atual faz fade out enquanto a nova faz fade in. */
function playTrack(track) {
  const m = ensureMixer();
  const fade = playlist.fade;
  for (const s of m.sources) s.fadeTo(0, fade);
  const src = new Source(track);
  src.env = fade > 0 ? 0 : 1;
  src.fadeTo(1, fade);
  m.sources.push(src);
  playlist.currentQid = track.qid;
  if (player.state.status === AudioPlayerStatus.Paused) player.unpause();
}

function advance(dir) {
  const list = playlist.tracks;
  const i = list.findIndex((t) => t.qid === playlist.currentQid);
  let j = i + dir;
  if (j >= list.length || j < 0) {
    if (!playlist.repeatList || !list.length) {
      playlist.currentQid = null;
      return;
    }
    j = (j + list.length) % list.length;
  }
  playTrack(list[j]);
}

function onSourceFinished(s) {
  // acabou sem crossfade (duração desconhecida): segue a lista com fade in
  if (s.track.qid === playlist.currentQid && !s.advanced) {
    s.advanced = true;
    advance(1);
  }
}

function fadeOutAll(seconds = 0.8) {
  playlist.currentQid = null;
  for (const s of mixer?.sources ?? []) s.fadeTo(0, seconds);
}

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
  fadeOutAll(0.4);
  await new Promise((r) => setTimeout(r, 450));
  mixer?.destroyAll();
  mixer = null;
  player.stop(true);
  currentConnection()?.connection.destroy();
}

/** Valida e normaliza uma faixa vinda de fora. Lança erro com código HTTP. */
async function cleanTrack(t) {
  const kind = t.kind === "local" || t.kind === "file" ? "local" : t.kind === "youtube" ? "youtube" : null;
  if (!kind) throw Object.assign(new Error("Só toco arquivos do PC e links do YouTube."), { code: 400 });
  const ref = String(t.ref ?? "");
  if (kind === "local") {
    if (!path.isAbsolute(ref) || !AUDIO_EXT.includes(path.extname(ref).toLowerCase()) || !existsSync(ref)) {
      throw Object.assign(new Error(`Arquivo de áudio não encontrado: ${path.basename(ref)}`), { code: 400 });
    }
  } else if (!YT_RE.test(ref)) throw Object.assign(new Error("Link do YouTube inválido."), { code: 400 });
  const num = (v) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? undefined : Math.max(0, Number(v)));
  const start = num(t.start);
  let end = num(t.end);
  if (end != null && start != null && end <= start) end = undefined;
  return {
    qid: String(t.qid ?? Math.random().toString(36).slice(2)),
    kind,
    ref,
    title: String(t.title || path.basename(ref)),
    volume: Math.max(0, Math.min(100, Number(t.volume) || 80)),
    loop: !!t.loop,
    start,
    end,
  };
}

async function requireYtdlp(tracks) {
  if (!tracks.some((t) => t.kind === "youtube")) return;
  ytdlpOk ??= await checkYtdlp();
  if (!ytdlpOk) throw Object.assign(new Error("Para tocar YouTube no Discord, instale o yt-dlp (winget install yt-dlp) e reinicie a Phinx."), { code: 424 });
}

// ─────────────────────────── Discord ───────────────────────────

// ─────────────────────────── Dados ───────────────────────────
//
// A notação vem de dados.js, gerado a partir do rolador do Crimson Dawn, então o painel e o
// Discord entendem as mesmas rolagens.

const COR = { normal: 0x9b111e, crit: 0xdc143c, falha: 0x4a4446 };
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

const SIMBOLO = { s: "✦", a: "⟳", p: "▲" };

function dieText(t, d) {
  if (typeof d.sym === "string") {
    const face = d.sym ? [...d.sym].map((c) => SIMBOLO[c] ?? "?").join("") : "·";
    return d.kept ? `**${face}**` : face;
  }
  const v = t.fudge ? (d.value > 0 ? "+" : d.value < 0 ? "−" : "0") : String(num(d.value));
  const txt = `${v}${d.exploded ? "!" : ""}`;
  if (d.rerolled || !d.kept) return `~~${txt}~~`;
  const marked = d.rage ? `__${txt}__` : txt;
  if (t.count ? d.success : t.sides === 20 && d.value === 20) return `**${marked}**`;
  return marked;
}

/** "[~~3~~, **18**] + 5" */
function breakdown(r) {
  const terms = Array.isArray(r.terms) ? r.terms.slice(0, 20) : [];
  const out = terms
    .map((t, i) => {
      const sign = num(t.sign) < 0 ? " − " : i > 0 ? " + " : "";
      if (t.kind === "flat") return `${sign}${num(t.subtotal)}`;
      const dice = Array.isArray(t.dice) ? t.dice.slice(0, 60).map((d) => dieText(t, d)).join(", ") : "";
      return `${sign}[${dice}]${t.count && r.system !== "w5" ? ` = ${num(t.subtotal)} suc.` : ""}`;
    })
    .join("");
  return cut(out, 900);
}

const sucessos = (r) => r.system === "assim" || (r.expression !== "furia" && Array.isArray(r.terms) && r.terms.some((t) => t.count));

/** Embed de uma rolagem, ou de um lote de rolagens repetidas. */
function rollEmbed(rolls, quem) {
  const first = rolls[0];
  const label = typeof first.label === "string" ? first.label : "";
  const expr = cut(String(first.expression ?? ""), 200);
  if (rolls.length === 1) {
    const r = first;
    const lines = [`# ${num(r.total)}${sucessos(r) ? (num(r.total) === 1 ? " sucesso" : " sucessos") : ""}`, `\`${expr}\` ${breakdown(r)}`];
    if (r.note) lines.push(`*${cut(String(r.note), 300)}*`);
    if (r.system === "assim") lines.push("-# ✦ sucesso · ⟳ adaptação · ▲ pressão · em negrito, o que foi mantido");
    if (r.system === "w5" && r.terms?.[0]?.dice?.some((d) => d.rage) && r.expression !== "furia") lines.push("-# sublinhados: dados de Fúria");
    if (r.crit) lines.push(`**${cut(String(r.critText ?? "CRÍTICO NATURAL"), 80)}**`);
    if (r.fumble) lines.push(`**${cut(String(r.fumbleText ?? "FALHA NATURAL"), 80)}**`);
    return {
      color: r.crit ? COR.crit : r.fumble ? COR.falha : COR.normal,
      author: { name: quem },
      title: label ? cut(label, 250) : undefined,
      description: lines.join("\n"),
      footer: { text: "Crimson Dawn" },
    };
  }
  const soma = rolls.reduce((s, r) => s + num(r.total), 0);
  const lines = rolls.map((r) => `**${num(r.total)}** · ${breakdown(r)}${r.crit ? " ✦" : ""}`);
  lines.push(`soma **${soma}**`);
  return {
    color: COR.normal,
    author: { name: quem },
    title: cut(`${label ? `${label} · ` : ""}${rolls.length}× ${expr}`, 250),
    description: cut(lines.join("\n"), 4000),
    footer: { text: "Crimson Dawn" },
  };
}

/** Lê ">r 1d20 + 5 ataque": o maior começo que for uma rolagem válida vira a expressão; o resto, o nome. */
function rollFromText(text) {
  const words = text.split(/\s+/).filter(Boolean);
  let erro = null;
  for (let i = words.length; i > 0; i--) {
    try {
      const rolls = rollMany(words.slice(0, i).join(""), words.slice(i).join(" ") || undefined);
      return { rolls };
    } catch (e) {
      if (!(e instanceof DiceError)) throw e;
      if (i === 1 || !erro) erro = e.message;
    }
  }
  return { erro: erro ?? "Faltou a rolagem" };
}

async function canalDeTexto(id) {
  const ch = await client.channels.fetch(String(id)).catch(() => null);
  if (!ch || !ch.guild || !ch.isTextBased() || ch.isVoiceBased()) return null;
  const perms = ch.permissionsFor(client.user);
  return perms?.has(["ViewChannel", "SendMessages", "EmbedLinks"]) ? ch : null;
}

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

  if (["r", "roll", "rolar"].includes(comando)) {
    const { rolls, erro } = rollFromText(arg);
    if (!rolls) return void msg.reply(mestre ? `${FALAS.dadoRuimMestre}: ${erro}.` : pick(FALAS.dadoRuimOutro));
    const quem = msg.member?.displayName ?? msg.author.username;
    const r = rolls[0];
    const fala =
      rolls.length > 1
        ? mestre ? undefined : pick(FALAS.rolouOutro)
        : r.crit ? pick(mestre ? FALAS.critMestre : FALAS.critOutro)
          : r.fumble ? pick(mestre ? FALAS.falhaMestre : FALAS.falhaOutro)
            : !mestre && Math.random() < 0.35 ? pick(FALAS.rolouOutro) : undefined;
    return void msg.reply({ content: fala, embeds: [rollEmbed(rolls, quem)], allowedMentions: { parse: [], repliedUser: false } });
  }

  const deVoz = ["join", "leave", "play", "next", "pause", "resume", "stop", "volume", "tocando"];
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
        if (!YT_RE.test(arg)) return void msg.reply(FALAS.linkRuim);
        const ch = msg.member?.voice.channel;
        if (!currentConnection()) {
          if (!ch) return void msg.reply(FALAS.semCanalMestre);
          await join(ch);
        }
        const t = await cleanTrack({ kind: "youtube", ref: arg, title: arg, volume: 80 });
        await requireYtdlp([t]);
        playlist.tracks = [t];
        playTrack(t);
        return void msg.react("🩸").catch(() => {});
      }
      case "next":
        advance(1);
        return void msg.react("⏭️").catch(() => {});
      case "pause":
        player.pause();
        return void msg.react("⏸️").catch(() => {});
      case "resume":
        player.unpause();
        return void msg.react("▶️").catch(() => {});
      case "stop":
        if (!currentSource()) return void msg.reply(FALAS.nadaTocando);
        fadeOutAll();
        return void msg.reply(FALAS.parei);
      case "volume": {
        const v = Math.max(0, Math.min(100, Number(arg)));
        if (!Number.isFinite(v)) return void msg.reply("Um número de 0 a 100, Mestre.");
        const s = currentSource();
        if (s) s.vol = v / 100;
        return void msg.reply(`Volume em ${v}, Mestre.`);
      }
      case "tocando": {
        const s = currentSource();
        return void msg.reply(s ? `Tocando **${s.track.title}**, Mestre.` : FALAS.nadaTocando);
      }
      default:
        return void msg.reply(mestre ? FALAS.desconhecidoMestre : pick(FALAS.desconhecidoOutro));
    }
  } catch (e) {
    console.error(e);
    return void msg.reply(mestre ? `Perdão, Mestre, algo deu errado: ${e.message}` : "Quebrei. Culpa sua, com certeza.");
  }
});

// ─────────────────────────── Ponte com o Crimson Dawn ───────────────────────────

function status() {
  const conn = currentConnection();
  const mv = client.isReady() ? findMestreVoice() : null;
  const ch = conn ? conn.guild.channels.cache.get(conn.connection.joinConfig.channelId) : null;
  const s = currentSource();
  return {
    online: client.isReady(),
    user: client.user?.tag,
    voice: conn ? { guild: conn.guild.name, channel: ch?.name ?? "?" } : null,
    mestreVoice: mv ? { guild: mv.guild.name, channel: mv.name } : null,
    playing: s ? { qid: s.track.qid, kind: s.track.kind, title: s.track.title, position: Math.round(s.position) } : null,
    paused: player.state.status === AudioPlayerStatus.Paused,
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
  /** Canais de texto onde a Phinx pode escrever, nos servidores em que o Mestre está. */
  "GET /channels": async () => {
    if (!client.isReady()) throw Object.assign(new Error("Ainda estou acordando."), { code: 503 });
    const channels = [];
    for (const guild of client.guilds.cache.values()) {
      const mestreAqui = await guild.members.fetch(MESTRE).then(() => true, () => false);
      if (!mestreAqui) continue;
      const me = guild.members.me;
      const list = [...guild.channels.cache.values()]
        .filter((c) => c.isTextBased() && !c.isThread() && !c.isVoiceBased())
        .filter((c) => me && c.permissionsFor(me)?.has(["ViewChannel", "SendMessages", "EmbedLinks"]))
        .sort((a, b) => a.rawPosition - b.rawPosition);
      for (const c of list) channels.push({ id: c.id, name: c.name, guild: guild.name });
    }
    return { channels };
  },
  /** Mostra rolagens do painel num canal. */
  "POST /roll": async (b) => {
    if (!client.isReady()) throw Object.assign(new Error("Ainda estou acordando."), { code: 503 });
    const rolls = Array.isArray(b.rolls) ? b.rolls.filter((r) => r && typeof r === "object").slice(0, 20) : [];
    if (!rolls.length) throw Object.assign(new Error("Nenhuma rolagem para mostrar."), { code: 400 });
    const ch = await canalDeTexto(b.channelId);
    if (!ch) throw Object.assign(new Error("Não posso escrever nesse canal. Confira se ele existe e se tenho permissão de enviar mensagens e links."), { code: 403 });
    await ch.send({ embeds: [rollEmbed(rolls, "O Mestre rolou")], allowedMentions: { parse: [] } });
    return { sent: rolls.length };
  },
  "POST /join": async () => {
    if (!client.isReady()) throw Object.assign(new Error("Ainda estou acordando."), { code: 503 });
    await ensureVoice();
    return status();
  },
  "POST /leave": async () => {
    await leave();
    return status();
  },
  /** Recebe a playlist inteira. Com "play", troca para essa faixa com crossfade. */
  "POST /queue": async (b) => {
    if (b.fade !== undefined) playlist.fade = Math.max(0, Math.min(10, Number(b.fade) || 0));
    if (b.repeatList !== undefined) playlist.repeatList = !!b.repeatList;
    const raw = Array.isArray(b.tracks) ? b.tracks.slice(0, 200) : [];
    const tracks = [];
    for (const t of raw) {
      try {
        tracks.push(await cleanTrack(t));
      } catch (e) {
        if (t.qid === b.play) throw e;
      }
    }
    playlist.tracks = tracks;
    // volume e repetição editados no painel valem para a faixa que já está tocando
    const s = currentSource();
    const fresh = s && tracks.find((t) => t.qid === s.track.qid);
    if (s && fresh) {
      s.vol = fresh.volume / 100;
      s.track.loop = fresh.loop;
    }
    if (b.play) {
      const t = tracks.find((x) => x.qid === b.play);
      if (!t) throw Object.assign(new Error("Essa faixa não está na playlist."), { code: 400 });
      if (!client.isReady()) throw Object.assign(new Error("Ainda estou acordando."), { code: 503 });
      await requireYtdlp([t]);
      await ensureVoice();
      playTrack(t);
    }
    return status();
  },
  "POST /next": async () => (advance(1), status()),
  "POST /stop": async () => (fadeOutAll(), status()),
  "POST /pause": async () => (player.pause(), status()),
  "POST /resume": async () => (player.unpause(), status()),
  "POST /volume": async (b) => {
    const s = currentSource();
    if (s) s.vol = Math.max(0, Math.min(100, Number(b.volume) || 0)) / 100;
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
      if (size > 512_000) return send(413, { error: "Pedido grande demais" });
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
  await client.destroy();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

export { Mixer, Source, playlist, playTrack, advance, rollEmbed, rollFromText };
