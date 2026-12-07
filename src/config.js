// Configuração lida do .env (veja .env.example).
import os from "node:os";
import path from "node:path";

export const TOKEN = process.env.DISCORD_TOKEN?.trim();
export const MESTRE = process.env.MESTRE_ID?.trim() || "390612539043741696";
export const PORT = Number(process.env.PHINX_PORT) || 3131;
/** Onde a ponte escuta. 127.0.0.1 aceita só o próprio PC; numa hospedagem, 0.0.0.0 (e aí a PHINX_KEY é obrigatória). */
export const HOST = process.env.PHINX_HOST?.trim() || "127.0.0.1";
export const KEY = process.env.PHINX_KEY?.trim() || "";
export const YTDLP = process.env.YTDLP_PATH?.trim() || "yt-dlp";
export const PREFIX = ">";
/** Endereço do Crimson Dawn, de onde a Phinx lê as contas vinculadas ao Discord. */
export const PAINEL_URL = (process.env.PAINEL_URL?.trim() || "http://127.0.0.1:3000").replace(/\/$/, "");
/** Pasta onde ficam os áudios enviados pelo painel (do computador de quem usa). */
export const ENVIOS_DIR = process.env.PHINX_ENVIOS?.trim() || path.join(os.tmpdir(), "phinx-envios");
/** Tamanho máximo de cada arquivo enviado, em MB. */
export const ENVIO_MAX_MB = Number(process.env.PHINX_ENVIO_MAX_MB) || 300;
/** Espaço máximo da pasta de envios, em GB. Passando disso, os que tocaram há mais tempo saem primeiro. */
export const ENVIOS_MAX_GB = Number(process.env.PHINX_ENVIOS_MAX_GB) || 2;
