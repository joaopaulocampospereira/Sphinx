// Configuração lida do .env (veja .env.example).
export const TOKEN = process.env.DISCORD_TOKEN?.trim();
export const MESTRE = process.env.MESTRE_ID?.trim() || "390612539043741696";
export const PORT = Number(process.env.PHINX_PORT) || 3131;
export const KEY = process.env.PHINX_KEY?.trim() || "";
export const YTDLP = process.env.YTDLP_PATH?.trim() || "yt-dlp";
export const PREFIX = ">";
/** Endereço do Crimson Dawn, de onde a Phinx lê as contas vinculadas ao Discord. */
export const PAINEL_URL = (process.env.PAINEL_URL?.trim() || "http://127.0.0.1:3000").replace(/\/$/, "");
