// Gerado a partir de src/lib/dice.ts do Crimson Dawn (npx esbuild src/lib/dice.ts --format=esm --target=node20). Não edite aqui.
class DiceError extends Error {
}
const MAX_DICE = 200;
const MAX_SIDES = 1e4;
function randInt(max) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(4294967296 / max) * max;
  let x;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % max + 1;
}
const HEAD_RE = /^(\d*)d(\d+|%|f)(.*)$/i;
const MOD_RE = /^(?:(kh|kl|dh|dl|ro|r|k|d)(\d*)|(!)|(>=|<=|>|<|=)(\d+))/;
const meets = (v, cmp, n) => cmp === ">=" ? v >= n : cmp === "<=" ? v <= n : cmp === ">" ? v > n : cmp === "<" ? v < n : v === n;
function rollTerm(raw, sign) {
  const t = raw.trim().toLowerCase();
  if (/^\d+$/.test(t)) {
    const n = parseInt(t, 10);
    return { sign, notation: t, kind: "flat", dice: [], subtotal: n };
  }
  const m = HEAD_RE.exec(t);
  if (!m) throw new DiceError(`N\xE3o entendi "${raw}"`);
  const count = m[1] === "" ? 1 : parseInt(m[1], 10);
  const fudge = m[2] === "f";
  const sides = m[2] === "%" ? 100 : fudge ? 3 : parseInt(m[2], 10);
  let mode;
  let modN = 1;
  let reroll;
  let explode = false;
  let cmp;
  let rest = m[3];
  while (rest) {
    const mm = MOD_RE.exec(rest);
    if (!mm) throw new DiceError(`N\xE3o entendi "${raw}"`);
    rest = rest.slice(mm[0].length);
    if (mm[1] === "r" || mm[1] === "ro") {
      if (reroll) throw new DiceError("Use s\xF3 um rerrolar por dado");
      reroll = { n: mm[2] ? parseInt(mm[2], 10) : 1, once: mm[1] === "ro" };
    } else if (mm[1]) {
      if (mode) throw new DiceError("Use s\xF3 um manter ou descartar por dado");
      mode = mm[1] === "k" ? "kh" : mm[1] === "d" ? "dl" : mm[1];
      modN = mm[2] ? parseInt(mm[2], 10) : 1;
    } else if (mm[3]) {
      explode = true;
    } else {
      if (cmp) throw new DiceError("Use s\xF3 uma contagem de sucessos por dado");
      cmp = { cmp: mm[4], target: parseInt(mm[5], 10) };
    }
  }
  if (count < 1) throw new DiceError("Role pelo menos 1 dado");
  if (count > MAX_DICE) throw new DiceError(`M\xE1ximo de ${MAX_DICE} dados`);
  if (sides < 2 || sides > MAX_SIDES) throw new DiceError("N\xFAmero de faces inv\xE1lido");
  if (explode && fudge) throw new DiceError("Dados Fudge n\xE3o explodem");
  if (reroll && fudge) throw new DiceError("Dados Fudge n\xE3o rerrolam");
  if (reroll && !reroll.once && reroll.n >= sides) throw new DiceError("Esse rerrolar nunca pararia");
  const face = () => fudge ? randInt(3) - 2 : randInt(sides);
  const dice = [];
  const active = [];
  const add = (v, exploded) => {
    let guard = 0;
    while (reroll && v <= reroll.n && guard++ < 100) {
      dice.push({ value: v, kept: false, rerolled: true, exploded });
      v = face();
      if (reroll.once) break;
    }
    const d = { value: v, kept: true, exploded };
    dice.push(d);
    active.push(d);
    return v;
  };
  for (let i = 0; i < count; i++) {
    let v = add(face());
    let guard = 0;
    while (explode && v === sides && guard++ < 50) v = add(face(), true);
  }
  if (dice.length > MAX_DICE * 4) throw new DiceError("Dados demais");
  if (mode) {
    if (modN < 0 || modN > active.length) throw new DiceError("Quantidade de dados para manter/descartar inv\xE1lida");
    const order = active.map((d, i) => ({ v: d.value, i })).sort((a, b) => a.v - b.v || a.i - b.i);
    let drop = [];
    if (mode === "kh") drop = order.slice(0, active.length - modN).map((o) => o.i);
    if (mode === "kl") drop = order.slice(modN).map((o) => o.i);
    if (mode === "dl") drop = order.slice(0, modN).map((o) => o.i);
    if (mode === "dh") drop = order.slice(active.length - modN).map((o) => o.i);
    for (const i of drop) active[i].kept = false;
  }
  let subtotal;
  if (cmp) {
    for (const d of active) if (d.kept && meets(d.value, cmp.cmp, cmp.target)) d.success = true;
    subtotal = active.filter((d) => d.success).length;
  } else {
    subtotal = active.filter((d) => d.kept).reduce((s, d) => s + d.value, 0);
  }
  return { sign, notation: t, kind: "dice", sides, fudge, dice, subtotal, count: cmp };
}
function normalize(expr) {
  return expr.replace(/\s+/g, "").replace(/^\+/, "");
}
function systemNotation(expr) {
  let m = /^(\d+)w(\d*)(?:dif(\d+))?$/i.exec(expr);
  if (m) return { kind: "w5", rage: m[2] ? parseInt(m[2], 10) : 0, dif: m[3] ? parseInt(m[3], 10) : 0 };
  if (/^f[uú]ria$/i.test(expr)) return { kind: "w5rage" };
  m = /^as(\d+)(?:\+(\d+))?(?:m(\d+))?(!)?$/i.exec(expr);
  if (m) return { kind: "assim", inst: parseInt(m[1], 10), apt: m[2] ? parseInt(m[2], 10) : 0, keep: m[3] ? parseInt(m[3], 10) : 1, assimilated: !!m[4] };
  return null;
}
function roll(expression, label, rule) {
  const expr = normalize(expression);
  const sysRule = rule ?? systemNotation(expr);
  if (sysRule?.kind === "w5") return applyW5(expr, label, sysRule);
  if (sysRule?.kind === "w5rage") return applyW5Rage(label);
  if (sysRule?.kind === "assim") return applyAssim(expr, label, sysRule);
  if (!expr) throw new DiceError("Digite uma rolagem, como 1d20+5");
  if (expr.length > 200) throw new DiceError("Express\xE3o longa demais");
  const terms = [];
  const re = /([+-]?)([^+-]+)/g;
  let m;
  let consumed = 0;
  while (m = re.exec(expr)) {
    consumed += m[0].length;
    terms.push(rollTerm(m[2], m[1] === "-" ? -1 : 1));
  }
  if (consumed !== expr.length || terms.length === 0) throw new DiceError(`N\xE3o entendi "${expression}"`);
  const total = terms.reduce((s, t) => s + t.sign * t.subtotal, 0);
  const d20Kept = terms.filter((t) => t.kind === "dice" && t.sides === 20 && !t.fudge).flatMap((t) => t.dice.filter((d) => d.kept));
  const natural = d20Kept.length === 1 ? d20Kept[0].value : void 0;
  if (rule?.kind === "op2") return applyOp2(expr, label, terms, rule.dt);
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    expression: expr,
    label,
    total,
    terms,
    natural,
    crit: natural === 20,
    fumble: natural === 1,
    at: Date.now()
  };
}
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
function scoreW5(r) {
  const term = r.terms[0];
  const live = term.dice.filter((d) => !d.rerolled);
  for (const d of live) d.success = d.value >= 6;
  const succ = live.filter((d) => d.success).length;
  const pairs = Math.floor(live.filter((d) => d.value === 10).length / 2);
  const total = succ + pairs * 2;
  term.subtotal = total;
  term.count = { cmp: ">=", target: 6 };
  const brutal = live.filter((d) => d.rage && d.value <= 2).length >= 2;
  const rage = live.filter((d) => d.rage).length;
  const dif = parseInt(/dif(\d+)/.exec(r.expression)?.[1] ?? "0", 10);
  const pass = !brutal && (dif > 0 ? total >= dif : total > 0);
  const parts = [];
  if (brutal) parts.push(`falha brutal; se o objetivo era ferir, ${total + 4} sucessos${dif ? ` contra Dif ${dif}` : ""}`);
  else if (dif > 0) parts.push(`Dif ${dif}: ${pass ? `venceu, margem ${total - dif}` : total === 0 ? "falha total" : `falhou por ${dif - total}`}`);
  else if (total === 0) parts.push("falha total");
  if (pairs) parts.push(`${pairs} par${pairs > 1 ? "es" : ""} de 10`);
  if (rage) parts.push(`${rage} de F\xFAria`);
  if (r.wp) parts.push("rerrolou com For\xE7a de Vontade");
  return { ...r, total, note: parts.join(" \xB7 ") || void 0, crit: pairs > 0 && pass, fumble: brutal };
}
function applyW5(expr, label, rule) {
  const m = /^(\d+)/.exec(expr);
  const pool = rule && m ? parseInt(m[1], 10) : 0;
  if (pool < 1) throw new DiceError("A parada precisa de pelo menos 1 dado");
  if (pool > 30) throw new DiceError("M\xE1ximo de 30 dados na parada");
  if (rule.rage > 5) throw new DiceError("A F\xFAria vai at\xE9 5");
  const rage = Math.min(rule.rage, pool);
  const term = rollTerm(`${pool}d10`, 1);
  term.dice.forEach((d, i) => d.rage = i >= pool - rage);
  return scoreW5({
    id: newId(),
    expression: `${pool}w${rage || ""}${rule.dif ? `dif${rule.dif}` : ""}`,
    label,
    total: 0,
    terms: [term],
    critText: "VIT\xD3RIA CR\xCDTICA",
    fumbleText: "RESULTADO BRUTAL",
    system: "w5",
    at: Date.now()
  });
}
function w5Rerollable(r) {
  if (r.system !== "w5" || r.expression === "furia" || r.wp) return 0;
  return Math.min(3, r.terms[0].dice.filter((d) => !d.rerolled && d.value < 6 && !(d.rage && d.value <= 2)).length);
}
function rerollW5(r) {
  if (!w5Rerollable(r)) return r;
  const old = r.terms[0];
  const picks = old.dice.map((d, i) => ({ d, i })).filter(({ d }) => !d.rerolled && d.value < 6 && !(d.rage && d.value <= 2)).sort((a, b) => a.d.value - b.d.value).slice(0, 3).map((x) => x.i);
  const dice = [];
  old.dice.forEach((d, i) => {
    if (!picks.includes(i)) return void dice.push({ ...d });
    dice.push({ ...d, kept: false, rerolled: true, success: false });
    dice.push({ value: randInt(10), kept: true, rage: d.rage });
  });
  return scoreW5({ ...r, terms: [{ ...old, dice }], wp: true, sent: void 0 });
}
function applyW5Rage(label) {
  const term = rollTerm("1d10", 1);
  const keep = term.subtotal >= 6;
  term.dice[0].success = keep;
  term.dice[0].rage = true;
  return {
    id: newId(),
    expression: "furia",
    label: label ?? "Teste de F\xFAria",
    note: keep ? "manteve a F\xFAria" : "perde 1 de F\xFAria",
    total: term.subtotal,
    terms: [term],
    system: "w5",
    at: Date.now()
  };
}
const ASSIM_FACES = {
  6: ["", "", "p", "p", "ap", "s"],
  10: ["", "", "p", "p", "ap", "s", "ss", "sa", "sap", "ssp"],
  12: ["", "", "p", "p", "ap", "s", "ss", "sa", "sap", "ssp", "saap", "pp"]
};
const symCount = (sym, c) => [...sym].filter((x) => x === c).length;
const symScore = (sym) => symCount(sym, "s") * 100 - symCount(sym, "p") * 10 + symCount(sym, "a");
function recountAssim(r) {
  const kept = r.terms.flatMap((t) => t.dice.filter((d) => d.kept));
  const all = kept.map((d) => d.sym ?? "").join("");
  const s = symCount(all, "s");
  const a = symCount(all, "a");
  const p = symCount(all, "p");
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const parts = [s && plural(s, "sucesso", "sucessos"), a && plural(a, "adapta\xE7\xE3o", "adapta\xE7\xF5es"), p && plural(p, "press\xE3o", "press\xF5es")].filter(Boolean);
  for (const t of r.terms) t.subtotal = t.dice.filter((d) => d.kept).reduce((n, d) => n + symCount(d.sym ?? "", "s"), 0);
  return { ...r, terms: [...r.terms], total: s, note: `Manteve ${kept.length} ${kept.length === 1 ? "dado" : "dados"}: ${parts.length ? parts.join(" \xB7 ") : "nada"}` };
}
function applyAssim(expr, label, rule) {
  const { inst, apt, assimilated } = rule;
  if (inst < 1 || inst > 10 || apt < 0 || apt > 10) throw new DiceError("Instinto de 1 a 10 e Aptid\xE3o de 0 a 10");
  const terms = assimilated ? [rollTerm(`${inst + apt}d12`, 1)] : [rollTerm(`${inst}d6`, 1), ...apt ? [rollTerm(`${apt}d10`, 1)] : []];
  const dice = terms.flatMap((t) => t.dice);
  const keep = Math.max(1, Math.min(rule.keep + (assimilated ? 1 : 0), dice.length));
  for (const t of terms) for (const d of t.dice) {
    d.sym = ASSIM_FACES[t.sides][d.value - 1];
    d.kept = false;
  }
  [...dice].sort((x, y) => symScore(y.sym) - symScore(x.sym)).slice(0, keep).forEach((d) => d.kept = true);
  return recountAssim({
    id: newId(),
    expression: `as${inst}${apt ? `+${apt}` : ""}${rule.keep > 1 ? `m${rule.keep}` : ""}${assimilated ? "!" : ""}`,
    label: label ?? (assimilated ? "Rolagem Assimilada" : void 0),
    total: 0,
    terms,
    system: "assim",
    at: Date.now()
  });
}
function applyOp2(expr, label, terms, dt) {
  const all = terms.filter((t) => t.kind === "dice" && t.sign === 1).flatMap((t) => t.dice.filter((d) => !d.rerolled));
  if (all.length > 4) throw new DiceError("Ordem 2 permite no m\xE1ximo 4 dados por teste");
  if (all.length > 3) {
    const lowest = all.reduce((lo, d) => d.value < lo.value ? d : lo, all[0]);
    lowest.kept = false;
    for (const t of terms) if (t.kind === "dice") t.subtotal = t.dice.filter((d) => d.kept).reduce((s, d) => s + d.value, 0);
  }
  const total = terms.reduce((s, t) => s + t.sign * t.subtotal, 0);
  const values = all.map((d) => d.value);
  const kept = all.filter((d) => d.kept).map((d) => d.value);
  const crit = values.some((v) => v >= 6 && values.filter((x) => x === v).length >= 2);
  const fumble = values.length > 0 && values.every((v) => v === 1);
  const pass = crit || !fumble && total >= dt;
  const ra = Math.max(...kept);
  const rb = Math.min(...kept);
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    expression: expr,
    label,
    note: `DT ${dt}: ${pass ? "passou" : "falhou"} \xB7 RA ${ra} \xB7 RB ${rb}`,
    total,
    terms,
    crit,
    fumble,
    critText: "SUCESSO CR\xCDTICO",
    fumbleText: "FALHA CR\xCDTICA \xB7 ROLE 1D8 NA TABELA",
    at: Date.now()
  };
}
const REPEAT_RE = /^(\d+)\s*[x#]\s*(.+)$/i;
const MAX_REPEAT = 20;
function rollMany(expression, label, rule) {
  const m = REPEAT_RE.exec(expression.trim());
  if (!m) return [roll(expression, label, rule)];
  const n = parseInt(m[1], 10);
  if (n < 1 || n > MAX_REPEAT) throw new DiceError(`Repita de 1 a ${MAX_REPEAT} vezes`);
  const batch = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return Array.from({ length: n }, (_, i) => ({ ...roll(m[2], label, rule), batch, index: i + 1, of: n }));
}
function isRollable(expr) {
  if (!expr) return false;
  try {
    const e = normalize(expr);
    return /d/i.test(e) && roll(e) !== null;
  } catch {
    return false;
  }
}
function d20Plus(bonus) {
  const n = typeof bonus === "number" ? bonus : parseInt(String(bonus ?? "0"), 10);
  const v = Number.isFinite(n) ? n : 0;
  return v === 0 ? "1d20" : `1d20${v > 0 ? "+" : ""}${v}`;
}
function signed(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}
export {
  DiceError,
  MAX_REPEAT,
  d20Plus,
  isRollable,
  normalize,
  recountAssim,
  rerollW5,
  roll,
  rollMany,
  signed,
  w5Rerollable
};
