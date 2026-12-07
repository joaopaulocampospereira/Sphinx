// Envios: arquivos de áudio que o painel manda direto do computador de quem usa (contas que não são a do dono).
// Ficam guardados numa pasta da Phinx com um nome que o painel calcula (32 letras + extensão). Se a mesma música
// tocar de novo, o painel pergunta antes e não envia outra vez. Os que ficam dias sem tocar são apagados.
import { createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat, utimes } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { AUDIO_EXT } from "./audio.js";
import { erro } from "./cliente.js";
import { ENVIOS_DIR, ENVIOS_MAX_GB, ENVIO_MAX_MB } from "./config.js";

const NOME_RE = /^[a-f0-9]{32}(\.[a-z0-9]{2,5})$/;
const MAX_BYTES = ENVIO_MAX_MB * 1024 * 1024;
const DIAS = 3;

/** Caminho do envio, ou erro 400 se o nome não for um dos nossos. */
export function caminhoDoEnvio(nome) {
  const m = NOME_RE.exec(String(nome ?? ""));
  if (!m || !AUDIO_EXT.includes(m[1])) throw erro("Envio com nome inválido.", 400);
  return path.join(ENVIOS_DIR, String(nome));
}

/** O arquivo já está aqui? Marca o uso, para a limpeza não apagar. */
export async function temEnvio(nome) {
  const p = caminhoDoEnvio(nome);
  try {
    const s = await stat(p);
    if (!s.isFile() || s.size === 0) return false;
    const agora = new Date();
    await utimes(p, agora, agora).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/** Recebe os bytes do pedido e guarda. Grava num arquivo temporário e só renomeia no fim. */
export async function receberEnvio(req, nome) {
  const destino = caminhoDoEnvio(nome);
  const declarado = Number(req.headers["content-length"]);
  if (declarado > MAX_BYTES) throw erro(`Arquivo grande demais (máximo de ${ENVIO_MAX_MB} MB).`, 413);
  await mkdir(ENVIOS_DIR, { recursive: true });
  const tmp = `${destino}.${process.pid}.${Date.now()}.parte`;
  let total = 0;
  const contador = new Transform({
    transform(chunk, _enc, done) {
      total += chunk.length;
      if (total > MAX_BYTES) return done(erro(`Arquivo grande demais (máximo de ${ENVIO_MAX_MB} MB).`, 413));
      done(null, chunk);
    },
  });
  try {
    await pipeline(req, contador, createWriteStream(tmp));
    if (total === 0) throw erro("O arquivo chegou vazio.", 400);
    await rename(tmp, destino);
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    throw e.code ? e : erro("O envio foi interrompido.", 400);
  }
  void limparEnvios();
  return { nome, bytes: total };
}

/** Apaga o que está há dias sem tocar e, se a pasta passar do limite, os mais antigos primeiro. */
export async function limparEnvios() {
  let nomes;
  try {
    nomes = await readdir(ENVIOS_DIR);
  } catch {
    return;
  }
  const lista = [];
  for (const n of nomes) {
    const p = path.join(ENVIOS_DIR, n);
    const s = await stat(p).catch(() => null);
    if (!s?.isFile()) continue;
    // sobras de envios interrompidos
    if (n.endsWith(".parte")) {
      if (Date.now() - s.mtimeMs > 3600_000) await rm(p, { force: true }).catch(() => {});
      continue;
    }
    lista.push({ p, uso: s.mtimeMs, size: s.size });
  }
  lista.sort((a, b) => a.uso - b.uso);
  let soma = lista.reduce((t, f) => t + f.size, 0);
  const limite = ENVIOS_MAX_GB * 1024 ** 3;
  for (const f of lista) {
    const velho = Date.now() - f.uso > DIAS * 86400_000;
    if (!velho && soma <= limite) break;
    await rm(f.p, { force: true }).catch(() => {});
    soma -= f.size;
  }
}
