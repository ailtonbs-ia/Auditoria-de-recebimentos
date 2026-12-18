window.initResumoDash = function initResumoDash() {
  "use strict";
  if (window.__resumoReady) {
    if (!state.loaded) tryAutoLoad(false);
    return;
  }
  window.__resumoReady = true;

  var DATA_PATH = "Bases/Painel de Controle de Recebimentos.txt";
  var SIT_ORDER = ["XML", "RECEBIMENTO", "CONFERENCIA", "NOTA LIBERADA"];
  var SIT_KEEP = { XML: true, RECEBIMENTO: true, CONFERENCIA: true, "NOTA LIBERADA": true };
  var ATRASO_DIAS = 4;
  var PAGE_SIZE = 40;
  var EXCLUDED_EMPRESA_CODES = { C026: true, CF002: true, C038: true, R066: true, C034: true };
  var SEGMENTO_LABEL = {
    LOJAS: "Lojas",
    EMPORIOS: "Emporios",
    MERCEARIA: "Mercearias",
    CD: "CD",
    BARRA: "Barra",
    AGRO: "Agro",
  };
  var SEGMENTO_ORDER = ["LOJAS", "EMPORIOS", "MERCEARIA", "CD", "BARRA", "AGRO"];
  var CAL_MONTHS = [
    "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ]; // labels sem acento para manter o PDF limpo em qualquer fonte
  var CAL_MONTHS_SHORT = [
    "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
    "Jul", "Ago", "Set", "Out", "Nov", "Dez",
  ];

  var empresasNroMap = {};
  var empresasLojaMap = {};
  var all331 = [];
  var filtered = [];
  var filteredAnalitico = [];
  var state = {
    loaded: false,
    meses: [],
    grupo: [],
    situacao: [],
    empresa: [],
  };
  var page = 0;
  var atrasoModalRows = [];

  var els = {
    loadBanner: document.getElementById("rs-loadBanner"),
    caption: document.getElementById("rs-caption"),
    kpiGrid: document.getElementById("rs-kpiGrid"),
    funilBars: document.getElementById("rs-funilBars"),
    grupoBars: document.getElementById("rs-grupoBars"),
    topGrid: document.getElementById("rs-topGrid"),
    atrasadasGrid: document.getElementById("rs-atrasadasGrid"),
    atrasadasSumVal: document.getElementById("rs-atrasadasSumVal"),
    atrasadasSumLbl: document.getElementById("rs-atrasadasSumLbl"),
    mesesTableWrap: document.getElementById("rs-mesesTableWrap"),
    analiticoCaption: document.getElementById("rs-analiticoCaption"),
    analiticoTableWrap: document.getElementById("rs-analiticoTableWrap"),
    analiticoPagerInfo: document.getElementById("rs-analiticoPagerInfo"),
    btnPrevPage: document.getElementById("rs-btnPrevPage"),
    btnNextPage: document.getElementById("rs-btnNextPage"),
    btnExportExcel: document.getElementById("rs-btnExportExcel"),
    fMes: document.getElementById("rs-fMes"),
    fGrupo: document.getElementById("rs-fGrupo"),
    fSituacao: document.getElementById("rs-fSituacao"),
    fEmpresa: document.getElementById("rs-fEmpresa"),
    btnPrint: document.getElementById("rs-btnPrint"),
    btnClear: document.getElementById("rs-btnClear"),
    atrasoModal: document.getElementById("rs-atraso-modal"),
    atrasoModalTitle: document.getElementById("rs-atrasoModalTitle"),
    atrasoModalSub: document.getElementById("rs-atrasoModalSub"),
    atrasoModalBody: document.getElementById("rs-atrasoModalBody"),
    atrasoModalClose: document.getElementById("rs-atrasoModalClose"),
    atrasoModalExport: document.getElementById("rs-atrasoModalExport"),
  };

  var mselMes = null;
  var mselGrupo = null;
  var mselSituacao = null;
  var mselEmpresa = null;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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

  function formatMoneyShort(n) {
    var v = Number(n || 0);
    if (Math.abs(v) >= 1e6) {
      return "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
    }
    if (Math.abs(v) >= 1e3) {
      return "R$ " + (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
    }
    return formatMoney(v);
  }

  function formatDateBR(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "—";
    return iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4);
  }

  function daysSinceEmissao(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    var then = new Date(iso + "T00:00:00");
    if (isNaN(then)) return null;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(0, Math.round((today - then) / 86400000));
  }

  function currentMonthYm() {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, "0");
    return y + "-" + m;
  }

  function isEmissaoMesAtual(iso) {
    return !!iso && iso.slice(0, 7) === currentMonthYm();
  }

  function formatMonthLabel(ym) {
    var p = String(ym || "").match(/^(\d{4})-(\d{2})$/);
    if (!p) return ym || "";
    var m = Number(p[2]);
    if (m < 1 || m > 12) return ym;
    return CAL_MONTHS[m - 1] + " " + p[1];
  }

  function formatMonthShort(ym) {
    var p = String(ym || "").match(/^(\d{4})-(\d{2})$/);
    if (!p) return ym || "";
    var m = Number(p[2]);
    if (m < 1 || m > 12) return ym;
    return CAL_MONTHS_SHORT[m - 1] + "/" + p[1].slice(2);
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

  function parseMoney(raw) {
    if (raw == null || raw === "") return 0;
    var s = String(raw).trim();
    if (!s) return 0;
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    var n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  function normalizeSituacao(raw) {
    var s = String(raw || "").trim();
    if (!s) return "";
    s = s.replace(/CONFER[\u00C9\u00CA\u00C8]NCIA/gi, "CONFERENCIA");
    s = s.replace(/OR[\u00C7\uFFFD]AMENTO/gi, "ORCAMENTO");
    return s;
  }

  function isSituacaoRecebida(raw) {
    var s = String(raw || "").trim().toUpperCase();
    return s === "RECEBIDA" || s === "I";
  }

  function sitLabel(sit) {
    if (sit === "ORCAMENTO") return "Orcamento";
    if (sit === "CONFERENCIA") return "Conferencia";
    if (sit === "NOTA LIBERADA") return "Nota liberada";
    if (!sit) return "(vazio)";
    return sit.charAt(0) + sit.slice(1).toLowerCase();
  }

  function sitFillClass(sit) {
    if (sit === "RECEBIDA") return "fill-good";
    if (sit === "XML") return "fill-orc";
    if (sit === "ORCAMENTO") return "fill-teal";
    if (sit === "RECEBIMENTO") return "fill-info";
    if (sit === "CONFERENCIA") return "fill-purple";
    if (sit === "NOTA LIBERADA") return "fill-warn";
    return "fill-muted";
  }

  function sitKpiClass(sit) {
    if (sit === "XML") return "orc";
    if (sit === "ORCAMENTO") return "teal";
    if (sit === "RECEBIMENTO") return "info";
    if (sit === "CONFERENCIA") return "purple";
    if (sit === "NOTA LIBERADA") return "warn";
    if (sit === "RECEBIDA") return "good";
    return "";
  }

  function empresaCode(empresa) {
    var s = String(empresa || "").trim();
    var i = s.indexOf("-");
    return (i >= 0 ? s.slice(0, i) : s).trim().toUpperCase();
  }

  function fornecedorCode(fornecedor) {
    var s = String(fornecedor || "").trim();
    var i = s.indexOf("-");
    return (i >= 0 ? s.slice(0, i) : s).trim();
  }

  function isForn331(fornecedor) {
    var code = fornecedorCode(fornecedor);
    if (code === "331") return true;
    var f = String(fornecedor || "").trim();
    return f === "331" || f.indexOf("331 ") === 0 || f.indexOf("331-") === 0;
  }

  function isBusinessExcluded(row) {
    return !!EXCLUDED_EMPRESA_CODES[empresaCode(row.empresa)];
  }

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

  function decodeBaseText(buffer) {
    var bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
    var asLatin = new TextDecoder("windows-1252").decode(bytes);
    var asUtf = new TextDecoder("utf-8").decode(bytes);
    if (asUtf.indexOf("\uFFFD") >= 0) return asLatin;
    return asUtf;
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
    var fornIdx = idx.FORNECEDOR;

    function col(parts, name) {
      var j = idx[name];
      return j == null ? "" : parts[j] != null ? parts[j] : "";
    }

    function colFirst(parts, names) {
      for (var n = 0; n < names.length; n++) {
        if (idx[names[n]] != null) return col(parts, names[n]);
      }
      return "";
    }

    function alignParts(parts) {
      var extra = parts.length - headerLen;
      if (extra <= 0 || fornIdx == null) return parts;
      return parts
        .slice(0, fornIdx)
        .concat([parts.slice(fornIdx, fornIdx + extra + 1).join(";")], parts.slice(fornIdx + extra + 1));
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
      if (isSituacaoRecebida(situacao)) continue;
      var empresa = (col(parts, "EMPRESA") || "").trim();
      var fornecedor = (col(parts, "FORNECEDOR") || "").trim();
      var seqPessoa = (col(parts, "SEQPESSOA") || "").trim();
      if (seqPessoa && fornecedor.indexOf(seqPessoa + "-") !== 0) {
        fornecedor = seqPessoa + "-" + fornecedor;
      }
      rows.push({
        nf: (colFirst(parts, ["NUMERO_NF", "NUMERONF"]) || "").trim(),
        serie: (colFirst(parts, ["SERIE", "SERIENF"]) || "").trim(),
        empresa: empresa,
        fornecedor: fornecedor,
        dataEmissao: dataEmissao,
        dataEntrada: dataEntrada,
        cgo: (colFirst(parts, ["CGO", "CODGERALOPER"]) || "").trim(),
        valor: valor,
        situacao: situacao,
        sitConf: (colFirst(parts, ["SITUACAO_CONFERENCIA", "STATUSCARGA"]) || "").trim(),
      });
    }
    return rows;
  }

  function uniqueSorted(arr) {
    var map = Object.create(null);
    for (var i = 0; i < arr.length; i++) if (arr[i]) map[arr[i]] = true;
    return Object.keys(map).sort(function (a, b) {
      return a.localeCompare(b, "pt-BR");
    });
  }

  function closeAllMultiSelects(except) {
    [mselMes, mselGrupo, mselSituacao, mselEmpresa].forEach(function (m) {
      if (m && m !== except) m.close();
    });
  }

  function createMultiSelect(host, opts) {
    opts = opts || {};
    var placeholder = opts.placeholder || "Todos";
    var plural = opts.plural || "selecionados";
    var searchable = !!opts.searchable;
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
      '<span class="msel-caret" aria-hidden="true"></span></button>';
    var btn = host.querySelector(".msel-btn");
    var textEl = host.querySelector(".msel-text");
    var panel = document.createElement("div");
    panel.className = "rb-msel-panel";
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
      btn.classList.toggle("is-open", open);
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
      var list = panel.querySelector(".msel-list");
      if (!list) return;
      var vis = visibleOptions();
      if (!vis.length) {
        list.innerHTML = '<div class="msel-empty">Nenhuma opcao</div>';
        return;
      }
      var html = "";
      for (var i = 0; i < vis.length; i++) {
        var o = vis[i];
        html +=
          '<label class="msel-opt"><input type="checkbox" value="' +
          esc(o.value) +
          '"' +
          (selected.indexOf(o.value) >= 0 ? " checked" : "") +
          " /><span>" +
          esc(o.label) +
          "</span></label>";
      }
      list.innerHTML = html;
    }

    function renderPanel() {
      var html =
        '<div class="msel-toolbar">' +
        '<button type="button" data-msel="clear">Limpar</button>' +
        '<button type="button" data-msel="all">Marcar todas</button></div>';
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

    function positionPanel() {
      var rect = btn.getBoundingClientRect();
      var width = Math.max(rect.width, 240);
      var left = rect.left;
      if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
      panel.style.width = width + "px";
      panel.style.left = left + "px";
      panel.style.top = rect.bottom + 6 + "px";
    }

    function setSelected(next, silent) {
      var seen = Object.create(null);
      selected = [];
      (next || []).forEach(function (v) {
        if (!v || seen[v]) return;
        seen[v] = true;
        selected.push(v);
      });
      syncButton();
      if (open) renderList();
      if (!silent) onChange();
    }

    function openPanel() {
      if (open) return;
      closeAllMultiSelects(api);
      open = true;
      searchQ = "";
      renderPanel();
      panel.classList.add("is-open");
      syncButton();
      positionPanel();
    }

    function closePanel() {
      if (!open) return;
      open = false;
      panel.classList.remove("is-open");
      syncButton();
    }

    btn.addEventListener("mousedown", function (e) { e.stopPropagation(); });
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (open) closePanel();
      else openPanel();
    });
    panel.addEventListener("mousedown", function (e) { e.stopPropagation(); });
    panel.addEventListener("click", function (e) {
      var act = e.target.closest("[data-msel]");
      if (act) {
        e.preventDefault();
        if (act.getAttribute("data-msel") === "clear") setSelected([]);
        if (act.getAttribute("data-msel") === "all") {
          setSelected(options.map(function (o) { return o.value; }));
        }
        return;
      }
      var opt = e.target.closest(".msel-opt");
      if (!opt) return;
      var input = opt.querySelector("input");
      if (!input) return;
      var next = selected.slice();
      var ix = next.indexOf(input.value);
      if (input.checked && ix < 0) next.push(input.value);
      if (!input.checked && ix >= 0) next.splice(ix, 1);
      setSelected(next);
    });
    panel.addEventListener("input", function (e) {
      if (!e.target.classList.contains("msel-search")) return;
      searchQ = e.target.value || "";
      renderList();
    });

    var api = {
      getValues: function () { return selected.slice(); },
      setOptions: function (vals, labels) {
        options = (vals || []).map(function (v) {
          if (v && typeof v === "object") return { value: v.value, label: v.label || v.value };
          return { value: v, label: (labels && labels[v]) || v };
        });
        selected = selected.filter(function (v) {
          return options.some(function (o) { return o.value === v; });
        });
        syncButton();
        if (open) renderList();
      },
      clear: function () { setSelected([], true); },
      close: closePanel,
    };
    return api;
  }

  document.addEventListener("mousedown", function () {
    closeAllMultiSelects(null);
  });
  window.addEventListener("resize", function () {
    closeAllMultiSelects(null);
  });

  function getFilters() {
    return {
      meses: mselMes ? mselMes.getValues() : state.meses,
      grupo: mselGrupo ? mselGrupo.getValues() : state.grupo,
      situacao: mselSituacao ? mselSituacao.getValues() : state.situacao,
      empresa: mselEmpresa ? mselEmpresa.getValues() : state.empresa,
    };
  }

  function matchFilters(r, f, opts) {
    opts = opts || {};
    if (f.meses && f.meses.length) {
      var ym = (r.dataEntrada || "").slice(0, 7);
      if (f.meses.indexOf(ym) < 0) return false;
    }
    if (f.grupo && f.grupo.length && f.grupo.indexOf(segmentoEmpresa(r.empresa)) < 0) return false;
    if (!opts.ignoreSituacao && f.situacao && f.situacao.length && f.situacao.indexOf(r.situacao) < 0) {
      return false;
    }
    if (f.empresa && f.empresa.length && f.empresa.indexOf(r.empresa) < 0) return false;
    return true;
  }

  function lojaShortLabel(empresa) {
    if (!empresa) return "—";
    var loja = String(empresa);
    var i = loja.indexOf("-");
    if (i >= 0) loja = loja.slice(i + 1).trim();
    return loja || empresa;
  }

  function topLojasBySituacao(rows, situacao, limit) {
    var map = Object.create(null);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.situacao !== situacao) continue;
      var emp = r.empresa || "(sem loja)";
      if (!map[emp]) map[emp] = { empresa: emp, count: 0, valor: 0 };
      map[emp].count += 1;
      map[emp].valor += r.valor;
    }
    return Object.keys(map)
      .map(function (k) { return map[k]; })
      .sort(function (a, b) {
        if (b.count !== a.count) return b.count - a.count;
        if (b.valor !== a.valor) return b.valor - a.valor;
        return a.empresa.localeCompare(b.empresa, "pt-BR");
      })
      .slice(0, limit || 5);
  }

  function atrasadasBySituacao(rows, situacao, limit) {
    var map = Object.create(null);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.situacao !== situacao) continue;
      if (!isEmissaoMesAtual(r.dataEmissao)) continue;
      var dias = daysSinceEmissao(r.dataEmissao);
      if (dias == null || dias <= ATRASO_DIAS) continue;
      var emp = r.empresa || "(sem loja)";
      if (!map[emp]) map[emp] = { empresa: emp, count: 0, valor: 0, maxDias: 0 };
      map[emp].count += 1;
      map[emp].valor += r.valor;
      if (dias > map[emp].maxDias) map[emp].maxDias = dias;
    }
    return Object.keys(map)
      .map(function (k) { return map[k]; })
      .sort(function (a, b) {
        if (b.maxDias !== a.maxDias) return b.maxDias - a.maxDias;
        if (b.count !== a.count) return b.count - a.count;
        if (b.valor !== a.valor) return b.valor - a.valor;
        return a.empresa.localeCompare(b.empresa, "pt-BR");
      })
      .slice(0, limit || 5);
  }

  function empresasForGrupos(grupos) {
    var emps = uniqueSorted(all331.map(function (r) { return r.empresa; }));
    if (!grupos || !grupos.length) return emps;
    var set = Object.create(null);
    grupos.forEach(function (g) { set[g] = true; });
    return emps.filter(function (emp) { return set[segmentoEmpresa(emp)]; });
  }

  function populateFilterOptions() {
    var meses = uniqueSorted(
      all331.map(function (r) { return (r.dataEntrada || "").slice(0, 7); }).filter(Boolean)
    ).sort();
    var sits = uniqueSorted(all331.map(function (r) { return r.situacao; })).sort(function (a, b) {
      var ia = SIT_ORDER.indexOf(a);
      var ib = SIT_ORDER.indexOf(b);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || a.localeCompare(b);
    });
    var segs = Object.create(null);
    all331.forEach(function (r) {
      var s = segmentoEmpresa(r.empresa);
      if (s) segs[s] = true;
    });
    var grupos = Object.keys(segs).sort(function (a, b) {
      var ia = SEGMENTO_ORDER.indexOf(a);
      var ib = SEGMENTO_ORDER.indexOf(b);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || a.localeCompare(b);
    });

    if (mselMes) {
      mselMes.setOptions(
        meses.map(function (ym) {
          return { value: ym, label: formatMonthLabel(ym) };
        })
      );
    }
    if (mselGrupo) {
      mselGrupo.setOptions(
        grupos.map(function (g) {
          return { value: g, label: segmentoLabel(g) };
        })
      );
    }
    if (mselSituacao) mselSituacao.setOptions(sits, null);
    if (mselEmpresa) {
      mselEmpresa.setOptions(empresasForGrupos(mselGrupo ? mselGrupo.getValues() : []));
    }
  }

  function aggBy(rows, keyFn) {
    var map = Object.create(null);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var k = keyFn(r) || "(vazio)";
      if (!map[k]) map[k] = { key: k, count: 0, valor: 0 };
      map[k].count += 1;
      map[k].valor += r.valor;
    }
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function periodoCaption(rows, f) {
    if (f.meses && f.meses.length) {
      return f.meses.length === 1
        ? formatMonthLabel(f.meses[0])
        : f.meses.map(formatMonthShort).join(", ");
    }
    var days = rows
      .map(function (r) { return r.dataEntrada; })
      .filter(Boolean)
      .sort();
    if (!days.length) return "Sem periodo";
    var min = days[0];
    var max = days[days.length - 1];
    if (min === max) return formatDateBR(min);
    return formatDateBR(min) + " a " + formatDateBR(max);
  }

  function renderKpis(rowsTotal, rowsSit) {
    // TOTAL segue o filtro completo (inclui situacao); Lojas e cards de
    // situacao usam rowsSit (sem filtro de situacao) para nao zerar o funil.
    rowsSit = rowsSit || rowsTotal;

    var totalValor = 0;
    for (var i = 0; i < rowsTotal.length; i++) {
      totalValor += rowsTotal[i].valor;
    }

    var bySit = Object.create(null);
    var lojas = Object.create(null);
    var lojasPendentes = Object.create(null);
    for (var j = 0; j < rowsSit.length; j++) {
      var r = rowsSit[j];
      bySit[r.situacao] = (bySit[r.situacao] || 0) + 1;
      if (r.empresa) {
        lojas[r.empresa] = true;
        if (r.situacao && r.situacao !== "NOTA LIBERADA") {
          lojasPendentes[r.empresa] = true;
        }
      }
    }

    var nLojas = Object.keys(lojas).length;
    var nPend = Object.keys(lojasPendentes).length;
    var lojasSub =
      nPend === 0
        ? "nenhuma com notas pendentes"
        : nPend === 1
          ? "1 com notas pendentes"
          : formatBR(nPend) + " com notas pendentes";

    var items = [
      {
        combo: true,
        l: "Total",
        v: formatBR(rowsTotal.length),
        money: formatMoney(totalValor),
      },
      {
        l: "Lojas",
        v: formatBR(nLojas),
        sub: lojasSub,
      },
    ];
    SIT_ORDER.forEach(function (sit) {
      items.push({
        l: sitLabel(sit),
        v: formatBR(bySit[sit] || 0),
        cls: sitKpiClass(sit),
      });
    });

    var html = "";
    items.forEach(function (it) {
      if (it.combo) {
        html +=
          '<article class="card kpi-combo"><div class="lbl">' +
          esc(it.l) +
          '</div><div class="val">' +
          esc(it.v) +
          ' <span class="val-unit">notas</span></div><div class="val is-money">' +
          esc(it.money) +
          "</div></article>";
        return;
      }
      html +=
        '<article class="card ' +
        (it.cls || "") +
        '"><div class="lbl">' +
        esc(it.l) +
        '</div><div class="val">' +
        esc(it.v) +
        "</div>" +
        (it.sub ? '<div class="sub">' + esc(it.sub) + "</div>" : "") +
        "</article>";
    });
    els.kpiGrid.innerHTML = html;
  }

  function renderBars(host, items, totalCount, labelFn) {
    if (!host) return;
    if (!items.length) {
      host.innerHTML = '<div class="empty">Sem dados no filtro atual.</div>';
      return;
    }
    var denom = totalCount || 1;
    var html = "";
    items.forEach(function (item) {
      var pct = (100 * item.count) / denom;
      var fill = sitFillClass(item.key);
      html +=
        '<div class="funil-row ' +
        fill +
        '"><div class="funil-line"><span class="funil-label">' +
        esc(labelFn(item.key)) +
        '</span><span class="funil-count">' +
        formatBR(item.count) +
        '</span><span class="funil-val">' +
        formatMoney(item.valor) +
        '</span><span class="funil-pct">' +
        pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) +
        '%</span></div><div class="track"><div class="fill ' +
        fill +
        '" style="width:' +
        pct.toFixed(1) +
        '%"></div></div></div>';
    });
    host.innerHTML = html;
  }

  function renderFunil(rows) {
    var bySitMap = Object.create(null);
    SIT_ORDER.forEach(function (s) {
      bySitMap[s] = { key: s, count: 0, valor: 0 };
    });
    rows.forEach(function (r) {
      var k = r.situacao || "(vazio)";
      if (!bySitMap[k]) bySitMap[k] = { key: k, count: 0, valor: 0 };
      bySitMap[k].count += 1;
      bySitMap[k].valor += r.valor;
    });
    var bySit = Object.keys(bySitMap)
      .map(function (k) { return bySitMap[k]; })
      .filter(function (item) {
        return item.count > 0 || SIT_ORDER.indexOf(item.key) >= 0;
      })
      .sort(function (a, b) {
        var ia = SIT_ORDER.indexOf(a.key);
        var ib = SIT_ORDER.indexOf(b.key);
        if (ia < 0) ia = 999;
        if (ib < 0) ib = 999;
        return ia - ib || b.count - a.count;
      });
    renderBars(els.funilBars, bySit, rows.length, sitLabel);
  }

  function renderGrupos(rows) {
    var byGrupo = aggBy(rows, function (r) {
      return segmentoEmpresa(r.empresa) || "OUTROS";
    });
    byGrupo.sort(function (a, b) {
      var ia = SEGMENTO_ORDER.indexOf(a.key);
      var ib = SEGMENTO_ORDER.indexOf(b.key);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || b.valor - a.valor;
    });
    renderBars(els.grupoBars, byGrupo, rows.length, function (k) {
      return k === "OUTROS" ? "Outros" : segmentoLabel(k);
    });
  }

  function renderTopLojas(rows) {
    if (!els.topGrid) return;
    var html = "";
    SIT_ORDER.forEach(function (sit) {
      var top = topLojasBySituacao(rows, sit, 5);
      var totalSit = 0;
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].situacao === sit) totalSit += 1;
      }
      html +=
        '<div class="rs-top-card">' +
        '<div class="rs-top-head">' +
        '<div class="lbl sit-' + sitKpiClass(sit) + '">' + esc(sitLabel(sit)) + "</div>" +
        '<div class="rs-top-total">' + formatBR(totalSit) + " notas</div>" +
        "</div>";
      if (!top.length) {
        html += '<div class="empty">Sem lojas nesta situacao.</div>';
      } else {
        html += '<ol class="rs-top-list">';
        top.forEach(function (item, idx) {
          html +=
            "<li>" +
            '<span class="rs-top-rank">' + (idx + 1) + "</span>" +
            '<span class="rs-top-loja" title="' + esc(item.empresa) + '">' +
            esc(lojaShortLabel(item.empresa)) +
            "</span>" +
            '<span class="rs-top-count">' + formatBR(item.count) + "</span>" +
            '<span class="rs-top-valor">' + formatMoney(item.valor) + "</span>" +
            "</li>";
        });
        html += "</ol>";
      }
      html += "</div>";
    });
    els.topGrid.innerHTML = html;
  }

  function isNotaAtrasada(r, situacao, empresa) {
    if (!r) return false;
    if (situacao && r.situacao !== situacao) return false;
    if (empresa != null && (r.empresa || "(sem loja)") !== empresa) return false;
    if (!isEmissaoMesAtual(r.dataEmissao)) return false;
    var dias = daysSinceEmissao(r.dataEmissao);
    return dias != null && dias > ATRASO_DIAS;
  }

  function notasAtrasadasDaLoja(rows, situacao, empresa) {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!isNotaAtrasada(r, situacao, empresa)) continue;
      out.push(r);
    }
    return out.sort(function (a, b) {
      var da = daysSinceEmissao(a.dataEmissao) || 0;
      var db = daysSinceEmissao(b.dataEmissao) || 0;
      if (db !== da) return db - da;
      if (b.valor !== a.valor) return b.valor - a.valor;
      return String(a.nf || "").localeCompare(String(b.nf || ""), "pt-BR");
    });
  }

  function closeAtrasoModal() {
    if (!els.atrasoModal) return;
    els.atrasoModal.hidden = true;
    atrasoModalRows = [];
    if (els.atrasoModalExport) els.atrasoModalExport.disabled = true;
  }

  function renderAtrasoModalBody(rows) {
    if (!els.atrasoModalBody) return;
    if (!rows.length) {
      els.atrasoModalBody.innerHTML =
        '<div class="empty">Nenhuma nota atrasada para este recorte.</div>';
      return;
    }

    var totalValor = 0;
    var maxDias = 0;
    for (var i = 0; i < rows.length; i++) {
      totalValor += rows[i].valor || 0;
      var d = daysSinceEmissao(rows[i].dataEmissao) || 0;
      if (d > maxDias) maxDias = d;
    }

    var html =
      '<div class="rs-atraso-modal-meta">' +
      "<span><strong>" + formatBR(rows.length) + "</strong> notas</span>" +
      "<span>Total <strong>" + formatMoney(totalValor) + "</strong></span>" +
      "<span>Maior atraso <strong>" + formatBR(maxDias) + "d</strong></span>" +
      "</div>" +
      '<table class="rs-table"><thead><tr>' +
      "<th>NF</th><th>Serie</th><th>Fornecedor</th><th>Emissao</th>" +
      '<th class="num">Dias</th><th>Entrada</th><th>CGO</th>' +
      '<th class="num">Valor</th>' +
      "</tr></thead><tbody>";

    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      var dias = daysSinceEmissao(r.dataEmissao);
      html +=
        "<tr>" +
        "<td>" + esc(r.nf || "—") + "</td>" +
        "<td>" + esc(r.serie || "—") + "</td>" +
        '<td class="truncate" title="' + esc(r.fornecedor || "") + '">' +
        esc(r.fornecedor || "—") +
        "</td>" +
        "<td>" + esc(formatDateBR(r.dataEmissao)) + "</td>" +
        '<td class="rs-atraso-dias">' +
        (dias == null ? "—" : formatBR(dias) + "d") +
        "</td>" +
        "<td>" + esc(formatDateBR(r.dataEntrada)) + "</td>" +
        "<td>" + esc(r.cgo || "—") + "</td>" +
        '<td class="num">' + esc(formatMoney(r.valor)) + "</td>" +
        "</tr>";
    }
    html += "</tbody></table>";
    els.atrasoModalBody.innerHTML = html;
  }

  function openAtrasoModal(situacao, empresa) {
    if (!els.atrasoModal) return;
    var rows = notasAtrasadasDaLoja(filtered, situacao, empresa);
    atrasoModalRows = rows;

    var loja = lojaShortLabel(empresa) || empresa || "Loja";
    var sit = sitLabel(situacao) || situacao || "Situacao";
    if (els.atrasoModalTitle) {
      els.atrasoModalTitle.textContent = loja + " · " + sit;
    }
    if (els.atrasoModalSub) {
      els.atrasoModalSub.textContent =
        "Emissao do mes atual · atraso > " + ATRASO_DIAS + " dias";
    }
    renderAtrasoModalBody(rows);
    if (els.atrasoModalExport) els.atrasoModalExport.disabled = !rows.length;
    els.atrasoModal.hidden = false;
    if (els.atrasoModalClose) els.atrasoModalClose.focus();
  }

  function exportAtrasoModalExcel() {
    var rows = atrasoModalRows || [];
    if (!rows.length) return;
    var headers = [
      "NF",
      "Serie",
      "Empresa",
      "Grupo",
      "Fornecedor",
      "Emissao",
      "Dias atraso",
      "Entrada",
      "CGO",
      "Valor",
      "Situacao",
    ];
    var lines = [headers.join(";")];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var seg = segmentoEmpresa(r.empresa);
      var dias = daysSinceEmissao(r.dataEmissao);
      lines.push(
        [
          r.nf || "",
          r.serie || "",
          r.empresa || "",
          seg ? segmentoLabel(seg) : "",
          r.fornecedor || "",
          formatDateBR(r.dataEmissao),
          dias == null ? "" : String(dias),
          formatDateBR(r.dataEntrada),
          r.cgo || "",
          formatMoneyCsv(r.valor),
          r.situacao || "",
        ]
          .map(csvEscape)
          .join(";")
      );
    }

    var sit = rows[0] && rows[0].situacao ? sitLabel(rows[0].situacao) : "atrasadas";
    var emp = rows[0] && rows[0].empresa ? lojaShortLabel(rows[0].empresa) : "loja";
    var name =
      "resumo-atrasadas-" +
      String(sit || "sit").replace(/\s+/g, "-").toLowerCase() +
      "-" +
      String(emp || "loja").replace(/\s+/g, "-").toLowerCase() +
      ".csv";

    var blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function renderLojasAtrasadas(rows) {
    if (!els.atrasadasGrid) return;
    var html = "";
    var somaGeral = 0;
    var qtdGeral = 0;
    SIT_ORDER.forEach(function (sit) {
      var top = atrasadasBySituacao(rows, sit, 5);
      var totalAtrasadas = 0;
      var somaAtrasadas = 0;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!isNotaAtrasada(r, sit)) continue;
        totalAtrasadas += 1;
        somaAtrasadas += Number(r.valor) || 0;
      }
      somaGeral += somaAtrasadas;
      qtdGeral += totalAtrasadas;
      html +=
        '<div class="rs-top-card">' +
        '<div class="rs-top-head">' +
        '<div class="lbl sit-' + sitKpiClass(sit) + '">' + esc(sitLabel(sit)) + "</div>" +
        '<div class="rs-top-total" title="Soma de todas as notas atrasadas desta etapa">' +
        "<span>" +
        formatBR(totalAtrasadas) +
        (totalAtrasadas === 1 ? " atrasada" : " atrasadas") +
        "</span>" +
        '<span class="rs-top-soma">' + formatMoney(somaAtrasadas) + "</span>" +
        "</div>" +
        "</div>";
      if (!top.length) {
        html += '<div class="empty">Sem lojas atrasadas nesta situacao.</div>';
      } else {
        html += '<ol class="rs-top-list rs-atrasadas-list">';
        top.forEach(function (item, idx) {
          var empAttr = esc(item.empresa);
          var sitAttr = esc(sit);
          html +=
            "<li>" +
            '<span class="rs-top-rank">' + (idx + 1) + "</span>" +
            '<span class="rs-top-loja" title="' + empAttr + '">' +
            esc(lojaShortLabel(item.empresa)) +
            "</span>" +
            '<button type="button" class="rs-atraso-link rs-top-count" data-atraso-open="1" data-emp="' +
            empAttr +
            '" data-sit="' +
            sitAttr +
            '" title="Ver notas analiticas">' +
            formatBR(item.count) +
            "</button>" +
            '<span class="rs-atraso-dias" title="Maior atraso">' + formatBR(item.maxDias) + "d</span>" +
            '<button type="button" class="rs-atraso-link rs-top-valor" data-atraso-open="1" data-emp="' +
            empAttr +
            '" data-sit="' +
            sitAttr +
            '" title="Ver notas analiticas">' +
            formatMoney(item.valor) +
            "</button>" +
            "</li>";
        });
        html += "</ol>";
      }
      html += "</div>";
    });
    els.atrasadasGrid.innerHTML = html;
    if (els.atrasadasSumVal) els.atrasadasSumVal.textContent = formatMoney(somaGeral);
    if (els.atrasadasSumLbl) {
      els.atrasadasSumLbl.textContent =
        formatBR(qtdGeral) + (qtdGeral === 1 ? " nota atrasada" : " notas atrasadas");
    }
  }

  function renderMeses(rows) {
    if (!els.mesesTableWrap) return;
    var byMes = Object.create(null);
    rows.forEach(function (r) {
      var ym = (r.dataEntrada || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) ym = "(sem data)";
      if (!byMes[ym]) {
        byMes[ym] = { key: ym, count: 0, valor: 0, sit: Object.create(null) };
      }
      byMes[ym].count += 1;
      byMes[ym].valor += r.valor;
      var sit = r.situacao || "(vazio)";
      byMes[ym].sit[sit] = (byMes[ym].sit[sit] || 0) + 1;
    });

    var list = Object.keys(byMes)
      .map(function (k) { return byMes[k]; })
      .sort(function (a, b) {
        if (a.key === "(sem data)") return 1;
        if (b.key === "(sem data)") return -1;
        return a.key < b.key ? 1 : a.key > b.key ? -1 : 0;
      });

    if (!list.length) {
      els.mesesTableWrap.innerHTML = '<div class="empty">Sem dados no filtro atual.</div>';
      return;
    }

    var head =
      '<thead><tr><th>Mes</th><th class="num">NFs</th><th class="num">Valor</th>';
    SIT_ORDER.forEach(function (s) {
      head +=
        '<th class="num sit-' +
        sitKpiClass(s) +
        '">' +
        esc(sitLabel(s)) +
        "</th>";
    });
    head += "</tr></thead>";

    var body = "<tbody>";
    var totCount = 0;
    var totValor = 0;
    var totSit = Object.create(null);
    SIT_ORDER.forEach(function (s) { totSit[s] = 0; });

    list.forEach(function (item) {
      totCount += item.count;
      totValor += item.valor;
      body +=
        '<tr><td class="rs-mes-name">' +
        esc(item.key === "(sem data)" ? item.key : formatMonthLabel(item.key)) +
        '</td><td class="num rs-mes-nfs">' +
        formatBR(item.count) +
        '</td><td class="num rs-mes-valor">' +
        formatMoney(item.valor) +
        "</td>";
      SIT_ORDER.forEach(function (s) {
        var c = item.sit[s] || 0;
        totSit[s] += c;
        body +=
          '<td class="num sit-' +
          sitKpiClass(s) +
          (c ? "" : " is-zero") +
          '">' +
          (c ? formatBR(c) : "—") +
          "</td>";
      });
      body += "</tr>";
    });

    body +=
      '<tr class="rs-total-row"><td class="rs-mes-name"><strong>Total</strong></td>' +
      '<td class="num rs-mes-nfs"><strong>' +
      formatBR(totCount) +
      "</strong></td>" +
      '<td class="num rs-mes-valor"><strong>' +
      formatMoney(totValor) +
      "</strong></td>";
    SIT_ORDER.forEach(function (s) {
      body +=
        '<td class="num sit-' +
        sitKpiClass(s) +
        '"><strong>' +
        formatBR(totSit[s] || 0) +
        "</strong></td>";
    });
    body += "</tr></tbody>";

    els.mesesTableWrap.innerHTML =
      '<table class="rs-table rs-meses-table">' + head + body + "</table>";
  }

  function sortedAnaliticoRows() {
    return filteredAnalitico.slice().sort(function (a, b) {
      var da = a.dataEntrada || "";
      var db = b.dataEntrada || "";
      if (da !== db) return da < db ? 1 : -1;
      var va = Number(a.valor) || 0;
      var vb = Number(b.valor) || 0;
      if (va !== vb) return vb - va;
      return String(a.nf || "").localeCompare(String(b.nf || ""), "pt-BR", { numeric: true });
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

  function exportAnaliticoExcel() {
    var rows = sortedAnaliticoRows();
    if (!rows.length) return;
    var headers = [
      "NF",
      "Serie",
      "Empresa",
      "Grupo",
      "Fornecedor",
      "Emissao",
      "Entrada",
      "CGO",
      "Valor",
      "Situacao",
    ];
    var lines = [headers.join(";")];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var seg = segmentoEmpresa(r.empresa);
      lines.push(
        [
          r.nf || "",
          r.serie || "",
          r.empresa || "",
          seg ? segmentoLabel(seg) : "",
          r.fornecedor || "",
          formatDateBR(r.dataEmissao),
          formatDateBR(r.dataEntrada),
          r.cgo || "",
          formatMoneyCsv(r.valor),
          r.situacao || "",
        ]
          .map(csvEscape)
          .join(";")
      );
    }

    var f = getFilters();
    var name = "resumo-331-analitico";
    if (f.meses && f.meses.length) name += "-" + f.meses.join("_");
    name += ".csv";

    var blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function renderAnalitico() {
    if (!els.analiticoTableWrap) return;
    var rows = sortedAnaliticoRows();
    var totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (page >= totalPages) page = totalPages - 1;
    if (page < 0) page = 0;

    var start = page * PAGE_SIZE;
    var slice = rows.slice(start, start + PAGE_SIZE);
    var caption =
      formatBR(rows.length) +
      " notas no recorte · pagina " +
      (page + 1) +
      " de " +
      totalPages;

    if (els.analiticoCaption) els.analiticoCaption.textContent = caption;
    if (els.analiticoPagerInfo) {
      els.analiticoPagerInfo.textContent = rows.length
        ? formatBR(start + 1) +
          "–" +
          formatBR(Math.min(start + PAGE_SIZE, rows.length)) +
          " de " +
          formatBR(rows.length)
        : "0 notas";
    }
    if (els.btnPrevPage) els.btnPrevPage.disabled = page <= 0 || !rows.length;
    if (els.btnNextPage) els.btnNextPage.disabled = page >= totalPages - 1 || !rows.length;
    if (els.btnExportExcel) els.btnExportExcel.disabled = !rows.length;

    if (!rows.length) {
      els.analiticoTableWrap.innerHTML =
        '<div class="empty">Nenhuma nota no filtro atual.</div>';
      return;
    }

    var html =
      '<table class="rs-table rs-analitico-table"><thead><tr>' +
      "<th>NF</th><th>Loja</th><th>Grupo</th><th>Entrada</th>" +
      '<th class="num">Valor</th><th>Situacao</th>' +
      "</tr></thead><tbody>";

    for (var i = 0; i < slice.length; i++) {
      var r = slice[i];
      var seg = segmentoEmpresa(r.empresa);
      var sitCls = sitKpiClass(r.situacao);
      html +=
        "<tr>" +
        "<td>" +
        esc(r.nf || "—") +
        '</td><td class="truncate" title="' +
        esc(r.empresa || "") +
        '">' +
        esc(lojaShortLabel(r.empresa) || "—") +
        "</td><td>" +
        esc(seg ? segmentoLabel(seg) : "—") +
        "</td><td>" +
        esc(formatDateBR(r.dataEntrada)) +
        '</td><td class="num">' +
        esc(formatMoney(r.valor)) +
        '</td><td><span class="rs-sit-tag' +
        (sitCls ? " sit-" + sitCls : "") +
        '">' +
        esc(sitLabel(r.situacao) || "—") +
        "</span></td></tr>";
    }
    html += "</tbody></table>";
    els.analiticoTableWrap.innerHTML = html;
  }

  function applyFilters() {
    closeAtrasoModal();
    var f = getFilters();
    // Situacao filtra kpi + analitico; funil/grupos/top/meses e cards de
    // etapa mantem a visao geral do fluxo (ignoram situacao).
    filtered = all331.filter(function (r) {
      return matchFilters(r, f, { ignoreSituacao: true });
    });
    filteredAnalitico = filtered.filter(function (r) {
      return matchFilters(r, f);
    });
    page = 0;
    renderKpis(filteredAnalitico, filtered);
    renderFunil(filtered);
    renderGrupos(filtered);
    renderTopLojas(filtered);
    renderLojasAtrasadas(filtered);
    renderMeses(filtered);
    renderAnalitico();

    var periodo = periodoCaption(filteredAnalitico, f);
    els.caption.textContent =
      formatBR(filteredAnalitico.length) +
      " notas · " +
      formatMoney(filteredAnalitico.reduce(function (s, r) { return s + r.valor; }, 0)) +
      " · " +
      periodo;
  }

  function onDataLoaded(rows) {
    loadEmpresasBase();
    all331 = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (isBusinessExcluded(r)) continue;
      if (!isForn331(r.fornecedor)) continue;
      if (!SIT_KEEP[r.situacao]) continue;
      all331.push(r);
    }
    state.loaded = true;
    if (els.loadBanner) els.loadBanner.classList.remove("show");
    populateFilterOptions();
    applyFilters();
  }

  function onLoadError(msg) {
    state.loaded = false;
    closeAtrasoModal();
    if (els.loadBanner) els.loadBanner.classList.add("show");
    els.kpiGrid.innerHTML = "";
    els.caption.textContent = msg || "Sem dados";
    els.funilBars.innerHTML = '<div class="empty">Sem dados.</div>';
    els.grupoBars.innerHTML = "";
    if (els.topGrid) els.topGrid.innerHTML = "";
    if (els.atrasadasGrid) els.atrasadasGrid.innerHTML = "";
    if (els.atrasadasSumVal) els.atrasadasSumVal.textContent = "—";
    if (els.atrasadasSumLbl) els.atrasadasSumLbl.textContent = "soma das atrasadas";
    if (els.mesesTableWrap) els.mesesTableWrap.innerHTML = "";
    if (els.analiticoTableWrap) {
      els.analiticoTableWrap.innerHTML = '<div class="empty">Sem dados.</div>';
    }
    if (els.analiticoCaption) {
      els.analiticoCaption.textContent = "Notas do recorte atual para analise e exportacao";
    }
    if (els.analiticoPagerInfo) els.analiticoPagerInfo.textContent = "—";
    if (els.btnPrevPage) els.btnPrevPage.disabled = true;
    if (els.btnNextPage) els.btnNextPage.disabled = true;
    if (els.btnExportExcel) els.btnExportExcel.disabled = true;
  }

  async function loadPainelText(force) {
    if (typeof PAINEL_VIA_SCRIPT !== "undefined" && PAINEL_VIA_SCRIPT) {
      if (typeof loadPainelEmbutido === "function") return await loadPainelEmbutido();
      throw new Error("loadPainelEmbutido indisponivel");
    }
    if (typeof window.fetchPainelBuffer === "function") {
      return decodeBaseText(await window.fetchPainelBuffer(force));
    }
    var res = await fetch(DATA_PATH, { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return decodeBaseText(await res.arrayBuffer());
  }

  async function tryAutoLoad(force) {
    try {
      els.caption.textContent = "Carregando Painel…";
      var text = await loadPainelText(force);
      var rows = parseCsv(text);
      if (!rows.length) throw new Error("Arquivo vazio");
      onDataLoaded(rows);
    } catch (err) {
      onLoadError(err.message || String(err));
    }
  }

  function getJsPdfCtor() {
    if (window.jspdf && typeof window.jspdf.jsPDF === "function") return window.jspdf.jsPDF;
    if (typeof window.jsPDF === "function") return window.jsPDF;
    return null;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function pdfFileName() {
    var d = new Date();
    return (
      "resumo-comcarne-" +
      d.getFullYear() +
      pad2(d.getMonth() + 1) +
      pad2(d.getDate()) +
      "-" +
      pad2(d.getHours()) +
      pad2(d.getMinutes()) +
      ".pdf"
    );
  }

  var pdfPreviewCanvas = null;
  var PDF_MARGIN_MM = 4;
  var PDF_STAGE_WIDTH = 1280;

  function fillPdfPage(pdf) {
    var pageW = pdf.internal.pageSize.getWidth();
    var pageH = pdf.internal.pageSize.getHeight();
    pdf.setFillColor(16, 17, 20);
    pdf.rect(0, 0, pageW, pageH, "F");
  }

  function fitCanvasToA4(canvas, marginMm) {
    var pageWmm = 210;
    var pageHmm = 297;
    var usableW = pageWmm - marginMm * 2;
    var usableH = pageHmm - marginMm * 2;
    var imgW = Math.min(usableW, (usableH * canvas.width) / canvas.height);
    var imgH = (canvas.height * imgW) / canvas.width;
    return {
      imgW: imgW,
      imgH: imgH,
      x: marginMm + (usableW - imgW) / 2,
      y: marginMm,
      dataUrl: canvas.toDataURL("image/jpeg", 0.95),
    };
  }

  function sliceCanvasPages(canvas, marginMm) {
    // Sempre 1 pagina: escala o painel inteiro para caber no A4 retrato
    return [fitCanvasToA4(canvas, marginMm).dataUrl];
  }

  function addCanvasPagesToPdf(pdf, canvas, marginMm) {
    var fit = fitCanvasToA4(canvas, marginMm);
    fillPdfPage(pdf);
    pdf.addImage(fit.dataUrl, "JPEG", fit.x, fit.y, fit.imgW, fit.imgH);
  }

  function tableToPdfGrid(table) {
    var rowModels = [];
    table.querySelectorAll("tr").forEach(function (tr) {
      var cells = [];
      tr.querySelectorAll("th, td").forEach(function (cell) {
        cells.push({
          html: cell.innerHTML,
          className: cell.className || "",
          isHead: cell.tagName === "TH",
        });
      });
      if (cells.length) rowModels.push({ cells: cells, className: tr.className || "" });
    });
    if (!rowModels.length) return null;

    var colCount = rowModels[0].cells.length;
    var grid = document.createElement("div");
    grid.className = "rs-pdf-grid-table";
    var isAnalitico = /\brs-analitico-table\b/.test(table.className || "");
    var colsCss = isAnalitico
      ? "minmax(56px,0.7fr) minmax(120px,1.6fr) minmax(70px,1fr) minmax(72px,0.9fr) minmax(80px,1fr) minmax(90px,1.1fr)"
      : "minmax(110px,1.5fr) repeat(" + Math.max(colCount - 1, 1) + ",minmax(64px,1fr))";
    grid.style.cssText =
      "display:grid;width:100%;grid-template-columns:" + colsCss + ";gap:0;";

    rowModels.forEach(function (row) {
      row.cells.forEach(function (cell) {
        var d = document.createElement("div");
        d.className = cell.className;
        d.innerHTML = cell.html;
        var isNum =
          /\bnum\b/.test(cell.className) ||
          /\brs-mes-nfs\b/.test(cell.className) ||
          /\brs-mes-valor\b/.test(cell.className) ||
          /\bsit-/.test(cell.className);
        var css =
          "padding:5px 8px;border-bottom:1px solid #2c313a;font-size:12px;line-height:1.2;white-space:nowrap;";
        if (cell.isHead) {
          css +=
            "color:#9aa3ae;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.03em;";
        } else {
          css += "color:#f2f3f5;";
        }
        if (isNum || cell.isHead) css += "text-align:right;";
        if (/\brs-mes-name\b/.test(cell.className)) {
          css += "text-align:left;font-weight:800;font-size:12px;";
        }
        if (/\brs-total-row\b/.test(row.className)) {
          css += "border-top:1px solid rgba(227,27,35,0.35);padding-top:8px;font-weight:700;";
        }
        if (/\bsit-warn\b/.test(cell.className) && !/\bis-zero\b/.test(cell.className)) css += "color:#f0b429;";
        if (/\bsit-orc\b/.test(cell.className) && !/\bis-zero\b/.test(cell.className)) css += "color:#ff7a3c;";
        if (/\bsit-info\b/.test(cell.className) && !/\bis-zero\b/.test(cell.className)) css += "color:#5b9fd4;";
        if (/\bsit-purple\b/.test(cell.className) && !/\bis-zero\b/.test(cell.className)) css += "color:#a78bfa;";
        if (/\bsit-teal\b/.test(cell.className) && !/\bis-zero\b/.test(cell.className)) css += "color:#2dd4bf;";
        if (/\bsit-good\b/.test(cell.className) && !/\bis-zero\b/.test(cell.className)) css += "color:#3ecf8e;";
        if (/\bis-zero\b/.test(cell.className)) css += "color:#9aa3ae;";
        d.style.cssText = css;
        grid.appendChild(d);
      });
    });
    return grid;
  }

  function replaceTablesWithGrids(root) {
    root.querySelectorAll("table").forEach(function (table) {
      var grid = tableToPdfGrid(table);
      if (!grid || !table.parentNode) return;
      table.parentNode.replaceChild(grid, table);
    });
  }

  function buildPdfStage() {
    var topbar = document.querySelector(".topbar");
    var tabs = document.querySelector(".tabs");
    var view = document.getElementById("view-resumo");
    if (!view) return null;

    var stage = document.createElement("div");
    stage.id = "rs-pdf-stage";
    stage.style.cssText =
      "position:fixed;left:-16000px;top:0;width:" +
      PDF_STAGE_WIDTH +
      "px;background:#101114;color:#f2f3f5;font-family:Arial,Helvetica,sans-serif;z-index:0;pointer-events:none;";

    var style = document.createElement("style");
    style.textContent =
      "#rs-pdf-stage .topbar{padding:6px 14px!important}" +
      "#rs-pdf-stage .topbar h1{font-size:15px!important}" +
      "#rs-pdf-stage .topbar p{font-size:11px!important;margin-top:2px!important}" +
      "#rs-pdf-stage .tabs{padding:6px 14px 0!important}" +
      "#rs-pdf-stage .tab{padding:6px 10px!important;font-size:12px!important}" +
      "#rs-pdf-stage .wrap{padding:8px 14px 10px}" +
      "#rs-pdf-stage #view-resumo{display:block!important}" +
      "#rs-pdf-stage #view-resumo .rs-page{display:flex;flex-direction:column;gap:8px}" +
      "#rs-pdf-stage #view-resumo .rs-head-copy .lbl{font-size:13px!important}" +
      "#rs-pdf-stage #view-resumo .rs-actions{display:none!important}" +
      "#rs-pdf-stage #view-resumo .sec,#rs-pdf-stage #view-resumo .card.sec{padding:8px 10px!important}" +
      "#rs-pdf-stage #view-resumo .hint{margin-top:2px!important;font-size:11px!important}" +
      "#rs-pdf-stage #view-resumo .rs-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:6px}" +
      "#rs-pdf-stage #view-resumo .rs-kpis .card{min-height:0!important;padding:8px 10px!important}" +
      "#rs-pdf-stage #view-resumo .rs-kpis .card .val{font-size:18px!important;margin-top:2px!important}" +
      "#rs-pdf-stage #view-resumo .rs-kpis .val.is-money{font-size:12px!important;margin-top:2px!important}" +
      "#rs-pdf-stage #view-resumo .rs-kpis .card .sub{padding-top:2px!important;font-size:10px!important}" +
      "#rs-pdf-stage #view-resumo .count-line{margin:0!important;font-size:11px!important}" +
      "#rs-pdf-stage #view-resumo .grid-2,#rs-pdf-stage #view-resumo .rs-top-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px}" +
      "#rs-pdf-stage #view-resumo #rs-atrasadas .rs-top-grid,#rs-pdf-stage #view-resumo #rs-tops .rs-top-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:6px}" +
      "#rs-pdf-stage #view-resumo .rs-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:8px}" +
      "#rs-pdf-stage #view-resumo .msel-btn{min-height:30px!important;padding:6px 8px!important;font-size:12px!important}" +
      "#rs-pdf-stage #view-resumo .rs-meses-panel{padding:8px 10px!important}" +
      "#rs-pdf-stage #view-resumo .rs-meses-panel .rs-meses-head{margin-bottom:6px!important;padding-bottom:6px!important}" +
      "#rs-pdf-stage #view-resumo .rs-top-card{padding:8px 10px!important}" +
      "#rs-pdf-stage #view-resumo #rs-atrasadas .rs-top-card,#rs-pdf-stage #view-resumo #rs-tops .rs-top-card{padding:6px 8px!important}" +
      "#rs-pdf-stage #view-resumo .rs-top-list{gap:3px!important}" +
      "#rs-pdf-stage #view-resumo #rs-atrasadas .rs-top-list,#rs-pdf-stage #view-resumo #rs-tops .rs-top-list{gap:2px!important}" +
      "#rs-pdf-stage #view-resumo .rs-top-list li{font-size:11px!important}" +
      "#rs-pdf-stage #view-resumo #rs-tops .rs-top-list li{grid-template-columns:18px minmax(0,1fr) 24px 78px!important;gap:3px!important;font-size:10px!important}" +
      "#rs-pdf-stage #view-resumo .rs-atrasadas-list li{grid-template-columns:18px minmax(0,1fr) 24px 30px 78px!important;gap:3px!important;font-size:10px!important}" +
      "#rs-pdf-stage #view-resumo .rs-atraso-dias{color:#f0b429!important;font-size:10px!important;font-weight:700!important}" +
      "#rs-pdf-stage #view-resumo .funil-row .funil-line{font-size:11px!important}" +
      "#rs-pdf-stage #view-resumo .track{height:5px!important;margin-top:3px!important}" +
      "#rs-pdf-stage #view-resumo .table-scroll{overflow:visible!important;max-height:none!important}" +
      "#rs-pdf-stage #rs-analitico .table-scroll{" +
      "overflow:hidden!important;max-height:420px!important;border:1px solid #2c313a!important;" +
      "border-radius:10px!important;background:#101114!important}" +
      "#rs-pdf-stage #rs-loadBanner{display:none!important}" +
      "#rs-pdf-stage #rs-analitico{display:block!important}" +
      "#rs-pdf-stage #rs-analitico #rs-btnExportExcel," +
      "#rs-pdf-stage #rs-analitico .pager-actions{display:none!important}" +
      "#rs-pdf-stage #rs-analitico .rs-analitico-table," +
      "#rs-pdf-stage #rs-analitico .rs-pdf-grid-table{font-size:11px!important}" +
      "#rs-pdf-stage #rs-analitico .rs-pdf-grid-table>div{padding:6px 8px!important;font-size:11px!important}";
    stage.appendChild(style);

    if (topbar) stage.appendChild(topbar.cloneNode(true));
    if (tabs) {
      var tabsClone = tabs.cloneNode(true);
      tabsClone.querySelectorAll(".tab").forEach(function (tab) {
        tab.classList.toggle("active", tab.getAttribute("data-tab") === "resumo");
      });
      stage.appendChild(tabsClone);
    }

    var wrap = document.createElement("div");
    wrap.className = "wrap";
    var viewClone = view.cloneNode(true);
    viewClone.classList.remove("hidden");
    viewClone.querySelectorAll("#rs-loadBanner").forEach(function (el) {
      el.remove();
    });
    viewClone.querySelectorAll(".no-print").forEach(function (el) {
      if (el.id === "rs-filtros" || el.id === "rs-analitico") {
        el.classList.remove("no-print");
        el.style.display = "block";
        return;
      }
      el.remove();
    });
    var analiticoClone = viewClone.querySelector("#rs-analitico");
    if (analiticoClone) {
      analiticoClone.querySelectorAll("#rs-btnExportExcel, .pager-actions").forEach(function (el) {
        el.remove();
      });
    }
    replaceTablesWithGrids(viewClone);
    wrap.appendChild(viewClone);
    stage.appendChild(wrap);
    return stage;
  }

  async function capturePanelCanvas() {
    closeAllMultiSelects(null);
    window.scrollTo(0, 0);

    var stage = buildPdfStage();
    if (!stage) throw new Error("Falha ao montar captura");
    document.body.appendChild(stage);

    var cloneBtn = stage.querySelector("#rs-btnPrint");
    if (cloneBtn) cloneBtn.textContent = "Gerar PDF";

    try {
      await new Promise(function (resolve) {
        requestAnimationFrame(function () {
          requestAnimationFrame(resolve);
        });
      });

      return await html2canvas(stage, {
        backgroundColor: "#101114",
        scale: 2,
        useCORS: true,
        logging: false,
        imageTimeout: 15000,
        scrollX: 0,
        scrollY: 0,
        width: PDF_STAGE_WIDTH,
        windowWidth: PDF_STAGE_WIDTH,
      });
    } finally {
      if (stage.parentNode) stage.parentNode.removeChild(stage);
    }
  }

  function showPdfPreview(canvas) {
    var modal = document.getElementById("rs-pdf-preview");
    var pagesEl = document.getElementById("rs-pdfPreviewPages");
    if (!modal || !pagesEl) return;
    pdfPreviewCanvas = canvas;
    pagesEl.innerHTML = "";
    var fit = fitCanvasToA4(canvas, PDF_MARGIN_MM);
    var sheet = document.createElement("div");
    sheet.className = "rs-pdf-sheet";
    var label = document.createElement("div");
    label.className = "rs-pdf-sheet-label";
    label.textContent = "1 pagina · A4 retrato";
    var img = document.createElement("img");
    img.src = fit.dataUrl;
    img.alt = "Previa PDF em uma pagina";
    img.style.width = "100%";
    img.style.height = "100%";
    img.style.objectFit = "contain";
    img.style.objectPosition = "top center";
    sheet.appendChild(label);
    sheet.appendChild(img);
    pagesEl.appendChild(sheet);
    modal.hidden = false;
  }

  function hidePdfPreview() {
    var modal = document.getElementById("rs-pdf-preview");
    if (modal) modal.hidden = true;
  }

  function downloadPdfFromPreview() {
    var JsPDF = getJsPdfCtor();
    if (!pdfPreviewCanvas || !JsPDF) return;
    var pdf = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    addCanvasPagesToPdf(pdf, pdfPreviewCanvas, PDF_MARGIN_MM);
    pdf.save(pdfFileName());
  }

  async function openPdfPreview() {
    if (typeof html2canvas !== "function") {
      window.print();
      return;
    }
    if (!document.getElementById("view-resumo")) return;

    var btn = els.btnPrint;
    var prevLabel = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Gerando previa…";
    }

    try {
      var canvas = await capturePanelCanvas();
      showPdfPreview(canvas);
    } catch (err) {
      console.error(err);
      window.print();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prevLabel || "Gerar PDF";
      }
    }
  }

  if (els.btnPrint) {
    els.btnPrint.addEventListener("click", function () {
      openPdfPreview();
    });
  }
  var btnPreviewClose = document.getElementById("rs-pdfPreviewClose");
  var btnPreviewDownload = document.getElementById("rs-pdfPreviewDownload");
  if (btnPreviewClose) {
    btnPreviewClose.addEventListener("click", hidePdfPreview);
  }
  if (btnPreviewDownload) {
    btnPreviewDownload.addEventListener("click", downloadPdfFromPreview);
  }
  if (els.btnClear) {
    els.btnClear.addEventListener("click", function () {
      if (mselMes) mselMes.clear();
      if (mselGrupo) mselGrupo.clear();
      if (mselSituacao) mselSituacao.clear();
      if (mselEmpresa) mselEmpresa.clear();
      closeAllMultiSelects(null);
      populateFilterOptions();
      applyFilters();
    });
  }
  if (els.btnExportExcel) {
    els.btnExportExcel.addEventListener("click", exportAnaliticoExcel);
  }
  if (els.btnPrevPage) {
    els.btnPrevPage.addEventListener("click", function () {
      if (page <= 0) return;
      page -= 1;
      renderAnalitico();
    });
  }
  if (els.btnNextPage) {
    els.btnNextPage.addEventListener("click", function () {
      page += 1;
      renderAnalitico();
    });
  }
  if (els.atrasadasGrid) {
    els.atrasadasGrid.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-atraso-open]") : null;
      if (!btn || !els.atrasadasGrid.contains(btn)) return;
      openAtrasoModal(btn.getAttribute("data-sit") || "", btn.getAttribute("data-emp") || "");
    });
  }
  if (els.atrasoModalClose) {
    els.atrasoModalClose.addEventListener("click", closeAtrasoModal);
  }
  if (els.atrasoModalExport) {
    els.atrasoModalExport.addEventListener("click", exportAtrasoModalExcel);
  }
  if (els.atrasoModal) {
    els.atrasoModal.addEventListener("click", function (e) {
      if (e.target === els.atrasoModal) closeAtrasoModal();
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (els.atrasoModal && !els.atrasoModal.hidden) closeAtrasoModal();
  });

  function onGrupoChange() {
    if (mselEmpresa) {
      mselEmpresa.setOptions(empresasForGrupos(mselGrupo ? mselGrupo.getValues() : []));
    }
    applyFilters();
  }

  mselMes = createMultiSelect(els.fMes, {
    placeholder: "Todos os meses",
    plural: "meses",
    onChange: applyFilters,
  });
  mselGrupo = createMultiSelect(els.fGrupo, {
    placeholder: "Todos os grupos",
    plural: "grupos",
    onChange: onGrupoChange,
  });
  mselSituacao = createMultiSelect(els.fSituacao, {
    placeholder: "Todas as situacoes",
    plural: "situacoes",
    onChange: applyFilters,
  });
  mselEmpresa = createMultiSelect(els.fEmpresa, {
    placeholder: "Todas as lojas",
    plural: "lojas",
    searchable: true,
    onChange: applyFilters,
  });

  tryAutoLoad(false);
};
