// Voz: conexão com o canal, a playlist recebida do painel (ou do >play) e o que está tocando.
import { existsSync } from "node:fs";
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
import { AUDIO_EXT, checkYtdlp, Mixer, Source, YT_RE } from "./audio.js";
import { client, erro } from "./cliente.js";
import { MESTRE } from "./config.js";
import { caminhoDoEnvio, temEnvio } from "./envios.js";

export const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
player.on("error", (e) => console.error("[voz]", e.message));
/** @type {Mixer | null} */
let mixer = null;

export const playlist = {
  /** @type {any[]} */ tracks: [],
  /** @type {string|null} */ currentQid: null,
  fade: 2,
  repeatList: false,
};

const hooks = {
  atual: () => playlist.currentQid,
  fade: () => playlist.fade,
  acabou: onSourceFinished,
  perto: () => advance(1),
  silencio: stopOutput,
};

function ensureMixer() {
  if (mixer && player.state.status !== AudioPlayerStatus.Idle) return mixer;
  mixer?.destroyAll();
  mixer = new Mixer(hooks);
  player.play(createAudioResource(mixer, { inputType: StreamType.Raw }));
  return mixer;
}

function stopOutput() {
  if (mixer && mixer.sources.length) return;
  mixer?.destroyAll();
  mixer = null;
  player.stop(true);
}

export const currentSource = () => mixer?.sources.find((s) => s.track.qid === playlist.currentQid && s.target > 0) ?? null;

/** Troca para a faixa: a atual faz fade out enquanto a nova faz fade in. */
export function playTrack(track) {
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

export function advance(dir) {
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

export function fadeOutAll(seconds = 0.8) {
  playlist.currentQid = null;
  for (const s of mixer?.sources ?? []) s.fadeTo(0, seconds);
}

/** Canal de voz em que esta pessoa está (o Mestre, se não disser quem). */
export function findMestreVoice(discordId = MESTRE) {
  for (const g of client.guilds.cache.values()) {
    const vs = g.voiceStates.cache.get(discordId || MESTRE);
    if (vs?.channel) return vs.channel;
  }
  return null;
}

export function currentConnection() {
  for (const g of client.guilds.cache.values()) {
    const c = getVoiceConnection(g.id);
    if (c) return { connection: c, guild: g };
  }
  return null;
}

export async function join(channel) {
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

export async function leave() {
  fadeOutAll(0.4);
  await new Promise((r) => setTimeout(r, 450));
  mixer?.destroyAll();
  mixer = null;
  player.stop(true);
  currentConnection()?.connection.destroy();
}

/** Entra no canal de quem pediu (ou do Mestre), se ainda não estiver em nenhum. */
export async function ensureVoice(conta) {
  if (currentConnection()) return;
  const ch = (conta?.discordId && findMestreVoice(conta.discordId)) || findMestreVoice();
  if (!ch) throw erro(conta && !conta.mestre ? "Entre em um canal de voz primeiro." : "Entre num canal de voz primeiro, Mestre. Eu vou atrás.", 409);
  await join(ch);
}

/** Valida e normaliza uma faixa vinda de fora. Lança erro com código HTTP. */
export async function cleanTrack(t) {
  const kind = t.kind === "local" || t.kind === "file" || t.kind === "upload" ? "local" : t.kind === "youtube" ? "youtube" : null;
  if (!kind) throw erro("Só toco arquivos e links do YouTube.", 400);
  let ref = String(t.ref ?? "");
  if (t.kind === "upload") {
    // arquivo enviado pelo painel, do computador de quem usa
    const nome = ref;
    ref = caminhoDoEnvio(nome);
    if (!(await temEnvio(nome))) throw erro(`O arquivo "${String(t.title || "sem nome")}" ainda não chegou até mim.`, 400);
  } else if (kind === "local") {
    if (!path.isAbsolute(ref) || !AUDIO_EXT.includes(path.extname(ref).toLowerCase()) || !existsSync(ref)) {
      throw erro(`Arquivo de áudio não encontrado: ${path.basename(ref)}`, 400);
    }
  } else if (!YT_RE.test(ref)) throw erro("Link do YouTube inválido.", 400);
  const num = (v) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? undefined : Math.max(0, Number(v)));
  const start = num(t.start);
  let end = num(t.end);
  if (end != null && start != null && end <= start) end = undefined;
  return {
    qid: String(t.qid ?? Math.random().toString(36).slice(2)),
    kind,
    ref,
    title: String(t.title || path.basename(ref)),
    volume: Number.isFinite(Number(t.volume)) && t.volume !== null && t.volume !== "" ? Math.max(0, Math.min(100, Number(t.volume))) : 80,
    loop: !!t.loop,
    start,
    end,
  };
}

/** null enquanto não conferiu; depois, se o yt-dlp está instalado. */
let ytdlpOk = null;
export const ytdlpStatus = () => ytdlpOk;
export async function checarYtdlp() {
  ytdlpOk = await checkYtdlp();
  return ytdlpOk;
}

export async function requireYtdlp(tracks) {
  if (!tracks.some((t) => t.kind === "youtube")) return;
  if (ytdlpOk == null) await checarYtdlp();
  if (!ytdlpOk) throw erro("Para tocar YouTube no Discord, instale o yt-dlp (winget install yt-dlp) e reinicie a Phinx.", 424);
}
