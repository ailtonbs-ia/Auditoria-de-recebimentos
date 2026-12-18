const TIPO_LABEL = {
  custo_acima: "Custo acima do medio",
  custo_abaixo: "Custo abaixo do medio",
  venda_acima: "Acima do preco de venda",
  venda_abaixo: "Abaixo do preco de venda",
  pedido: "Divergencia de pedido",
  outros: "Outros",
  exclusao_nf: "Exclusao de NF",
  exclusao_produto: "Exclusao de produto",
  alteracao_fiscal: "Alteracao fiscal",
  inclusao_nf: "Inclusao de NF",
};

const SEGMENTO_LABEL = {
  LOJAS: "Lojas",
  EMPORIOS: "Emporios",
  MERCEARIA: "Mercearias",
  CD: "CD",
  BARRA: "Barra",
  AGRO: "Agro",
};

const SEGMENTO_SHORT = {
  LOJAS: "Loja",
  EMPORIOS: "Emporio",
  MERCEARIA: "Mercearia",
};

const SEGMENTOS_COBERTURA = ["LOJAS", "EMPORIOS", "MERCEARIA"];
/** Segmentos considerados no cruzamento Painel × Central (sem Empórios). */
const SEGMENTOS_PAINEL_CENTRAL = ["LOJAS", "MERCEARIA"];

const $ = (id) => document.getElementById(id);
const dash = "-";
const fmt = (n) => (n == null || n === "" ? dash : Number(n).toLocaleString("pt-BR"));
const fmtPct = (n) => (n == null ? dash : `${Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function mixRgb(from, to, t) {
  const p = clamp(t, 0, 1);
  return from.map((c, i) => Math.round(c + (to[i] - c) * p));
}

function metaColor(pct, meta) {
  const p = clamp((Number(pct) || 0) / (meta || 100), 0, 1);
  const red = [227, 27, 35];
  const yellow = [230, 184, 77];
  const green = [61, 207, 142];
  const rgb = p < 0.5 ? mixRgb(red, yellow, p / 0.5) : mixRgb(yellow, green, (p - 0.5) / 0.5);
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

function metaTone(pct, meta) {
  const p = clamp((Number(pct) || 0) / (meta || 100), 0, 1);
  if (p >= 0.7) return "good";
  if (p >= 0.4) return "warn";
  return "bad";
}

function metaColorDown(pct, redAt) {
  const p = clamp((Number(pct) || 0) / (redAt || 100), 0, 1);
  return metaColor((1 - p) * 100, 100);
}

function metaToneDown(pct, redAt) {
  const p = clamp((Number(pct) || 0) / (redAt || 100), 0, 1);
  return metaTone((1 - p) * 100, 100);
}
const fmtData = (d) => {
  if (!d) return dash;
  const [y, m, day] = d.split("-");
  return y && m && day ? `${day}/${m}/${y}` : d;
};

function todayLabel() {
  const raw = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function setTodayDate() {
  const el = $("todayDate");
  if (el) el.textContent = todayLabel();
}

function fmtDateTime(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]} as ${m[4]}:${m[5]}`;
}

function metaLabel(data) {
  const p = PAINEL_PERIODO || {};
  const parts = [];
  if (p.inicio && p.fim && p.inicio !== p.fim) parts.push(`Periodo ${fmtData(p.inicio)} a ${fmtData(p.fim)}`);
  else if (p.inicio || p.fim) parts.push(`Periodo ${fmtData(p.inicio || p.fim)}`);
  const when = fmtDateTime(data && data.gerado_em);
  if (when) parts.push(`Atualizado em ${when}`);
  return parts.join("  ·  ") || "Central de Recebimentos";
}

let DATA = null;
let TAB = "receb";

const OPS_SORT_LABEL = {
  data: "Data",
  loja: "Loja",
  grupo: "Grupo",
  nf: "NF",
  fornecedor: "Fornecedor",
  tipo: "Tipo",
  produto: "Produto / campo",
  de: "De",
  para: "Para",
  pessoa: "Pessoa",
  equipe: "Equipe",
};
let opsSort = { key: "data", dir: "desc" };
const opsCollator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

/** Painel de recebimento (cruzamento Produtividade × entradas do dia). */
const PAINEL_PATH = "Bases/Painel de Controle de Recebimentos.txt";
const PAINEL_EXCL_EMP = { C026: true, CF002: true, C038: true, R066: true, C034: true };
const RIO_GRANDE_NAME = "RIO GRANDE COMERCIO DE CARNE";
const RIO_GRANDE_KEEP_CODE = "10";
let PAINEL_ROWS = [];
/** Menor e maior DTAENTRADA / DATA_ENTRADA do arquivo do painel (yyyy-mm-dd). */
let PAINEL_PERIODO = { inicio: "", fim: "" };
let CHAVES_VALOR_ZERO = new Set();
let ZERO_VALOR_APLICADO = false;
let PAINEL_READY = false;
let PAINEL_LOADING = false;
let PAINEL_TXT_PROMISE = null;

/** Aberto direto do disco (file://) o navegador bloqueia fetch: o painel vem do painel.js gerado pelo parse. */
const PAINEL_VIA_SCRIPT = location.protocol === "file:";

function loadPainelEmbutido() {
  if (!PAINEL_TXT_PROMISE) {
    PAINEL_TXT_PROMISE = new Promise((resolve, reject) => {
      if (typeof window.PAINEL_TXT === "string") return resolve(window.PAINEL_TXT);
      const s = document.createElement("script");
      s.src = "painel.js";
      s.charset = "utf-8";
      s.onload = () =>
        typeof window.PAINEL_TXT === "string"
          ? resolve(window.PAINEL_TXT)
          : reject(new Error("painel.js sem dados"));
      s.onerror = () =>
        reject(new Error("painel.js nao encontrado. Rode: powershell -ExecutionPolicy Bypass -File parse_auditoria.ps1"));
      document.head.appendChild(s);
    });
    PAINEL_TXT_PROMISE.catch(() => {
      PAINEL_TXT_PROMISE = null;
    });
  }
  return PAINEL_TXT_PROMISE;
}

/** Download unico do painel (~25 MB) compartilhado com recebimentos.js; "no-cache" revalida via ETag (304) em vez de baixar de novo. */
let PAINEL_BUF_PROMISE = null;
/** A Vercel as vezes trava no meio deste arquivo grande; sem bytes por esse tempo, aborta e tenta de novo. */
const PAINEL_STALL_MS = 15000;
const PAINEL_TENTATIVAS = 3;

async function baixarPainelUmaVez() {
  const ctrl = new AbortController();
  let timer = setTimeout(() => ctrl.abort(), PAINEL_STALL_MS);
  const rearmar = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctrl.abort(), PAINEL_STALL_MS);
  };
  try {
    const res = await fetch(PAINEL_PATH, { cache: "no-cache", signal: ctrl.signal });
    if (!res.ok) throw new Error(res.statusText || "HTTP " + res.status);
    if (!res.body || !res.body.getReader) return await res.arrayBuffer();
    const reader = res.body.getReader();
    const partes = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      rearmar();
      partes.push(value);
      total += value.length;
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of partes) {
      out.set(p, off);
      off += p.length;
    }
    return out.buffer;
  } finally {
    clearTimeout(timer);
  }
}

async function baixarPainel() {
  let ultimoErro = null;
  for (let i = 1; i <= PAINEL_TENTATIVAS; i++) {
    try {
      return await baixarPainelUmaVez();
    } catch (err) {
      ultimoErro = err;
      console.warn(`Painel: tentativa ${i}/${PAINEL_TENTATIVAS} falhou`, err);
    }
  }
  throw new Error(`Nao foi possivel baixar a Base apos ${PAINEL_TENTATIVAS} tentativas (${ultimoErro && ultimoErro.message})`);
}

function fetchPainelBuffer(force) {
  if (force || !PAINEL_BUF_PROMISE) {
    PAINEL_BUF_PROMISE = baixarPainel();
    PAINEL_BUF_PROMISE.catch(() => {
      PAINEL_BUF_PROMISE = null;
    });
  }
  return PAINEL_BUF_PROMISE;
}
window.fetchPainelBuffer = fetchPainelBuffer;

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function prettyName(s) {
  const t = String(s || "").trim();
  if (!t) return "";
  if (t !== t.toUpperCase()) return t;
  return t.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}


function normUser(s) {
  const t = String(s || "").trim();
  const n = t.replace(/^0+/, "");
  return n || t;
}

function userInfo(code) {
  const n = normUser(code);
  const map = DATA.usuarios || {};
  const hit = map[n] || map[String(code || "").trim()];
  if (hit) {
    return {
      codigo: hit.codigo || n,
      nome: prettyName(hit.nome || code),
      grupo: hit.grupo || "",
      eh_central: !!hit.eh_central,
      cadastrado: hit.cadastrado !== false,
    };
  }
  const equipe = (DATA.equipe || []).find((m) => normUser(m.codigo) === n);
  if (equipe) {
    return {
      codigo: equipe.codigo,
      nome: prettyName(equipe.nome),
      grupo: equipe.grupo || "Central de Recebimento",
      eh_central: true,
      cadastrado: true,
    };
  }
  return { codigo: n, nome: prettyName(code) || n, grupo: "", eh_central: false, cadastrado: false };
}

function userLabel(code) {
  if (!code) return dash;
  const u = userInfo(code);
  return u.nome || String(code);
}

function grupoLabel(code, fallbackGrupo) {
  const g = fallbackGrupo || userInfo(code).grupo;
  if (!g) return "Nao cadastrado";
  if (/central de recebimento/i.test(g)) return "Central";
  return g;
}

function isCentralCode(code, fallback) {
  if (fallback === true || fallback === false) return fallback;
  return userInfo(code).eh_central;
}

function badge(tipo) {
  return `<span class="badge t-${esc(tipo)}">${esc(TIPO_LABEL[tipo] || tipo)}</span>`;
}

const MSEL = {};

function closeAllMsel(except) {
  Object.values(MSEL).forEach((m) => {
    if (m !== except) m.close();
  });
}

