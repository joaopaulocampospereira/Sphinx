// Assimilação no chat: o cartão mostra os dados rolados e quem rolou escolhe pelos botões quais ficam.
import { recountAssim } from "../dados.js";
import { falas, isMestre } from "./personalidade.js";
import { rollEmbed } from "./rolagens.js";

const PRAZO = Number(process.env.PHINX_PRAZO_ESCOLHA) || 15 * 60 * 1000;
const SIMBOLO = { s: "✦", a: "⟳", p: "▲" };
const pendentes = new Map();

const dados = (r) => r.terms.flatMap((t, ti) => t.dice.map((d, di) => ({ d, ti, di, sides: t.sides })));
const mantidos = (r) => dados(r).filter((x) => x.d.kept).length;
const face = (sym) => (sym ? [...sym].map((c) => SIMBOLO[c]).join("") : "·");
const conta = (sym, c) => [...(sym ?? "")].filter((x) => x === c).length;
const nota = (sym) => conta(sym, "s") * 100 - conta(sym, "p") * 10 + conta(sym, "a");

function cartaoPendente(p) {
  const { r } = p;
  const pick = r.pick ?? 1;
  const syms = dados(r).filter((x) => x.d.kept).map((x) => x.d.sym ?? "").join("");
  return {
    color: 0xc9a227,
    author: { name: p.quem },
    title: r.label ? String(r.label).slice(0, 250) : undefined,
    description: [
      `\`${r.expression}\` · escolha ${pick === 1 ? "o dado que fica" : `os ${pick} dados que ficam`} (${mantidos(r)}/${pick})`,
      `✦ ${conta(syms, "s")}  ⟳ ${conta(syms, "a")}  ▲ ${conta(syms, "p")}`,
      "-# ✦ sucesso · ⟳ adaptação · ▲ pressão",
    ].join("\n"),
    footer: { text: p.conta ? `Crimson Dawn · conta ${p.conta}` : "Crimson Dawn" },
  };
}

function botoes(p) {
  const { r, id } = p;
  const linhas = [];
  dados(r).forEach(({ d, ti, di, sides }, i) => {
    if (i % 5 === 0) linhas.push({ type: 1, components: [] });
    linhas.at(-1).components.push({ type: 2, custom_id: `as:${id}:${ti}:${di}`, style: d.kept ? 1 : 2, label: `${face(d.sym)} d${sides}` });
  });
  linhas.push({
    type: 1,
    components: [
      { type: 2, custom_id: `as:${id}:ok`, style: 3, label: "Confirmar", disabled: mantidos(r) !== (r.pick ?? 1) },
      { type: 2, custom_id: `as:${id}:x`, style: 4, label: "Descartar" },
    ],
  });
  return linhas;
}

const tela = (p) => ({ embeds: [cartaoPendente(p)], components: botoes(p) });
const final = (p, extra) => {
  const e = rollEmbed([recountAssim(p.r)], p.quem, p.conta);
  if (extra) e.description += `\n-# ${extra}`;
  return { content: null, embeds: [e], components: [] };
};

/** Manda o cartão de escolha para uma rolagem de Assimilação feita com ">r". */
export async function escolherDados(msg, rolagem, quem, contaNome) {
  const r = { ...rolagem, terms: rolagem.terms.map((t) => ({ ...t, dice: t.dice.map((d) => ({ ...d, kept: false })) })) };
  const p = { id: r.id, r, autor: msg.author.id, quem, conta: contaNome };
  // 20 dados no máximo (4 linhas de 5), a última linha é dos botões de confirmar
  if (dados(r).length > 20) return void msg.reply({ embeds: [rollEmbed([rolagem], quem, contaNome)], allowedMentions: { parse: [], repliedUser: false } });
  pendentes.set(p.id, p);
  p.msg = await msg.reply({ ...tela(p), allowedMentions: { parse: [], repliedUser: false } });
  // sem escolha a tempo, ficam os melhores dados
  p.timer = setTimeout(() => {
    if (!pendentes.delete(p.id)) return;
    const best = dados(p.r).sort((a, b) => nota(b.d.sym) - nota(a.d.sym)).slice(0, p.r.pick ?? 1).map((x) => x.d);
    for (const x of dados(p.r)) x.d.kept = best.includes(x.d);
    p.msg.edit(final(p, "Escolha automática: o prazo de 15 minutos acabou.")).catch(() => {});
  }, PRAZO);
}

export async function onEscolha(i) {
  if (!i.isButton() || !i.customId.startsWith("as:")) return;
  const [, id, a, b] = i.customId.split(":");
  const f = falas(isMestre(i.user.id));
  const p = pendentes.get(id);
  if (!p) return void i.reply({ content: f.escolhaFechada, flags: 64 }).catch(() => {});
  if (i.user.id !== p.autor) return void i.reply({ content: f.escolhaAlheia, flags: 64 }).catch(() => {});

  if (a === "ok" || a === "x") {
    if (a === "ok" && mantidos(p.r) !== (p.r.pick ?? 1)) return void i.deferUpdate().catch(() => {});
    pendentes.delete(id);
    clearTimeout(p.timer);
    const fim = a === "ok" ? final(p) : { content: null, embeds: [{ ...cartaoPendente(p), description: "Rolagem descartada.", color: 0x4a4446 }], components: [] };
    return void i.update(fim).catch(() => {});
  }

  const pick = p.r.pick ?? 1;
  const alvo = p.r.terms[Number(a)]?.dice[Number(b)];
  if (!alvo) return void i.deferUpdate().catch(() => {});
  const ligar = !alvo.kept;
  if (ligar && pick === 1) for (const x of dados(p.r)) x.d.kept = false;
  else if (ligar && mantidos(p.r) >= pick) return void i.deferUpdate().catch(() => {});
  alvo.kept = ligar;
  return void i.update(tela(p)).catch(() => {});
}
