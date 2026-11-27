// Comandos de prefixo ">" no Discord. Rolar dados é livre; voz e música só para o Mestre.
import { YT_RE } from "./audio.js";
import { PREFIX } from "./config.js";
import { FALAS, HELP_MESTRE, HELP_OUTROS, isMestre, JOGOS, pick } from "./personalidade.js";
import { rollEmbed, rollFromText } from "./rolagens.js";
import { advance, cleanTrack, currentConnection, currentSource, fadeOutAll, join, leave, player, playlist, playTrack, requireYtdlp } from "./voz.js";

const VOZ = ["join", "leave", "play", "next", "pause", "resume", "stop", "volume", "tocando"];

export async function onMessage(msg) {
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

  if (VOZ.includes(comando) && !mestre) return void msg.reply(pick(FALAS.semPermissao));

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
}
