// Contas do Crimson Dawn vinculadas ao Discord. A Phinx pergunta ao painel e guarda por um minuto.
import { KEY, MESTRE, PAINEL_URL } from "./config.js";

let contas = new Map();
let lidoEm = 0;

async function painel(rota, body) {
  const res = await fetch(`${PAINEL_URL}/api/bot/${rota}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", "x-phinx-key": KEY },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(4000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `O painel respondeu ${res.status}.`), { code: res.status });
  return data;
}

async function atualizar() {
  try {
    const { contas: lista = [] } = await painel("contas");
    contas = new Map(lista.map((c) => [String(c.discordId), String(c.nome)]));
    lidoEm = Date.now();
  } catch (e) {
    // painel fechado: segue com o que já sabia, e tenta de novo daqui a pouco
    lidoEm = Date.now() - 50_000;
    if (!contas.size) console.log(`Não consegui ler as contas do painel (${PAINEL_URL}): ${e.message}`);
  }
}

/** Nome da conta do painel ligada a este Discord, ou null. */
export async function contaDe(discordId) {
  if (Date.now() - lidoEm > 60_000) await atualizar();
  return contas.get(String(discordId)) ?? null;
}

/** >vincular CÓDIGO: liga o Discord de quem mandou à conta que gerou o código no painel. */
export async function vincular(codigo, discordId) {
  const { nome } = await painel("vincular", { codigo, discordId: String(discordId) });
  await atualizar();
  return nome;
}

/** Quem pediu, nos pedidos que chegam do painel (cabeçalho x-cd-conta). */
export function contaDoPedido(req) {
  try {
    const c = JSON.parse(decodeURIComponent(String(req.headers["x-cd-conta"] ?? "")));
    const discordId = typeof c.discordId === "string" ? c.discordId : "";
    return { nome: String(c.nome ?? "Alguém").slice(0, 80), discordId, mestre: discordId === MESTRE };
  } catch {
    return { nome: "Alguém", discordId: "", mestre: false };
  }
}
