import { MESTRE } from "./config.js";

// Falas da Phinx: educada e próxima com o Mestre, seca e estritamente profissional com todo o resto.

export const pick = (list) => (Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list);
export const isMestre = (id) => id === MESTRE;

const MESTRE_FALAS = {
  semCanal: "Desculpe, Mestre, mas você poderia entrar em um canal de áudio, por favor?",
  entrei: "Cheguei, Mestre. Pode mandar a trilha.",
  sai: "Me retiro, Mestre.",
  naoEstou: "Desculpe, Mestre, mas eu não estou em sua conversa.",
  parei: "Silêncio, como pedido, Mestre.",
  nadaTocando: "Perdão, Mestre, mas eu não estou tocando nada.",
  tocando: (t) => `Tocando **${t}**, Mestre.`,
  volume: (v) => `Volume em ${v}, Mestre.`,
  volumeRuim: "Um número de 0 a 100, Mestre.",
  linkRuim: "Perdão, Mestre, mas preciso de um link do YouTube ou do nome de um arquivo.",
  desconhecido: "Perdão, Mestre, mas eu não conheço esse comando. Use **>help** e eu te lembro do que sei fazer.",
  dadoRuim: (e) => `Perdão, Mestre, não entendi essa rolagem: ${e}.`,
  crit: ["Um crítico digno do senhor, Mestre.", "Os dados se curvam ao senhor, Mestre."],
  falha: ["Os dados acordaram de mau humor, Mestre.", "Perdão pelos dados, Mestre. Eles serão punidos."],
  erro: (e) => `Perdão, Mestre, algo deu errado: ${e}`,
  vinculado: (n) => `Pronto, Mestre. Seu Discord agora responde pela conta **${n}**.`,
  vinculoRuim: (e) => `Perdão, Mestre, não consegui vincular: ${e}`,
  vinculoUso: "Mestre, use `>vincular CÓDIGO` com o código do menu da conta, no painel.",
  conta: (n) => (n ? `O senhor está como **${n}** no painel, Mestre.` : "Seu Discord ainda não está ligado a nenhuma conta do painel, Mestre."),
  semConta: "",
  escolhaAlheia: "Perdão, Mestre, mas só quem rolou escolhe esses dados.",
  escolhaFechada: "Essa rolagem já foi decidida, Mestre.",
};

const FORMAL = {
  semCanal: "Entre em um canal de voz para usar este comando.",
  entrei: "Conectada ao canal de voz.",
  sai: "Desconectada do canal de voz.",
  naoEstou: "Não estou conectada a nenhum canal de voz.",
  parei: "Reprodução interrompida.",
  nadaTocando: "Nada em reprodução no momento.",
  tocando: (t) => `Em reprodução: **${t}**.`,
  volume: (v) => `Volume ajustado para ${v}.`,
  volumeRuim: "Informe um número de 0 a 100.",
  linkRuim: "Informe um link do YouTube.",
  desconhecido: "Comando não reconhecido. Use **>help** para ver a lista.",
  dadoRuim: (e) => `Rolagem inválida: ${e}. Exemplo: \`>r 1d20+3\`.`,
  crit: undefined,
  falha: undefined,
  erro: (e) => `Não foi possível concluir o comando: ${e}`,
  vinculado: (n) => `Discord vinculado à conta **${n}**.`,
  vinculoRuim: (e) => `Vínculo não realizado: ${e}`,
  vinculoUso: "Uso: `>vincular CÓDIGO`. Gere o código no menu da sua conta, no painel do Crimson Dawn.",
  conta: (n) => (n ? `Discord vinculado à conta **${n}**.` : "Este Discord não está vinculado a nenhuma conta do painel."),
  escolhaAlheia: "Somente quem rolou pode escolher os dados mantidos.",
  escolhaFechada: "Esta rolagem já foi encerrada.",
  semConta: "Comandos de voz exigem uma conta do painel vinculada. Gere o código no menu da conta e envie `>vincular CÓDIGO`.",
};

/** Falas no tom certo para quem pediu. */
export const falas = (mestre) => (mestre ? MESTRE_FALAS : FORMAL);

export const FALAS = { pronta: "Estou pronta para servi-lo, Mestre." };

export const HELP_MESTRE = [
  "**Comandos, Mestre:**",
  "`>join` entro no seu canal de voz",
  "`>leave` saio do canal",
  "`>play <link do YouTube>` toco o áudio do link",
  "`>next` pulo para a próxima da playlist",
  "`>pause` · `>resume` · `>stop` controlo o que está tocando",
  "`>volume <0-100>` ajusto o volume",
  "`>tocando` digo o que está tocando",
  "`>r <dados> [nome]` rolo dados aqui, como `>r 2d20kh1+5 ataque` ou `>r 6x4d6dl1`",
  "  Lobisomem: `>r 7w2dif3` (7 dados, 2 de Fúria, dificuldade 3) e `>r furia`",
  "  Assimilação: `>r as3+2` (Instinto 3 + Aptidão 2), `as3+2m2` mantém 2, `as3+2!` age por Instinto. Escolho os dados pelos botões do cartão",
  "`>conta` digo a qual conta do painel seu Discord está ligado · `>vincular CÓDIGO` liga outra",
  "Pelo Crimson Dawn, a aba Trilhas me controla direto, com saída **Discord**.",
].join("\n");

export const HELP_OUTROS = [
  "**Comandos disponíveis:**",
  "`>r <dados> [nome]` rola dados neste canal. Exemplos: `>r 1d20+5 ataque`, `>r 7w2dif3` (Lobisomem), `>r as3+2` (Assimilação; os dados mantidos são escolhidos pelos botões do cartão).",
  "`>vincular CÓDIGO` vincula este Discord à sua conta do painel. O código fica no menu da conta.",
  "`>conta` informa a conta vinculada.",
  "Com conta vinculada: `>join`, `>leave`, `>play <link do YouTube>`, `>next`, `>pause`, `>resume`, `>stop`, `>volume <0-100>`, `>tocando`.",
].join("\n");

/** Brincadeiras que respondem sem prefixo: completas para o Mestre, sóbrias para os demais. */
export const JOGOS = { ping: "pong!", marco: "polo!", bumerangue: "eugnaremub!" };
export const JOGOS_FORMAL = { ping: "Pong.", marco: "Polo.", bumerangue: "Eugnaremub." };
