// Áudio: cada faixa sai do ffmpeg como PCM (48 kHz, estéreo, 16 bits). O mixer junta as faixas
// em quadros de 20 ms, cada uma com o próprio volume e envelope de fade. Assim a faixa que sai e a
// que entra tocam juntas durante o crossfade, e um trecho em loop emenda sem buraco.
import { spawn } from "node:child_process";
import { Readable } from "node:stream";
import ffmpegPath from "ffmpeg-static";
import { YTDLP } from "./config.js";

const RATE = 48000;
const FRAME = 3840; // 20 ms × 2 canais × 2 bytes
const FRAME_S = 0.02;
const MAX_BUF = FRAME * 50 * 6; // ~6 s guardados por faixa
const LOW_BUF = FRAME * 50 * 3;

export const AUDIO_EXT = [".mp3", ".ogg", ".oga", ".opus", ".wav", ".flac", ".m4a", ".aac", ".webm"];
export const YT_RE = /^https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i;

export function checkYtdlp() {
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

export class Source {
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

/**
 * Junta as faixas num só fluxo de PCM. Não sabe da lista de faixas: avisa por ganchos.
 * @param {{ atual: () => string|null, fade: () => number, acabou: (s: Source) => void, perto: (s: Source) => void, silencio: () => void }} hooks
 *   atual: qid da faixa corrente · fade: segundos de crossfade · acabou: faixa terminou sem crossfade ·
 *   perto: a faixa corrente chegou na hora do crossfade · silencio: dois segundos sem nada tocando
 */
export class Mixer extends Readable {
  constructor(hooks) {
    super({ highWaterMark: FRAME * 8 });
    this.hooks = hooks;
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
        if (s.finished) queueMicrotask(() => this.hooks.acabou(s));
      }
    }
    const qid = this.hooks.atual();
    const cur = this.sources.find((s) => s.track.qid === qid && s.target > 0);
    if (cur && !cur.track.loop && !cur.advanced && cur.duration != null && cur.frames * FRAME_S >= cur.duration - this.hooks.fade()) {
      cur.advanced = true;
      queueMicrotask(() => this.hooks.perto(cur));
    }
    // dois segundos sem nada: desliga a saída
    this.silent = this.sources.length ? 0 : this.silent + 1;
    if (this.silent === 100) queueMicrotask(this.hooks.silencio);
  }

  destroyAll() {
    for (const s of this.sources) s.kill();
    this.sources = [];
  }
}