function createMsel(id, onChange) {
  const host = $(id);
  if (!host) return null;
  host.classList.add("msel");
  host.innerHTML =
    `<button type="button" class="msel-btn" aria-haspopup="listbox" aria-expanded="false">` +
    `<span class="msel-text"></span><span class="msel-caret" aria-hidden="true"></span></button>`;
  const btn = host.querySelector(".msel-btn");
  const textEl = host.querySelector(".msel-text");
  const panel = document.createElement("div");
  panel.className = "rb-msel-panel";
  panel.setAttribute("role", "listbox");
  panel.setAttribute("aria-multiselectable", "true");
  document.body.appendChild(panel);

  let options = [];
  let selected = [];
  let placeholder = "Todos";
  let open = false;
  let searchQ = "";

  const labelOf = (v) => (options.find((o) => o.value === v) || {}).label || v;

  function syncButton() {
    const n = selected.length;
    if (!n) {
      textEl.textContent = placeholder;
      btn.removeAttribute("title");
    } else if (n === 1) {
      textEl.textContent = labelOf(selected[0]);
      btn.title = labelOf(selected[0]);
    } else {
      textEl.textContent = `${n} selecionados`;
      btn.title = selected.map(labelOf).join(", ");
    }
    btn.classList.toggle("has-value", n > 0);
    btn.classList.toggle("is-open", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function visibleOptions() {
    const q = searchQ.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q));
  }

  function renderList() {
    const list = panel.querySelector(".msel-list");
    if (!list) return;
    const vis = visibleOptions();
    if (!vis.length) {
      list.innerHTML = `<div class="msel-empty">Nenhuma opção</div>`;
      return;
    }
    let lastGroup = null;
    list.innerHTML = vis
      .map((o) => {
        let head = "";
        if (o.group && o.group !== lastGroup) head = `<div class="msel-group">${esc(o.group)}</div>`;
        lastGroup = o.group || null;
        const checked = selected.includes(o.value) ? " checked" : "";
        return `${head}<label class="msel-opt"><input type="checkbox" value="${esc(o.value)}"${checked} /><span>${esc(o.label)}</span></label>`;
      })
      .join("");
  }

  function renderPanel() {
    panel.innerHTML =
      `<div class="msel-toolbar"><button type="button" data-msel="clear">Limpar</button><button type="button" data-msel="all">Marcar todos</button></div>` +
      (options.length > 8 ? `<input type="search" class="msel-search" placeholder="Buscar…" value="${esc(searchQ)}" />` : "") +
      `<div class="msel-list"></div>`;
    renderList();
  }

  function positionPanel() {
    const rect = btn.getBoundingClientRect();
    const width = Math.max(rect.width, 240);
    let left = rect.left;
    if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
    panel.style.width = `${width}px`;
    panel.style.left = `${left}px`;
    const top = rect.bottom + 6;
    panel.style.top = `${top}px`;
    const h = panel.offsetHeight || 280;
    if (top + h > window.innerHeight - 8 && rect.top > h + 8) panel.style.top = `${Math.max(8, rect.top - 6 - h)}px`;
  }

  function setSelected(next, silent) {
    const allowed = new Set(options.map((o) => o.value));
    selected = [...new Set(next)].filter((v) => v && allowed.has(v));
    syncButton();
    if (open) renderList();
    if (!silent) onChange();
  }

  function openPanel() {
    closeAllMsel(api);
    open = true;
    searchQ = "";
    renderPanel();
    panel.classList.add("is-open");
    syncButton();
    positionPanel();
    const s = panel.querySelector(".msel-search");
    if (s) s.focus();
  }

  function closePanel() {
    if (!open) return;
    open = false;
    searchQ = "";
    panel.classList.remove("is-open");
    syncButton();
  }

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    if (open) closePanel();
    else openPanel();
  });

  panel.addEventListener("click", (e) => {
    const act = e.target.closest("[data-msel]");
    if (act) {
      e.preventDefault();
      if (act.dataset.msel === "clear") setSelected([]);
      else setSelected(selected.concat(visibleOptions().map((o) => o.value)));
      return;
    }
    const opt = e.target.closest(".msel-opt");
    if (!opt) return;
    e.preventDefault();
    api.toggle(opt.querySelector("input").value);
  });

  panel.addEventListener("input", (e) => {
    if (!e.target.classList.contains("msel-search")) return;
    searchQ = e.target.value;
    renderList();
  });

  const api = {
    host,
    panel,
    values: () => selected.slice(),
    has: (v) => selected.includes(v),
    set: setSelected,
    toggle(v) {
      setSelected(selected.includes(v) ? selected.filter((x) => x !== v) : selected.concat([v]));
    },
    setOptions(opts, blank) {
      options = opts.map((o) => ({ value: String(o.value), label: String(o.label), group: o.group || "" }));
      if (blank) placeholder = blank;
      setSelected(selected, true);
      if (open) {
        renderPanel();
        positionPanel();
      }
    },
    close: closePanel,
  };
  MSEL[id] = api;
  syncButton();
  return api;
}

function selVals(id) {
  return MSEL[id] ? MSEL[id].values() : [];
}

function fillSelect(id, values, blank, labels) {
  if (!MSEL[id]) return;
  MSEL[id].setOptions(values.map((v) => ({ value: v, label: (labels && labels[v]) || v })), blank);
}

function isLojaFora(loja) {
  const l = String(loja || "")
    .trim()
    .toUpperCase();
  return l.startsWith("C026") || l.startsWith("CF002") || l.startsWith("R066");
}

function segmentoLabel(seg) {
  return SEGMENTO_LABEL[seg] || seg || dash;
}

function empresaInfo(item) {
  const nro = String((item && item.nroempresa) || "").trim();
  const nroNorm = nro.replace(/^0+/, "") || nro;
  const loja = String((item && (typeof item === "string" ? item : item.loja)) || "").trim();
  const map = (DATA && DATA.empresas) || {};
  const byLoja = (DATA && DATA.empresas_loja) || {};
  return map[nroNorm] || map[nro] || byLoja[loja] || { nroempresa: nroNorm, loja, segmento: (item && item.segmento) || "" };
}

function segmentoOf(item) {
  if (item && item.segmento) return item.segmento;
  return empresaInfo(item).segmento || "";
}

function segTag(seg) {
  if (!seg) return "";
  const cls = String(seg).toLowerCase();
  return `<span class="seg-tag seg-${esc(cls)}">${esc(SEGMENTO_SHORT[seg] || segmentoLabel(seg))}</span>`;
}

function coberturaLista() {
  const cadastro = (DATA && DATA.cobertura) || [];
  if (cadastro.length) return cadastro.filter((e) => e.loja && !isLojaFora(e.loja));
  return ((DATA.filtros && DATA.filtros.lojas) || [])
    .filter((l) => l && !isLojaFora(l))
    .map((loja) => ({ loja, nroempresa: "", segmento: segmentoOf({ loja }) || "LOJAS" }));
}

function lojasDoFiltro() {
  const segs = selVals("f-segmento");
  return ((DATA.filtros && DATA.filtros.lojas) || [])
    .filter((l) => l && !isLojaFora(l))
    .filter((l) => !segs.length || segs.includes(segmentoOf({ loja: l })));
}

function fillSelectLojas() {
  if (!MSEL["f-loja"]) return;
  const lojas = lojasDoFiltro();
  const groups = { LOJAS: [], EMPORIOS: [], MERCEARIA: [], OUTROS: [] };
  lojas.forEach((l) => {
    const s = segmentoOf({ loja: l });
    (groups[s] || groups.OUTROS).push(l);
  });
  const order = SEGMENTOS_COBERTURA.concat(["OUTROS"]);
  const used = order.filter((s) => (groups[s] || []).length);
  const opts = [];
  used.forEach((s) => {
    const group = used.length > 1 ? (s === "OUTROS" ? "Outros" : segmentoLabel(s)) : "";
    groups[s].forEach((v) => opts.push({ value: v, label: v, group }));
  });
  MSEL["f-loja"].setOptions(opts, "Todas as unidades");
}

function isForn331(item) {
  const seq = String((item && (item.seqpessoa || item.seq_pessoa)) || "").trim();
  if (seq === "331") return true;
  const nome = typeof item === "string" ? item : (item && item.fornecedor) || "";
  const f = String(nome || "").trim();
  return f === "331" || f.startsWith("331 ") || f.startsWith("331-");
}

function painelEmpresaCode(empresa) {
  const s = String(empresa || "").trim();
  const i = s.indexOf("-");
  return (i >= 0 ? s.slice(0, i) : s).trim().toUpperCase();
}

function painelFornCode(fornecedor) {
  const s = String(fornecedor || "").trim();
  const i = s.indexOf("-");
  return (i >= 0 ? s.slice(0, i) : s).trim();
}

/** Mesmas exclusões do Painel (Recebimentos), incl. fornecedor 331. */
function isPainelBusinessExcluded(row) {
  if (PAINEL_EXCL_EMP[painelEmpresaCode(row.empresa)]) return true;
  const fornCode = painelFornCode(row.fornecedor);
  if (fornCode === "331" || isForn331(row)) return true;
  const forn = String(row.fornecedor || "").toUpperCase();
  if (forn.includes(RIO_GRANDE_NAME) && fornCode !== RIO_GRANDE_KEEP_CODE) return true;
  return false;
}

function decodePainelText(buffer) {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
  const asLatin = new TextDecoder("windows-1252").decode(bytes);
  const asUtf = new TextDecoder("utf-8").decode(bytes);
  if (asUtf.includes("\uFFFD")) return asLatin;
  return asUtf;
}

/** O ERP as vezes marca a coluna com " **" (ex.: DTAEMISSAO **). */
function painelColName(raw) {
  return String(raw || "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toUpperCase()
    .replace(/(?:\s*\*+)+$/, "")
    .trim();
}

function parsePainelDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return "";
}

