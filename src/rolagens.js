// Rolagens: a notação vem de dados.js, gerado a partir do rolador do Crimson Dawn, então o painel e o
// Discord entendem as mesmas rolagens. Aqui só se monta o embed e se lê o texto do ">r".
import { DiceError, rollMany } from "../dados.js";
import { client } from "./cliente.js";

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

const rodape = (conta) => ({ text: conta ? `Crimson Dawn · conta ${cut(String(conta), 60)}` : "Crimson Dawn" });

/** Embed de uma rolagem, ou de um lote de rolagens repetidas. "conta" é o nome da conta do painel, se houver. */
export function rollEmbed(rolls, quem, conta) {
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
      footer: rodape(conta),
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
    footer: rodape(conta),
  };
}

/** Lê ">r 1d20 + 5 ataque": o maior começo que for uma rolagem válida vira a expressão; o resto, o nome. */
export function rollFromText(text) {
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

/** Canal de texto onde a Phinx pode mandar embeds, ou null. */
export async function canalDeTexto(id) {
  const ch = await client.channels.fetch(String(id)).catch(() => null);
  if (!ch || !ch.guild || !ch.isTextBased() || ch.isVoiceBased()) return null;
  const perms = ch.permissionsFor(client.user);
  return perms?.has(["ViewChannel", "SendMessages", "EmbedLinks"]) ? ch : null;
}
