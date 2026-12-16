window.initRecebimentosDash = function initRecebimentosDash() {
  "use strict";
  if (window.__recebimentosReady) return;
  window.__recebimentosReady = true;


  var DATA_PATH = "Bases/Painel de Controle de Recebimentos.txt";
  var PAGE_SIZE = 50;
  var SIT_ORDER = ["RECEBIDA", "XML", "ORCAMENTO", "RECEBIMENTO", "CONFERENCIA", "NOTA LIBERADA"];
  var EXCLUDED_EMPRESA_CODES = { C001: true, C038: true, R066: true, C034: true };
  var RIO_GRANDE_NAME = "RIO GRANDE COMERCIO DE CARNE";
  var RIO_GRANDE_KEEP_CODE = "10";
  var SEGMENTO_LABEL = {
    LOJAS: "Lojas",
    EMPORIOS: "Emporios",
    MERCEARIA: "Mercearias",
    CD: "CD",
    BARRA: "Barra",
    AGRO: "Agro",
  };
  var SEGMENTO_ORDER = ["LOJAS", "EMPORIOS", "MERCEARIA", "CD", "BARRA", "AGRO"];

  var empresasNroMap = {};
  var empresasLojaMap = {};

  var allRows = [];
  var filtered = [];
  var page = 0;
  var detailSort = { key: "dataEntrada", dir: "desc" };
  var rawCount = 0;
  var excludedCount = 0;
  var zeroCount = 0;

  var els = {
    loadStatus: document.getElementById("rb-loadStatus"),
    loadBanner: document.getElementById("rb-loadBanner"),
    headerSub: document.getElementById("rb-headerSub"),
    footerMeta: null,
    fileInput: document.getElementById("rb-fileInput"),
    fMesEntrada: document.getElementById("rb-fMesEntrada"),
    fSituacao: document.getElementById("rb-fSituacao"),
    fGrupo: document.getElementById("rb-fGrupo"),
    fEmpresa: document.getElementById("rb-fEmpresa"),
    fFornecedor: document.getElementById("rb-fFornecedor"),
    fCgo: document.getElementById("rb-fCgo"),
    kpiGrid: document.getElementById("rb-kpiGrid"),
    kpiCaption: document.getElementById("rb-kpiCaption"),
    funilBars: document.getElementById("rb-funilBars"),
    ritmoTableWrap: document.getElementById("rb-ritmoTableWrap"),
    lojasTableWrap: document.getElementById("rb-lojasTableWrap"),
    fornecedoresTableWrap: document.getElementById("rb-fornecedoresTableWrap"),
    maioresTableWrap: document.getElementById("rb-maioresTableWrap"),
    cgoTableWrap: document.getElementById("rb-cgoTableWrap"),
    qualidadeChips: document.getElementById("rb-qualidadeChips"),
    detailTableWrap: document.getElementById("rb-detailTableWrap"),
    tableCaption: document.getElementById("rb-tableCaption"),
    pagerInfo: document.getElementById("rb-pagerInfo"),
    btnPrevPage: document.getElementById("rb-btnPrevPage"),
    btnNextPage: document.getElementById("rb-btnNextPage"),
    btnExportExcel: document.getElementById("rb-btnExportExcel"),
  };

  function empresaNroNorm(code) {
    var s = String(code || "").trim().toUpperCase();
    if (!s) return "";
    if (/^R/i.test(s)) s = s.slice(1);
    s = s.replace(/^0+/, "");
    return s || String(code || "").trim();
  }

  function loadEmpresasBase() {
    var data = window.AUDITORIA || window.DATA || null;
    empresasNroMap = (data && data.empresas) || {};
    empresasLojaMap = (data && data.empresas_loja) || {};
  }

  var cgoNomesMap = null;

  function cgoMap() {
    if (cgoNomesMap) return cgoNomesMap;
    var data = window.AUDITORIA || window.DATA || null;
    var fromBase = data && data.cgos;
    if (fromBase && Object.keys(fromBase).length) {
      cgoNomesMap = fromBase;
    } else {
      cgoNomesMap = window.CGO_NOMES || {};
    }
    return cgoNomesMap;
  }

  function cgoNome(code) {
    var key = String(code || "").trim();
    if (!key) return "";
    var map = cgoMap();
    if (map[key]) return map[key];
    if (/^\d+$/.test(key)) {
      var n = String(parseInt(key, 10));
      if (map[n]) return map[n];
    }
    return "";
  }

  function cgoLabel(code) {
    var key = String(code || "").trim();
    if (!key) return "";
    var nome = cgoNome(key);
    return nome ? key + " · " + nome : key;
  }

  function cgoFiltroValor(code) {
    var key = String(code || "").trim();
    return key || "__sem_cgo__";
  }

  function segmentoLabel(seg) {
    return SEGMENTO_LABEL[seg] || seg || "—";
  }

  function segmentoEmpresa(empresa) {
    if (!empresa) return "";
    var loja = String(empresa).trim();
    var byLoja = empresasLojaMap[loja];
    if (byLoja && byLoja.segmento) return byLoja.segmento;
    var code = empresaCode(loja);
    var nro = empresaNroNorm(code);
    var byNro = empresasNroMap[nro] || empresasNroMap[code] || empresasNroMap[loja];
    return (byNro && byNro.segmento) || "";
  }

  function segmentosDisponiveis() {
    var set = Object.create(null);
    var data = window.AUDITORIA || window.DATA || null;
    var fromBase = (data && data.filtros && data.filtros.segmentos) || [];
    for (var i = 0; i < fromBase.length; i++) {
      if (fromBase[i]) set[fromBase[i]] = true;
    }
    for (var j = 0; j < allRows.length; j++) {
      var seg = segmentoEmpresa(allRows[j].empresa);
      if (seg) set[seg] = true;
    }
    return Object.keys(set).sort(function (a, b) {
      var ia = SEGMENTO_ORDER.indexOf(a);
      var ib = SEGMENTO_ORDER.indexOf(b);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b, "pt-BR");
    });
  }

  function empresasForGrupos(grupos) {
    var emps = uniqueSorted(allRows.map(function (r) { return r.empresa; }));
    if (!grupos || !grupos.length) return emps;
    var set = Object.create(null);
    for (var i = 0; i < grupos.length; i++) set[grupos[i]] = true;
    return emps.filter(function (emp) {
      return set[segmentoEmpresa(emp)];
    });
  }

  loadEmpresasBase();

  function setStatus(text, kind) {
    if (!els.loadStatus) return;
    els.loadStatus.textContent = text;
    els.loadStatus.className = "status-pill" + (kind ? " " + kind : "");
  }

  function parseDate(raw) {
    if (!raw) return "";
    var s = String(raw).trim();
    var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return iso[1] + "-" + iso[2] + "-" + iso[3];
    var br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (br) return br[3] + "-" + br[2] + "-" + br[1];
    return "";
  }

  var CAL_MONTHS = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];
  var CAL_MONTHS_SHORT = [
    "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
    "Jul", "Ago", "Set", "Out", "Nov", "Dez",
  ];
  var calPopover = null;
  var calAnchor = null;
  var calView = { y: 0 };

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function isoFromYmd(y, m, d) {
    return String(y) + "-" + pad2(m) + "-" + pad2(d);
  }

  function selectedMonthYms(textEl) {
    if (!textEl) return [];
    var raw = textEl.dataset.yms || textEl.dataset.ym || "";
    var seen = Object.create(null);
    var out = [];
    raw.split(",").forEach(function (ym) {
      ym = ym.trim();
      if (!/^\d{4}-\d{2}$/.test(ym) || seen[ym]) return;
      seen[ym] = true;
      out.push(ym);
    });
    out.sort();
    return out;
  }

  function formatMonthLabel(ym) {
    var p = String(ym || "").match(/^(\d{4})-(\d{2})$/);
    if (!p) return "";
    var m = Number(p[2]);
    if (m < 1 || m > 12) return "";
    return CAL_MONTHS[m - 1] + " " + p[1];
  }

  function formatMonthShort(ym) {
    var p = String(ym || "").match(/^(\d{4})-(\d{2})$/);
    if (!p) return "";
    var m = Number(p[2]);
    if (m < 1 || m > 12) return "";
    return CAL_MONTHS_SHORT[m - 1] + "/" + p[1].slice(2);
  }

  function formatMonthsLabel(yms) {
    if (!yms.length) return "";
    if (yms.length === 1) return formatMonthLabel(yms[0]);
    return yms.map(formatMonthShort).join(", ");
  }

  function monthsFieldTitle(textEl, yms) {
    var hint = (textEl && textEl.dataset.rangeHint) || "";
    if (!yms.length) return hint || "Clique para selecionar os meses";
    var names = yms.map(formatMonthLabel).filter(Boolean).join(", ");
    return hint ? names + " · " + hint : names;
  }

  function setSelectedMonths(textEl, yms) {
    if (!textEl) return [];
    var minD = textEl.dataset.minDate || "";
    var maxD = textEl.dataset.maxDate || "";
    var seen = Object.create(null);
    var clean = [];
    (yms || []).forEach(function (ym) {
      if (!/^\d{4}-\d{2}$/.test(ym) || seen[ym]) return;
      var parts = ym.match(/^(\d{4})-(\d{2})$/);
      var y = Number(parts[1]);
      var m = Number(parts[2]);
      if ((minD || maxD) && !monthIntersectsRange(y, m, minD, maxD)) return;
      seen[ym] = true;
      clean.push(ym);
    });
    clean.sort();
    delete textEl.dataset.ym;
    if (clean.length) {
      textEl.dataset.yms = clean.join(",");
      textEl.value = formatMonthsLabel(clean);
      textEl.classList.add("has-value");
    } else {
      delete textEl.dataset.yms;
      textEl.value = "";
      textEl.classList.remove("has-value");
    }
    textEl.title = monthsFieldTitle(textEl, clean);
    return clean;
  }

  function yearIntersectsRange(y, minD, maxD) {
    var start = isoFromYmd(y, 1, 1);
    var end = isoFromYmd(y, 12, 31);
    if (minD && end < minD) return false;
    if (maxD && start > maxD) return false;
    return true;
  }

  function monthIntersectsRange(y, m, minD, maxD) {
    var lastDay = new Date(y, m, 0).getDate();
    var start = isoFromYmd(y, m, 1);
    var end = isoFromYmd(y, m, lastDay);
    if (minD && end < minD) return false;
    if (maxD && start > maxD) return false;
    return true;
  }

  function ensureCalPopover() {
    if (calPopover) return calPopover;
    calPopover = document.createElement("div");
    calPopover.id = "rb-date-popover";
    calPopover.className = "date-popover hidden";
    document.body.appendChild(calPopover);
    calPopover.addEventListener("mousedown", function (e) {
      e.stopPropagation();
    });
    calPopover.addEventListener("click", function (e) {
      e.stopPropagation();
      var btn = e.target.closest("[data-cal-action]");
      if (!btn || !calAnchor || btn.disabled) return;
      var minD = calAnchor.dataset.minDate || "";
      var maxD = calAnchor.dataset.maxDate || "";
      var action = btn.getAttribute("data-cal-action");
      if (action === "prev") {
        if (!yearIntersectsRange(calView.y - 1, minD, maxD)) return;
        calView.y -= 1;
        renderCalPopover(minD, maxD);
        return;
      }
      if (action === "next") {
        if (!yearIntersectsRange(calView.y + 1, minD, maxD)) return;
        calView.y += 1;
        renderCalPopover(minD, maxD);
        return;
      }
      if (action === "clear") {
        setSelectedMonths(calAnchor, []);
        renderCalPopover(minD, maxD);
        applyFilters();
        return;
      }
      if (action === "pick") {
        var ym = btn.getAttribute("data-ym") || "";
        var parts = ym.match(/^(\d{4})-(\d{2})$/);
        if (!parts) return;
        var y = Number(parts[1]);
        var m = Number(parts[2]);
        if (!monthIntersectsRange(y, m, minD, maxD)) return;
        var current = selectedMonthYms(calAnchor);
        var idx = current.indexOf(ym);
        if (idx >= 0) current.splice(idx, 1);
        else current.push(ym);
        setSelectedMonths(calAnchor, current);
        renderCalPopover(minD, maxD);
        applyFilters();
      }
    });
    document.addEventListener("mousedown", function (e) {
      if (!calPopover || calPopover.classList.contains("hidden") || !calAnchor) return;
      if (e.target && e.target.isConnected === false) return;
      if (calPopover.contains(e.target)) return;
      if (calAnchor.contains(e.target)) return;
      if (calAnchor.parentElement && calAnchor.parentElement.contains(e.target)) return;
      closeCalPopover();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeCalPopover();
    });
    return calPopover;
  }

  function renderCalPopover(minD, maxD) {
    var pop = ensureCalPopover();
    var selectedList = selectedMonthYms(calAnchor);
    var selected = Object.create(null);
    for (var i = 0; i < selectedList.length; i += 1) selected[selectedList[i]] = true;
    var prevOk = yearIntersectsRange(calView.y - 1, minD, maxD);
    var nextOk = yearIntersectsRange(calView.y + 1, minD, maxD);
    var html =
      '<div class="cal-head">' +
      '<button type="button" class="cal-nav" data-cal-action="prev" aria-label="Ano anterior"' +
      (prevOk ? "" : " disabled") +
      ">‹</button>" +
      '<div class="cal-title">' + calView.y + "</div>" +
      '<button type="button" class="cal-nav" data-cal-action="next" aria-label="Próximo ano"' +
      (nextOk ? "" : " disabled") +
      ">›</button>" +
      "</div>" +
      '<div class="cal-months">';

    for (var m = 1; m <= 12; m += 1) {
      var ym = String(calView.y) + "-" + pad2(m);
      var disabled = !monthIntersectsRange(calView.y, m, minD, maxD);
      var on = !!selected[ym];
      var cls = "cal-month" + (on ? " is-selected" : "");
      html +=
        '<button type="button" class="' + cls + '"' +
        ' data-cal-action="pick" data-ym="' + ym + '"' +
        ' aria-pressed="' + (on ? "true" : "false") + '"' +
        (disabled ? " disabled" : "") + ">" + CAL_MONTHS_SHORT[m - 1] + "</button>";
    }
    html +=
      "</div>" +
      '<div class="cal-foot">' +
      '<span class="cal-hint">Clique para marcar vários</span>' +
      '<button type="button" class="cal-clear" data-cal-action="clear"' +
      (selectedList.length ? "" : " disabled") +
      ">Limpar</button>" +
      "</div>";
    pop.innerHTML = html;
  }

  function positionCalPopover(textEl) {
    if (!calPopover || !textEl) return;
    var rect = textEl.getBoundingClientRect();
    var top = rect.bottom + 6;
    var left = rect.left;
    if (left + 248 > window.innerWidth - 8) left = window.innerWidth - 256;
    if (left < 8) left = 8;
    if (top + 268 > window.innerHeight - 8) top = Math.max(8, rect.top - 274);
    calPopover.style.top = top + "px";
    calPopover.style.left = left + "px";
  }

  function openCalPopover(textEl) {
    if (!textEl) return;
    closeAllMultiSelects();
    calAnchor = textEl;
    var minD = textEl.dataset.minDate || "";
    var maxD = textEl.dataset.maxDate || "";
    var yms = selectedMonthYms(textEl);
    var y = yms.length ? Number(yms[yms.length - 1].slice(0, 4)) : 0;
    if (!y) {
      var ref = maxD || minD;
      y = ref ? Number(ref.slice(0, 4)) : new Date().getFullYear();
    }
    calView.y = y;
    renderCalPopover(minD, maxD);
    ensureCalPopover().classList.remove("hidden");
    positionCalPopover(textEl);
  }

  function closeCalPopover() {
    if (!calPopover) return;
    calPopover.classList.add("hidden");
    calAnchor = null;
  }

  function bindBrDateField(textEl) {
    if (!textEl) return;
    var btn = textEl.parentElement && textEl.parentElement.querySelector(".date-picker-btn");
    textEl.addEventListener("click", function () {
      openCalPopover(textEl);
    });
    textEl.addEventListener("keydown", function (e) {
      e.preventDefault();
    });
    if (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        openCalPopover(textEl);
      });
    }
  }

  function setDateBounds(textEl, minD, maxD, hint) {
    if (!textEl) return;
    textEl.dataset.rangeHint = hint || "";
    if (minD) textEl.dataset.minDate = minD;
    else delete textEl.dataset.minDate;
    if (maxD) textEl.dataset.maxDate = maxD;
    else delete textEl.dataset.maxDate;
    setSelectedMonths(textEl, selectedMonthYms(textEl));
  }

  function clearDateField(textEl) {
    setSelectedMonths(textEl, []);
  }

  function parseMoney(raw) {
    if (raw == null || raw === "") return 0;
    var s = String(raw).trim();
    if (!s) return 0;
    // Base do ERP usa ponto decimal (335000.02). Formato BR (335.000,02) só quando há vírgula.
    if (s.indexOf(",") >= 0) {
      s = s.replace(/\./g, "").replace(",", ".");
    }
    var n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  function daysBetween(a, b) {
    if (!a || !b) return null;
    var da = new Date(a + "T00:00:00");
    var db = new Date(b + "T00:00:00");
    if (isNaN(da) || isNaN(db)) return null;
    return Math.round((db - da) / 86400000);
  }

  function formatBR(n) {
    return Number(n || 0).toLocaleString("pt-BR");
  }

  function formatMoney(n) {
    return Number(n || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function formatMoneyCsv(n) {
    return Number(n || 0).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function csvEscape(v) {
    var s = String(v == null ? "" : v);
    return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportFilteredExcel() {
    var rows = sortedFilteredRows();
    if (!rows.length) return;
    var headers = [
      "NF",
      "Empresa",
      "Fornecedor",
      "Emissao",
      "Entrada",
      "CGO",
      "Valor",
      "Situacao",
    ];
    var lines = [headers.join(";")];
    for (var i = 0; i < rows.length; i += 1) {
      var r = rows[i];
      lines.push(
        [
          r.nf || "",
          r.empresa || "",
          r.fornecedor || "",
          formatDateBR(r.dataEmissao),
          formatDateBR(r.dataEntrada),
          cgoLabel(r.cgo) || "",
          formatMoneyCsv(r.valor),
          r.situacao || "",
        ]
          .map(csvEscape)
          .join(";")
      );
    }

    var f = getFilters();
    var name = "notas-filtradas";
    if (f.meses && f.meses.length) name += "-" + f.meses.join("_");
    name += ".csv";

    var blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function formatMoneyShort(n) {
    var v = Number(n || 0);
    if (Math.abs(v) >= 1e6) {
      return "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " mi";
    }
    if (Math.abs(v) >= 1e3) {
      return "R$ " + (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + " mil";
    }
    return formatMoney(v);
  }

  function formatDateBR(iso) {
    if (!iso) return "—";
    var p = iso.split("-");
    if (p.length !== 3) return iso;
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function tagClass(sit) {
    var s = String(sit || "").toUpperCase();
    if (s === "RECEBIDA") return "tag-ok";
    if (s === "XML") return "tag-xml";
    if (s === "RECEBIMENTO") return "tag-rec";
    if (s === "CONFERENCIA" || s === "CONFERÊNCIA") return "tag-conf";
    if (s === "NOTA LIBERADA") return "tag-lib";
    return "tag-other";
  }

  function sitLabel(sit) {
    var s = String(sit || "").trim();
    if (!s) return "—";
    if (s === "NOTA LIBERADA") return "Nota liberada";
    if (s === "CONFERENCIA") return "Conferência";
    if (s === "ORCAMENTO") return "Orçamento";
    return s.charAt(0) + s.slice(1).toLowerCase();
  }

  function sitFillClass(sit) {
    var s = String(sit || "").toUpperCase();
    if (s === "RECEBIDA") return "black";
    if (s === "XML") return "amber";
    if (s === "RECEBIMENTO") return "blue";
    if (s === "CONFERENCIA" || s === "CONFERÊNCIA") return "purple";
    if (s === "NOTA LIBERADA") return "teal";
    return "gray";
  }

  function empresaCode(empresa) {
    var s = String(empresa || "").trim();
    if (!s) return "";
    var i = s.indexOf("-");
    return (i >= 0 ? s.slice(0, i) : s).trim().toUpperCase();
  }

  function fornecedorCode(fornecedor) {
    var s = String(fornecedor || "").trim();
    if (!s) return "";
    var i = s.indexOf("-");
    return (i >= 0 ? s.slice(0, i) : s).trim();
  }

  function isValorZerado(valor) {
    var n = Number(valor);
    return !Number.isFinite(n) || n === 0;
  }

  /** Regras fixas: exclui C001/C038/R066/C034 e Rio Grande (exceto código 10). */
  function isBusinessExcluded(row) {
    var emp = empresaCode(row.empresa);
    if (EXCLUDED_EMPRESA_CODES[emp]) return true;

    var fornCode = fornecedorCode(row.fornecedor);
    var forn = String(row.fornecedor || "").toUpperCase();
    if (forn.indexOf(RIO_GRANDE_NAME) >= 0) {
      if (fornCode !== RIO_GRANDE_KEEP_CODE) return true;
    }
    return false;
  }

  function applyBusinessRules(rows) {
    rawCount = rows.length;
    var kept = [];
    var zeros = 0;
    for (var i = 0; i < rows.length; i++) {
      if (isValorZerado(rows[i].valor)) {
        zeros++;
        continue;
      }
      if (!isBusinessExcluded(rows[i])) kept.push(rows[i]);
    }
    zeroCount = zeros;
    excludedCount = rawCount - kept.length - zeros;
    return kept;
  }

  function decodeBaseText(buffer) {
    var bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
    // Prefer Windows-1252 (arquivo do ERP); se vier UTF-8 válido, usa UTF-8.
    var asLatin = new TextDecoder("windows-1252").decode(bytes);
    var asUtf = new TextDecoder("utf-8").decode(bytes);
    if (asUtf.indexOf("\uFFFD") >= 0) return asLatin;
    // Poucos bytes altos: ainda pode ser 1252 com 1–2 acentos.
    var high = 0;
    for (var i = 0; i < bytes.length; i++) if (bytes[i] >= 0x80) high++;
    if (high > 0 && high < 50 && /CONFER[\u00C9\u00CA]NCIA|[\u00C7\u00E7]/.test(asLatin)) {
      return asLatin;
    }
    return asUtf;
  }

  function normalizeSituacao(raw) {
    var s = String(raw || "").trim();
    if (!s) return "";
    s = s.replace(/CONFER[\u00C9\u00CA\u00C8]NCIA/gi, "CONFERENCIA");
    s = s.replace(/OR[\u00C7\uFFFD]AMENTO/gi, "ORCAMENTO");
    return s;
  }

  function parseCsv(text) {
    var lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
    if (!lines.length) return [];
    function painelColNameLocal(raw) {
      if (typeof painelColName === "function") return painelColName(raw);
      return String(raw || "").replace(/^\uFEFF/, "").trim().toUpperCase().replace(/(?:\s*\*+)+$/, "").trim();
    }

    var header = lines[0].split(";");
    var idx = {};
    for (var i = 0; i < header.length; i++) {
      var name = painelColNameLocal(header[i]);
      if (name && idx[name] == null) idx[name] = i;
    }
    var headerLen = header.length;
    var fornIdx = idx["FORNECEDOR"];

    function col(parts, name) {
      var j = idx[name];
      return j == null ? "" : (parts[j] != null ? parts[j] : "");
    }

    // Layout consolidado (NUMERO_NF / SITUACAO_) ou extrato do ERP (NUMERONF / SITUACAO).
    function colFirst(parts, names) {
      for (var n = 0; n < names.length; n++) {
        if (idx[names[n]] != null) return col(parts, names[n]);
      }
      return "";
    }

    function alignParts(parts) {
      var extra = parts.length - headerLen;
      if (extra <= 0 || fornIdx == null) return parts;
      return parts.slice(0, fornIdx).concat(
        [parts.slice(fornIdx, fornIdx + extra + 1).join(";")],
        parts.slice(fornIdx + extra + 1)
      );
    }

    var rows = [];
    for (var li = 1; li < lines.length; li++) {
      var line = lines[li];
      if (!line || !line.trim()) continue;
      var parts = alignParts(line.split(";"));
      var dataEmissao = parseDate(colFirst(parts, ["DATA_EMISSAO", "DTAEMISSAO"]));
      var dataEntrada = parseDate(colFirst(parts, ["DATA_ENTRADA", "DTAENTRADA"]));
      var valor = parseMoney(colFirst(parts, ["VALOR_TOTAL", "VLRTOTALNF"]));
      var situacao = normalizeSituacao(colFirst(parts, ["SITUACAO_", "SITUACAO"]));
      var empresa = (col(parts, "EMPRESA") || "").trim();
      var fornecedor = (col(parts, "FORNECEDOR") || "").trim();
      var seqPessoa = (col(parts, "SEQPESSOA") || "").trim();
      if (seqPessoa && fornecedor.indexOf(seqPessoa + "-") !== 0) {
        fornecedor = seqPessoa + "-" + fornecedor;
      }
      var cgo = (colFirst(parts, ["CGO", "CODGERALOPER"]) || "").trim();
      var chave = (colFirst(parts, ["CHAVE_ACESSO", "NFECHAVEACESSO"]) || "").trim();
      var nf = (colFirst(parts, ["NUMERO_NF", "NUMERONF"]) || "").trim();
      var serie = (colFirst(parts, ["SERIE", "SERIENF"]) || "").trim();
      var sitConf = (colFirst(parts, ["SITUACAO_CONFERENCIA", "STATUSCARGA"]) || "").trim();
      var atraso = daysBetween(dataEmissao, dataEntrada);

      rows.push({
        nf: nf,
        serie: serie,
        empresa: empresa,
        fornecedor: fornecedor,
        dataEmissao: dataEmissao,
        dataEntrada: dataEntrada,
        cgo: cgo,
        valor: valor,
        situacao: situacao,
        sitConf: sitConf,
        chave: chave,
        atraso: atraso,
        search: (nf + " " + fornecedor + " " + chave + " " + empresa).toLowerCase(),
      });
    }
    return rows;
  }

  function uniqueSorted(arr) {
    var map = Object.create(null);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i]) map[arr[i]] = true;
    }
    return Object.keys(map).sort(function (a, b) {
      return a.localeCompare(b, "pt-BR");
    });
  }

  var multiSelects = [];
  var mselSituacao = null;
  var mselGrupo = null;
  var mselEmpresa = null;
  var mselFornecedor = null;
  var mselCgo = null;

  function closeAllMultiSelects(except) {
    for (var i = 0; i < multiSelects.length; i++) {
      if (multiSelects[i] !== except) multiSelects[i].close();
    }
  }

  function createMultiSelect(host, opts) {
    opts = opts || {};
    var placeholder = opts.placeholder || "Todos";
    var plural = opts.plural || "selecionadas";
    var searchable = !!opts.searchable;
    var alignEnd = !!opts.alignEnd;
    var panelMinWidth = opts.panelMinWidth || 0;
    var onChange = opts.onChange || function () {};
    var selected = [];
    var options = [];
    var searchQ = "";
    var open = false;
    var noop = {
      getValues: function () { return []; },
      setOptions: function () {},
      clear: function () {},
      close: function () {},
    };
    if (!host) return noop;

    host.classList.add("msel");
    host.innerHTML =
      '<button type="button" class="msel-btn" id="' + esc(host.id) + '-btn"' +
      ' aria-haspopup="listbox" aria-expanded="false">' +
      '<span class="msel-text">' + esc(placeholder) + "</span>" +
      '<span class="msel-caret" aria-hidden="true"></span>' +
      "</button>";
    var btn = host.querySelector(".msel-btn");
    var textEl = host.querySelector(".msel-text");
    var panel = document.createElement("div");
    panel.className = "rb-msel-panel" + (alignEnd ? " align-end" : "");
    panel.setAttribute("role", "listbox");
    panel.setAttribute("aria-multiselectable", "true");
    document.body.appendChild(panel);

    function labelOf(val) {
      for (var i = 0; i < options.length; i++) {
        if (options[i].value === val) return options[i].label;
      }
      return val;
    }

    function syncButton() {
      var n = selected.length;
      if (!n) {
        textEl.textContent = placeholder;
        btn.classList.remove("has-value");
        btn.title = placeholder;
      } else if (n === 1) {
        textEl.textContent = labelOf(selected[0]);
        btn.classList.add("has-value");
        btn.title = labelOf(selected[0]);
      } else {
        textEl.textContent = n + " " + plural;
        btn.classList.add("has-value");
        btn.title = selected.map(labelOf).join(", ");
      }
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) btn.classList.add("is-open");
      else btn.classList.remove("is-open");
    }

    function visibleOptions() {
      var q = String(searchQ || "").trim().toLowerCase();
      if (!q) return options;
      return options.filter(function (o) {
        return (
          String(o.label).toLowerCase().indexOf(q) >= 0 ||
          String(o.value).toLowerCase().indexOf(q) >= 0
        );
      });
    }

    function renderList() {
      var vis = visibleOptions();
      var list = panel.querySelector(".msel-list");
      if (!list) return;
      var html = "";
      if (!vis.length) {
        html = '<div class="msel-empty">Nenhuma opção</div>';
      } else {
        for (var i = 0; i < vis.length; i++) {
          var o = vis[i];
          var checked = selected.indexOf(o.value) >= 0;
          html +=
            '<label class="msel-opt">' +
            '<input type="checkbox" value="' + esc(o.value) + '"' +
            (checked ? " checked" : "") +
            " />" +
            "<span>" + esc(o.label) + "</span>" +
            "</label>";
        }
      }
      list.innerHTML = html;
    }

    function renderPanel() {
      var html = '<div class="msel-toolbar">' +
        '<button type="button" data-msel="clear">Limpar</button>' +
        '<button type="button" data-msel="all">Marcar todas</button>' +
        "</div>";
      if (searchable) {
        html +=
          '<input type="search" class="msel-search" placeholder="Buscar…" value="' +
          esc(searchQ) +
          '" />';
      }
      html += '<div class="msel-list"></div>';
      panel.innerHTML = html;
      renderList();
    }

    function syncChecks() {
      var boxes = panel.querySelectorAll('input[type="checkbox"]');
      for (var i = 0; i < boxes.length; i++) {
        boxes[i].checked = selected.indexOf(boxes[i].value) >= 0;
      }
    }

    function positionPanel() {
      var rect = btn.getBoundingClientRect();
      var width = Math.max(rect.width, alignEnd ? 260 : rect.width, panelMinWidth);
      var left = alignEnd ? rect.right - width : rect.left;
      if (left < 8) left = 8;
      if (left + width > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - width - 8);
      }
      panel.style.width = width + "px";
      panel.style.minWidth = width + "px";
      panel.style.left = left + "px";
      var top = rect.bottom + 6;
      panel.style.top = top + "px";
      var h = panel.offsetHeight || 280;
      if (top + h > window.innerHeight - 8 && rect.top > h + 8) {
        panel.style.top = Math.max(8, rect.top - 6 - h) + "px";
      }
    }

    function setSelected(next, silent) {
      var seen = Object.create(null);
      selected = [];
      for (var i = 0; i < next.length; i++) {
        var v = next[i];
        if (!v || seen[v]) continue;
        seen[v] = true;
        selected.push(v);
      }
      syncButton();
      if (open) syncChecks();
      if (!silent) onChange();
    }

    function openPanel() {
      if (open) return;
      closeCalPopover();
      closeAllMultiSelects(api);
      open = true;
      searchQ = "";
      renderPanel();
      panel.classList.add("is-open");
      syncButton();
      positionPanel();
      if (searchable) {
        var searchEl = panel.querySelector(".msel-search");
        if (searchEl) searchEl.focus();
      }
    }

    function closePanel() {
      if (!open) return;
      open = false;
      searchQ = "";
      panel.classList.remove("is-open");
      syncButton();
    }

    function toggleValue(val) {
      var next = selected.slice();
      var idx = next.indexOf(val);
      if (idx < 0) next.push(val);
      else next.splice(idx, 1);
      setSelected(next);
    }

    btn.addEventListener("mousedown", function (e) {
      e.stopPropagation();
    });
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (open) closePanel();
      else openPanel();
    });

    panel.addEventListener("mousedown", function (e) {
      e.stopPropagation();
    });

    panel.addEventListener("click", function (e) {
      var act = e.target.closest("[data-msel]");
      if (act) {
        e.preventDefault();
        var kind = act.getAttribute("data-msel");
        if (kind === "clear") setSelected([]);
        if (kind === "all") {
          setSelected(visibleOptions().map(function (o) { return o.value; }));
        }
        return;
      }
      var opt = e.target.closest(".msel-opt");
      if (!opt || !panel.contains(opt)) return;
      e.preventDefault();
      var input = opt.querySelector('input[type="checkbox"]');
      if (input) toggleValue(input.value);
    });

    panel.addEventListener("input", function (e) {
      if (!e.target.classList.contains("msel-search")) return;
      searchQ = e.target.value;
      renderList();
    });

    panel.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        closePanel();
        btn.focus();
      }
    });

    var api = {
      getValues: function () { return selected.slice(); },
      setOptions: function (values, labels) {
        labels = labels || {};
        options = (values || []).map(function (v) {
          return { value: v, label: labels[v] || v };
        });
        var allowed = Object.create(null);
        for (var i = 0; i < options.length; i++) allowed[options[i].value] = true;
        selected = selected.filter(function (v) { return allowed[v]; });
        syncButton();
        if (open) {
          renderPanel();
          positionPanel();
        }
      },
      clear: function () { setSelected([], true); },
      close: closePanel,
    };
    multiSelects.push(api);
    syncButton();
    return api;
  }

  function populateFilterOptions() {
    var sits = uniqueSorted(allRows.map(function (r) { return r.situacao; }));
    sits.sort(function (a, b) {
      var ia = SIT_ORDER.indexOf(a);
      var ib = SIT_ORDER.indexOf(b);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b, "pt-BR");
    });
    if (mselSituacao) mselSituacao.setOptions(sits);

    var segs = segmentosDisponiveis();
    var segLabels = {};
    for (var s = 0; s < segs.length; s++) segLabels[segs[s]] = segmentoLabel(segs[s]);
    if (mselGrupo) mselGrupo.setOptions(segs, segLabels);
    if (mselEmpresa) {
      mselEmpresa.setOptions(empresasForGrupos(mselGrupo ? mselGrupo.getValues() : []));
    }
    if (mselFornecedor) {
      mselFornecedor.setOptions(uniqueSorted(allRows.map(function (r) { return r.fornecedor; })));
    }
    if (mselCgo) {
      var cgoSet = Object.create(null);
      var cgoLabels = {};
      for (var ci = 0; ci < allRows.length; ci++) {
        var cgoVal = cgoFiltroValor(allRows[ci].cgo);
        cgoSet[cgoVal] = true;
        if (!cgoLabels[cgoVal]) {
          cgoLabels[cgoVal] = cgoVal === "__sem_cgo__" ? "Sem CGO" : cgoLabel(allRows[ci].cgo);
        }
      }
      var cgoVals = Object.keys(cgoSet).sort(function (a, b) {
        if (a === "__sem_cgo__") return 1;
        if (b === "__sem_cgo__") return -1;
        var na = Number(a);
        var nb = Number(b);
        if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
        return a.localeCompare(b, "pt-BR", { numeric: true });
      });
      mselCgo.setOptions(cgoVals, cgoLabels);
    }

    var minD = "";
    var maxD = "";
    for (var i = 0; i < allRows.length; i++) {
      var d = allRows[i].dataEntrada;
      if (!d) continue;
      if (!minD || d < minD) minD = d;
      if (!maxD || d > maxD) maxD = d;
    }
    var hint =
      minD && maxD
        ? "Período na base: " + formatDateBR(minD) + " a " + formatDateBR(maxD)
        : "";
    setDateBounds(els.fMesEntrada, minD, maxD, hint);
  }

  function getFilters() {
    return {
      meses: selectedMonthYms(els.fMesEntrada),
      situacao: mselSituacao ? mselSituacao.getValues() : [],
      grupo: mselGrupo ? mselGrupo.getValues() : [],
      empresa: mselEmpresa ? mselEmpresa.getValues() : [],
      fornecedor: mselFornecedor ? mselFornecedor.getValues() : [],
      cgo: mselCgo ? mselCgo.getValues() : [],
    };
  }

  function matchFilters(r, f, opts) {
    opts = opts || {};
    if (f.meses && f.meses.length) {
      var ymRow = r.dataEntrada ? String(r.dataEntrada).slice(0, 7) : "";
      if (f.meses.indexOf(ymRow) < 0) return false;
    }
    if (!opts.ignoreSituacao && f.situacao && f.situacao.length && f.situacao.indexOf(r.situacao) < 0) return false;
    if (f.grupo && f.grupo.length && f.grupo.indexOf(segmentoEmpresa(r.empresa)) < 0) return false;
    if (f.empresa && f.empresa.length && f.empresa.indexOf(r.empresa) < 0) return false;
    if (f.fornecedor && f.fornecedor.length && f.fornecedor.indexOf(r.fornecedor) < 0) return false;
    if (f.cgo && f.cgo.length && f.cgo.indexOf(cgoFiltroValor(r.cgo)) < 0) return false;
    return true;
  }

  function applyFilters() {
    var f = getFilters();
    filtered = allRows.filter(function (r) {
      return matchFilters(r, f);
    });
    page = 0;
    renderAll();
  }

  function aggBy(rows, keyFn) {
    var map = Object.create(null);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var k = keyFn(r);
      if (!map[k]) map[k] = { key: k, count: 0, valor: 0 };
      map[k].count += 1;
      map[k].valor += r.valor;
    }
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function lojaShortLabel(empresa) {
    if (!empresa) return "—";
    var loja = String(empresa);
    if (loja.indexOf("-") >= 0) loja = loja.split("-").slice(1).join("-").trim();
    if (loja.length > 20) loja = loja.slice(0, 18) + "…";
    return loja || empresa;
  }

  function topLojasByStatus(rows, status, limit) {
    var map = Object.create(null);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.situacao !== status) continue;
      var emp = r.empresa || "(sem loja)";
      map[emp] = (map[emp] || 0) + 1;
    }
    var list = Object.keys(map).map(function (emp) {
      return { empresa: emp, count: map[emp] };
    });
    list.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.empresa.localeCompare(b.empresa, "pt-BR");
    });
    return list.slice(0, limit || 3);
  }

  function renderKpiLojasFoot(rows, status) {
    var top = topLojasByStatus(rows, status, 3);
    if (!top.length) return "";
    var html = '<div class="kpi-foot">';
    for (var i = 0; i < top.length; i++) {
      html +=
        '<span class="kpi-loja" title="' + esc(top[i].empresa) + '">' +
        esc(lojaShortLabel(top[i].empresa)) +
        " · " +
        formatBR(top[i].count) +
        "</span>";
    }
    html += "</div>";
    return html;
  }

  function renderKpis(rowsTotal, rowsSit) {
    // TOTAL segue o filtro completo; cards de situação usam rowsSit
    // (sem filtro de situação) para não zerar as demais etapas.
    rowsSit = rowsSit || rowsTotal;

    var totalValor = 0;
    for (var i = 0; i < rowsTotal.length; i++) {
      totalValor += rowsTotal[i].valor;
    }

    var bySit = Object.create(null);
    for (var j = 0; j < rowsSit.length; j++) {
      var sit = rowsSit[j].situacao;
      bySit[sit] = (bySit[sit] || 0) + 1;
    }

    var totalNotas = formatBR(rowsTotal.length);
    var totalMoney = formatMoney(totalValor);
    var items = [
      {
        combo: true,
        l: "Total",
        v: totalNotas,
        money: totalMoney,
        cls: "kpi-combo",
      },
    ];

    var sitMeta = [
      { key: "RECEBIDA", cls: "good" },
      { key: "XML", cls: "warn" },
      { key: "RECEBIMENTO", cls: "info" },
      { key: "CONFERENCIA", cls: "purple" },
      { key: "NOTA LIBERADA", cls: "teal" },
    ];

    for (var s = 0; s < sitMeta.length; s++) {
      var sm = sitMeta[s];
      var sitCount = bySit[sm.key] || 0;
      items.push({
        v: formatBR(sitCount),
        l: sm.key.charAt(0) + sm.key.slice(1).toLowerCase(),
        cls: sm.cls,
        foot: sitCount > 0 ? renderKpiLojasFoot(rowsSit, sm.key) : "",
      });
    }

    var html = "";
    for (var k = 0; k < items.length; k++) {
      if (items[k].combo) {
        html +=
          '<article class="card ' + items[k].cls + '">' +
          '<div class="lbl">' + esc(items[k].l) + "</div>" +
          '<div class="val">' + esc(items[k].v) +
          ' <span class="val-unit">notas</span></div>' +
          '<div class="val is-money" title="' + esc(items[k].money) + '">' +
          esc(items[k].money) + "</div>" +
          "</article>";
        continue;
      }
      html +=
        '<article class="card ' + items[k].cls + (items[k].foot ? " has-foot" : "") + '">' +
        '<div class="lbl">' + esc(items[k].l) + "</div>" +
        '<div class="val' + (items[k].money ? " is-money" : "") + '"' +
        (items[k].money ? ' title="' + esc(items[k].v) + '"' : "") +
        ">" + esc(items[k].v) + "</div>" +
        (items[k].foot || "") +
        "</article>";
    }
    els.kpiGrid.innerHTML = html;
    els.kpiCaption.textContent =
      formatBR(rowsTotal.length) + " notas no recorte · " + formatMoney(totalValor);
  }

  function renderFunil(rows) {
    // Sempre mostra todas as situações do SIT_ORDER (mesmo com filtro de situação),
    // para o funil não colapsar em uma única barra.
    var bySitMap = Object.create(null);
    for (var s = 0; s < SIT_ORDER.length; s++) {
      bySitMap[SIT_ORDER[s]] = { key: SIT_ORDER[s], count: 0, valor: 0 };
    }
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var k = r.situacao || "(vazio)";
      if (!bySitMap[k]) bySitMap[k] = { key: k, count: 0, valor: 0 };
      bySitMap[k].count += 1;
      bySitMap[k].valor += r.valor;
    }

    var bySit = Object.keys(bySitMap).map(function (k) { return bySitMap[k]; });
    bySit.sort(function (a, b) {
      var ia = SIT_ORDER.indexOf(a.key);
      var ib = SIT_ORDER.indexOf(b.key);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      if (ia !== ib) return ia - ib;
      return b.count - a.count;
    });

    if (!rows.length) {
      els.funilBars.innerHTML = '<div class="empty">Sem dados no filtro atual.</div>';
      return;
    }

    var totalCount = 0;
    for (var t = 0; t < bySit.length; t++) totalCount += bySit[t].count;
    if (!totalCount) totalCount = 1;

    var html = "";
    var sitFiltro = getFilters().situacao;
    for (var j = 0; j < bySit.length; j++) {
      var item = bySit[j];
      if (item.count === 0 && SIT_ORDER.indexOf(item.key) < 0) continue;
      var pctTotal = (100 * item.count) / totalCount;
      var active = !sitFiltro.length || sitFiltro.indexOf(item.key) >= 0;
      var fillCls = sitFillClass(item.key);
      html +=
        '<div class="funil-row ' + fillCls + (active ? "" : " dim") + '">' +
        '<div class="funil-line">' +
        '<span class="funil-label">' + esc(sitLabel(item.key)) + "</span>" +
        '<span class="funil-count">' + formatBR(item.count) + "</span>" +
        '<span class="funil-val">' + formatMoneyShort(item.valor) + "</span>" +
        '<span class="funil-pct">' +
        pctTotal.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) +
        "%</span>" +
        "</div>" +
        '<div class="track"><div class="fill ' + fillCls + '" style="width:' + pctTotal.toFixed(1) + '%"></div></div>' +
        "</div>";
    }
    els.funilBars.innerHTML = html;
  }

  function renderRitmo(rows) {
    var byDay = aggBy(rows, function (r) { return r.dataEntrada || "(sem data)"; });
    byDay.sort(function (a, b) {
      if (a.key === "(sem data)") return 1;
      if (b.key === "(sem data)") return -1;
      return a.key < b.key ? 1 : a.key > b.key ? -1 : 0;
    });

    var sitKeys = {};
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].situacao) sitKeys[rows[i].situacao] = true;
    }
    var sits = Object.keys(sitKeys).sort(function (a, b) {
      var ia = SIT_ORDER.indexOf(a);
      var ib = SIT_ORDER.indexOf(b);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || a.localeCompare(b);
    });
    if (sits.length > 4) sits = sits.slice(0, 4);

    var daySit = Object.create(null);
    for (var r = 0; r < rows.length; r++) {
      var day = rows[r].dataEntrada || "(sem data)";
      var sit = rows[r].situacao || "(vazio)";
      if (!daySit[day]) daySit[day] = Object.create(null);
      daySit[day][sit] = (daySit[day][sit] || 0) + 1;
    }

    if (!byDay.length) {
      els.ritmoTableWrap.innerHTML = '<div class="empty">Sem dados no filtro atual.</div>';
      return;
    }

    var show = byDay.slice(0, 14);
    var head =
      "<thead><tr><th>Entrada</th><th class=\"num\">NFs</th><th class=\"num\">Valor</th>";
    for (var s = 0; s < sits.length; s++) {
      head += '<th class="num">' + esc(sits[s]) + "</th>";
    }
    head += "</tr></thead>";

    var body = "<tbody>";
    for (var d = 0; d < show.length; d++) {
      var item = show[d];
      body +=
        "<tr><td>" +
        esc(item.key === "(sem data)" ? item.key : formatDateBR(item.key)) +
        '</td><td class="num">' +
        formatBR(item.count) +
        '</td><td class="num">' +
        formatMoneyShort(item.valor) +
        "</td>";
      for (var si = 0; si < sits.length; si++) {
        var c = (daySit[item.key] && daySit[item.key][sits[si]]) || 0;
        body += '<td class="num">' + formatBR(c) + "</td>";
      }
      body += "</tr>";
    }
    body += "</tbody>";
    els.ritmoTableWrap.innerHTML = "<table>" + head + body + "</table>";
  }

  function renderTopTable(container, rows, keyFn, label, limit) {
    var items = aggBy(rows, keyFn);
    items.sort(function (a, b) {
      if (b.valor !== a.valor) return b.valor - a.valor;
      return b.count - a.count;
    });
    items = items.slice(0, limit || 8);

    var totalValor = 0;
    for (var i = 0; i < rows.length; i++) totalValor += rows[i].valor;
    if (!totalValor) totalValor = 1;

    if (!items.length) {
      container.innerHTML = '<div class="empty">Sem dados no filtro atual.</div>';
      return;
    }

    var html =
      "<table><thead><tr><th>" +
      esc(label) +
      '</th><th class="num">NFs</th><th class="num">Valor</th><th class="num">Part.</th></tr></thead><tbody>';
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      var part = (100 * it.valor) / totalValor;
      html +=
        "<tr><td class=\"truncate\" title=\"" +
        esc(it.key) +
        "\">" +
        esc(it.key) +
        '</td><td class="num">' +
        formatBR(it.count) +
        '</td><td class="num">' +
        formatMoney(it.valor) +
        '</td><td class="num">' +
        part.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) +
        "%</td></tr>";
    }
    html += "</tbody></table>";
    container.innerHTML = html;
  }

  function renderMaiores(rows) {
    var sorted = rows.slice().sort(function (a, b) {
      return b.valor - a.valor;
    }).slice(0, 10);

    if (!sorted.length) {
      els.maioresTableWrap.innerHTML = '<div class="empty">Sem dados no filtro atual.</div>';
      return;
    }

    var html =
      '<table><thead><tr><th>NF</th><th>Loja</th><th>Situação</th><th class="num">Valor</th></tr></thead><tbody>';
    for (var i = 0; i < sorted.length; i++) {
      var r = sorted[i];
      var loja = r.empresa || "—";
      if (loja.indexOf("-") >= 0) loja = loja.split("-").slice(1).join("-");
      html +=
        "<tr><td>" +
        esc(r.nf || "—") +
        '</td><td class="truncate" title="' +
        esc(r.empresa) +
        '">' +
        esc(loja) +
        '</td><td><span class="tag ' +
        tagClass(r.situacao) +
        '">' +
        esc(r.situacao || "—") +
        '</span></td><td class="num">' +
        formatMoney(r.valor) +
        "</td></tr>";
    }
    html += "</tbody></table>";
    els.maioresTableWrap.innerHTML = html;
  }

  function renderCgo(rows) {
    renderTopTable(
      els.cgoTableWrap,
      rows,
      function (r) { return r.cgo || "(vazio)"; },
      "CGO",
      8
    );
  }

  function renderQualidade(rows) {
    var semChave = 0;
    var semCgo = 0;
    var atraso7 = 0;
    var atraso30 = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r.chave) semChave++;
      if (!r.cgo) semCgo++;
      if (r.atraso != null && r.atraso > 7) atraso7++;
      if (r.atraso != null && r.atraso > 30) atraso30++;
    }
    els.qualidadeChips.innerHTML =
      '<article class="card warn"><div class="lbl">NF sem chave</div><div class="val">' + formatBR(semChave) + "</div></article>" +
      '<article class="card warn"><div class="lbl">Sem CGO</div><div class="val">' + formatBR(semCgo) + "</div></article>" +
      '<article class="card"><div class="lbl">Atraso &gt; 7 dias</div><div class="val">' + formatBR(atraso7) + "</div></article>" +
      '<article class="card bad"><div class="lbl">Atraso &gt; 30 dias</div><div class="val">' + formatBR(atraso30) + "</div></article>";
  }

  function defaultDetailSortDir(key) {
    if (key === "valor" || key === "dataEntrada" || key === "dataEmissao" || key === "nf") {
      return "desc";
    }
    return "asc";
  }

  function compareDetailRows(a, b) {
    var key = detailSort.key;
    var dir = detailSort.dir === "asc" ? 1 : -1;
    var va;
    var vb;
    var cmp = 0;

    if (key === "valor") {
      cmp = (Number(a.valor) || 0) - (Number(b.valor) || 0);
    } else if (key === "dataEmissao" || key === "dataEntrada") {
      va = a[key] || "";
      vb = b[key] || "";
      cmp = va < vb ? -1 : va > vb ? 1 : 0;
    } else if (key === "nf") {
      va = Number(a.nf);
      vb = Number(b.nf);
      if (Number.isFinite(va) && Number.isFinite(vb) && va !== vb) {
        cmp = va - vb;
      } else {
        cmp = String(a.nf || "").localeCompare(String(b.nf || ""), "pt-BR", { numeric: true });
      }
    } else if (key === "cgo") {
      va = cgoLabel(a.cgo);
      vb = cgoLabel(b.cgo);
      cmp = va.localeCompare(vb, "pt-BR", { numeric: true, sensitivity: "base" });
    } else {
      va = String(a[key] || "");
      vb = String(b[key] || "");
      cmp = va.localeCompare(vb, "pt-BR", { numeric: true, sensitivity: "base" });
    }
    if (cmp !== 0) return dir * cmp;
    return String(a.nf || "").localeCompare(String(b.nf || ""), "pt-BR", { numeric: true });
  }

  function sortedFilteredRows() {
    return filtered.slice().sort(compareDetailRows);
  }

  function detailSortTh(key, label, isNum) {
    var active = detailSort.key === key;
    var aria = active ? (detailSort.dir === "asc" ? ' aria-sort="ascending"' : ' aria-sort="descending"') : ' aria-sort="none"';
    var cls = "sortable" + (isNum ? " num" : "") + (active ? " is-sorted" : "");
    var arrow = active ? (detailSort.dir === "asc" ? "▲" : "▼") : "↕";
    return (
      '<th class="' + cls + '" data-sort="' + key + '" scope="col"' + aria +
      ' title="Ordenar por ' + esc(label) + '">' +
      esc(label) +
      '<span class="sort-ind" aria-hidden="true">' + arrow + "</span></th>"
    );
  }

  function onDetailSortClick(ev) {
    var th = ev.target.closest("th[data-sort]");
    if (!th || !els.detailTableWrap.contains(th)) return;
    var key = th.getAttribute("data-sort");
    if (!key) return;
    if (detailSort.key === key) {
      detailSort.dir = detailSort.dir === "asc" ? "desc" : "asc";
    } else {
      detailSort.key = key;
      detailSort.dir = defaultDetailSortDir(key);
    }
    page = 0;
    renderDetail();
  }

  function renderDetail() {
    var rows = sortedFilteredRows();
    var totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (page >= totalPages) page = totalPages - 1;
    if (page < 0) page = 0;

    var start = page * PAGE_SIZE;
    var slice = rows.slice(start, start + PAGE_SIZE);

    els.tableCaption.textContent =
      formatBR(rows.length) + " notas · página " + (page + 1) + " de " + totalPages;

    if (!rows.length) {
      els.detailTableWrap.innerHTML = '<div class="empty">Nenhuma nota no filtro atual.</div>';
      els.pagerInfo.textContent = "0 notas";
      els.btnPrevPage.disabled = true;
      els.btnNextPage.disabled = true;
      if (els.btnExportExcel) els.btnExportExcel.disabled = true;
      return;
    }

    if (els.btnExportExcel) els.btnExportExcel.disabled = false;

    var html =
      "<table><thead><tr>" +
      detailSortTh("nf", "NF", false) +
      detailSortTh("empresa", "Empresa", false) +
      detailSortTh("fornecedor", "Fornecedor", false) +
      detailSortTh("dataEmissao", "Emissão", false) +
      detailSortTh("dataEntrada", "Entrada", false) +
      detailSortTh("cgo", "CGO", false) +
      detailSortTh("valor", "Valor", true) +
      detailSortTh("situacao", "Situação", false) +
      "</tr></thead><tbody>";

    for (var i = 0; i < slice.length; i++) {
      var r = slice[i];
      var rotuloCgo = cgoLabel(r.cgo);
      html +=
        "<tr>" +
        "<td>" + esc(r.nf) + "</td>" +
        '<td class="truncate" title="' + esc(r.empresa) + '">' + esc(r.empresa) + "</td>" +
        '<td class="truncate" title="' + esc(r.fornecedor) + '">' + esc(r.fornecedor) + "</td>" +
        "<td>" + esc(formatDateBR(r.dataEmissao)) + "</td>" +
        "<td>" + esc(formatDateBR(r.dataEntrada)) + "</td>" +
        "<td" + (rotuloCgo ? ' title="' + esc(rotuloCgo) + '"' : "") + ">" + esc(rotuloCgo || "—") + "</td>" +
        '<td class="num">' + formatMoney(r.valor) + "</td>" +
        '<td><span class="tag ' + tagClass(r.situacao) + '">' + esc(r.situacao || "—") + "</span></td>" +
        "</tr>";
    }
    html += "</tbody></table>";
    els.detailTableWrap.innerHTML = html;

    var end = Math.min(start + PAGE_SIZE, rows.length);
    els.pagerInfo.textContent =
      "Mostrando " + formatBR(start + 1) + "–" + formatBR(end) + " de " + formatBR(rows.length);
    els.btnPrevPage.disabled = page <= 0;
    els.btnNextPage.disabled = page >= totalPages - 1;
  }

  function renderAll() {
    var f = getFilters();
    // Funil ignora o filtro de situação para manter a visão geral do fluxo.
    var rowsFunil = allRows.filter(function (r) {
      return matchFilters(r, f, { ignoreSituacao: true });
    });

    // TOTAL: todos os filtros. Cards de situação: ignoram situação (visão do fluxo).
    renderKpis(filtered, rowsFunil);
    renderFunil(rowsFunil);
    renderRitmo(filtered);
    renderTopTable(
      els.lojasTableWrap,
      filtered,
      function (r) { return r.empresa || "(sem empresa)"; },
      "Empresa",
      8
    );
    renderTopTable(
      els.fornecedoresTableWrap,
      filtered,
      function (r) { return r.fornecedor || "(sem fornecedor)"; },
      "Fornecedor",
      8
    );
    renderMaiores(filtered);
    renderCgo(filtered);
    renderQualidade(filtered);
    renderDetail();

    var empresas = Object.create(null);
    var forn = Object.create(null);
    for (var i = 0; i < filtered.length; i++) {
      if (filtered[i].empresa) empresas[filtered[i].empresa] = true;
      if (filtered[i].fornecedor) forn[filtered[i].fornecedor] = true;
    }
    if (els.headerSub) {
      els.headerSub.textContent =
        "Dashboard operacional · " +
        formatBR(filtered.length) +
        " notas · " +
        formatBR(Object.keys(empresas).length) +
        " lojas · " +
        formatBR(Object.keys(forn).length) +
        " fornecedores";
    }
  }

  function onDataLoaded(rows, sourceLabel) {
    loadEmpresasBase();
    allRows = applyBusinessRules(rows);
    els.loadBanner.classList.remove("show");
    setStatus(
      formatBR(allRows.length) +
        " notas · " +
        sourceLabel +
        " · −" +
        formatBR(excludedCount) +
        " excl. · −" +
        formatBR(zeroCount) +
        " zeradas",
      "ok"
    );
    populateFilterOptions();
    applyFilters();
  }

  function onLoadError(msg) {
    setStatus("Falha ao carregar", "err");
    els.loadBanner.classList.add("show");
    els.kpiGrid.innerHTML = "";
    els.kpiCaption.textContent = msg || "Sem dados";
    els.funilBars.innerHTML = '<div class="empty"><strong>Sem dados.</strong><br>Carregue o arquivo da pasta Bases.</div>';
    els.ritmoTableWrap.innerHTML = "";
    els.lojasTableWrap.innerHTML = "";
    els.fornecedoresTableWrap.innerHTML = "";
    els.maioresTableWrap.innerHTML = "";
    els.cgoTableWrap.innerHTML = "";
    els.qualidadeChips.innerHTML = "";
    els.detailTableWrap.innerHTML = "";
  }

  async function loadFromFetch(force) {
    setStatus("Carregando Base…", "warn");
    var text;
    if (typeof PAINEL_VIA_SCRIPT !== "undefined" && PAINEL_VIA_SCRIPT) {
      text = await loadPainelEmbutido();
    } else if (typeof window.fetchPainelBuffer === "function") {
      text = decodeBaseText(await window.fetchPainelBuffer(force));
    } else {
      var res = await fetch(DATA_PATH, { cache: "no-cache" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      text = decodeBaseText(await res.arrayBuffer());
    }
    var rows = parseCsv(text);
    if (!rows.length) throw new Error("Arquivo vazio");
    onDataLoaded(rows, "fetch");
  }

  function loadFromFile(file) {
    setStatus("Lendo arquivo…", "warn");
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var text = decodeBaseText(reader.result);
        var rows = parseCsv(text);
        if (!rows.length) throw new Error("Arquivo vazio");
        onDataLoaded(rows, file.name);
      } catch (err) {
        onLoadError(err.message || String(err));
      }
    };
    reader.onerror = function () {
      onLoadError("Não foi possível ler o arquivo.");
    };
    reader.readAsArrayBuffer(file);
  }

  async function tryAutoLoad(force) {
    try {
      await loadFromFetch(force);
    } catch (err) {
      onLoadError(err.message || String(err));
    }
  }

  function pickFile() {
    els.fileInput.click();
  }

  var pickBtn = document.getElementById("rb-btnPickFile");
  if (pickBtn) pickBtn.addEventListener("click", pickFile);
  var pickBanner = document.getElementById("rb-btnPickFileBanner");
  if (pickBanner) pickBanner.addEventListener("click", pickFile);
  var reloadBtn = document.getElementById("rb-btnReload");
  if (reloadBtn) {
    reloadBtn.addEventListener("click", function () {
      tryAutoLoad(true);
    });
  }

  els.fileInput.addEventListener("change", function () {
    var file = els.fileInput.files && els.fileInput.files[0];
    if (file) loadFromFile(file);
    els.fileInput.value = "";
  });

  document.getElementById("rb-btnClearFilters").addEventListener("click", function () {
    clearDateField(els.fMesEntrada);
    if (mselSituacao) mselSituacao.clear();
    if (mselGrupo) mselGrupo.clear();
    if (mselEmpresa) mselEmpresa.clear();
    if (mselFornecedor) mselFornecedor.clear();
    if (mselCgo) mselCgo.clear();
    closeAllMultiSelects();
    populateFilterOptions();
    applyFilters();
  });

  function onGrupoChange() {
    if (mselEmpresa) {
      mselEmpresa.setOptions(empresasForGrupos(mselGrupo ? mselGrupo.getValues() : []));
    }
    applyFilters();
  }

  mselSituacao = createMultiSelect(els.fSituacao, {
    placeholder: "Todas",
    onChange: applyFilters,
  });
  mselGrupo = createMultiSelect(els.fGrupo, {
    placeholder: "Todos",
    onChange: onGrupoChange,
  });
  mselEmpresa = createMultiSelect(els.fEmpresa, {
    placeholder: "Todas",
    searchable: true,
    onChange: applyFilters,
  });
  mselFornecedor = createMultiSelect(els.fFornecedor, {
    placeholder: "Todos",
    plural: "selecionados",
    searchable: true,
    alignEnd: true,
    panelMinWidth: 360,
    onChange: applyFilters,
  });
  mselCgo = createMultiSelect(els.fCgo, {
    placeholder: "Todos",
    plural: "selecionados",
    searchable: true,
    alignEnd: true,
    panelMinWidth: 420,
    onChange: applyFilters,
  });

  document.addEventListener("mousedown", function (e) {
    var t = e.target;
    if (t && t.closest && (t.closest(".msel") || t.closest(".rb-msel-panel"))) return;
    closeAllMultiSelects();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeAllMultiSelects();
  });

  bindBrDateField(els.fMesEntrada);

  if (els.btnExportExcel) {
    els.btnExportExcel.addEventListener("click", exportFilteredExcel);
  }

  if (els.detailTableWrap) {
    els.detailTableWrap.addEventListener("click", onDetailSortClick);
  }

  els.btnPrevPage.addEventListener("click", function () {
    if (page > 0) {
      page -= 1;
      renderDetail();
    }
  });

  els.btnNextPage.addEventListener("click", function () {
    var totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (page < totalPages - 1) {
      page += 1;
      renderDetail();
    }
  });

  tryAutoLoad();
}