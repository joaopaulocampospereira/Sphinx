// Ponte HTTP com o Crimson Dawn. Escuta em 127.0.0.1 (ou PHINX_HOST); com PHINX_KEY, exige a senha no cabeçalho.
import http from "node:http";
import { AudioPlayerStatus } from "@discordjs/voice";
import { client, erro, exigirPronta } from "./cliente.js";
import { HOST, KEY, MESTRE, PORT } from "./config.js";
import { contaDoPedido } from "./contas.js";
import { limparEnvios, receberEnvio, temEnvio } from "./envios.js";
import { canalDeTexto, rollEmbed } from "./rolagens.js";
import { advance, cleanTrack, currentConnection, currentSource, ensureVoice, fadeOutAll, findMestreVoice, leave, player, playlist, playTrack, requireYtdlp, ytdlpStatus } from "./voz.js";

function status(conta) {
  const conn = currentConnection();
  const mv = client.isReady() ? (conta?.discordId && findMestreVoice(conta.discordId)) || findMestreVoice() : null;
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
  "GET /status": async (_b, conta) => status(conta),
  /** Canais de texto onde a Phinx pode escrever, nos servidores de quem pediu (ou do Mestre, sem Discord vinculado). */
  "GET /channels": async (_b, conta) => {
    exigirPronta();
    const channels = [];
    for (const guild of client.guilds.cache.values()) {
      const mestreAqui = await guild.members.fetch(conta.discordId || MESTRE).then(() => true, () => false);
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
  "POST /roll": async (b, conta) => {
    exigirPronta();
    const rolls = Array.isArray(b.rolls) ? b.rolls.filter((r) => r && typeof r === "object").slice(0, 20) : [];
    if (!rolls.length) throw erro("Nenhuma rolagem para mostrar.", 400);
    const ch = await canalDeTexto(b.channelId);
    if (!ch) throw erro("Não posso escrever nesse canal. Confira se ele existe e se tenho permissão de enviar mensagens e links.", 403);
    const quem = conta.mestre ? "O Mestre rolou" : `${conta.nome} rolou`;
    await ch.send({ embeds: [rollEmbed(rolls, quem, conta.mestre ? null : conta.nome)], allowedMentions: { parse: [] } });
    return { sent: rolls.length };
  },
  "POST /join": async (_b, conta) => {
    exigirPronta();
    await ensureVoice(conta);
    return status(conta);
  },
  "POST /leave": async (_b, conta) => {
    await leave();
    return status(conta);
  },
  /** Recebe a playlist inteira. Com "play", troca para essa faixa com crossfade. */
  "POST /queue": async (b, conta) => {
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
      await ensureVoice(conta);
      playTrack(t);
    }
    return status(conta);
  },
  "POST /next": async (_b, conta) => (advance(1), status(conta)),
  "POST /stop": async (_b, conta) => (fadeOutAll(), status(conta)),
  "POST /pause": async (_b, conta) => (player.pause(), status(conta)),
  "POST /resume": async (_b, conta) => (player.unpause(), status(conta)),
  "POST /volume": async (b, conta) => {
    const s = currentSource();
    if (s) s.vol = Math.max(0, Math.min(100, Number(b.volume) || 0)) / 100;
    return status(conta);
  },
};

const server = http.createServer(async (req, res) => {
  const send = (code, data) => {
    res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
  };
  if (KEY && req.headers["x-phinx-key"] !== KEY) return send(401, { error: "Senha da ponte errada (PHINX_KEY)." });
  const url = new URL(req.url ?? "/", "http://phinx");
  // envio de áudio: o corpo é o próprio arquivo, sem JSON (o nome vem pronto do painel)
  if (url.pathname === "/envio") {
    try {
      if (req.method === "GET") return send(200, { ok: true, tem: await temEnvio(url.searchParams.get("nome")) });
      if (req.method === "POST") return send(200, { ok: true, ...(await receberEnvio(req, req.headers["x-envio-nome"])) });
    } catch (e) {
      return send(e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message ?? "Erro" });
    }
  }
  const route = routes[`${req.method} ${url.pathname}`];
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
  const conta = contaDoPedido(req);
  try {
    send(200, { ok: true, ...(await route(body, conta)) });
  } catch (e) {
    send(e.code && e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message ?? "Erro", ...status(conta) });
  }
});

export function abrirPonte() {
  const local = ["127.0.0.1", "localhost", "::1"].includes(HOST);
  if (!local && !KEY) {
    console.error(`PHINX_HOST=${HOST} abre a ponte para fora do PC. Preencha PHINX_KEY antes (e a mesma no painel).`);
    return;
  }
  server.listen(PORT, HOST, () => console.log(`Ponte com o Crimson Dawn em http://${HOST}:${PORT}`));
  void limparEnvios();
  setInterval(() => void limparEnvios(), 3600_000).unref();
}
