import { Client, GatewayIntentBits } from "discord.js";

/** Cliente do Discord, compartilhado por comandos, voz e ponte. */
export const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

/** Erro com código HTTP, devolvido pela ponte. */
export const erro = (message, code) => Object.assign(new Error(message), { code });

export function exigirPronta() {
  if (!client.isReady()) throw erro("Ainda estou acordando.", 503);
}
