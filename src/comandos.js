// Comandos de prefixo ">" no Discord. Rolar dados é livre; voz e música pedem uma conta do painel vinculada.
import { YT_RE } from "./audio.js";
import { PREFIX } from "./config.js";
import { contaDe, vincular } from "./contas.js";
import { falas, HELP_MESTRE, HELP_OUTROS, isMestre, JOGOS, JOGOS_FORMAL, pick } from "./personalidade.js";
import { escolherDados } from "./escolha.js";
import { rollEmbed, rollFromText } from "./rolagens.js";
import { advance, cleanTrack, currentConnection, currentSource, fadeOutAll, join, leave, player, playlist, playTrack, requireYtdlp } from "./voz.js";

const VOZ = ["join", "leave", "play", "next", "pause", "resume", "stop", "volume", "tocando"];
const quieto = { allowedMentions: { parse: [], repliedUser: false } };

export async function onMessage(msg) {
  if (msg.author.bot) return;
  const mestre = isMestre(msg.author.id);
  const f = falas(mestre);
  const texto = msg.content.trim();
  const jogo = texto.toLowerCase();

  if (JOGOS[jogo]) return void msg.reply(mestre ? JOGOS[jogo] : JOGOS_FORMAL[jogo]);
  if (!texto.startsWith(PREFIX)) return;

  const [cmd, ...rest] = texto.slice(PREFIX.length).trim().split(/\s+/);
  const arg = rest.join(" ");
  const comando = (cmd ?? "").toLowerCase();
  const reply = (content) => msg.reply({ content, ...quieto });

  if (comando === "help") return void reply(mestre ? HELP_MESTRE : HELP_OUTROS);

  if (comando === "vincular") {
    if (!/^[a-z0-9]{6}$/i.test(arg)) return void reply(f.vinculoUso);
    // o código é de uso único; apaga a mensagem para ninguém copiar, se tiver permissão
    msg.delete().catch(() => {});
    try {
      const nome = await vincular(arg.toUpperCase(), msg.author.id);
      return void msg.channel.send({ content: `<@${msg.author.id}> ${f.vinculado(nome)}`, allowedMentions: { users: [msg.author.id] } });
    } catch (e) {
      return void msg.channel.send({ content: `<@${msg.author.id}> ${f.vinculoRuim(e.message)}`, allowedMentions: { users: [msg.author.id] } });
    }
  }

  const conta = await contaDe(msg.author.id);
  if (comando === "conta") return void reply(f.conta(conta));

  if (["r", "roll", "rolar"].includes(comando)) {
    const { rolls, erro } = rollFromText(arg);
    if (!rolls) return void reply(f.dadoRuim(erro));
    const quem = msg.member?.displayName ?? msg.author.username;
    const r = rolls[0];
    if (rolls.length === 1 && r.system === "assim") return void escolherDados(msg, r, quem, conta);
    const fala = rolls.length === 1 ? (r.crit ? pick(f.crit) : r.fumble ? pick(f.falha) : undefined) : undefined;
    return void msg.reply({ content: fala, embeds: [rollEmbed(rolls, quem, conta)], ...quieto });
  }

  if (VOZ.includes(comando) && !mestre && !conta) return void reply(f.semConta);

  try {
    switch (comando) {
      case "join": {
        const ch = msg.member?.voice.channel;
        if (!ch) return void reply(f.semCanal);
        await join(ch);
        return void reply(f.entrei);
      }
      case "leave": {
        if (!currentConnection()) return void reply(f.naoEstou);
        await leave();
        return void reply(f.sai);
      }
      case "play": {
        if (!YT_RE.test(arg)) return void reply(f.linkRuim);
        const ch = msg.member?.voice.channel;
        if (!currentConnection()) {
          if (!ch) return void reply(f.semCanal);
          await join(ch);
        }
        const t = await cleanTrack({ kind: "youtube", ref: arg, title: arg, volume: 80 });
        await requireYtdlp([t]);
        playlist.tracks = [t];
        playTrack(t);
        return void msg.react(mestre ? "🩸" : "✅").catch(() => {});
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
        if (!currentSource()) return void reply(f.nadaTocando);
        fadeOutAll();
        return void reply(f.parei);
      case "volume": {
        const v = Number(arg);
        if (!arg || !Number.isFinite(v)) return void reply(f.volumeRuim);
        const vol = Math.max(0, Math.min(100, v));
        const s = currentSource();
        if (s) s.vol = vol / 100;
        return void reply(f.volume(vol));
      }
      case "tocando": {
        const s = currentSource();
        return void reply(s ? f.tocando(s.track.title) : f.nadaTocando);
      }
      default:
        return void reply(f.desconhecido);
    }
  } catch (e) {
    console.error(e);
    return void reply(f.erro(e.message));
  }
}