function parsePainelMoney(raw) {
  if (raw == null || raw === "") return 0;
  let s = String(raw).trim();
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function notePainelPeriodo(iso) {
  if (!iso) return;
  if (!PAINEL_PERIODO.inicio || iso < PAINEL_PERIODO.inicio) PAINEL_PERIODO.inicio = iso;
  if (!PAINEL_PERIODO.fim || iso > PAINEL_PERIODO.fim) PAINEL_PERIODO.fim = iso;
}

function parsePainelCsv(text) {
  PAINEL_PERIODO = { inicio: "", fim: "" };
  const zeradas = new Set();
  const positivas = new Set();
  const finish = (rows) => {
    positivas.forEach((c) => zeradas.delete(c));
    CHAVES_VALOR_ZERO = zeradas;
    return rows;
  };
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
  if (!lines.length) return finish([]);
  const header = lines[0].split(";");
  const idx = {};
  for (let i = 0; i < header.length; i++) {
    const name = painelColName(header[i]);
    if (name && idx[name] == null) idx[name] = i;
  }
  const headerLen = header.length;
  const fornIdx = idx.FORNECEDOR;
  const col = (parts, name) => {
    const j = idx[name];
    return j == null ? "" : String(parts[j] != null ? parts[j] : "").trim();
  };
  const alignParts = (parts) => {
    const extra = parts.length - headerLen;
    if (extra <= 0 || fornIdx == null) return parts;
    return parts.slice(0, fornIdx).concat(
      [parts.slice(fornIdx, fornIdx + extra + 1).join(";")],
      parts.slice(fornIdx + extra + 1)
    );
  };
  const rows = [];
  for (let li = 1; li < lines.length; li++) {
    const line = lines[li];
    if (!line || !line.trim()) continue;
    const parts = alignParts(line.split(";"));
    const situacao = (col(parts, "SITUACAO_") || col(parts, "SITUACAO")).toUpperCase();
    if (situacao === "RECEBIDA" || situacao === "I") continue;
    const chave = col(parts, "CHAVE_ACESSO") || col(parts, "NFECHAVEACESSO");
    const valor = parsePainelMoney(col(parts, "VALOR_TOTAL") || col(parts, "VLRTOTALNF"));
    const dataEntrada = parsePainelDate(col(parts, "DATA_ENTRADA") || col(parts, "DTAENTRADA"));
    notePainelPeriodo(dataEntrada);
    if (valor === 0) {
      if (chave) zeradas.add(chave);
      continue;
    }
    if (chave) positivas.add(chave);
    const row = {
      empresa: col(parts, "EMPRESA"),
      fornecedor: col(parts, "FORNECEDOR"),
      dataEntrada,
      chave,
    };
    if (isPainelBusinessExcluded(row)) continue;
    if (!row.chave || !row.dataEntrada) continue;
    rows.push(row);
  }
  return finish(rows);
}

function aplicarNotasValorZerado() {
  if (ZERO_VALOR_APLICADO || !DATA || !PAINEL_READY) return;
  ZERO_VALOR_APLICADO = true;
  if (!CHAVES_VALOR_ZERO.size) return;
  const keep = (arr) => (arr || []).filter((r) => {
    const c = String((r && r.chave) || "").trim();
    return !c || !CHAVES_VALOR_ZERO.has(c);
  });
  DATA.lancamentos = keep(DATA.lancamentos);
  DATA.inconsistencias = keep(DATA.inconsistencias);
  DATA.operacional = keep(DATA.operacional);
  DATA.nfs = keep(DATA.nfs);
  if (DATA.timelines) {
    Object.keys(DATA.timelines).forEach((id) => {
      const i = id.indexOf("|");
      const chave = i >= 0 ? id.slice(i + 1) : "";
      if (chave && CHAVES_VALOR_ZERO.has(chave)) delete DATA.timelines[id];
    });
  }
  const ops = DATA.operacional || [];
  const inc = DATA.inconsistencias || [];
  const nfsEntrada = (DATA.lancamentos || []).length;
  const nfInc = new Set(inc.map((r) => r.nf_id)).size;
  const t = DATA.totais || (DATA.totais = {});
  t.nfs_entrada = nfsEntrada;
  t.itens_inconsistentes = inc.length;
  t.nfs_inconsistentes = nfInc;
  t.operacionais = ops.length;
  t.exclusoes_nf = ops.filter((r) => r.tipo === "exclusao_nf").length;
  t.exclusoes_produto = ops.filter((r) => r.tipo === "exclusao_produto").length;
  t.alteracoes_fiscais = ops.filter((r) => r.tipo === "alteracao_fiscal").length;
  t.taxa_nfs = nfsEntrada ? Math.round((nfInc / nfsEntrada) * 10000) / 100 : 0;
}

function chaveAuditoria(r) {
  if (!r || isLojaFora(r.loja) || isForn331(r)) return "";
  return String(r.chave || "").trim();
}

/** Chaves da auditoria. Central = inclusão (IN) ou ação da aba Operacional. */
function chavesAuditoriaSets() {
  const central = new Set();
  const qualquerIn = new Set();
  const conhecida = new Set();
  const marca = (r, c, inclusao) => {
    conhecida.add(c);
    if (inclusao) qualquerIn.add(c);
    if (r.usuario_eh_central || isCentralCode(r.usuario)) central.add(c);
  };
  (DATA && DATA.lancamentos ? DATA.lancamentos : []).forEach((r) => {
    const c = chaveAuditoria(r);
    if (c) marca(r, c, true);
  });
  (DATA && DATA.operacional ? DATA.operacional : []).forEach((r) => {
    const c = chaveAuditoria(r);
    if (c) marca(r, c, false);
  });
  return { central, qualquerIn, conhecida };
}

async function loadPainel() {
  if (PAINEL_READY || PAINEL_LOADING) return;
  PAINEL_LOADING = true;
  try {
    if (PAINEL_VIA_SCRIPT) {
      PAINEL_ROWS = parsePainelCsv(await loadPainelEmbutido());
    } else {
      PAINEL_ROWS = parsePainelCsv(decodePainelText(await fetchPainelBuffer()));
    }
    PAINEL_READY = true;
  } catch (err) {
    console.error("Painel (cruzamento):", err);
    PAINEL_ROWS = [];
    CHAVES_VALOR_ZERO = new Set();
    PAINEL_READY = false;
  } finally {
    PAINEL_LOADING = false;
    if (PAINEL_READY) aplicarNotasValorZerado();
    if (DATA && $("meta")) $("meta").textContent = metaLabel(DATA);
    fillDatas();
    if (DATA && TAB !== "receb" && TAB !== "inc" && TAB !== "fluxo" && TAB !== "resumo") render();
  }
}

function filters(skip) {
  const f = {
    q: "",
    data: selVals("f-data"),
    loja: selVals("f-loja"),
    forn: selVals("f-forn"),
    tipo: selVals("f-tipo"),
    segmento: selVals("f-segmento"),
    grupo: "",
    user: "",
  };
  if (skip) f[skip] = [];
  return f;
}

function matchGrupo(ehCentral, grupoFiltro) {
  if (!grupoFiltro) return true;
  if (grupoFiltro === "central") return !!ehCentral;
  if (grupoFiltro === "lojas") return !ehCentral;
  return true;
}

function matchUser(code, wanted) {
  if (!wanted) return true;
  return normUser(code) === normUser(wanted);
}

function matchText(item, q) {
  if (!q) return true;
  const blob = [
    item.numeronf,
    item.serienf,
    item.chave,
    item.loja,
    item.segmento,
    item.fornecedor,
    item.produto,
    item.produto_codigo,
    item.produto_nome,
    item.mensagem,
    item.justificativa,
    item.aceite_usuario,
    item.aceite_nome,
    item.aceite_grupo,
    item.usuario,
    item.usuario_nome,
    item.usuario_grupo,
    item.campo,
  ]
    .join(" ")
    .toLowerCase();
  return blob.includes(q);
}

function matchBase(item, f) {
  if (isLojaFora(item.loja)) return false;
  if (isForn331(item)) return false;
  if (f.data.length && !f.data.includes(item.data)) return false;
  if (f.loja.length && !f.loja.includes(item.loja)) return false;
  if (f.forn.length && !f.forn.includes(item.fornecedor)) return false;
  if (f.segmento.length && !f.segmento.includes(segmentoOf(item))) return false;
  return matchText(item, f.q);
}

function filteredInc(opts) {
  const f = filters(opts && opts.skip);
  const skipPerson = opts && opts.skipPerson;
  return DATA.inconsistencias.filter((i) => {
    if (!matchBase(i, f)) return false;
    if (f.tipo.length && !f.tipo.includes(i.tipo)) return false;
    if (!skipPerson) {
      const ace = i.aceite_usuario || i.usuario;
      if (!matchGrupo(i.aceite_eh_central ?? isCentralCode(ace), f.grupo)) return false;
      if (!matchUser(ace, f.user) && !matchUser(i.usuario, f.user)) return false;
    }
    return true;
  });
}

function filteredOps(opts) {
  const f = filters();
  const skipPerson = opts && opts.skipPerson;
  return DATA.operacional.filter((i) => {
    if (!matchBase(i, f)) return false;
    if (f.tipo.length && !f.tipo.includes(i.tipo)) return false;
    if (!skipPerson) {
      if (!matchGrupo(i.usuario_eh_central ?? isCentralCode(i.usuario), f.grupo)) return false;
      if (!matchUser(i.usuario, f.user)) return false;
    }
    return true;
  });
}

function filteredLanc(opts) {
  const f = filters(opts && opts.skip);
  const skipPerson = opts && opts.skipPerson;
  return (DATA.lancamentos || []).filter((i) => {
    if (!matchBase(i, f)) return false;
    if (!skipPerson) {
      if (!matchGrupo(i.usuario_eh_central ?? isCentralCode(i.usuario), f.grupo)) return false;
      if (!matchUser(i.usuario, f.user)) return false;
    }
    return true;
  });
}

function shortName(s, n) {
  const t = String(s || "");
  return t.length > n ? t.slice(0, n - 1) + "..." : t;
}

function execStats(skip) {
  const inc = filteredInc({ skip });
  const lanc = filteredLanc({ skipPerson: true, skip });
  const volume = {};
  lanc.forEach((r) => {
    if (r.loja) volume[r.loja] = (volume[r.loja] || 0) + 1;
  });
  const lojaItens = {};
  const lojaNfs = {};
  const tipoItens = {};
  const tipoNfs = {};
  const fornItens = {};
  const fornNfs = {};
  inc.forEach((i) => {
    const loja = i.loja || "sem loja";
    const tipo = i.tipo || "outros";
    const forn = i.fornecedor || "sem fornecedor";
    lojaItens[loja] = (lojaItens[loja] || 0) + 1;
    tipoItens[tipo] = (tipoItens[tipo] || 0) + 1;
    fornItens[forn] = (fornItens[forn] || 0) + 1;
    (lojaNfs[loja] || (lojaNfs[loja] = new Set())).add(i.nf_id);
    (tipoNfs[tipo] || (tipoNfs[tipo] = new Set())).add(i.nf_id);
    (fornNfs[forn] || (fornNfs[forn] = new Set())).add(i.nf_id);
  });
  const rank = (itens, nfs, extra) =>
    Object.keys(itens)
      .map((nome) => {
        const qtdNf = (nfs[nome] && nfs[nome].size) || 0;
        const row = { nome, itens: itens[nome], nfs: qtdNf };
        if (extra) extra(row);
        return row;
      })
      .sort((a, b) => b.nfs - a.nfs || b.itens - a.itens || a.nome.localeCompare(b.nome));
  const lojas = rank(lojaItens, lojaNfs, (row) => {
    const ent = volume[row.nome] || 0;
    row.entrada = ent;
    row.taxa = ent ? (row.nfs / ent) * 100 : null;
  });
  const tipos = rank(tipoItens, tipoNfs);
  const fornecedores = rank(fornItens, fornNfs);
  const nfsInc = new Set(inc.map((i) => i.nf_id)).size;
  return { inc, lanc, lojas, tipos, fornecedores, nfsInc, volume };
}

function renderRankBars(id, items, opts) {
  const el = $(id);
  if (!el) return;
  const list = (items || []).slice(0, opts.limit || 10);
  const max = Math.max(1, ...list.map(opts.value));
  el.innerHTML = list.length
    ? list
        .map((it, i) => {
          const w = (opts.value(it) / max) * 100;
          const hot = i === 0 ? " hot1" : i === 1 ? " hot2" : i === 2 ? " hot3" : "";
          const inner = `<span class="pos">${i + 1}</span>
            <span class="name">${opts.tag ? opts.tag(it) : ""}${esc(opts.label(it))}</span>
            <span class="track"><i style="width:${w}%"></i></span>
            <span class="qty">${opts.fmt(it)}</span>`;
          const key = opts.filterKey;
          if (!key) return `<div class="rank-bar is-static${hot}" title="${esc(opts.label(it))}">${inner}</div>`;
          const val = opts.filterVal(it);
          const on = selVals(`f-${key}`).includes(val) ? " is-active" : "";
          return `<button type="button" class="rank-bar${hot}${on}" data-filter-key="${esc(key)}" data-filter-val="${esc(val)}" title="${esc(opts.label(it))} - clique para filtrar">${inner}</button>`;
        })
        .join("")
    : `<div class="muted">${esc(opts.empty || "Sem dados no recorte atual.")}</div>`;
}


function teamStats() {
  const membros = (DATA.equipe || []).map((m) => ({
    codigo: normUser(m.codigo),
    nome: prettyName(m.nome),
    grupo: m.grupo,
    nfs_lancadas: 0,
    lojas_atendidas: new Set(),
    itens_aceitos: 0,
    nfs_aceitas: new Set(),
    exclusoes_nf: 0,
    exclusoes_produto: 0,
  }));
  const byCode = {};
  membros.forEach((m) => {
    byCode[m.codigo] = m;
  });

  const lancAll = filteredLanc({ skipPerson: true });
  let lancCentral = 0;
  let lancLojas = 0;
  lancAll.forEach((row) => {
    const n = normUser(row.usuario);
    if (byCode[n]) {
      byCode[n].nfs_lancadas += 1;
      if (row.loja) byCode[n].lojas_atendidas.add(row.loja);
      lancCentral += 1;
    } else {
      lancLojas += 1;
    }
  });

  const incAll = filteredInc({ skipPerson: true });
  let itensCentral = 0;
  let itensLojas = 0;
  const nfsAceiteC = new Set();
  const nfsAceiteL = new Set();
  incAll.forEach((i) => {
    const n = normUser(i.aceite_usuario || i.usuario);
    if (byCode[n] || i.aceite_eh_central) {
      itensCentral += 1;
      nfsAceiteC.add(i.nf_id);
      if (byCode[n]) {
        byCode[n].itens_aceitos += 1;
        byCode[n].nfs_aceitas.add(i.nf_id);
      }
    } else {
      itensLojas += 1;
      nfsAceiteL.add(i.nf_id);
    }
  });

  const opsAll = filteredOps({ skipPerson: true });
  let enC = 0;
  let enL = 0;
  let epC = 0;
  let epL = 0;
  opsAll.forEach((i) => {
    const n = normUser(i.usuario);
    const central = !!(byCode[n] || i.usuario_eh_central);
    if (i.tipo === "exclusao_nf") {
      if (central) {
        enC += 1;
        if (byCode[n]) byCode[n].exclusoes_nf += 1;
      } else enL += 1;
    } else if (i.tipo === "exclusao_produto") {
      if (central) {
        epC += 1;
        if (byCode[n]) byCode[n].exclusoes_produto += 1;
      } else epL += 1;
    }
  });

  const porDia = {};
  lancAll.forEach((row) => {
    if (!row.data) return;
    if (!porDia[row.data]) porDia[row.data] = { data: row.data, central: 0, lojas: 0 };
    if (byCode[normUser(row.usuario)] || row.usuario_eh_central) porDia[row.data].central += 1;
    else porDia[row.data].lojas += 1;
  });

  membros.sort((a, b) => b.nfs_lancadas - a.nfs_lancadas || b.itens_aceitos - a.itens_aceitos || a.nome.localeCompare(b.nome));
  return {
    membros,
    lancCentral,
    lancLojas,
    itensCentral,
    itensLojas,
    nfsAceiteC: nfsAceiteC.size,
    nfsAceiteL: nfsAceiteL.size,
    enC,
    enL,
    epC,
    epL,
    porDia: Object.keys(porDia)
      .sort()
      .map((k) => porDia[k]),
    lancamentos: lancAll.filter((r) => byCode[normUser(r.usuario)] || r.usuario_eh_central),
    incByNf: incAll.reduce((acc, i) => {
      acc[i.nf_id] = (acc[i.nf_id] || 0) + 1;
      return acc;
    }, {}),
  };
}

function ymdLocal(date) {
  const d = date || new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function ymdShift(ymd, days) {
  const [y, m, d] = String(ymd || "")
    .split("-")
    .map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(y, m - 1, d + days);
  return ymdLocal(dt);
}

function rotuloDiaOperacional(data, filtrado) {
  if (filtrado) {
    const hoje = ymdLocal();
    if (data === hoje) return "Hoje · filtrado";
    if (data === ymdShift(hoje, -1)) return "Ontem · filtrado";
    return "Dia filtrado";
  }
  return "Ultimo dia util";
}

function isDiaUtil(ymd) {
  const [y, m, d] = String(ymd || "").split("-").map(Number);
  if (!y || !m || !d) return false;
  const dow = new Date(y, m - 1, d).getDay();
  // Varejo: seg–sáb. Domingo não conta.
  return dow >= 1 && dow <= 6;
}

function segsPainelCentralAtivos() {
  const filtroSegs = selVals("f-segmento");
  if (!filtroSegs.length) return SEGMENTOS_PAINEL_CENTRAL.slice();
  return SEGMENTOS_PAINEL_CENTRAL.filter((s) => filtroSegs.includes(s));
}

function datasPainelCentral() {
  const segs = new Set(SEGMENTOS_PAINEL_CENTRAL);
  const set = new Set();
  for (let i = 0; i < PAINEL_ROWS.length; i++) {
    const r = PAINEL_ROWS[i];
    if (!r.dataEntrada) continue;
    const seg = segmentoOf({ loja: r.empresa });
    if (!segs.has(seg)) continue;
    set.add(r.dataEntrada);
  }
  return [...set].sort();
}

/** Ultimo dia util com dados no Painel, excluindo hoje (dia ainda em aberto). */
function ultimoDiaUtilPainel() {
  const hoje = ymdLocal();
  const datas = datasPainelCentral();
  for (let i = datas.length - 1; i >= 0; i--) {
    const d = datas[i];
    if (d >= hoje) continue;
    if (isDiaUtil(d)) return d;
  }
  return "";
}

/**
 * Card do dia operacional: Painel (entrada) × Central (inclusão ou aba Operacional), só Lojas e Mercearias.
 */
function diaOperacionalCentral() {
  const filtrada = selVals("f-data").sort().pop() || "";
  const datasPainel = PAINEL_READY ? datasPainelCentral() : [];
  const datasAudit = [...new Set((DATA.lancamentos || []).concat(DATA.operacional || []).map((r) => r.data).filter(Boolean))].sort();
  const data =
    filtrada ||
    (PAINEL_READY ? ultimoDiaUtilPainel() : "") ||
    datasPainel[datasPainel.length - 1] ||
    datasAudit[datasAudit.length - 1] ||
    "";
  const segsOk = new Set(segsPainelCentralAtivos());
  const { central, qualquerIn, conhecida } = chavesAuditoriaSets();

  const bySeg = {};
  SEGMENTOS_PAINEL_CENTRAL.forEach((s) => {
    bySeg[s] = { nfsDia: 0, nfsCentral: 0, semIn: 0, ausentes: 0, unidades: new Set() };
  });

  let nfs = 0;
  let totalDia = 0;
  let semIn = 0;
  let ausentes = 0;
  const unidades = new Set();

  if (PAINEL_READY && data) {
    for (let i = 0; i < PAINEL_ROWS.length; i++) {
      const r = PAINEL_ROWS[i];
      if (r.dataEntrada !== data) continue;
      const seg = segmentoOf({ loja: r.empresa });
      if (!segsOk.has(seg)) continue;
      totalDia += 1;
      if (r.empresa) unidades.add(r.empresa);
      const g = bySeg[seg];
      if (g) {
        g.nfsDia += 1;
        if (r.empresa) g.unidades.add(r.empresa);
      }
      if (central.has(r.chave)) {
        nfs += 1;
        if (g) g.nfsCentral += 1;
      } else if (!qualquerIn.has(r.chave)) {
        semIn += 1;
        if (g) g.semIn += 1;
        if (!conhecida.has(r.chave)) {
          ausentes += 1;
          if (g) g.ausentes += 1;
        }
      }
    }
  }

  const grupos = SEGMENTOS_PAINEL_CENTRAL.map((seg) => {
    if (segsOk.size && !segsOk.has(seg)) return null;
    const g = bySeg[seg];
    if (!g || !g.nfsDia) return null;
    const pct = (g.nfsCentral / g.nfsDia) * 100;
    return {
      seg,
      label: segmentoLabel(seg),
      nfsCentral: g.nfsCentral,
      nfsDia: g.nfsDia,
      semIn: g.semIn,
      pct,
      unidades: g.unidades.size,
    };
  }).filter(Boolean);

  const pct = totalDia ? (nfs / totalDia) * 100 : 0;
  const auditoriaAte = (DATA && DATA.periodo && DATA.periodo.fim) || "";
  const semCobertura = Boolean(auditoriaAte && data > auditoriaAte && totalDia > 0 && ausentes === totalDia);
  return {
    data,
    filtrado: Boolean(filtrada),
    loading: !PAINEL_READY,
    nfs,
    totalDia,
    semIn,
    pct,
    unidades: unidades.size,
    grupos,
    semCobertura,
    auditoriaAte,
  };
}

/** Dia com mais unidades (Lojas/Mercearias) cuja entrada no Painel foi tratada pela Central. */
function recordeLojasCentral() {
  if (!PAINEL_READY) return null;
  const segsOk = new Set(segsPainelCentralAtivos());
  if (!segsOk.size) return null;
  const { central } = chavesAuditoriaSets();
  const porDia = {};
  for (let i = 0; i < PAINEL_ROWS.length; i++) {
    const r = PAINEL_ROWS[i];
    if (!r.dataEntrada || !r.empresa || !r.chave) continue;
    const seg = segmentoOf({ loja: r.empresa });
    if (!segsOk.has(seg)) continue;
    if (!central.has(r.chave)) continue;
    if (!porDia[r.dataEntrada]) porDia[r.dataEntrada] = new Set();
    porDia[r.dataEntrada].add(r.empresa);
  }
  let best = null;
  Object.keys(porDia).forEach((data) => {
    const lojas = porDia[data].size;
    if (!best || lojas > best.lojas || (lojas === best.lojas && data > best.data)) {
      best = { data, lojas };
    }
  });
  return best;
}

function renderDiaCentral() {
  const el = $("dia-central");
  if (!el) return;
  if (TAB !== "central") {
    el.classList.add("hidden");
    return;
  }
  el.classList.remove("hidden");
  const d = diaOperacionalCentral();
  if (!d.data) {
    el.innerHTML = `<div class="dia-central-card" style="cursor:default"><div class="dia-central-when"><span class="lbl">Dia operacional</span><strong>${dash}</strong></div></div>`;
    return;
  }
  const titulo = d.semCobertura
    ? `Essas notas ainda não estão na auditoria (vai até ${fmtData(d.auditoriaAte)}). A aba Operacional mostra o que a Central fez até essa data.`
    : d.filtrado
      ? "Painel × Central (Lojas e Mercearias). Clique para limpar o filtro desta data"
      : "Painel × Central (Lojas e Mercearias). Clique para filtrar este dia";
  const gruposHtml = d.grupos
    .map((g) => {
      const on = selVals("f-segmento").includes(g.seg) ? " is-on" : "";
      const unidadeLbl = g.unidades === 1 ? "unidade" : "unidades";
      const cor = d.semCobertura ? "inherit" : metaColor(g.pct, 100);
      const sub = d.semCobertura
        ? `em ${fmt(g.unidades)} ${unidadeLbl} · fora da auditoria`
        : `${fmtPct(g.pct)} · em ${fmt(g.unidades)} ${unidadeLbl} · ${fmt(g.semIn)} sem inclusão`;
      return `<button type="button" class="dia-grupo${on}" data-filter-key="segmento" data-filter-val="${esc(g.seg)}" title="Filtrar ${esc(g.label)}">
        <span class="lbl">${esc(g.label)}</span>
        <b style="color:${cor}">${fmt(g.nfsCentral)} <small>de ${fmt(g.nfsDia)}</small></b>
        <div class="track"><i style="width:${g.pct}%;background:${cor}"></i></div>
        <div class="sub">${sub}</div>
      </button>`;
    })
    .join("");
  const recorde = recordeLojasCentral();
  const recordeOn = recorde && selVals("f-data").includes(recorde.data);
  const recordeHtml = recorde && recorde.lojas
    ? `<button type="button" class="dia-central-recorde${recordeOn ? " is-on" : ""}" data-dia="${esc(recorde.data)}" title="Dia em que a Central atendeu mais unidades (Painel × Central, Lojas e Mercearias). Clique para filtrar">
        <span class="lbl">Mais unidades no dia</span>
        <b>${fmtData(recorde.data)}</b>
        <div class="sub">${fmt(recorde.lojas)} unidades${recorde.data === ymdLocal() ? " · hoje" : ""}</div>
      </button>`
    : "";
  const unidadeLbl = d.unidades === 1 ? "unidade" : "unidades";
  const totalVal = d.loading ? dash : fmt(d.totalDia);
  const totalSub = d.loading ? "carregando painel…" : `em ${fmt(d.unidades)} ${unidadeLbl}`;
  const centralVal = d.loading ? dash : fmt(d.nfs);
  const centralCor = d.loading || d.semCobertura ? "inherit" : metaColor(d.pct, 100);
  const centralSub = d.loading
    ? "aguarde"
    : d.semCobertura
      ? `auditoria só vai até ${fmtData(d.auditoriaAte)}`
      : `de ${fmt(d.totalDia)} notas · ${fmtPct(d.pct)} · ${fmt(d.semIn)} sem inclusão`;
  el.innerHTML = `<div class="dia-central-wrap">
    <div class="dia-central-top">
      <button type="button" class="dia-central-card" data-dia="${esc(d.data)}" title="${esc(titulo)}">
        <div class="dia-central-when">
          <span class="lbl">${rotuloDiaOperacional(d.data, d.filtrado)}</span>
          <strong>${fmtData(d.data)}</strong>
        </div>
        <div class="dia-central-stat">
          <span class="lbl">Notas no dia</span>
          <b>${totalVal}</b>
          <div class="sub">${totalSub}</div>
        </div>
        <div class="dia-central-stat">
          <span class="lbl">Central tratou</span>
          <b style="color:${centralCor}">${centralVal}</b>
          <div class="sub">${centralSub}</div>
        </div>
      </button>
      ${recordeHtml}
    </div>
    <div class="dia-grupos dia-grupos-2">${gruposHtml}</div>
  </div>`;
}

function renderKpis() {
  const t = DATA.totais;
  const headline = $("headline");
  $("kpis").classList.toggle("kpis-4", TAB === "central");
  if (TAB === "central") {
    const s = teamStats();
    const x = execStats();
    const totVol = s.lancCentral + s.lancLojas;
    const pctVol = totVol ? (s.lancCentral / totVol) * 100 : 0;
    const corVol = metaColor(pctVol, 100);
    const tomVol = metaTone(pctVol, 100);
    const pend = typeof window.pendenciasResumo === "function" ? window.pendenciasResumo() : { status: "carregando" };
    const pendOk = pend.status === "ok";
    const pendTom = pendOk ? (pend.total ? "bad" : "good") : "";
    const pendVal = pendOk ? fmt(pend.total) : dash;
    const pendSub = pendOk
      ? `${fmt(pend.nfs)} NFs · ${fmt(pend.numLojas)} lojas · mais antiga ${fmt(pend.maxDias)} d`
      : pend.status === "erro"
        ? "erro ao ler a planilha"
        : "carregando planilha...";
    const dom = pendOk ? pend.topTipo : null;
    const domNome = dom ? dom.nome : dash;
    const domSub = dom
      ? `${fmt(dom.qtd)} pendencia(s) · ${fmtPct((dom.qtd / pend.total) * 100)} do total`
      : pendOk
        ? "sem pendencias em aberto"
        : pendSub;
    $("kpis").innerHTML = `
      <article class="card"><div class="lbl">NFs no periodo</div><div class="val">${fmt(x.lanc.length)}</div><div class="sub">lote ${fmt(t.nfs_entrada)}</div></article>
      <article class="card ${tomVol}"><div class="lbl">Central no volume</div><div class="val" style="color:${corVol}">${fmtPct(pctVol)}</div><div class="sub">${fmt(s.lancCentral)} NFs lancadas · meta 100%</div></article>
      <article class="card ${pendTom} is-link" data-goto-tab="inc" role="link" tabindex="0" title="Abrir a aba Inconsistencias"><div class="lbl">Inconsistencias em aberto</div><div class="val">${pendVal}</div><div class="sub">${esc(pendSub)}</div><div class="sub card-link">ver na aba Inconsistencias →</div></article>
      <article class="card is-link" data-goto-tab="inc" role="link" tabindex="0" title="Abrir a aba Inconsistencias"><div class="lbl">Inconsistencia dominante</div><div class="val-text" title="${esc(domNome)}">${esc(domNome)}</div><div class="sub">${esc(domSub)}</div></article>    `;
  }
  headline.textContent = "";
  headline.className = "headline hidden";
  if (TAB === "central") return;
  const rows = TAB === "ops" ? filteredOps() : filteredInc();
  if (TAB === "ops") {
    $("kpis").innerHTML = `
      <article class="card"><div class="lbl">Eventos filtrados</div><div class="val">${fmt(rows.length)}</div><div class="sub">${fmt(t.operacionais)} no lote</div></article>
      <article class="card"><div class="lbl">Exclusoes de NF</div><div class="val">${fmt(rows.filter((r) => r.tipo === "exclusao_nf").length)}</div><div class="sub">lote ${fmt(t.exclusoes_nf)}</div></article>
      <article class="card"><div class="lbl">Exclusoes de produto</div><div class="val">${fmt(rows.filter((r) => r.tipo === "exclusao_produto").length)}</div><div class="sub">lote ${fmt(t.exclusoes_produto)}</div></article>
      <article class="card"><div class="lbl">NFs no periodo</div><div class="val">${fmt(t.nfs_entrada)}</div><div class="sub">inclusoes distintas</div></article>
    `;
    return;
  }
  const nfsInc = new Set(rows.map((r) => r.nf_id)).size;
  const users = {};
  rows.forEach((r) => {
    const u = r.aceite_nome || userLabel(r.aceite_usuario || r.usuario);
    if (u) users[u] = (users[u] || 0) + 1;
  });
  const topUser = Object.entries(users).sort((a, b) => b[1] - a[1])[0];
  $("kpis").innerHTML = `
    <article class="card"><div class="lbl">NFs no periodo</div><div class="val">${fmt(t.nfs_entrada)}</div><div class="sub">inclusoes distintas</div></article>
    <article class="card warn"><div class="lbl">NFs inconsistentes</div><div class="val">${fmt(nfsInc)}</div><div class="sub">filtro atual / ${fmt(t.nfs_inconsistentes)} no lote</div></article>
    <article class="card bad"><div class="lbl">Itens inconsistentes</div><div class="val">${fmt(rows.length)}</div><div class="sub">regras disparadas</div></article>
    <article class="card"><div class="lbl">Taxa de NFs</div><div class="val">${fmtPct(t.nfs_entrada ? (nfsInc / t.nfs_entrada) * 100 : 0)}</div><div class="sub">lote ${fmtPct(t.taxa_nfs)}</div></article>
    <article class="card"><div class="lbl">Quem mais aceita</div><div class="val-text" title="${esc(topUser ? topUser[0] : dash)}">${esc(topUser ? topUser[0] : dash)}</div><div class="sub">${topUser ? topUser[1] + " itens" : ""}</div></article>
    <article class="card"><div class="lbl">Operacional</div><div class="val">${fmt(t.operacionais)}</div><div class="sub">${fmt(t.exclusoes_nf)} NF | ${fmt(t.exclusoes_produto)} itens excluidos</div></article>
  `;
}

function renderCentral() {
  const pend = typeof window.pendenciasResumo === "function" ? window.pendenciasResumo() : { status: "carregando" };
  const ok = pend.status === "ok";
  const vazio = ok ? "Nenhuma pendencia em aberto." : pend.status === "erro" ? "Erro ao ler a planilha." : "Carregando planilha...";
  const share = (qtd, total) => (total ? " | " + fmtPct((qtd / total) * 100) : "");
  renderRankBars("top-lojas", ok ? pend.lojas : [], {
    limit: 3,
    value: (it) => it.qtd,
    label: (it) => it.nome,
    fmt: (it) => `${fmt(it.qtd)} pend. | ${fmt(it.nfs)} NF${share(it.qtd, pend.total)}`,
    empty: vazio,
  });
  renderRankBars("top-tipos", ok ? pend.tipos : [], {
    limit: 3,
    value: (it) => it.qtd,
    label: (it) => it.nome,
    fmt: (it) => `${fmt(it.qtd)}${share(it.qtd, pend.total)}`,
    empty: vazio,
  });
  renderRankBars("top-forn", ok ? pend.lojasAntigas : [], {
    limit: 3,
    value: (it) => it.qtd,
    label: (it) => it.nome,
    fmt: (it) => `${fmt(it.qtd)} pend. | mais antiga ${fmt(it.maxDias)} d`,
    empty: ok ? "Nenhuma pendencia com 2 dias ou mais." : vazio,
  });
  $("idade-pend").innerHTML = ok && pend.total ? ageStack(pend.idades, pend.total) : `<div class="muted">${esc(vazio)}</div>`;
}

function ageStack(idades, total) {
  const bar = idades
    .filter((b) => b.qtd)
    .map((b) => `<i style="width:${(b.qtd / total) * 100}%;background:${b.color}" title="${esc(b.label)}: ${fmt(b.qtd)}"></i>`)
    .join("");
  const leg = idades
    .map(
      (b) => `<div class="age-leg-item${b.qtd ? "" : " is-zero"}">
        <span class="age-dot" style="background:${b.color}"></span>
        <span class="age-leg-lbl">${esc(b.label)}</span>
        <strong>${fmt(b.qtd)}</strong>
        <span class="muted">${fmtPct((b.qtd / total) * 100)}</span>
      </div>`
    )
    .join("");
  return `<div class="meter age-meter">${bar}</div><div class="age-leg">${leg}</div>`;
}

function opsSortValue(row, key) {
  switch (key) {
    case "data":
      return row.iso || `${row.data || ""}T${row.hora || ""}`;
    case "loja":
      return row.loja || "";
    case "grupo":
      return segmentoLabel(segmentoOf(row));
    case "nf":
      return `${row.numeronf || ""}/${row.serienf || ""}`;
    case "fornecedor":
      return row.fornecedor || "";
    case "tipo":
      return TIPO_LABEL[row.tipo] || row.tipo || "";
    case "produto":
      return `${row.produto || row.campo || ""} ${row.produto && row.campo ? row.campo : ""}`.trim();
    case "de":
      return row.valor_antigo || "";
    case "para":
      return row.valor_novo || "";
    case "pessoa":
      return row.usuario_nome || userLabel(row.usuario);
    case "equipe":
      return grupoLabel(row.usuario, row.usuario_grupo);
    default:
      return "";
  }
}

function compareOps(a, b) {
  const va = opsSortValue(a, opsSort.key);
  const vb = opsSortValue(b, opsSort.key);
  let c = opsCollator.compare(String(va), String(vb));
  if (opsSort.dir === "desc") c = -c;
  return c || String(b.iso || "").localeCompare(String(a.iso || ""));
}

function renderOpsSortHeaders() {
  document.querySelectorAll("#view-ops th[data-ops-sort]").forEach((th) => {
    const active = th.dataset.opsSort === opsSort.key;
    th.classList.toggle("is-sorted", active);
    th.setAttribute("aria-sort", active ? (opsSort.dir === "asc" ? "ascending" : "descending") : "none");
    const ind = th.querySelector(".sort-ind");
    if (ind) ind.textContent = active ? (opsSort.dir === "asc" ? "▲" : "▼") : "↕";
  });
}

function setOpsSort(key) {
  if (!OPS_SORT_LABEL[key]) return;
  if (opsSort.key === key) opsSort.dir = opsSort.dir === "asc" ? "desc" : "asc";
  else opsSort = { key, dir: key === "data" || key === "nf" ? "desc" : "asc" };
  renderOpsTable(filteredOps());
}

function renderOpsTable(rows) {
  const dirLabel = opsSort.dir === "asc" ? "crescente" : "decrescente";
  $("count-ops").textContent = `${rows.length} evento(s) operacional(is) - ordenados por ${OPS_SORT_LABEL[opsSort.key]} (${dirLabel})`;
  renderOpsSortHeaders();
  if (!rows.length) {
    $("tb-ops").innerHTML = `<tr class="empty"><td colspan="11" class="muted">Nenhum registro com os filtros atuais.</td></tr>`;
    return;
  }
  $("tb-ops").innerHTML = rows
    .slice()
    .sort(compareOps)
    .slice(0, 1500)
    .map(
      (i) => `<tr class="clickable" data-nf="${esc(i.seqaux)}|${esc(i.chave)}">
        <td class="num" data-label="Data">${fmtData(i.data)} ${esc(i.hora || "")}</td>
        <td data-label="Loja">${esc(i.loja)}</td>
        <td data-label="Grupo">${segTag(segmentoOf(i)) || dash}</td>
        <td class="num" data-label="NF">${esc(i.numeronf)}/${esc(i.serienf)}</td>
        <td data-label="Fornecedor">${esc(i.fornecedor)}</td>
        <td data-label="Tipo">${badge(i.tipo)}</td>
        <td class="msg" data-label="Produto / campo">${esc(i.produto || i.campo || dash)}${i.produto && i.campo ? "<br>" + esc(i.campo) : ""}</td>
        <td class="num" data-label="De">${esc(i.valor_antigo || dash)}</td>
        <td class="num" data-label="Para">${esc(i.valor_novo || dash)}</td>
        <td data-label="Pessoa">${esc(i.usuario_nome || userLabel(i.usuario))}</td>
        <td data-label="Equipe">${esc(grupoLabel(i.usuario, i.usuario_grupo))}</td>
      </tr>`
    )
    .join("");
}

function openDrawer(nfId) {
  const nf = (DATA.nfs || []).find((n) => n.id === nfId);
  let evs = DATA.timelines[nfId] || [];
  if (!evs.length) {
    evs = (DATA.operacional || [])
      .filter((i) => `${i.seqaux}|${i.chave}` === nfId)
      .map((e) => ({
        iso: e.iso,
        data: e.data,
        hora: e.hora,
        operacao: e.tipo,
        tipo: e.tipo,
        detalhe: e.campo || e.produto,
        valor_antigo: e.valor_antigo,
        valor_novo: e.valor_novo,
        usuario: e.usuario,
        usuario_nome: e.usuario_nome,
        campo: e.campo,
        produto: e.produto,
      }));
  }
  const first = DATA.inconsistencias.find((i) => i.nf_id === nfId) || DATA.operacional.find((i) => `${i.seqaux}|${i.chave}` === nfId) || (DATA.lancamentos || []).find((i) => i.nf_id === nfId);
  $("d-title").textContent = nf
    ? `NF ${nf.numeronf}/${nf.serienf} | ${nf.loja}${nf.segmento || segmentoOf(nf) ? " · " + segmentoLabel(nf.segmento || segmentoOf(nf)) : ""}`
    : first
      ? `NF ${first.numeronf}/${first.serienf} | ${first.loja}${segmentoOf(first) ? " · " + segmentoLabel(segmentoOf(first)) : ""}`
      : "Nota";
  $("d-sub").textContent = (nf || first || {}).chave || nfId;
  $("d-tl").innerHTML = evs.length
    ? evs
        .map(
          (e) => `<li>
            <div class="when">${fmtData(e.data)} ${esc(e.hora)} | ${esc(e.usuario_nome || userLabel(e.usuario))} | ${esc(e.operacao)}</div>
            <div class="what">${esc(e.detalhe || e.campo || e.tipo)}</div>
            ${e.valor_antigo || e.valor_novo ? `<div class="muted">${esc(e.valor_antigo || dash)} -> ${esc(e.valor_novo || dash)}</div>` : ""}
          </li>`
        )
        .join("")
    : "<li class='muted'>Sem linha do tempo para esta nota.</li>";
  $("drawer").classList.add("open");
  document.body.classList.add("drawer-open");
  const scrim = $("drawer-scrim");
  if (scrim) scrim.hidden = false;
}

function csvEscape(v) {
  const s = String(v ?? "");
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function treatedRow(fonte, r, extra) {
  const u = r.usuario;
  const ace = r.aceite_usuario;
  return Object.assign(
    {
      fonte,
      data: r.data || "",
      hora: r.hora || "",
      loja: r.loja || "",
      nroempresa: r.nroempresa || "",
      segmento: r.segmento || segmentoOf(r),
      numeronf: r.numeronf || "",
      serienf: r.serienf || "",
      fornecedor: r.fornecedor || "",
      produto: r.produto || r.produto_codigo || "",
      tipo: TIPO_LABEL[r.tipo] || r.tipo || "",
      detalhe: r.mensagem || r.campo || "",
      valor_antigo: r.valor_antigo || "",
      valor_novo: r.valor_novo || "",
      usuario: u || "",
      usuario_nome: r.usuario_nome || userLabel(u),
      usuario_grupo: r.usuario_grupo || grupoLabel(u),
      aceite_usuario: ace || "",
      aceite_nome: r.aceite_nome || (ace ? userLabel(ace) : ""),
      aceite_grupo: r.aceite_grupo || (ace ? grupoLabel(ace, r.aceite_grupo) : ""),
      justificativa: r.justificativa || "",
      status: r.status || "",
      chave: r.chave || "",
      seqaux: r.seqaux || "",
      iso: r.iso || "",
    },
    extra || {}
  );
}

function treatedBaseRows() {
  const rows = [];
  (DATA.lancamentos || []).forEach((r) => {
    rows.push(
      treatedRow("lancamento", r, {
        produto: "",
        tipo: TIPO_LABEL.inclusao_nf,
        detalhe: "Inclusao da nota",
        aceite_usuario: "",
        aceite_nome: "",
        aceite_grupo: "",
        justificativa: "",
        status: "",
      })
    );
  });
  (DATA.inconsistencias || []).forEach((r) => rows.push(treatedRow("inconsistencia", r)));
  (DATA.operacional || []).forEach((r) => rows.push(treatedRow("operacional", r)));
  rows.sort((a, b) => String(b.iso).localeCompare(String(a.iso)) || String(a.loja).localeCompare(String(b.loja)) || String(a.numeronf).localeCompare(String(b.numeronf)));
  return rows;
}

function exportCsv() {
  const headers = [
    "fonte",
    "data",
    "hora",
    "loja",
    "nroempresa",
    "segmento",
    "numeronf",
    "serienf",
    "fornecedor",
    "produto",
    "tipo",
    "detalhe",
    "valor_antigo",
    "valor_novo",
    "usuario",
    "usuario_nome",
    "usuario_grupo",
    "aceite_usuario",
    "aceite_nome",
    "aceite_grupo",
    "justificativa",
    "status",
    "chave",
    "seqaux",
  ];
  const rows = treatedBaseRows();
  const p = (DATA && DATA.periodo) || {};
  const name = p.inicio && p.fim ? `base-tratada-recebimentos-${p.inicio}-a-${p.fim}.csv` : "base-tratada-recebimentos.csv";
  const lines = [headers.join(";")].concat(rows.map((r) => headers.map((h) => csvEscape(r[h])).join(";")));
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const FLUXO_COPY = {
  inicio: "INICIO — a jornada da nota comeca.",
  xml: "Fornecedor envia o XML da NF-e para a Central.",
  pre: "A Central faz a pre-entrada da nota.",
  "dec-c": "A Central pergunta: ha inconsistencia?",
  cadastro: "Tratativa comercial: cadastro de produto.",
  custo: "Tratativa do controller: custo de mercadoria.",
  fiscal: "Tratativa fiscal/contabil: CFOP, CGO e impostos.",
  tratada: "Inconsistencia tratada. A nota volta para validacao.",
  validar: "Validar informacoes e gerar carga para as lojas.",
  conf: "A loja faz a conferencia de carga.",
  "dec-l": "A loja pergunta: ha inconsistencia?",
  devolucao: "Emitir devolucao ou tratar a inconsistencia na loja.",
  finalizar: "A loja finaliza a carga e devolve o processo.",
  fechar: "A Central fecha a carga e gera o financeiro.",
  fim: "FIM — processo encerrado.",
};

const FLUXO_STEPS = {
  ok: ["inicio", "xml", "pre", "dec-c", "validar", "conf", "dec-l", "finalizar", "fechar", "fim"],
  inc: ["inicio", "xml", "pre", "dec-c", "cadastro", "custo", "fiscal", "tratada", "validar", "conf", "dec-l", "devolucao", "finalizar", "fechar", "fim"],
};

const FLUXO_EDGES = {
  ok: ["inicio-xml", "xml-pre", "pre-dec-c", "dec-c-ok", "val-conf", "conf-dec-l", "dec-l-ok", "fin-fech", "fech-fim"],
  inc: ["inicio-xml", "xml-pre", "pre-dec-c", "dec-c-trat", "cad-custo", "custo-fis", "fis-tratada", "tratada-val", "val-conf", "conf-dec-l", "dec-l-dev", "dev-fin", "fin-fech", "fech-fim"],
};

const FLUXO_WIRES = [
  { id: "inicio-xml", from: "inicio", to: "xml", a: "bottom", b: "top", lane: "origem" },
  { id: "xml-pre", from: "xml", to: "pre", a: "right", b: "left", lane: "central" },
  { id: "pre-dec-c", from: "pre", to: "dec-c", a: "bottom", b: "top", lane: "central" },
  { id: "dec-c-trat", from: "dec-c", to: "cadastro", a: "left", b: "right", lane: "trat", tag: "SIM" },
  { id: "dec-c-ok", from: "dec-c", to: "validar", a: "bottom", b: "top", lane: "central", tag: "NAO" },
  { id: "cad-custo", from: "cadastro", to: "custo", a: "bottom", b: "top", lane: "trat" },
  { id: "custo-fis", from: "custo", to: "fiscal", a: "bottom", b: "top", lane: "trat" },
  { id: "fis-tratada", from: "fiscal", to: "tratada", a: "bottom", b: "top", lane: "trat" },
  { id: "tratada-val", from: "tratada", to: "validar", a: "right", b: "left", lane: "central" },
  { id: "val-conf", from: "validar", to: "conf", a: "right", b: "left", lane: "loja" },
  { id: "conf-dec-l", from: "conf", to: "dec-l", a: "bottom", b: "top", lane: "loja" },
  { id: "dec-l-dev", from: "dec-l", to: "devolucao", a: "bottom", b: "top", lane: "loja", tag: "SIM" },
  { id: "dec-l-ok", from: "dec-l", to: "finalizar", a: "right", b: "right", lane: "loja", tag: "NAO", bypass: true },
  { id: "dev-fin", from: "devolucao", to: "finalizar", a: "bottom", b: "top", lane: "loja" },
  { id: "fin-fech", from: "finalizar", to: "fechar", a: "left", b: "right", lane: "central" },
  { id: "fech-fim", from: "fechar", to: "fim", a: "bottom", b: "top", lane: "central" },
];

let fluxoMode = "ok";
let fluxoIdx = 0;
let fluxoTimer = null;
let fluxoRaf = 0;
let fluxoResize = null;

function showFluxoCopy(step) {
  const el = $("fluxo-now");
  if (el) el.textContent = FLUXO_COPY[step] || "";
}

function fluxoAnchor(step, side) {
  const board = $("fluxo-board");
  const svg = $("fluxo-wires");
  const el = board && board.querySelector(`[data-step="${step}"]`);
  if (!board || !svg || !el) return { x: 0, y: 0 };
  const origin = svg.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const x = r.left - origin.left;
  const y = r.top - origin.top;
  const w = r.width;
  const h = r.height;
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (side === "top") return { x: cx, y };
  if (side === "bottom") return { x: cx, y: y + h };
  if (side === "left") return { x, y: cy };
  if (side === "right") return { x: x + w, y: cy };
  return { x: cx, y: cy };
}

function fluxoOffset(p, side, dist) {
  if (side === "top") return { x: p.x, y: p.y - dist };
  if (side === "bottom") return { x: p.x, y: p.y + dist };
  if (side === "left") return { x: p.x - dist, y: p.y };
  if (side === "right") return { x: p.x + dist, y: p.y };
  return { x: p.x, y: p.y };
}

function fluxoPathD(wire, A, B) {
  const gap = Math.min(12, Math.max(6, (Math.abs(B.x - A.x) + Math.abs(B.y - A.y)) / 8));
  const A2 = fluxoOffset(A, wire.a, gap);
  const B2 = fluxoOffset(B, wire.b, gap);
  const round = (n) => Math.round(n * 10) / 10;
  const pt = (p) => `${round(p.x)} ${round(p.y)}`;

  if (wire.bypass) {
    const x = round(Math.max(A2.x, B2.x) + 12);
    return `M ${pt(A)} L ${pt(A2)} L ${x} ${round(A2.y)} L ${x} ${round(B2.y)} L ${pt(B2)} L ${pt(B)}`;
  }

  const vert = (wire.a === "bottom" && wire.b === "top") || (wire.a === "top" && wire.b === "bottom");
  const horz = (wire.a === "right" && wire.b === "left") || (wire.a === "left" && wire.b === "right");
  if (vert && Math.abs(A.x - B.x) < 3) return `M ${pt(A)} L ${pt(B)}`;
  if (horz && Math.abs(A.y - B.y) < 3) return `M ${pt(A)} L ${pt(B)}`;
  if (vert) {
    const my = round((A2.y + B2.y) / 2);
    return `M ${pt(A)} L ${pt(A2)} L ${round(A2.x)} ${my} L ${round(B2.x)} ${my} L ${pt(B2)} L ${pt(B)}`;
  }
  if (horz) {
    const mx = round((A2.x + B2.x) / 2);
    return `M ${pt(A)} L ${pt(A2)} L ${mx} ${round(A2.y)} L ${mx} ${round(B2.y)} L ${pt(B2)} L ${pt(B)}`;
  }
  return `M ${pt(A)} L ${pt(A2)} L ${round(B2.x)} ${round(A2.y)} L ${pt(B2)} L ${pt(B)}`;
}

function layoutFluxoWires() {
  const board = $("fluxo-board");
  const svg = $("fluxo-wires");
  const g = $("fluxo-paths");
  if (!board || !svg || !g) return;
  const w = board.clientWidth;
  const h = board.clientHeight;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", w);
  svg.setAttribute("height", h);
  g.innerHTML = "";
  FLUXO_WIRES.forEach((wire) => {
    const A = fluxoAnchor(wire.from, wire.a);
    const B = fluxoAnchor(wire.to, wire.b);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", fluxoPathD(wire, A, B));
    path.setAttribute("data-wire", wire.id);
    path.setAttribute("class", `fluxo-wire w-${wire.lane}`);
    g.appendChild(path);
    if (wire.tag) {
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      const mx = (A.x + B.x) / 2;
      const my = (A.y + B.y) / 2;
      label.setAttribute("x", mx);
      label.setAttribute("y", my - 8);
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("data-wire-tag", wire.id);
      label.setAttribute("class", "fluxo-tag");
      label.textContent = wire.tag;
      g.appendChild(label);
    }
  });
  paintFluxoStep();
}

function paintFluxoStep() {
  const steps = FLUXO_STEPS[fluxoMode];
  const current = steps[fluxoIdx] || steps[0];
  const seen = new Set(steps.slice(0, fluxoIdx + 1));
  document.querySelectorAll("#fluxo-board [data-step]").forEach((el) => {
    const id = el.dataset.step;
    el.classList.toggle("is-on", id === current || (id === "tratativas" && ["cadastro", "custo", "fiscal"].includes(current)));
    el.classList.toggle("is-done", seen.has(id) && id !== current);
  });
  const live = new Set(FLUXO_EDGES[fluxoMode].slice(0, Math.max(0, fluxoIdx)));
  document.querySelectorAll("#fluxo-paths [data-wire]").forEach((el) => {
    el.classList.toggle("is-live", live.has(el.getAttribute("data-wire")));
  });
  document.querySelectorAll("#fluxo-paths [data-wire-tag]").forEach((el) => {
    el.classList.toggle("is-live", live.has(el.getAttribute("data-wire-tag")));
  });
  showFluxoCopy(current);
  moveFluxoToken();
}

function moveFluxoToken() {
  const token = $("fluxo-token");
  if (!token) return;
  const edges = FLUXO_EDGES[fluxoMode];
  const wireId = edges[Math.max(0, fluxoIdx - 1)];
  const path = wireId && document.querySelector(`#fluxo-paths [data-wire="${wireId}"]`);
  if (!path || !fluxoIdx) {
    const A = fluxoAnchor(FLUXO_STEPS[fluxoMode][fluxoIdx] || "inicio", "center");
    token.setAttribute("cx", A.x);
    token.setAttribute("cy", A.y);
    token.classList.add("is-on");
    return;
  }
  const len = path.getTotalLength();
  if (fluxoRaf) cancelAnimationFrame(fluxoRaf);
  const start = performance.now();
  const dur = 720;
  token.classList.add("is-on");
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const p = path.getPointAtLength(t * len);
    token.setAttribute("cx", p.x);
    token.setAttribute("cy", p.y);
    if (t < 1) fluxoRaf = requestAnimationFrame(tick);
  };
  fluxoRaf = requestAnimationFrame(tick);
}

function advanceFluxo() {
  const steps = FLUXO_STEPS[fluxoMode];
  fluxoIdx = (fluxoIdx + 1) % steps.length;
  paintFluxoStep();
}

function setFluxoMode(mode) {
  fluxoMode = mode === "inc" ? "inc" : "ok";
  fluxoIdx = 0;
  document.querySelectorAll("[data-fluxo-mode]").forEach((b) => b.classList.toggle("is-on", b.dataset.fluxoMode === fluxoMode));
  paintFluxoStep();
}

function setFluxoRunning(on) {
  if (fluxoTimer) {
    clearInterval(fluxoTimer);
    fluxoTimer = null;
  }
  if (fluxoRaf) {
    cancelAnimationFrame(fluxoRaf);
    fluxoRaf = 0;
  }
  if (fluxoResize) {
    window.removeEventListener("resize", fluxoResize);
    fluxoResize = null;
  }
  if (!on) return;
  layoutFluxoWires();
  fluxoIdx = 0;
  paintFluxoStep();
  fluxoResize = () => layoutFluxoWires();
  window.addEventListener("resize", fluxoResize);
  requestAnimationFrame(() => layoutFluxoWires());
  setTimeout(layoutFluxoWires, 60);
  fluxoTimer = setInterval(advanceFluxo, 1600);
}

function setTab(tab) {
  closeAllMsel();
  TAB = tab;
  const standalone = tab === "fluxo" || tab === "receb" || tab === "inc" || tab === "resumo";
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $("view-inc").classList.toggle("hidden", tab !== "inc");
  $("view-ops").classList.toggle("hidden", tab !== "ops");
  $("view-receb").classList.toggle("hidden", tab !== "receb");
  $("view-fluxo").classList.toggle("hidden", tab !== "fluxo");
  const viewResumo = $("view-resumo");
  if (viewResumo) viewResumo.classList.toggle("hidden", tab !== "resumo");
  $("filters").classList.toggle("hidden", standalone);
  $("kpis").classList.toggle("hidden", standalone);
  document.body.classList.toggle("tab-receb", tab === "receb");
  document.body.classList.toggle("tab-resumo", tab === "resumo");
  const diaEl = $("dia-central");
  if (diaEl) diaEl.classList.toggle("hidden", tab !== "central");
  if (standalone) {
    $("headline").className = "headline hidden";
    $("headline").textContent = "";
    setFluxoRunning(tab === "fluxo");
    if (tab === "receb" && typeof window.initRecebimentosDash === "function") {
      window.initRecebimentosDash();
    }
    if (tab === "resumo" && typeof window.initResumoDash === "function") {
      window.initResumoDash();
    }
    if (tab === "inc" && typeof window.initPendenciasDash === "function") {
      window.initPendenciasDash();
    }
    return;
  }
  setFluxoRunning(false);
  if (!DATA) return;
  const tipos = tab === "ops" ? ["exclusao_nf", "exclusao_produto"] : DATA.filtros.tipos;
  fillSelect("f-tipo", tipos || [], "Todos os tipos", TIPO_LABEL);
  render();
}

function goHome() {
  closeDrawer();
  setTab("receb");
}

function render() {
  if (!DATA || TAB === "fluxo" || TAB === "receb" || TAB === "inc" || TAB === "resumo") return;
  renderDiaCentral();
  renderKpis();
  renderOpsTable(filteredOps());
}

function closeDrawer() {
  $("drawer").classList.remove("open");
  document.body.classList.remove("drawer-open");
  const scrim = $("drawer-scrim");
  if (scrim) scrim.hidden = true;
}

function bind() {
  setTodayDate();
  ["f-data", "f-loja", "f-forn", "f-tipo"].forEach((id) => createMsel(id, render));
  createMsel("f-segmento", () => {
    fillSelectLojas();
    render();
  });
  document.addEventListener("mousedown", (e) => {
    Object.values(MSEL).forEach((m) => {
      if (!m.host.contains(e.target) && !m.panel.contains(e.target)) m.close();
    });
  });
  window.addEventListener("resize", () => closeAllMsel());
  window.addEventListener("scroll", () => closeAllMsel());
  $("btn-csv").addEventListener("click", exportCsv);
  const home = $("btn-home");
  if (home) home.addEventListener("click", goHome);
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  const viewOps = $("view-ops");
  if (viewOps) {
    viewOps.addEventListener("click", (ev) => {
      const th = ev.target.closest("th[data-ops-sort]");
      if (th) setOpsSort(th.dataset.opsSort);
    });
  }
  const kpis = $("kpis");
  kpis.addEventListener("click", (e) => {
    const card = e.target.closest("[data-goto-tab]");
    if (card) setTab(card.dataset.gotoTab);
  });
  kpis.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-goto-tab]");
    if (!card) return;
    e.preventDefault();
    setTab(card.dataset.gotoTab);
  });
  document.querySelectorAll("[data-fluxo-mode]").forEach((b) => {
    b.addEventListener("click", () => setFluxoMode(b.dataset.fluxoMode));
  });
  const fluxoBoard = $("fluxo-board");
  if (fluxoBoard) {
    fluxoBoard.addEventListener("click", (ev) => {
      const node = ev.target.closest("[data-step]");
      if (node && node.dataset.step) showFluxoCopy(node.dataset.step);
    });
  }
  $("d-close").addEventListener("click", closeDrawer);
  const scrim = $("drawer-scrim");
  if (scrim) scrim.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllMsel();
      closeDrawer();
    }
  });
  document.body.addEventListener("click", (ev) => {
    const btnDia = ev.target.closest("[data-dia]");
    if (btnDia && btnDia.dataset.dia) {
      if (MSEL["f-data"]) MSEL["f-data"].toggle(btnDia.dataset.dia);
      return;
    }
    const btn = ev.target.closest("[data-filter-key]");
    if (btn) {
      const map = { loja: "f-loja", forn: "f-forn", tipo: "f-tipo", segmento: "f-segmento" };
      const id = map[btn.dataset.filterKey];
      if (id && MSEL[id]) MSEL[id].toggle(btn.dataset.filterVal);
      return;
    }
    const tr = ev.target.closest("tr[data-nf]");
    if (tr) openDrawer(tr.dataset.nf);
  });
}

