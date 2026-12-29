(() => {
  "use strict";

  // ------------------------------------------------------------
  // OSU! AREA FORGE
  // Локальная лаборатория для расчёта и сравнения области планшета.
  // Этот скрипт не обращается к драйверу и не управляет osu!.
  // ------------------------------------------------------------

  const STORAGE_KEYS = {
    config: "areaForge.config.v1",
    history: "areaForge.history.v1",
    compareA: "areaForge.compareA.v1",
    compareB: "areaForge.compareB.v1",
    theme: "areaForge.theme.v1"
  };

  const LIMITS = {
    areaWidth: { min: 20, max: 152 },
    areaHeight: { min: 20, max: 95 },
    tabletWidth: { min: 50, max: 400 },
    tabletHeight: { min: 40, max: 300 },
    offset: { min: -50, max: 50 },
    screenWidth: { min: 640, max: 10000 },
    screenHeight: { min: 480, max: 10000 }
  };

  const PRESETS = {
    balanced: {
      name: "Balanced",
      width: 90,
      height: 56,
      offsetX: 0,
      offsetY: 0
    },
    compact: {
      name: "Compact",
      width: 75,
      height: 47,
      offsetX: 0,
      offsetY: 0
    },
    wide: {
      name: "Wide",
      width: 105,
      height: 59,
      offsetX: 0,
      offsetY: 0
    },
    large: {
      name: "Large",
      width: 115,
      height: 72,
      offsetX: 0,
      offsetY: 0
    }
  };

  const DEFAULT_CONFIG = {
    width: 90,
    height: 56,
    offsetX: 0,
    offsetY: 0,
    tabletWidth: 152,
    tabletHeight: 95,
    screenWidth: 1920,
    screenHeight: 1080,
    ratioLock: false
  };

  const DEFAULT_COMPARE_A = {
    name: "Базовая область",
    width: 90,
    height: 56,
    offsetX: 0,
    offsetY: 0,
    tabletWidth: 152,
    tabletHeight: 95
  };

  const DEFAULT_COMPARE_B = {
    name: "Эксперимент",
    width: 100,
    height: 62,
    offsetX: 0,
    offsetY: 0,
    tabletWidth: 152,
    tabletHeight: 95
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const elements = {
    sidebar: $("#sidebar"),
    navLinks: $$("[data-view]"),
    viewPanels: $$("[data-view-panel]"),
    breadcrumb: $("#breadcrumb-current"),
    themeToggle: $("#theme-toggle"),
    width: $("#area-width"),
    widthRange: $("#area-width-range"),
    height: $("#area-height"),
    heightRange: $("#area-height-range"),
    offsetX: $("#offset-x"),
    offsetY: $("#offset-y"),
    tabletWidth: $("#tablet-width"),
    tabletHeight: $("#tablet-height"),
    ratioLock: $("#ratio-lock"),
    screenWidth: $("#screen-width"),
    screenHeight: $("#screen-height"),
    tabletDevice: $("#tablet-device"),
    tabletActiveArea: $("#tablet-active-area"),
    tabletAreaMeasure: $("#tablet-area-measure"),
    monitorScreen: $("#monitor-screen"),
    monitorCursor: $("#monitor-cursor-demo"),
    saveDialog: $("#save-dialog"),
    saveForm: $("#save-form"),
    configName: $("#config-name"),
    toastRegion: $("#toast-region"),
    historyList: $("#history-list")
  };

  let config = loadStoredObject(STORAGE_KEYS.config, DEFAULT_CONFIG);
  let history = loadStoredArray(STORAGE_KEYS.history);
  let compareA = loadStoredObject(STORAGE_KEYS.compareA, DEFAULT_COMPARE_A);
  let compareB = loadStoredObject(STORAGE_KEYS.compareB, DEFAULT_COMPARE_B);
  let lastChangedDimension = "width";
  let pendingSaveName = "";

  config = normalizeConfig(config);
  compareA = normalizeSnapshot(compareA, DEFAULT_COMPARE_A);
  compareB = normalizeSnapshot(compareB, DEFAULT_COMPARE_B);

  // ------------------------------------------------------------
  // Безопасная работа с локальным хранилищем
  // ------------------------------------------------------------

  function loadStoredObject(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return structuredCloneSafe(fallback);
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return structuredCloneSafe(fallback);
      }
      return { ...structuredCloneSafe(fallback), ...parsed };
    } catch (error) {
      console.warn("Не удалось прочитать локальные настройки:", error);
      return structuredCloneSafe(fallback);
    }
  }

  function loadStoredArray(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn("Не удалось прочитать историю:", error);
      return [];
    }
  }

  function structuredCloneSafe(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function persist(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error("Не удалось сохранить данные:", error);
      showToast("Не получилось сохранить данные. Возможно, хранилище браузера заполнено.", true);
      return false;
    }
  }

  function persistAll() {
    persist(STORAGE_KEYS.config, config);
    persist(STORAGE_KEYS.history, history);
    persist(STORAGE_KEYS.compareA, compareA);
    persist(STORAGE_KEYS.compareB, compareB);
  }

  // ------------------------------------------------------------
  // Нормализация значений и небольшие математические функции
  // ------------------------------------------------------------

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function toNumber(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function cleanNumber(value, digits = 1) {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  }

  function formatNumber(value, digits = 1) {
    return cleanNumber(value, digits).toLocaleString("ru-RU", {
      maximumFractionDigits: digits
    });
  }

  function formatSigned(value, suffix = " мм") {
    const sign = value > 0 ? "+" : "";
    return `${sign}${formatNumber(value)}${suffix}`;
  }

  function normalizeConfig(source) {
    const safe = { ...DEFAULT_CONFIG, ...source };
    safe.width = clamp(toNumber(safe.width, DEFAULT_CONFIG.width), LIMITS.areaWidth.min, LIMITS.areaWidth.max);
    safe.height = clamp(toNumber(safe.height, DEFAULT_CONFIG.height), LIMITS.areaHeight.min, LIMITS.areaHeight.max);
    safe.offsetX = clamp(toNumber(safe.offsetX), LIMITS.offset.min, LIMITS.offset.max);
    safe.offsetY = clamp(toNumber(safe.offsetY), LIMITS.offset.min, LIMITS.offset.max);
    safe.tabletWidth = clamp(toNumber(safe.tabletWidth, DEFAULT_CONFIG.tabletWidth), LIMITS.tabletWidth.min, LIMITS.tabletWidth.max);
    safe.tabletHeight = clamp(toNumber(safe.tabletHeight, DEFAULT_CONFIG.tabletHeight), LIMITS.tabletHeight.min, LIMITS.tabletHeight.max);
    safe.screenWidth = clamp(toNumber(safe.screenWidth, DEFAULT_CONFIG.screenWidth), LIMITS.screenWidth.min, LIMITS.screenWidth.max);
    safe.screenHeight = clamp(toNumber(safe.screenHeight, DEFAULT_CONFIG.screenHeight), LIMITS.screenHeight.min, LIMITS.screenHeight.max);
    safe.ratioLock = Boolean(safe.ratioLock);
    safe.width = Math.min(safe.width, safe.tabletWidth);
    safe.height = Math.min(safe.height, safe.tabletHeight);
    return safe;
  }

  function normalizeSnapshot(source, fallback) {
    const merged = { ...fallback, ...source };
    const tabletWidth = clamp(toNumber(merged.tabletWidth, 152), 50, 400);
    const tabletHeight = clamp(toNumber(merged.tabletHeight, 95), 40, 300);
    return {
      name: String(merged.name || fallback.name).slice(0, 36),
      width: clamp(toNumber(merged.width, fallback.width), 20, tabletWidth),
      height: clamp(toNumber(merged.height, fallback.height), 20, tabletHeight),
      offsetX: clamp(toNumber(merged.offsetX), -50, 50),
      offsetY: clamp(toNumber(merged.offsetY), -50, 50),
      tabletWidth,
      tabletHeight
    };
  }

  function areaRatio(source = config) {
    return source.width / source.height;
  }

  function displayRatio(source = config) {
    return source.screenWidth / source.screenHeight;
  }

  function tabletWidthPercent(source = config) {
    return (source.width / source.tabletWidth) * 100;
  }

  function tabletHeightPercent(source = config) {
    return (source.height / source.tabletHeight) * 100;
  }

  function ratioDifference(source = config) {
    const a = areaRatio(source);
    const b = displayRatio(source);
    return Math.abs(a - b) / b * 100;
  }

  function ratioLabel(ratio) {
    if (!Number.isFinite(ratio) || ratio <= 0) return "—";
    const common = [
      { value: 16 / 9, label: "16:9" },
      { value: 16 / 10, label: "16:10" },
      { value: 4 / 3, label: "4:3" },
      { value: 21 / 9, label: "21:9" },
      { value: 3 / 2, label: "3:2" }
    ];
    const match = common.find((item) => Math.abs(item.value - ratio) < 0.012);
    return match ? match.label : `${formatNumber(ratio, 2)}:1`;
  }

  function getCurrentSnapshot(name = "Текущая конфигурация") {
    return {
      name,
      width: config.width,
      height: config.height,
      offsetX: config.offsetX,
      offsetY: config.offsetY,
      tabletWidth: config.tabletWidth,
      tabletHeight: config.tabletHeight
    };
  }

  // ------------------------------------------------------------
  // Отображение страниц и навигация
  // ------------------------------------------------------------

  const VIEW_NAMES = {
    overview: "OVERVIEW",
    editor: "AREA EDITOR",
    compare: "COMPARISON",
    presets: "PRESETS",
    history: "HISTORY",
    settings: "SETTINGS"
  };

  function openView(viewName) {
    if (!VIEW_NAMES[viewName]) return;

    elements.viewPanels.forEach((panel) => {
      panel.classList.toggle("active", panel.dataset.viewPanel === viewName);
    });

    elements.navLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.view === viewName);
    });

    elements.breadcrumb.textContent = VIEW_NAMES[viewName];

    if (viewName === "history") {
      renderHistory();
    }

    if (viewName === "compare") {
      renderComparison();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bindNavigation() {
    elements.navLinks.forEach((button) => {
      button.addEventListener("click", () => openView(button.dataset.view));
    });

    $$('[data-open-view]').forEach((button) => {
      button.addEventListener("click", () => openView(button.dataset.openView));
    });
  }

  // ------------------------------------------------------------
  // Синхронизация полей редактора
  // ------------------------------------------------------------

  function setFieldValue(input, value) {
    if (!input) return;
    input.value = String(value);
  }

  function syncInputs() {
    setFieldValue(elements.width, config.width);
    setFieldValue(elements.widthRange, config.width);
    setFieldValue(elements.height, config.height);
    setFieldValue(elements.heightRange, config.height);
    setFieldValue(elements.offsetX, config.offsetX);
    setFieldValue(elements.offsetY, config.offsetY);
    setFieldValue(elements.tabletWidth, config.tabletWidth);
    setFieldValue(elements.tabletHeight, config.tabletHeight);
    setFieldValue(elements.screenWidth, config.screenWidth);
    setFieldValue(elements.screenHeight, config.screenHeight);
    elements.ratioLock.checked = config.ratioLock;
    elements.width.max = String(config.tabletWidth);
    elements.widthRange.max = String(config.tabletWidth);
    elements.height.max = String(config.tabletHeight);
    elements.heightRange.max = String(config.tabletHeight);
    $("#width-limit").textContent = `${formatNumber(config.tabletWidth, 0)} мм`;
    $("#height-limit").textContent = `${formatNumber(config.tabletHeight, 0)} мм`;
  }

  function updateDimension(key, rawValue, source = "number") {
    const isWidth = key === "width";
    const tabletLimit = isWidth ? config.tabletWidth : config.tabletHeight;
    const limit = isWidth ? LIMITS.areaWidth : LIMITS.areaHeight;
    const nextValue = clamp(toNumber(rawValue, config[key]), limit.min, Math.min(limit.max, tabletLimit));
    const previousValue = config[key];

    if (nextValue === previousValue) {
      syncInputs();
      return;
    }

    const oldRatio = areaRatio();
    config[key] = cleanNumber(nextValue, 1);
    lastChangedDimension = key;

    if (config.ratioLock) {
      if (isWidth) {
        config.height = clamp(config.width / oldRatio, LIMITS.areaHeight.min, Math.min(LIMITS.areaHeight.max, config.tabletHeight));
      } else {
        config.width = clamp(config.height * oldRatio, LIMITS.areaWidth.min, Math.min(LIMITS.areaWidth.max, config.tabletWidth));
      }
    }

    config = normalizeConfig(config);
    syncInputs();
    renderAll();
    persist(STORAGE_KEYS.config, config);
  }

  function updateSimpleField(key, rawValue) {
    const limits = LIMITS[key];
    if (!limits) return;

    const nextValue = clamp(toNumber(rawValue, config[key]), limits.min, limits.max);
    config[key] = cleanNumber(nextValue, 1);

    if (key === "tabletWidth") {
      config.width = Math.min(config.width, config.tabletWidth);
    }

    if (key === "tabletHeight") {
      config.height = Math.min(config.height, config.tabletHeight);
    }

    config = normalizeConfig(config);
    syncInputs();
    renderAll();
    persist(STORAGE_KEYS.config, config);
  }

  function bindEditorInputs() {
    elements.width.addEventListener("change", () => updateDimension("width", elements.width.value));
    elements.widthRange.addEventListener("input", () => updateDimension("width", elements.widthRange.value, "range"));
    elements.height.addEventListener("change", () => updateDimension("height", elements.height.value));
    elements.heightRange.addEventListener("input", () => updateDimension("height", elements.heightRange.value, "range"));

    elements.offsetX.addEventListener("change", () => {
      config.offsetX = cleanNumber(clamp(toNumber(elements.offsetX.value), LIMITS.offset.min, LIMITS.offset.max));
      syncInputs();
      renderAll();
      persist(STORAGE_KEYS.config, config);
    });

    elements.offsetY.addEventListener("change", () => {
      config.offsetY = cleanNumber(clamp(toNumber(elements.offsetY.value), LIMITS.offset.min, LIMITS.offset.max));
      syncInputs();
      renderAll();
      persist(STORAGE_KEYS.config, config);
    });

    elements.tabletWidth.addEventListener("change", () => updateSimpleField("tabletWidth", elements.tabletWidth.value));
    elements.tabletHeight.addEventListener("change", () => updateSimpleField("tabletHeight", elements.tabletHeight.value));

    elements.ratioLock.addEventListener("change", () => {
      config.ratioLock = elements.ratioLock.checked;
      persist(STORAGE_KEYS.config, config);
      showToast(config.ratioLock ? "Фиксация пропорций включена." : "Фиксация пропорций выключена.");
    });

    $("#center-offset").addEventListener("click", () => {
      config.offsetX = 0;
      config.offsetY = 0;
      syncInputs();
      renderAll();
      persist(STORAGE_KEYS.config, config);
      showToast("Область возвращена в центр.");
    });

    $("#tablet-default").addEventListener("click", () => {
      config.tabletWidth = 152;
      config.tabletHeight = 95;
      config.width = Math.min(config.width, config.tabletWidth);
      config.height = Math.min(config.height, config.tabletHeight);
      syncInputs();
      renderAll();
      persist(STORAGE_KEYS.config, config);
      showToast("Размер поверхности установлен: 152 × 95 мм.");
    });

    $("#editor-reset").addEventListener("click", resetEditor);
  }

  function resetEditor() {
    config = normalizeConfig(DEFAULT_CONFIG);
    syncInputs();
    renderAll();
    persist(STORAGE_KEYS.config, config);
    showToast("Редактор сброшен к стартовым значениям.");
  }

  // ------------------------------------------------------------
  // Рендер чисел, процентов и визуальных схем
  // ------------------------------------------------------------

  function setText(selector, value) {
    const target = $(selector);
    if (target) target.textContent = value;
  }

  function setWidth(selector, value) {
    const target = $(selector);
    if (target) target.style.width = `${clamp(value, 0, 100)}%`;
  }

  function renderOverview() {
    const widthPercent = tabletWidthPercent();
    const heightPercent = tabletHeightPercent();

    setText("#overview-area-size", `${formatNumber(config.width)} × ${formatNumber(config.height)}`);
    setText("#overview-ratio", `${formatNumber(areaRatio(), 2)} : 1`);
    setText("#overview-width-percent", `${formatNumber(widthPercent)}%`);
    setText("#overview-height-percent", `${formatNumber(heightPercent)}%`);
    setWidth("#overview-width-meter", widthPercent);
    setWidth("#overview-height-meter", heightPercent);

    const activeArea = $("#overview-screen-area");
    const screenWidth = clamp(widthPercent * 0.92, 15, 88);
    activeArea.style.width = `${screenWidth}%`;
    activeArea.style.aspectRatio = `${config.width} / ${config.height}`;

    const screenFrame = $("#overview-screen-frame");
    screenFrame.style.aspectRatio = `${config.screenWidth} / ${config.screenHeight}`;
    setText("#overview-screen-ratio", ratioLabel(displayRatio()));
  }

  function renderTabletPreview() {
    const widthPercent = tabletWidthPercent();
    const heightPercent = tabletHeightPercent();
    const horizontalOffset = (config.offsetX / config.tabletWidth) * 100;
    const verticalOffset = (config.offsetY / config.tabletHeight) * 100;

    elements.tabletDevice.style.aspectRatio = `${config.tabletWidth} / ${config.tabletHeight}`;
    elements.tabletActiveArea.style.width = `${widthPercent}%`;
    elements.tabletActiveArea.style.height = `${heightPercent}%`;
    elements.tabletActiveArea.style.left = `${50 + horizontalOffset}%`;
    elements.tabletActiveArea.style.top = `${50 + verticalOffset}%`;
    elements.tabletActiveArea.style.transform = "translate(-50%, -50%)";
    elements.tabletAreaMeasure.textContent = `${formatNumber(config.width)} × ${formatNumber(config.height)} мм`;
  }

  function renderMonitorPreview() {
    const ratio = areaRatio();
    const difference = ratioDifference();
    const screenAspect = displayRatio();

    elements.monitorScreen.style.aspectRatio = `${config.screenWidth} / ${config.screenHeight}`;
    elements.monitorCursor.style.aspectRatio = `${config.width} / ${config.height}`;
    elements.monitorCursor.style.width = `${clamp(tabletWidthPercent() * 0.62, 16, 78)}%`;
    elements.monitorCursor.style.transform = `translate(${clamp(config.offsetX / config.tabletWidth * 100, -20, 20)}%, ${clamp(config.offsetY / config.tabletHeight * 100, -20, 20)}%)`;

    setText("#display-ratio-tag", ratioLabel(screenAspect));
    setText("#editor-area-ratio", `${formatNumber(ratio, 2)} : 1`);
    setText("#editor-monitor-ratio", `${formatNumber(screenAspect, 2)} : 1`);
    setText("#ratio-difference", `${formatNumber(difference)}%`);

    const message = $("#ratio-message p");
    if (difference < 2) {
      message.textContent = "Пропорции близки. Это не гарантирует идеальную посадку области — оценивай ощущения в игре.";
    } else if (difference < 8) {
      message.textContent = "Есть небольшое различие в пропорциях. Проверь, комфортно ли воспринимаются горизонтальные и вертикальные движения.";
    } else {
      message.textContent = "Пропорции заметно различаются. Сравни варианты визуально и проверь управление в тренировочной карте.";
    }
  }

  function renderSettings() {
    setText("#settings-screen-ratio", ratioLabel(displayRatio()));
  }

  function renderAll() {
    renderOverview();
    renderTabletPreview();
    renderMonitorPreview();
    renderSettings();
    renderComparison();
  }

  // ------------------------------------------------------------
  // Диалог сохранения, локальная история и сравнение A/B
  // ------------------------------------------------------------

  function openSaveDialog() {
    pendingSaveName = "";
    elements.configName.value = `Area ${formatNumber(config.width, 0)}×${formatNumber(config.height, 0)}`;
    elements.saveDialog.showModal();
    elements.configName.focus();
    elements.configName.select();
  }

  function saveCurrentConfig(name) {
    const timestamp = new Date().toISOString();
    const entry = {
      id: createId(),
      name: String(name || "Мой вариант").trim().slice(0, 36),
      ...getCurrentSnapshot(),
      createdAt: timestamp
    };

    history.unshift(entry);
    history = history.slice(0, 40);
    persist(STORAGE_KEYS.history, history);
    renderHistory();
    showToast(`Конфигурация «${entry.name}» сохранена.`);
  }

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `area-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  }

  function bindSaveDialog() {
    $("#save-config").addEventListener("click", openSaveDialog);

    elements.saveForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = elements.configName.value.trim();
      if (!name) {
        showToast("Введи название конфигурации.", true);
        elements.configName.focus();
        return;
      }
      pendingSaveName = name;
      saveCurrentConfig(pendingSaveName);
      elements.saveDialog.close();
    });
  }

  function renderHistory() {
    setText("#history-count", `${history.length} ITEMS`);

    if (history.length === 0) {
      elements.historyList.innerHTML = `
        <div class="empty-state">
          <span>◷</span>
          <strong>Пока нет записей</strong>
          <p>Сохрани конфигурацию в редакторе, и она появится здесь.</p>
        </div>
      `;
      return;
    }

    elements.historyList.innerHTML = history.map((entry) => {
      const date = formatDate(entry.createdAt);
      const safeName = escapeHtml(entry.name);
      return `
        <div class="history-item" data-history-id="${escapeAttribute(entry.id)}">
          <div class="history-item-main">
            <strong>${safeName}</strong>
            <small>${date} · ${formatNumber(entry.width)} × ${formatNumber(entry.height)} мм</small>
          </div>
          <div class="history-item-size">${formatNumber(entry.width)} × ${formatNumber(entry.height)}</div>
          <div class="history-item-actions">
            <button type="button" data-history-load="${escapeAttribute(entry.id)}">Загрузить</button>
            <button type="button" class="delete-history" data-history-delete="${escapeAttribute(entry.id)}">Удалить</button>
          </div>
        </div>
      `;
    }).join("");
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "дата неизвестна";
    return date.toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function bindHistoryActions() {
    elements.historyList.addEventListener("click", (event) => {
      const loadButton = event.target.closest("[data-history-load]");
      const deleteButton = event.target.closest("[data-history-delete]");

      if (loadButton) {
        loadHistoryEntry(loadButton.dataset.historyLoad);
      }

      if (deleteButton) {
        deleteHistoryEntry(deleteButton.dataset.historyDelete);
      }
    });

    $("#clear-history").addEventListener("click", () => {
      if (history.length === 0) {
        showToast("История уже пустая.");
        return;
      }
      if (!window.confirm("Удалить все сохранённые записи истории?")) return;
      history = [];
      persist(STORAGE_KEYS.history, history);
      renderHistory();
      showToast("История очищена.");
    });
  }

  function loadHistoryEntry(id) {
    const entry = history.find((item) => item.id === id);
    if (!entry) return;

    config = normalizeConfig({ ...config, ...entry });
    syncInputs();
    renderAll();
    persist(STORAGE_KEYS.config, config);
    openView("editor");
    showToast(`Загружена конфигурация «${entry.name}».`);
  }

  function deleteHistoryEntry(id) {
    history = history.filter((entry) => entry.id !== id);
    persist(STORAGE_KEYS.history, history);
    renderHistory();
    showToast("Запись удалена из истории.");
  }

  function renderComparison() {
    compareA = normalizeSnapshot(compareA, DEFAULT_COMPARE_A);
    compareB = normalizeSnapshot(compareB, DEFAULT_COMPARE_B);

    renderCompareCard("a", compareA);
    renderCompareCard("b", compareB);

    setText("#diff-width", formatSigned(compareB.width - compareA.width));
    setText("#diff-height", formatSigned(compareB.height - compareA.height));
    setText("#diff-x", formatSigned(compareB.offsetX - compareA.offsetX));
    setText("#diff-y", formatSigned(compareB.offsetY - compareA.offsetY));
  }

  function renderCompareCard(letter, snapshot) {
    const prefix = `#compare-${letter}`;
    const ratio = snapshot.width / snapshot.height;
    const widthPercent = snapshot.width / snapshot.tabletWidth * 100;
    const heightPercent = snapshot.height / snapshot.tabletHeight * 100;

    setText(`${prefix}-size`, `${formatNumber(snapshot.width)} × ${formatNumber(snapshot.height)} мм`);
    setText(`${prefix}-ratio`, `${formatNumber(ratio, 2)} : 1`);
    setText(`${prefix}-width`, `${formatNumber(widthPercent)}%`);
    setText(`${prefix}-height`, `${formatNumber(heightPercent)}%`);
    setText(`${prefix}-offset`, `${formatNumber(snapshot.offsetX)} / ${formatNumber(snapshot.offsetY)} мм`);

    const visual = $(`${prefix}-visual span`);
    if (visual) {
      visual.style.width = `${clamp(widthPercent * 0.8, 15, 90)}%`;
      visual.style.aspectRatio = `${snapshot.width} / ${snapshot.height}`;
    }
  }

  function bindComparisonActions() {
    $("#capture-compare").addEventListener("click", () => {
      compareB = getCurrentSnapshot("Вариант B");
      persist(STORAGE_KEYS.compareB, compareB);
      renderComparison();
      showToast("Текущая конфигурация записана в вариант B.");
    });

    $("#set-a-current").addEventListener("click", () => {
      compareA = getCurrentSnapshot("Вариант A");
      persist(STORAGE_KEYS.compareA, compareA);
      renderComparison();
      showToast("Вариант A обновлён.");
    });

    $("#set-b-current").addEventListener("click", () => {
      compareB = getCurrentSnapshot("Вариант B");
      persist(STORAGE_KEYS.compareB, compareB);
      renderComparison();
      showToast("Вариант B обновлён.");
    });
  }

  // ------------------------------------------------------------
  // Пресеты
  // ------------------------------------------------------------

  function bindPresets() {
    $$("[data-load-preset]").forEach((button) => {
      button.addEventListener("click", () => {
        const preset = PRESETS[button.dataset.loadPreset];
        if (!preset) return;

        config.width = Math.min(preset.width, config.tabletWidth);
        config.height = Math.min(preset.height, config.tabletHeight);
        config.offsetX = preset.offsetX;
        config.offsetY = preset.offsetY;
        config = normalizeConfig(config);
        syncInputs();
        renderAll();
        persist(STORAGE_KEYS.config, config);
        openView("editor");
        showToast(`Пресет ${preset.name} загружен в редактор.`);
      });
    });
  }

  // ------------------------------------------------------------
  // Настройки экрана и тема интерфейса
  // ------------------------------------------------------------

  function bindScreenSettings() {
    elements.screenWidth.addEventListener("change", () => updateSimpleField("screenWidth", elements.screenWidth.value));
    elements.screenHeight.addEventListener("change", () => updateSimpleField("screenHeight", elements.screenHeight.value));
  }

  function setTheme(theme) {
    const isLight = theme === "light";
    document.body.classList.toggle("light-theme", isLight);
    elements.themeToggle.textContent = isLight ? "☼" : "◐";
    elements.themeToggle.setAttribute("aria-label", isLight ? "Включить тёмную тему" : "Включить светлую тему");
    persist(STORAGE_KEYS.theme, theme);
  }

  function bindTheme() {
    let theme = "dark";
    try {
      theme = localStorage.getItem(STORAGE_KEYS.theme) || "dark";
    } catch (error) {
      console.warn("Настройка темы недоступна:", error);
    }

    setTheme(theme);

    elements.themeToggle.addEventListener("click", () => {
      const nextTheme = document.body.classList.contains("light-theme") ? "dark" : "light";
      setTheme(nextTheme);
    });
  }

  // ------------------------------------------------------------
  // Импорт и экспорт JSON
  // ------------------------------------------------------------

  function exportData() {
    const payload = {
      application: "OSU Area Forge",
      version: 1,
      exportedAt: new Date().toISOString(),
      config,
      compareA,
      compareB,
      history
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `osu-area-forge-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast("Файл настроек подготовлен для скачивания.");
  }

  function importData(file) {
    if (!file) return;

    const reader = new FileReader();
    reader.addEventListener("load", () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object" || !parsed.config) {
          throw new Error("В файле нет объекта config.");
        }

        config = normalizeConfig(parsed.config);
        if (parsed.compareA) compareA = normalizeSnapshot(parsed.compareA, DEFAULT_COMPARE_A);
        if (parsed.compareB) compareB = normalizeSnapshot(parsed.compareB, DEFAULT_COMPARE_B);
        if (Array.isArray(parsed.history)) {
          history = parsed.history.slice(0, 40).map((entry) => ({
            id: String(entry.id || createId()),
            name: String(entry.name || "Импортированный вариант").slice(0, 36),
            width: clamp(toNumber(entry.width, 90), 20, 152),
            height: clamp(toNumber(entry.height, 56), 20, 95),
            offsetX: clamp(toNumber(entry.offsetX), -50, 50),
            offsetY: clamp(toNumber(entry.offsetY), -50, 50),
            tabletWidth: clamp(toNumber(entry.tabletWidth, 152), 50, 400),
            tabletHeight: clamp(toNumber(entry.tabletHeight, 95), 40, 300),
            createdAt: entry.createdAt || new Date().toISOString()
          }));
        }

        persistAll();
        syncInputs();
        renderAll();
        renderHistory();
        showToast("Настройки успешно импортированы.");
      } catch (error) {
        console.error("Ошибка импорта:", error);
        showToast("Не удалось прочитать файл. Проверь, что это JSON от Area Forge.", true);
      }
    });

    reader.addEventListener("error", () => {
      showToast("Браузер не смог прочитать выбранный файл.", true);
    });

    reader.readAsText(file);
  }

  function bindImportExport() {
    $("#export-data").addEventListener("click", exportData);
    $("#import-data").addEventListener("change", (event) => {
      importData(event.target.files && event.target.files[0]);
      event.target.value = "";
    });

    $("#reset-all-data").addEventListener("click", () => {
      const confirmed = window.confirm("Сбросить конфигурацию, сравнение и историю? Это действие нельзя отменить.");
      if (!confirmed) return;

      Object.values(STORAGE_KEYS).forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch (error) {
          console.warn("Не удалось удалить ключ:", key, error);
        }
      });

      config = normalizeConfig(DEFAULT_CONFIG);
      history = [];
      compareA = normalizeSnapshot(DEFAULT_COMPARE_A, DEFAULT_COMPARE_A);
      compareB = normalizeSnapshot(DEFAULT_COMPARE_B, DEFAULT_COMPARE_B);
      syncInputs();
      renderAll();
      renderHistory();
      setTheme("dark");
      showToast("Все локальные данные сброшены.");
    });
  }

  // ------------------------------------------------------------
  // Системные уведомления и защита вставляемого текста
  // ------------------------------------------------------------

  function showToast(message, isError = false) {
    const toast = document.createElement("div");
    toast.className = isError ? "toast is-error" : "toast";

    const mark = document.createElement("span");
    mark.className = "toast-mark";
    mark.textContent = isError ? "!" : "✓";

    const text = document.createElement("span");
    text.className = "toast-message";
    text.textContent = message;

    toast.append(mark, text);
    elements.toastRegion.appendChild(toast);

    window.setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(7px)";
      window.setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function escapeAttribute(value) {
    return escapeHtml(value).replaceAll("`", "&#096;");
  }

  // ------------------------------------------------------------
  // Горячие клавиши и запуск приложения
  // ------------------------------------------------------------

  function bindKeyboardShortcuts() {
    document.addEventListener("keydown", (event) => {
      const target = event.target;
      const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

      if (event.ctrlKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!elements.saveDialog.open) openSaveDialog();
        return;
      }

      if (isTyping || event.ctrlKey || event.altKey || event.metaKey) return;

      const shortcutMap = {
        "1": "overview",
        "2": "editor",
        "3": "compare",
        "4": "presets",
        "5": "history",
        "6": "settings"
      };

      if (shortcutMap[event.key]) {
        openView(shortcutMap[event.key]);
      }
    });
  }

  function bindMotionDetails() {
    // Small pointer-following highlight for large cards; it is decorative only.
    const spotlightTargets = $$(".panel, .quick-action, .preset-card, .compare-card");
    spotlightTargets.forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const bounds = card.getBoundingClientRect();
        const x = event.clientX - bounds.left;
        const y = event.clientY - bounds.top;
        card.style.setProperty("--spot-x", `${x}px`);
        card.style.setProperty("--spot-y", `${y}px`);
        card.classList.add("has-pointer-spot");
      }, { passive: true });

      card.addEventListener("pointerleave", () => {
        card.classList.remove("has-pointer-spot");
      });
    });
  }


  // ------------------------------------------------------------
  // Первое знакомство с приложением
  // ------------------------------------------------------------
  const ONBOARDING_KEY = "areaForge.onboarding.completed.v1";
  const onboardingSteps = [
    { view: "overview", title: "Добро пожаловать в Area Forge.", description: "Это веб-лаборатория для экспериментов с областью планшета. Здесь можно изучать размеры и пропорции, не меняя настройки драйвера.", tip: "Начни с обзора: здесь собраны текущие параметры и быстрые переходы.", target: ".overview-grid" },
    { view: "editor", title: "Редактор области.", description: "Меняй ширину, высоту и смещение. Числа и ползунки связаны между собой — результат обновляется по мере изменения значений.", tip: "Все значения — визуальная модель. Сайт не управляет драйвером Wacom или osu!.", target: ".editor-layout" },
    { view: "editor", title: "Посмотри визуализацию.", description: "Предпросмотр показывает форму активной области и её соотношение с экраном. Это схема, а не считывание реального планшета.", tip: "Соотношение сторон монитора можно изменить в разделе «Настройки».", target: ".editor-preview-column" },
    { view: "compare", title: "Сравни два варианта.", description: "Сохрани базовую конфигурацию A и экспериментальную B. Area Forge покажет разницу размеров, пропорций и смещений.", tip: "Сравнение помогает оценивать варианты по цифрам, а не по субъективному рейтингу.", target: ".comparison-grid" },
    { view: "presets", title: "Пресеты, история и сохранение.", description: "Пресеты дают стартовые варианты, история хранит сохранённые конфигурации, а настройки позволяют экспортировать и импортировать данные.", tip: "Данные хранятся в браузере на этом устройстве. Для переноса на другое устройство используй экспорт JSON.", target: ".preset-grid" }
  ];
  let onboardingIndex = 0;

  function showOnboardingStep(index) {
    onboardingIndex = Math.max(0, Math.min(index, onboardingSteps.length - 1));
    const step = onboardingSteps[onboardingIndex];
    openView(step.view);
    const backdrop = document.querySelector("#onboarding");
    if (!backdrop) return;
    document.querySelector("#onboarding-step-label").textContent = `ШАГ ${String(onboardingIndex + 1).padStart(2, "0")} / ${String(onboardingSteps.length).padStart(2, "0")}`;
    document.querySelector("#onboarding-title").textContent = step.title;
    document.querySelector("#onboarding-description").textContent = step.description;
    document.querySelector("#onboarding-tip").textContent = step.tip;
    document.querySelector("#onboarding-progress-fill").style.width = `${((onboardingIndex + 1) / onboardingSteps.length) * 100}%`;
    document.querySelector("#onboarding-back").disabled = onboardingIndex === 0;
    document.querySelector("#onboarding-next").textContent = onboardingIndex === onboardingSteps.length - 1 ? "Завершить ✓" : "Далее →";
    backdrop.hidden = false;
    document.body.classList.add("onboarding-open");
  }

  function closeOnboarding(completed = true) {
    const backdrop = document.querySelector("#onboarding");
    if (backdrop) backdrop.hidden = true;
    document.body.classList.remove("onboarding-open");
    if (completed) {
      try { localStorage.setItem(ONBOARDING_KEY, "yes"); } catch (error) { /* storage may be disabled */ }
    }
  }

  function bindOnboarding() {
    const next = document.querySelector("#onboarding-next");
    const back = document.querySelector("#onboarding-back");
    const skip = document.querySelector("#onboarding-skip");
    const close = document.querySelector("#onboarding-close");
    const restart = document.querySelector("#restart-onboarding");
    if (!next) return;
    next.addEventListener("click", () => {
      if (onboardingIndex >= onboardingSteps.length - 1) closeOnboarding(true);
      else showOnboardingStep(onboardingIndex + 1);
    });
    back.addEventListener("click", () => showOnboardingStep(onboardingIndex - 1));
    skip.addEventListener("click", () => closeOnboarding(true));
    close.addEventListener("click", () => closeOnboarding(true));
    restart?.addEventListener("click", () => showOnboardingStep(0));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !document.querySelector("#onboarding").hidden) closeOnboarding(true);
    });
    let completed = false;
    try { completed = localStorage.getItem(ONBOARDING_KEY) === "yes"; } catch (error) { completed = true; }
    if (!completed) window.setTimeout(() => showOnboardingStep(0), 450);
  }

  function initialize() {
    bindNavigation();
    bindEditorInputs();
    bindSaveDialog();
    bindHistoryActions();
    bindComparisonActions();
    bindPresets();
    bindScreenSettings();
    bindTheme();
    bindImportExport();
    bindKeyboardShortcuts();
    bindMotionDetails();
    bindOnboarding();

    syncInputs();
    renderAll();
    renderHistory();

    console.info("OSU! Area Forge initialized.");
  }

  initialize();
})();
