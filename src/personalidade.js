import { MESTRE } from "./config.js";

// Falas da Phinx: educada com o Mestre, ácida com todo o resto.

export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const isMestre = (id) => id === MESTRE;

export const FALAS = {
  pronta: "Estou pronta para servi-lo, Mestre.",
  naoBrinco: ["Não to afim de brincar com você.", "Vai brincar com outro bot.", "Não."],
  semPermissao: [
    "Você não manda em mim. Só o Mestre manda.",
    "Quem você pensa que é pra me dar ordem?",
    "Engraçado você achando que eu ia te obedecer.",
    "Pede pro Mestre. Talvez ele tenha paciência com você. Eu não tenho.",
  ],
  semCanalMestre: "Desculpe, Mestre, mas você poderia entrar em um canal de áudio, por favor?",
  semCanalOutro: "Você tem que estar num canal de áudio pra eu entrar, sua anta.",
  entrei: "Cheguei, Mestre. Pode mandar a trilha.",
  sai: "Me retiro, Mestre.",
  naoEstou: ["Sair pra onde, criatura? Eu nem to na conversa.", "Eu nem to aí, gênio."],
  naoEstouMestre: "Desculpe, Mestre, mas eu não estou em sua conversa.",
  parei: "Silêncio, como pedido, Mestre.",
  nadaTocando: "Perdão, Mestre, mas eu não estou tocando nada.",
  linkRuim: "Perdão, Mestre, mas preciso de um link do YouTube ou do nome de um arquivo.",
  desconhecidoMestre: "Perdão, Mestre, mas eu não conheço esse comando. Use **>help** e eu te lembro do que sei fazer.",
  dadoRuimMestre: "Perdão, Mestre, não entendi essa rolagem",
  dadoRuimOutro: ["Nem rolar dado você sabe? Tipo `>r 1d20+3`.", "Isso aí não é dado, é desespero. Tenta `>r 1d20`."],
  critMestre: ["Um crítico digno do senhor, Mestre.", "Os dados se curvam ao senhor, Mestre."],
  falhaMestre: ["Os dados acordaram de mau humor, Mestre.", "Perdão pelos dados, Mestre. Eles serão punidos."],
  critOutro: ["Até relógio parado acerta duas vezes por dia.", "Sorte. Não se acostuma.", "Aproveita, porque não vai acontecer de novo."],
  falhaOutro: ["Nem os dados acreditam em você.", "Clássico. Previsível.", "Os dados só confirmaram o que todo mundo já sabia."],
  rolouOutro: ["Rolou. Parabéns, você sabe apertar enter.", "Medíocre, como esperado.", "Hm.", "Tanto faz, sinceramente."],
  desconhecidoOutro: [
    "Quer me pedir as coisas e nem sabe como. Usa **>help** e deixa de ser burro.",
    "Esse comando só existe na sua cabeça. **>help**, anda.",
  ],
};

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
  "  Assimilação: `>r as3+2` (Instinto 3 + Aptidão 2), `as3+2m2` mantém 2, `as3+2!` age por Instinto",
  "Pelo Crimson Dawn, a aba Trilhas me controla direto, com saída **Discord**.",
].join("\n");

export const HELP_OUTROS = [
  "**O que eu faço:** obedeço o Mestre. Só isso.",
  "`>help` mostra essa bagaça aqui.",
  "`>r 1d20+5` rolo seus dados. Pelo menos isso eu deixo.",
  "Lobisomem: `>r 7w2dif3`. Assimilação: `>r as3+2` (e `!` no fim para agir por Instinto). Se nem isso você entender, desista.",
  "Música, canal de voz e o resto? Pede pro Mestre. Se ele quiser, eu toco. Se você pedir, eu ignoro.",
].join("\n");

/** Brincadeiras que respondem sem prefixo. */
export const JOGOS = { ping: "pong!", marco: "polo!", bumerangue: "eugnaremub!" };