/** Auditoria filtra por DTAHORALTERACAO; Painel (aba Central) por DTAENTRADA, a partir do inicio da auditoria. */
function fillDatas() {
  if (!DATA) return;
  const audit = new Set((DATA.filtros && DATA.filtros.datas) || []);
  const inicio = (DATA.periodo && DATA.periodo.inicio) || "";
  const painel = PAINEL_READY ? datasPainelCentral().filter((d) => !inicio || d >= inicio) : [];
  const datas = [...new Set([...audit, ...painel])].sort().reverse();
  const labels = Object.fromEntries(datas.map((d) => [d, audit.has(d) ? fmtData(d) : `${fmtData(d)} · só Painel`]));
  fillSelect("f-data", datas, "Todas as datas", labels);
}

function boot(data) {
  DATA = data;
  aplicarNotasValorZerado();
  (DATA.inconsistencias || []).sort((a, b) => String(b.iso || "").localeCompare(String(a.iso || "")));
  (DATA.operacional || []).sort((a, b) => String(b.iso || "").localeCompare(String(a.iso || "")));
  (DATA.nfs || []).sort((a, b) => String(b.iso || "").localeCompare(String(a.iso || "")));
  $("meta").textContent = metaLabel(data);
  fillDatas();
  const segs = (data.filtros && data.filtros.segmentos && data.filtros.segmentos.length)
    ? data.filtros.segmentos
    : SEGMENTOS_COBERTURA.filter((s) => coberturaLista().some((e) => e.segmento === s));
  fillSelect("f-segmento", segs, "Todos os grupos", SEGMENTO_LABEL);
  fillSelectLojas();
  fillSelect("f-forn", (data.filtros.fornecedores || []).filter((f) => !isForn331(f)), "Todos os fornecedores");
  fillSelect("f-tipo", data.filtros.tipos, "Todos os tipos", TIPO_LABEL);
  render();
}

async function load() {
  const painelPromise = loadPainel();
  if (window.AUDITORIA) {
    boot(window.AUDITORIA);
    await painelPromise;
    return;
  }
  try {
    const res = await fetch("dados.json");
    if (!res.ok) throw new Error(res.statusText);
    boot(await res.json());
  } catch (err) {
    $("meta").textContent = "Nao foi possivel carregar dados.js/dados.json. Rode: powershell -ExecutionPolicy Bypass -File parse_auditoria.ps1";
    console.error(err);
  }
  await painelPromise;
}

bind();
load();
// recebimentos.js carrega depois deste arquivo; online ele pode chegar depois de um setTimeout(0).
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => setTab("receb"));
} else {
  setTab("receb");
}
