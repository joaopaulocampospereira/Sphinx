// Ponte HTTP com o Crimson Dawn. Escuta só em 127.0.0.1; com PHINX_KEY, exige a senha no cabeçalho.
import http from "node:http";
import { AudioPlayerStatus } from "@discordjs/voice";
import { client, erro, exigirPronta } from "./cliente.js";
import { KEY, MESTRE, PORT } from "./config.js";
import { canalDeTexto, rollEmbed } from "./rolagens.js";
import { advance, cleanTrack, currentConnection, currentSource, ensureVoice, fadeOutAll, findMestreVoice, leave, player, playlist, playTrack, requireYtdlp, ytdlpStatus } from "./voz.js";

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
    ytdlp: ytdlpStatus(),
  };
}

const routes = {
  "GET /status": async () => status(),
  /** Canais de texto onde a Phinx pode escrever, nos servidores em que o Mestre está. */
  "GET /channels": async () => {
    exigirPronta();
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
    exigirPronta();
    const rolls = Array.isArray(b.rolls) ? b.rolls.filter((r) => r && typeof r === "object").slice(0, 20) : [];
    if (!rolls.length) throw erro("Nenhuma rolagem para mostrar.", 400);
    const ch = await canalDeTexto(b.channelId);
    if (!ch) throw erro("Não posso escrever nesse canal. Confira se ele existe e se tenho permissão de enviar mensagens e links.", 403);
    await ch.send({ embeds: [rollEmbed(rolls, "O Mestre rolou")], allowedMentions: { parse: [] } });
    return { sent: rolls.length };
  },
  "POST /join": async () => {
    exigirPronta();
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
      if (!t) throw erro("Essa faixa não está na playlist.", 400);
      exigirPronta();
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

export function abrirPonte() {
  server.listen(PORT, "127.0.0.1", () => console.log(`Ponte com o Crimson Dawn em http://127.0.0.1:${PORT}`));
}
