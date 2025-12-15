/* Collage PWA, mobile-first, no uploads, on-device canvas rendering */

const GIF_WORKER_URL = "https://cdn.jsdelivr.net/npm/gif.js.optimized@1.0.1/dist/gif.worker.js";
const VERSION = "v0.1";

const canvas = document.getElementById("collageCanvas");
const ctx = canvas.getContext("2d", { alpha: false });

const elSheet = document.getElementById("sheet");
const elHandle = document.getElementById("sheetHandle");

const elToast = document.getElementById("toast");

const elAddImages = document.getElementById("btnAddImages");
const elQuickSaveCollapsed = document.getElementById("btnQuickSaveCollapsed");
const elChangeImage = document.getElementById("btnChangeImage");
const elFlip = document.getElementById("btnFlip");
const elResetTransforms = document.getElementById("btnResetTransforms");
const elRotationSlider = document.getElementById("rotationSlider");
const elRotationValue = document.getElementById("rotationValue");

const elBtnResetSlot = document.getElementById("btnResetSlot");
const elBtnMore = document.getElementById("btnMore");

const elBtnAddText = document.getElementById("btnAddText");
const elBtnRemoveText = document.getElementById("btnRemoveText");
const elBtnEditText = document.getElementById("btnEditText");
const elBtnToggleTextVisibility = document.getElementById("btnToggleTextVisibility");
const elTextList = document.getElementById("textList");

const elFontSizeSelect = document.getElementById("fontSizeSelect");
const elTextColor = document.getElementById("textColor");
const elBgEnabled = document.getElementById("bgEnabled");
const elBgColor = document.getElementById("bgColor");
const elBgOpacity = document.getElementById("bgOpacity");
const elBgOpacityValue = document.getElementById("bgOpacityValue");
const elFullWidth = document.getElementById("fullWidth");

const elBtnHoriz = document.getElementById("btnHoriz");
const elBtnVert = document.getElementById("btnVert");
const elRatioSelect = document.getElementById("ratioSelect");
const elFreeRatioRow = document.getElementById("freeRatioRow");
const elFreeW = document.getElementById("freeW");
const elFreeH = document.getElementById("freeH");
const elBtnSlots2 = document.getElementById("btnSlots2");
const elBtnSlots3 = document.getElementById("btnSlots3");

const elSlotRowImages = document.getElementById("slotRowImages");
const elSlotRowCollections = document.getElementById("slotRowCollections");
const elCollectionsControls = document.getElementById("collectionsControls");
const elBtnRandomizeAll = document.getElementById("btnRandomizeAll");

const elExportHint = document.getElementById("exportHint");
const elBtnQuickSave = document.getElementById("btnQuickSave");
const elBtnSaveAs = document.getElementById("btnSaveAs");

const elFileAdd = document.getElementById("fileAdd");
const elFileReplace = document.getElementById("fileReplace");
const elFileCollection = document.getElementById("fileCollection");

const elExportOverlay = document.getElementById("exportOverlay");
const elProgressFill = document.getElementById("progressFill");
const elProgressText = document.getElementById("progressText");
const elBtnCancelExport = document.getElementById("btnCancelExport");

const elModal = document.getElementById("modal");
const elModalTitle = document.getElementById("modalTitle");
const elModalTextarea = document.getElementById("modalTextarea");
const elModalBody = document.getElementById("modalBody");
const elModalCancel = document.getElementById("modalCancel");
const elModalOk = document.getElementById("modalOk");

const state = {
  version: VERSION,

  orientation: "horizontal", // horizontal or vertical
  ratio: { w: 1, h: 1, isFree: false },
  slotCount: 2,

  // weights sum to 1.0
  weights2: [0.5, 0.5],
  weights3: [0.34, 0.33, 0.33],

  selection: { type: "slot", slotIndex: 0, textId: null },

  slots: [
    makeSlot(0),
    makeSlot(1),
    makeSlot(2)
  ],

  texts: [],

  collections: [
    makeCollection(),
    makeCollection(),
    makeCollection()
  ],

  canvasPx: { w: 0, h: 0, dpr: 1 },
  slotRects: [],

  hoverDivider: -1,
  activeDivider: -1,

  pointers: new Map(),
  interaction: {
    mode: "none", // none, pan, pinch, divider, text
    slotIndex: -1,
    dividerIndex: -1,
    textId: null,

    startX: 0,
    startY: 0,

    startTx: 0,
    startTy: 0,

    pinch: null
  },

  lastTap: { time: 0, x: 0, y: 0, textId: null },

  exportCancel: false
};

function makeSlot(id) {
  return {
    id,
    image: null, // { kind: "bitmap"|"gif", bitmap, w, h, gif? }
    transform: {
      tx: 0,
      ty: 0,
      scale: 1,
      rotationDeg: 0,
      flipX: false,
      fitScale: 1
    }
  };
}

function makeCollection() {
  return {
    files: [],
    bag: []
  };
}

function slotLabel(i) {
  if (state.orientation === "horizontal") {
    return ["Left", "Middle", "Right"][i];
  }
  return ["Top", "Middle", "Bottom"][i];
}

function activeWeights() {
  return state.slotCount === 2 ? state.weights2 : state.weights3;
}

function setActiveWeights(arr) {
  if (state.slotCount === 2) state.weights2 = arr;
  else state.weights3 = arr;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function showToast(msg, ms = 1400) {
  elToast.textContent = msg;
  elToast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => elToast.classList.add("hidden"), ms);
}

function openModal({ title, textValue, bodyText, onOk }) {
  elModalTitle.textContent = title || "Modal";
  elModalTextarea.value = textValue || "";
  if (bodyText) {
    elModalBody.textContent = bodyText;
    elModalBody.classList.remove("hidden");
  } else {
    elModalBody.textContent = "";
    elModalBody.classList.add("hidden");
  }

  elModal.classList.remove("hidden");
  elModal.setAttribute("aria-hidden", "false");

  const cleanup = () => {
    elModal.classList.add("hidden");
    elModal.setAttribute("aria-hidden", "true");
    elModalOk.onclick = null;
    elModalCancel.onclick = null;
  };

  elModalCancel.onclick = () => cleanup();
  elModalOk.onclick = () => {
    const val = elModalTextarea.value;
    cleanup();
    onOk && onOk(val);
  };
}

function toggleSheet() {
  if (elSheet.classList.contains("collapsed")) {
    elSheet.classList.remove("collapsed");
    elSheet.classList.add("expanded");
  } else {
    elSheet.classList.add("collapsed");
    elSheet.classList.remove("expanded");
  }
}

function setTab(name) {
  document.querySelectorAll(".tabBtn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === name);
  });
  document.querySelectorAll(".tabPanel").forEach((p) => {
    p.classList.toggle("active", p.dataset.panel === name);
  });
}

function ensureSelectionValid() {
  if (state.selection.type === "slot") {
    state.selection.slotIndex = clamp(state.selection.slotIndex, 0, state.slotCount - 1);
    state.selection.textId = null;
    return;
  }
  const exists = state.texts.some(t => t.id === state.selection.textId);
  if (!exists) {
    state.selection.type = "slot";
    state.selection.slotIndex = 0;
    state.selection.textId = null;
  }
}

function setSelectedSlot(i) {
  state.selection.type = "slot";
  state.selection.slotIndex = i;
  state.selection.textId = null;
  updateUI();
  draw();
}

function setSelectedText(id) {
  state.selection.type = "text";
  state.selection.textId = id;
  updateUI();
  draw();
}

function getSelectedSlot() {
  return state.slots[state.selection.slotIndex];
}

function getSelectedText() {
  if (state.selection.type !== "text") return null;
  return state.texts.find(t => t.id === state.selection.textId) || null;
}

function cssPxToCanvasPx(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const x = (clientX - r.left) * state.canvasPx.dpr;
  const y = (clientY - r.top) * state.canvasPx.dpr;
  return { x, y };
}

function currentRatio() {
  return state.ratio.w / state.ratio.h;
}

function resizeCanvasToFit() {
  const wrap = canvas.parentElement;
  const r = wrap.getBoundingClientRect();

  const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  state.canvasPx.dpr = dpr;

  const targetRatio = currentRatio();

  // Fit canvas inside wrap, keep aspect ratio
  const maxW = Math.max(1, Math.floor(r.width));
  const maxH = Math.max(1, Math.floor(r.height));

  let w = maxW;
  let h = Math.floor(w / targetRatio);

  if (h > maxH) {
    h = maxH;
    w = Math.floor(h * targetRatio);
  }

  const cw = Math.max(1, Math.floor(w * dpr));
  const ch = Math.max(1, Math.floor(h * dpr));

  canvas.width = cw;
  canvas.height = ch;

  canvas.style.width = w + "px";
  canvas.style.height = h + "px";

  state.canvasPx.w = cw;
  state.canvasPx.h = ch;

  computeSlotRects();
  draw();
}

function computeSlotRects() {
  const W = state.canvasPx.w;
  const H = state.canvasPx.h;

  const weights = activeWeights().slice(0, state.slotCount);
  const rects = [];

  if (state.orientation === "horizontal") {
    let x = 0;
    for (let i = 0; i < state.slotCount; i++) {
      const w = i === state.slotCount - 1 ? (W - x) : Math.round(W * weights[i]);
      rects.push({ x, y: 0, w, h: H });
      x += w;
    }
  } else {
    let y = 0;
    for (let i = 0; i < state.slotCount; i++) {
      const h = i === state.slotCount - 1 ? (H - y) : Math.round(H * weights[i]);
      rects.push({ x: 0, y, w: W, h });
      y += h;
    }
  }

  state.slotRects = rects;
}

function imageDims(slot) {
  if (!slot.image) return { w: 1, h: 1 };
  return { w: slot.image.w, h: slot.image.h };
}

function resetSlotToFit(slotIndex) {
  const slot = state.slots[slotIndex];
  if (!slot.image) return;

  const rect = state.slotRects[slotIndex];
  const dims = imageDims(slot);

  const cover = Math.max(rect.w / dims.w, rect.h / dims.h);

  slot.transform.tx = 0;
  slot.transform.ty = 0;
  slot.transform.rotationDeg = 0;
  slot.transform.flipX = false;
  slot.transform.scale = cover;
  slot.transform.fitScale = cover;

  updateUI();
  draw();
}

function setRotation(slotIndex, deg, anchorCanvasPoint) {
  const slot = state.slots[slotIndex];
  if (!slot.image) return;

  const rect = state.slotRects[slotIndex];
  const c = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };

  const t = slot.transform;

  const targetDeg = ((deg % 360) + 360) % 360;

  const anchor = anchorCanvasPoint || c;
  const p = { x: anchor.x - c.x, y: anchor.y - c.y };

  // Keep same image point under anchor by solving translation with new rotation
  const q = slotPointToImagePoint(p, t);
  t.rotationDeg = targetDeg;
  const p2 = imagePointToSlotPoint(q, t);
  t.tx += (p.x - p2.x);
  t.ty += (p.y - p2.y);

  updateUI();
  draw();
}

function setScale(slotIndex, newScale, anchorCanvasPoint) {
  const slot = state.slots[slotIndex];
  if (!slot.image) return;

  const t = slot.transform;
  const rect = state.slotRects[slotIndex];
  const c = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };

  const minS = 0.5 * t.fitScale;
  const maxS = 5.0 * t.fitScale;
  const s = clamp(newScale, minS, maxS);

  const anchor = anchorCanvasPoint || c;
  const p = { x: anchor.x - c.x, y: anchor.y - c.y };

  const q = slotPointToImagePoint(p, t);
  t.scale = s;
  const p2 = imagePointToSlotPoint(q, t);
  t.tx += (p.x - p2.x);
  t.ty += (p.y - p2.y);
}

function degToRad(d) {
  return (d * Math.PI) / 180;
}

function rotateVec(v, rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

function slotPointToImagePoint(p, t) {
  // p is slot-local (origin at slot center). Return image-local (origin at image center).
  const rad = degToRad(t.rotationDeg);
  const invRot = rotateVec({ x: p.x - t.tx, y: p.y - t.ty }, -rad);

  const sx = t.flipX ? -t.scale : t.scale;
  const sy = t.scale;

  return { x: invRot.x / sx, y: invRot.y / sy };
}

function imagePointToSlotPoint(q, t) {
  const rad = degToRad(t.rotationDeg);

  const sx = t.flipX ? -t.scale : t.scale;
  const sy = t.scale;

  const scaled = { x: q.x * sx, y: q.y * sy };
  const rot = rotateVec(scaled, rad);

  return { x: rot.x + t.tx, y: rot.y + t.ty };
}

function draw() {
  ensureSelectionValid();

  const W = state.canvasPx.w;
  const H = state.canvasPx.h;

  ctx.clearRect(0, 0, W, H);

  // Background
  ctx.fillStyle = "#07070a";
  ctx.fillRect(0, 0, W, H);

  // Slots
  for (let i = 0; i < state.slotCount; i++) {
    drawSlot(i);
  }

  // Dividers
  drawDividers();

  // Text overlays (on top)
  for (let i = 0; i < state.texts.length; i++) {
    drawText(state.texts[i]);
  }

  // Selection highlight for text
  if (state.selection.type === "text") {
    const t = getSelectedText();
    if (t && t.visible) {
      const b = getTextBounds(t);
      ctx.save();
      ctx.strokeStyle = "rgba(76,194,255,0.95)";
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }
  }
}

function drawSlot(i) {
  const rect = state.slotRects[i];
  const slot = state.slots[i];

  // Slot border
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
  ctx.restore();

  // Image clipped
  if (slot.image) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    const c = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
    ctx.translate(c.x, c.y);

    const t = slot.transform;
    ctx.translate(t.tx, t.ty);
    ctx.rotate(degToRad(t.rotationDeg));
    ctx.scale(t.flipX ? -t.scale : t.scale, t.scale);

    const bmp = slot.image.bitmap;
    const iw = slot.image.w;
    const ih = slot.image.h;

    // draw centered
    ctx.drawImage(bmp, -iw / 2, -ih / 2, iw, ih);

    ctx.restore();
  } else {
    // subtle placeholder
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(rect.x + 6, rect.y + 6, rect.w - 12, rect.h - 12);
    ctx.fillStyle = "rgba(255,255,255,0.20)";
    ctx.font = `${Math.max(14, Math.floor(state.canvasPx.w * 0.02))}px system-ui`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Tap Add Images", rect.x + rect.w / 2, rect.y + rect.h / 2);
    ctx.restore();
  }

  // Active slot highlight
  if (state.selection.type === "slot" && state.selection.slotIndex === i) {
    ctx.save();
    ctx.strokeStyle = "rgba(76,194,255,0.95)";
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
    ctx.restore();
  }
}

function drawDividers() {
  const rects = state.slotRects;

  if (state.slotCount < 2) return;

  const thicknessBase = 2;
  const thicknessHover = 4;

  for (let d = 0; d < state.slotCount - 1; d++) {
    const isActive = state.activeDivider === d;
    const isHover = state.hoverDivider === d;

    ctx.save();
    ctx.strokeStyle = isActive ? "rgba(76,194,255,0.95)" : (isHover ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.25)");
    ctx.lineWidth = isActive || isHover ? thicknessHover : thicknessBase;

    if (state.orientation === "horizontal") {
      const x = rects[d].x + rects[d].w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.canvasPx.h);
      ctx.stroke();
    } else {
      const y = rects[d].y + rects[d].h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.canvasPx.w, y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawText(t) {
  if (!t.visible) return;

  const W = state.canvasPx.w;
  const H = state.canvasPx.h;

  const x = t.fullWidth ? W / 2 : t.x * W;
  const y = t.y * H;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${t.fontSize}px system-ui`;
  ctx.fillStyle = t.color;

  const metrics = ctx.measureText(t.text);
  const padX = 16;
  const padY = 10;

  const textW = metrics.width;
  const textH = t.fontSize * 1.2;

  let bgX = x - (textW / 2) - padX;
  let bgY = y - (textH / 2) - padY;
  let bgW = textW + padX * 2;
  let bgH = textH + padY * 2;

  if (t.fullWidth) {
    bgX = 0;
    bgW = W;
  }

  if (t.bgEnabled) {
    ctx.save();
    ctx.globalAlpha = clamp(t.bgOpacity, 0, 1);
    ctx.fillStyle = t.bgColor;
    ctx.fillRect(bgX, bgY, bgW, bgH);
    ctx.restore();
  }

  ctx.fillStyle = t.color;
  ctx.fillText(t.text, x, y);
  ctx.restore();
}

function getTextBounds(t) {
  const W = state.canvasPx.w;
  const H = state.canvasPx.h;

  const x = t.fullWidth ? W / 2 : t.x * W;
  const y = t.y * H;

  ctx.save();
  ctx.font = `${t.fontSize}px system-ui`;
  const metrics = ctx.measureText(t.text);
  ctx.restore();

  const padX = 16;
  const padY = 10;

  const textW = metrics.width;
  const textH = t.fontSize * 1.2;

  let bx = x - (textW / 2) - padX;
  let by = y - (textH / 2) - padY;
  let bw = textW + padX * 2;
  let bh = textH + padY * 2;

  if (t.fullWidth) {
    bx = 0;
    bw = W;
  }

  return { x: bx, y: by, w: bw, h: bh };
}

function hitTestText(x, y) {
  // topmost wins, iterate reverse
  for (let i = state.texts.length - 1; i >= 0; i--) {
    const t = state.texts[i];
    if (!t.visible) continue;
    const b = getTextBounds(t);
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      return t.id;
    }
  }
  return null;
}

function hitTestDivider(x, y) {
  const threshold = 18 * state.canvasPx.dpr;
  const rects = state.slotRects;

  for (let d = 0; d < state.slotCount - 1; d++) {
    if (state.orientation === "horizontal") {
      const lineX = rects[d].x + rects[d].w;
      if (Math.abs(x - lineX) <= threshold) return d;
    } else {
      const lineY = rects[d].y + rects[d].h;
      if (Math.abs(y - lineY) <= threshold) return d;
    }
  }
  return -1;
}

function hitTestSlotIndex(x, y) {
  for (let i = 0; i < state.slotCount; i++) {
    const r = state.slotRects[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return 0;
}

function updateUI() {
  ensureSelectionValid();

  // Slot pills
  renderSlotRow(elSlotRowImages, (i) => setSelectedSlot(i));
  renderSlotRow(elSlotRowCollections, (i) => setSelectedSlot(i));

  // Rotation slider
  if (state.selection.type === "slot") {
    const s = getSelectedSlot();
    const rot = Math.round(s.transform.rotationDeg) % 360;
    elRotationSlider.value = String(rot);
    elRotationValue.textContent = `${rot}°`;
  }

  // Layout buttons
  elBtnHoriz.classList.toggle("active", state.orientation === "horizontal");
  elBtnVert.classList.toggle("active", state.orientation === "vertical");

  elBtnSlots2.classList.toggle("active", state.slotCount === 2);
  elBtnSlots3.classList.toggle("active", state.slotCount === 3);

  // Ratio UI
  if (state.ratio.isFree) {
    elFreeRatioRow.classList.remove("hidden");
  } else {
    elFreeRatioRow.classList.add("hidden");
  }

  // Text controls
  renderTextList();

  const selectedText = getSelectedText();
  const hasSelectedText = !!selectedText;

  elBtnRemoveText.disabled = !hasSelectedText;
  elBtnEditText.disabled = !hasSelectedText;
  elBtnToggleTextVisibility.disabled = !hasSelectedText;

  if (hasSelectedText) {
    elFontSizeSelect.value = String(selectedText.fontSize);
    elTextColor.value = selectedText.color;
    elBgEnabled.checked = selectedText.bgEnabled;
    elBgColor.value = selectedText.bgColor;
    elBgOpacity.value = String(Math.round(selectedText.bgOpacity * 100));
    elBgOpacityValue.textContent = `${Math.round(selectedText.bgOpacity * 100)}%`;
    elFullWidth.checked = selectedText.fullWidth;
  } else {
    elBgOpacityValue.textContent = `${Math.round(Number(elBgOpacity.value))}%`;
  }

  // Collections UI
  renderCollectionsControls();

  // Export hint
  elExportHint.textContent = anyGifPresent() ? "Export as GIF" : "Export as JPEG";
}

function renderSlotRow(container, onClick) {
  container.innerHTML = "";
  for (let i = 0; i < state.slotCount; i++) {
    const b = document.createElement("button");
    b.className = "slotPill" + ((state.selection.type === "slot" && state.selection.slotIndex === i) ? " active" : "");
    b.textContent = slotLabel(i);
    b.onclick = () => onClick(i);
    container.appendChild(b);
  }
}

function renderTextList() {
  elTextList.innerHTML = "";
  if (state.texts.length === 0) {
    const empty = document.createElement("div");
    empty.className = "hint";
    empty.textContent = "No text overlays yet.";
    elTextList.appendChild(empty);
    return;
  }

  for (const t of state.texts) {
    const row = document.createElement("div");
    row.className = "listItem" + ((state.selection.type === "text" && state.selection.textId === t.id) ? " active" : "");
    row.onclick = () => setSelectedText(t.id);

    const left = document.createElement("div");
    left.className = "listItemTitle";
    left.textContent = t.text.length > 22 ? (t.text.slice(0, 22) + "...") : t.text;

    const right = document.createElement("div");
    right.className = "badge";
    right.textContent = t.visible ? "Visible" : "Hidden";

    row.appendChild(left);
    row.appendChild(right);
    elTextList.appendChild(row);
  }
}

function renderCollectionsControls() {
  elCollectionsControls.innerHTML = "";

  let any = false;

  for (let i = 0; i < state.slotCount; i++) {
    const c = state.collections[i];

    const block = document.createElement("div");
    block.className = "panelBlock";

    const label = document.createElement("div");
    label.className = "label";
    label.textContent = `Collection for ${slotLabel(i)}`;

    const status = document.createElement("div");
    status.className = "hint";
    status.textContent = c.files.length > 0 ? `${slotLabel(i)}: ${c.files.length} items` : "No collection";

    const row = document.createElement("div");
    row.className = "split";

    const btnPick = document.createElement("button");
    btnPick.className = "btn";
    btnPick.textContent = `Select images for ${slotLabel(i)}`;
    btnPick.onclick = () => pickCollectionForSlot(i);

    const btnRand = document.createElement("button");
    btnRand.className = "btn";
    btnRand.textContent = `Randomize ${slotLabel(i)}`;
    btnRand.disabled = c.files.length === 0;
    btnRand.onclick = () => randomizeSlot(i);

    row.appendChild(btnPick);
    row.appendChild(btnRand);

    block.appendChild(label);
    block.appendChild(status);
    block.appendChild(row);

    elCollectionsControls.appendChild(block);

    if (c.files.length > 0) any = true;
  }

  elBtnRandomizeAll.disabled = !any;
}

function anyGifPresent() {
  for (let i = 0; i < state.slotCount; i++) {
    const img = state.slots[i].image;
    if (img && img.kind === "gif") return true;
  }
  return false;
}

function getFirstGifSlotIndex() {
  for (let i = 0; i < state.slotCount; i++) {
    const img = state.slots[i].image;
    if (img && img.kind === "gif") return i;
  }
  return -1;
}

/* ---------- File loading ---------- */

function isSupportedFile(file) {
  const t = (file.type || "").toLowerCase();
  if (t === "image/jpeg") return true;
  if (t === "image/png") return true;
  if (t === "image/webp") return true;
  if (t === "image/gif") return true;
  // some browsers may not set type reliably
  const n = (file.name || "").toLowerCase();
  return n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".png") || n.endsWith(".webp") || n.endsWith(".gif");
}

function isGif(file) {
  const t = (file.type || "").toLowerCase();
  if (t === "image/gif") return true;
  const n = (file.name || "").toLowerCase();
  return n.endsWith(".gif");
}

async function fileToArrayBuffer(file) {
  return await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error("File read failed"));
    fr.readAsArrayBuffer(file);
  });
}

async function fileToBitmap(file) {
  // prefer createImageBitmap, fallback to Image()
  try {
    const bmp = await createImageBitmap(file);
    return { bitmap: bmp, w: bmp.width, h: bmp.height };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("Image decode failed"));
        im.src = url;
      });
      return { bitmap: img, w: img.naturalWidth, h: img.naturalHeight };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function makeGifComposer(gifW, gifH) {
  const c = document.createElement("canvas");
  c.width = gifW;
  c.height = gifH;
  const cctx = c.getContext("2d", { willReadFrequently: true });

  let prevFrame = null;
  let prevSnapshot = null;

  function applyDisposal(frame) {
    if (!frame || !frame.disposalType) return;

    // 2: restore to background (clear rect)
    if (frame.disposalType === 2 && frame.dims) {
      cctx.clearRect(frame.dims.left, frame.dims.top, frame.dims.width, frame.dims.height);
    }

    // 3: restore to previous
    if (frame.disposalType === 3 && prevSnapshot) {
      cctx.putImageData(prevSnapshot, 0, 0);
      prevSnapshot = null;
    }
  }

  function drawFrame(frame) {
    // apply disposal of previous before drawing current
    applyDisposal(prevFrame);

    if (frame.disposalType === 3) {
      prevSnapshot = cctx.getImageData(0, 0, gifW, gifH);
    } else {
      prevSnapshot = null;
    }

    const patch = new ImageData(new Uint8ClampedArray(frame.patch), frame.dims.width, frame.dims.height);
    cctx.putImageData(patch, frame.dims.left, frame.dims.top);

    prevFrame = frame;
  }

  function clearAll() {
    cctx.clearRect(0, 0, gifW, gifH);
    prevFrame = null;
    prevSnapshot = null;
  }

  return { canvas: c, drawFrame, clearAll };
}

async function loadImageIntoSlot(slotIndex, file) {
  if (!isSupportedFile(file)) {
    showToast("Unsupported file type.");
    return;
  }

  const slot = state.slots[slotIndex];

  try {
    if (isGif(file)) {
      const buf = await fileToArrayBuffer(file);

      if (!window.GIF) {
        showToast("GIF decoder missing.");
        return;
      }

      const g = new window.GIF(buf);
      const rawW = g.raw.lsd.width;
      const rawH = g.raw.lsd.height;
      const frames = g.decompressFrames(true);

      if (!frames || frames.length === 0) {
        showToast("Could not decode GIF.");
        return;
      }

      // Build first frame preview
      const composer = makeGifComposer(rawW, rawH);
      composer.clearAll();
      composer.drawFrame(frames[0]);

      const previewBmp = await createImageBitmap(composer.canvas);

      slot.image = {
        kind: "gif",
        bitmap: previewBmp,
        w: previewBmp.width,
        h: previewBmp.height,
        gif: {
          w: rawW,
          h: rawH,
          frames: frames.map(f => ({
            delay: (typeof f.delay === "number" ? f.delay : 100),
            disposalType: f.disposalType || 0,
            dims: f.dims,
            patch: f.patch
          }))
        }
      };

      resetSlotToFit(slotIndex);
      updateUI();
      draw();
      return;
    }

    const bmp = await fileToBitmap(file);

    slot.image = {
      kind: "bitmap",
      bitmap: bmp.bitmap,
      w: bmp.w,
      h: bmp.h
    };

    resetSlotToFit(slotIndex);
    updateUI();
    draw();
  } catch {
    showToast("Unsupported file type.");
  }
}

async function addImagesFlow(files) {
  const arr = Array.from(files || []);
  if (arr.length < 2) {
    showToast("Pick 2 or 3 images.");
    return;
  }
  if (arr.length > 3) {
    showToast("You can add up to 3 images.");
    return;
  }

  // set slot count to match selection
  const want = arr.length;
  if (want === 2) setSlotCount(2);
  else setSlotCount(3);

  for (let i = 0; i < want; i++) {
    await loadImageIntoSlot(i, arr[i]);
  }

  setSelectedSlot(0);
  showToast("Images added.");
}

function setSlotCount(n) {
  if (n === state.slotCount) return;

  if (n === 2 && state.slotCount === 3) {
    // Middle slot removal rule
    const mid = state.slots[1].image;
    if (mid) {
      openModal({
        title: "Remove middle slot",
        textValue: "",
        bodyText: "Middle slot has content. Type L to move to Left, R to move to Right, or D to discard.",
        onOk: (val) => {
          const v = (val || "").trim().toUpperCase();
          if (v === "L") state.slots[0].image = state.slots[1].image;
          if (v === "R") state.slots[2].image = state.slots[1].image;
          // discard otherwise
          state.slots[1].image = null;

          state.slotCount = 2;
          state.selection.type = "slot";
          state.selection.slotIndex = 0;
          computeSlotRects();
          resetSlotToFit(0);
          resetSlotToFit(1);
          updateUI();
          resizeCanvasToFit();
          draw();
        }
      });
      return;
    }
  }

  state.slotCount = n;
  state.selection.type = "slot";
  state.selection.slotIndex = 0;
  computeSlotRects();
  updateUI();
  resizeCanvasToFit();
  draw();
}

/* ---------- Collections ---------- */

function pickCollectionForSlot(slotIndex) {
  setSelectedSlot(slotIndex);
  elFileCollection.value = "";
  elFileCollection.onchange = async () => {
    const files = Array.from(elFileCollection.files || []);
    const ok = files.filter(isSupportedFile);
    if (ok.length === 0) {
      showToast("No images in this collection.");
      return;
    }
    state.collections[slotIndex].files = ok;
    state.collections[slotIndex].bag = [];
    updateUI();
    showToast(`${slotLabel(slotIndex)}: ${ok.length} items`);
  };
  elFileCollection.click();
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

async function randomizeSlot(slotIndex) {
  const col = state.collections[slotIndex];
  if (!col.files || col.files.length === 0) {
    showToast("No images in this collection.");
    return;
  }

  if (col.bag.length === 0) {
    col.bag = shuffle([...Array(col.files.length)].map((_, i) => i));
  }

  const idx = col.bag.pop();
  const file = col.files[idx];

  await loadImageIntoSlot(slotIndex, file);
  showToast(`Randomized ${slotLabel(slotIndex)}`);
}

async function randomizeAll() {
  let changed = false;
  for (let i = 0; i < state.slotCount; i++) {
    if (state.collections[i].files.length > 0) {
      await randomizeSlot(i);
      changed = true;
    }
  }
  if (changed) showToast("Randomized");
}

/* ---------- Export ---------- */

function showExportOverlay(show) {
  if (show) {
    elExportOverlay.classList.remove("hidden");
    elProgressFill.style.width = "0%";
    elProgressText.textContent = "0%";
  } else {
    elExportOverlay.classList.add("hidden");
  }
}

function updateProgress(p) {
  const pct = clamp(Math.round(p * 100), 0, 100);
  elProgressFill.style.width = `${pct}%`;
  elProgressText.textContent = `${pct}%`;
}

function renderToOffscreen(targetCtx, W, H, gifFrameBitmapOrNull, gifSlotIndex) {
  targetCtx.clearRect(0, 0, W, H);

  // background
  targetCtx.fillStyle = "#07070a";
  targetCtx.fillRect(0, 0, W, H);

  // draw slots
  for (let i = 0; i < state.slotCount; i++) {
    const r = computeExportSlotRect(i, W, H);

    targetCtx.save();
    targetCtx.beginPath();
    targetCtx.rect(r.x, r.y, r.w, r.h);
    targetCtx.clip();

    const slot = state.slots[i];
    const t = slot.transform;

    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    targetCtx.translate(c.x, c.y);

    targetCtx.translate(t.tx, t.ty);
    targetCtx.rotate(degToRad(t.rotationDeg));
    targetCtx.scale(t.flipX ? -t.scale : t.scale, t.scale);

    let bmp = null;
    let iw = 1;
    let ih = 1;

    if (i === gifSlotIndex && gifFrameBitmapOrNull) {
      bmp = gifFrameBitmapOrNull;
      iw = gifFrameBitmapOrNull.width;
      ih = gifFrameBitmapOrNull.height;
    } else if (slot.image) {
      bmp = slot.image.bitmap;
      iw = slot.image.w;
      ih = slot.image.h;
    }

    if (bmp) {
      targetCtx.drawImage(bmp, -iw / 2, -ih / 2, iw, ih);
    }

    targetCtx.restore();

    // border
    targetCtx.save();
    targetCtx.strokeStyle = "rgba(255,255,255,0.14)";
    targetCtx.lineWidth = 1;
    targetCtx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    targetCtx.restore();
  }

  // dividers
  drawExportDividers(targetCtx, W, H);

  // text overlays
  for (const t of state.texts) {
    drawExportText(targetCtx, W, H, t);
  }
}

function computeExportSlotRect(i, W, H) {
  const weights = activeWeights().slice(0, state.slotCount);

  if (state.orientation === "horizontal") {
    let x = 0;
    for (let k = 0; k < state.slotCount; k++) {
      const w = k === state.slotCount - 1 ? (W - x) : Math.round(W * weights[k]);
      if (k === i) return { x, y: 0, w, h: H };
      x += w;
    }
    return { x: 0, y: 0, w: W, h: H };
  }

  let y = 0;
  for (let k = 0; k < state.slotCount; k++) {
    const h = k === state.slotCount - 1 ? (H - y) : Math.round(H * weights[k]);
    if (k === i) return { x: 0, y, w: W, h };
    y += h;
  }
  return { x: 0, y: 0, w: W, h: H };
}

function drawExportDividers(tctx, W, H) {
  if (state.slotCount < 2) return;
  const weights = activeWeights().slice(0, state.slotCount);

  tctx.save();
  tctx.strokeStyle = "rgba(255,255,255,0.25)";
  tctx.lineWidth = 2;

  if (state.orientation === "horizontal") {
    let x = 0;
    for (let i = 0; i < state.slotCount - 1; i++) {
      x += Math.round(W * weights[i]);
      tctx.beginPath();
      tctx.moveTo(x, 0);
      tctx.lineTo(x, H);
      tctx.stroke();
    }
  } else {
    let y = 0;
    for (let i = 0; i < state.slotCount - 1; i++) {
      y += Math.round(H * weights[i]);
      tctx.beginPath();
      tctx.moveTo(0, y);
      tctx.lineTo(W, y);
      tctx.stroke();
    }
  }

  tctx.restore();
}

function drawExportText(tctx, W, H, t) {
  if (!t.visible) return;

  const x = t.fullWidth ? W / 2 : t.x * W;
  const y = t.y * H;

  tctx.save();
  tctx.textAlign = "center";
  tctx.textBaseline = "middle";
  tctx.font = `${t.fontSize}px system-ui`;

  const metrics = tctx.measureText(t.text);
  const padX = 16;
  const padY = 10;

  const textW = metrics.width;
  const textH = t.fontSize * 1.2;

  let bgX = x - (textW / 2) - padX;
  let bgY = y - (textH / 2) - padY;
  let bgW = textW + padX * 2;
  let bgH = textH + padY * 2;

  if (t.fullWidth) {
    bgX = 0;
    bgW = W;
  }

  if (t.bgEnabled) {
    tctx.save();
    tctx.globalAlpha = clamp(t.bgOpacity, 0, 1);
    tctx.fillStyle = t.bgColor;
    tctx.fillRect(bgX, bgY, bgW, bgH);
    tctx.restore();
  }

  tctx.fillStyle = t.color;
  tctx.fillText(t.text, x, y);
  tctx.restore();
}

async function exportJPEG(suggestedName) {
  const W = state.canvasPx.w;
  const H = state.canvasPx.h;

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const cctx = c.getContext("2d", { alpha: false });

  renderToOffscreen(cctx, W, H, null, -1);

  const blob = await new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) {
    showToast("Could not save. Try again.");
    return;
  }

  await saveBlob(blob, suggestedName || defaultName("jpg"));
  showToast("Saved");
}

async function exportGIF(suggestedName) {
  const gifSlotIndex = getFirstGifSlotIndex();
  if (gifSlotIndex < 0) {
    await exportJPEG(suggestedName);
    return;
  }

  const slot = state.slots[gifSlotIndex];
  const gifData = slot.image.gif;
  if (!gifData || !gifData.frames || gifData.frames.length === 0) {
    showToast("GIF export is unavailable on this device. Exported as JPEG instead.");
    await exportJPEG(defaultName("jpg"));
    return;
  }

  if (!window.GIF) {
    showToast("GIF export is unavailable on this device. Exported as JPEG instead.");
    await exportJPEG(defaultName("jpg"));
    return;
  }

  state.exportCancel = false;
  showExportOverlay(true);

  const W = state.canvasPx.w;
  const H = state.canvasPx.h;

  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  const offCtx = off.getContext("2d", { alpha: false });

  const composer = makeGifComposer(gifData.w, gifData.h);
  composer.clearAll();

  const gif = new window.GIF({
    workers: 2,
    quality: 10,
    width: W,
    height: H,
    workerScript: GIF_WORKER_URL
  });

  gif.on("progress", (p) => updateProgress(p));

  const frames = gifData.frames;
  const total = frames.length;

  for (let i = 0; i < total; i++) {
    if (state.exportCancel) {
      showExportOverlay(false);
      showToast("Export cancelled");
      return;
    }

    composer.drawFrame(frames[i]);

    // bitmap for this gif frame
    const frameBmp = await createImageBitmap(composer.canvas);

    renderToOffscreen(offCtx, W, H, frameBmp, gifSlotIndex);

    const delay = frames[i].delay || 100;
    gif.addFrame(offCtx, { copy: true, delay });

    updateProgress(i / Math.max(1, total));
  }

  await new Promise((resolve) => {
    gif.on("finished", async (blob) => {
      showExportOverlay(false);
      await saveBlob(blob, suggestedName || defaultName("gif"));
      showToast("Saved");
      resolve();
    });
    gif.render();
  });
}

function defaultName(ext) {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `collage_${stamp}.${ext}`;
}

async function saveBlob(blob, filename) {
  // 1) File System Access API (best on desktop/Chrome)
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: "Image",
            accept: {
              "image/jpeg": [".jpg", ".jpeg"],
              "image/gif": [".gif"]
            }
          }
        ]
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch {
      // fall through
    }
  }

  // 2) Web Share (best on mobile)
  try {
    if (navigator.canShare && navigator.share) {
      const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Collage", text: "Export" });
        return;
      }
    }
  } catch {
    // fall through
  }

  // 3) Download link fallback
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------- Canvas interaction ---------- */

canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  const p = cssPxToCanvasPx(ev.clientX, ev.clientY);

  state.pointers.set(ev.pointerId, { x: p.x, y: p.y });

  // Divider first (so divider drag is easy)
  const d = hitTestDivider(p.x, p.y);
  if (d >= 0) {
    state.activeDivider = d;
    state.interaction.mode = "divider";
    state.interaction.dividerIndex = d;
    state.interaction.startX = p.x;
    state.interaction.startY = p.y;
    draw();
    return;
  }

  // Text hit
  const textId = hitTestText(p.x, p.y);
  const now = performance.now();

  if (textId) {
    // double tap
    const dt = now - state.lastTap.time;
    const dx = Math.abs(p.x - state.lastTap.x);
    const dy = Math.abs(p.y - state.lastTap.y);

    if (dt < 320 && dx < 18 * state.canvasPx.dpr && dy < 18 * state.canvasPx.dpr && state.lastTap.textId === textId) {
      setSelectedText(textId);
      openEditSelectedText();
      state.lastTap = { time: 0, x: 0, y: 0, textId: null };
      return;
    }

    state.lastTap = { time: now, x: p.x, y: p.y, textId };

    setSelectedText(textId);
    state.interaction.mode = "text";
    state.interaction.textId = textId;
    state.interaction.startX = p.x;
    state.interaction.startY = p.y;
    draw();
    return;
  }

  // Slot select
  const si = hitTestSlotIndex(p.x, p.y);
  setSelectedSlot(si);

  state.interaction.mode = "pan";
  state.interaction.slotIndex = si;

  const t = state.slots[si].transform;
  state.interaction.startX = p.x;
  state.interaction.startY = p.y;
  state.interaction.startTx = t.tx;
  state.interaction.startTy = t.ty;

  // track tap for non-text
  state.lastTap = { time: now, x: p.x, y: p.y, textId: null };

  draw();
});

canvas.addEventListener("pointermove", (ev) => {
  if (!state.pointers.has(ev.pointerId)) return;
  const p = cssPxToCanvasPx(ev.clientX, ev.clientY);
  state.pointers.set(ev.pointerId, { x: p.x, y: p.y });

  // hover divider feel (touch: while moving)
  if (state.interaction.mode === "none") {
    state.hoverDivider = hitTestDivider(p.x, p.y);
  }

  // handle pinch switch
  if (state.pointers.size === 2 && state.interaction.mode === "pan") {
    const pts = Array.from(state.pointers.values());
    const a = pts[0];
    const b = pts[1];

    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dx = b.x - a.x;
    const dy = b.y - a.y;

    const dist = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    const slotIndex = state.selection.slotIndex;
    const slot = state.slots[slotIndex];
    const rect = state.slotRects[slotIndex];
    const c = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };

    const anchorP = { x: mid.x - c.x, y: mid.y - c.y };
    const q = slotPointToImagePoint(anchorP, slot.transform);

    state.interaction.mode = "pinch";
    state.interaction.slotIndex = slotIndex;
    state.interaction.pinch = {
      startDist: dist,
      startAng: ang,
      startScale: slot.transform.scale,
      startRot: slot.transform.rotationDeg,
      anchorCanvas: mid,
      imagePoint: q
    };
  }

  if (state.interaction.mode === "divider") {
    dragDivider(p.x, p.y);
    draw();
    return;
  }

  if (state.interaction.mode === "pan") {
    const si = state.interaction.slotIndex;
    const slot = state.slots[si];
    if (!slot.image) return;

    const dx = p.x - state.interaction.startX;
    const dy = p.y - state.interaction.startY;

    slot.transform.tx = state.interaction.startTx + dx;
    slot.transform.ty = state.interaction.startTy + dy;

    draw();
    return;
  }

  if (state.interaction.mode === "pinch") {
    const pinch = state.interaction.pinch;
    if (!pinch) return;

    const pts = Array.from(state.pointers.values());
    const a = pts[0];
    const b = pts[1];

    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dx = b.x - a.x;
    const dy = b.y - a.y;

    const dist = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    const scaleMul = dist / Math.max(1, pinch.startDist);
    const targetScale = pinch.startScale * scaleMul;

    const deltaAng = ang - pinch.startAng;
    const targetRot = pinch.startRot + (deltaAng * 180) / Math.PI;

    const si = state.interaction.slotIndex;
    const slot = state.slots[si];
    if (!slot.image) return;

    // apply scale around anchor midpoint
    setScale(si, targetScale, mid);

    // then rotate around same anchor and keep point stable
    setRotation(si, targetRot, mid);

    // sync rotation slider
    const rot = Math.round(slot.transform.rotationDeg) % 360;
    elRotationSlider.value = String(rot);
    elRotationValue.textContent = `${rot}°`;

    draw();
    return;
  }

  if (state.interaction.mode === "text") {
    const t = getSelectedText();
    if (!t) return;

    const W = state.canvasPx.w;
    const H = state.canvasPx.h;

    const dx = (p.x - state.interaction.startX) / W;
    const dy = (p.y - state.interaction.startY) / H;

    if (t.fullWidth) {
      t.y = clamp(t.y + dy, 0.02, 0.98);
    } else {
      t.x = clamp(t.x + dx, 0.02, 0.98);
      t.y = clamp(t.y + dy, 0.02, 0.98);
    }

    state.interaction.startX = p.x;
    state.interaction.startY = p.y;

    draw();
  }
});

canvas.addEventListener("pointerup", (ev) => {
  state.pointers.delete(ev.pointerId);

  if (state.pointers.size === 0) {
    state.interaction.mode = "none";
    state.activeDivider = -1;
    state.hoverDivider = -1;
  }

  draw();
});

canvas.addEventListener("pointercancel", (ev) => {
  state.pointers.delete(ev.pointerId);
  state.interaction.mode = "none";
  state.activeDivider = -1;
  state.hoverDivider = -1;
  draw();
});

function dragDivider(x, y) {
  const minPx = 64 * state.canvasPx.dpr;
  const weights = activeWeights().slice(0, state.slotCount);
  const d = state.interaction.dividerIndex;

  if (state.orientation === "horizontal") {
    const W = state.canvasPx.w;
    // divider position as px from left
    let pos = x;

    // compute cumulative boundaries
    const leftSum = weights.slice(0, d).reduce((a, b) => a + b, 0);
    const groupSum = weights[d] + weights[d + 1];

    const minPos = (leftSum * W) + minPx;
    const maxPos = ((leftSum + groupSum) * W) - minPx;

    pos = clamp(pos, minPos, maxPos);

    const newW0 = (pos / W) - leftSum;
    const newW1 = groupSum - newW0;

    weights[d] = newW0;
    weights[d + 1] = newW1;
  } else {
    const H = state.canvasPx.h;
    let pos = y;

    const topSum = weights.slice(0, d).reduce((a, b) => a + b, 0);
    const groupSum = weights[d] + weights[d + 1];

    const minPos = (topSum * H) + minPx;
    const maxPos = ((topSum + groupSum) * H) - minPx;

    pos = clamp(pos, minPos, maxPos);

    const newW0 = (pos / H) - topSum;
    const newW1 = groupSum - newW0;

    weights[d] = newW0;
    weights[d + 1] = newW1;
  }

  // normalize small drift
  const sum = weights.reduce((a, b) => a + b, 0);
  const norm = weights.map(w => w / sum);

  setActiveWeights(norm);
  computeSlotRects();
}

/* ---------- UI events ---------- */

document.querySelectorAll(".tabBtn").forEach((b) => {
  b.addEventListener("click", () => setTab(b.dataset.tab));
});

elHandle.addEventListener("click", () => toggleSheet());

elAddImages.addEventListener("click", () => {
  elFileAdd.value = "";
  elFileAdd.onchange = async () => addImagesFlow(elFileAdd.files);
  elFileAdd.click();
});

elQuickSaveCollapsed.addEventListener("click", () => quickSave());

elChangeImage.addEventListener("click", () => {
  if (state.selection.type !== "slot") return;
  elFileReplace.value = "";
  elFileReplace.onchange = async () => {
    const f = (elFileReplace.files || [])[0];
    if (!f) return;
    await loadImageIntoSlot(state.selection.slotIndex, f);
  };
  elFileReplace.click();
});

elFlip.addEventListener("click", () => {
  const s = getSelectedSlot();
  if (!s.image) return;
  s.transform.flipX = !s.transform.flipX;
  draw();
});

elResetTransforms.addEventListener("click", () => {
  resetSlotToFit(state.selection.slotIndex);
});

elRotationSlider.addEventListener("input", () => {
  const deg = Number(elRotationSlider.value) || 0;
  setRotation(state.selection.slotIndex, deg, null);
});

elBtnResetSlot.addEventListener("click", () => {
  if (state.selection.type !== "slot") return;
  const ok = confirm("Reset current slot transforms?");
  if (!ok) return;
  resetSlotToFit(state.selection.slotIndex);
});

elBtnMore.addEventListener("click", () => {
  // simple: open help tab
  if (elSheet.classList.contains("collapsed")) toggleSheet();
  setTab("help");
});

elBtnAddText.addEventListener("click", () => {
  const id = crypto.randomUUID();
  const t = {
    id,
    text: "Text",
    x: 0.5,
    y: 0.5,
    fontSize: 48,
    color: "#ffffff",
    bgEnabled: false,
    bgColor: "#000000",
    bgOpacity: 0.6,
    fullWidth: false,
    visible: true
  };
  state.texts.push(t);
  setSelectedText(id);
  updateUI();
  draw();
});

elBtnRemoveText.addEventListener("click", () => {
  const t = getSelectedText();
  if (!t) return;
  const ok = confirm("Remove selected text?");
  if (!ok) return;
  state.texts = state.texts.filter(x => x.id !== t.id);
  state.selection.type = "slot";
  state.selection.slotIndex = 0;
  state.selection.textId = null;
  updateUI();
  draw();
});

function openEditSelectedText() {
  const t = getSelectedText();
  if (!t) return;
  openModal({
    title: "Edit text",
    textValue: t.text,
    onOk: (val) => {
      t.text = (val || "").trim() || "Text";
      updateUI();
      draw();
    }
  });
}

elBtnEditText.addEventListener("click", () => openEditSelectedText());

elBtnToggleTextVisibility.addEventListener("click", () => {
  const t = getSelectedText();
  if (!t) return;
  t.visible = !t.visible;
  updateUI();
  draw();
});

elFontSizeSelect.addEventListener("change", () => {
  const t = getSelectedText();
  if (!t) return;

  if (elFontSizeSelect.value === "custom") {
    openModal({
      title: "Custom font size",
      textValue: String(t.fontSize),
      bodyText: "Enter a positive integer.",
      onOk: (val) => {
        const n = Math.max(1, Math.floor(Number(val)));
        if (!Number.isFinite(n) || n <= 0) {
          showToast("Invalid value.");
          return;
        }
        t.fontSize = n;
        elFontSizeSelect.value = String(n);
        updateUI();
        draw();
      }
    });
    return;
  }

  t.fontSize = Number(elFontSizeSelect.value) || 48;
  updateUI();
  draw();
});

elTextColor.addEventListener("input", () => {
  const t = getSelectedText();
  if (!t) return;
  t.color = elTextColor.value;
  draw();
});

elBgEnabled.addEventListener("change", () => {
  const t = getSelectedText();
  if (!t) return;
  t.bgEnabled = elBgEnabled.checked;
  draw();
});

elBgColor.addEventListener("input", () => {
  const t = getSelectedText();
  if (!t) return;
  t.bgColor = elBgColor.value;
  draw();
});

elBgOpacity.addEventListener("input", () => {
  const t = getSelectedText();
  if (!t) {
    elBgOpacityValue.textContent = `${Math.round(Number(elBgOpacity.value))}%`;
    return;
  }
  const v = clamp(Number(elBgOpacity.value) / 100, 0, 1);
  t.bgOpacity = v;
  elBgOpacityValue.textContent = `${Math.round(v * 100)}%`;
  draw();
});

elFullWidth.addEventListener("change", () => {
  const t = getSelectedText();
  if (!t) return;
  t.fullWidth = elFullWidth.checked;
  if (t.fullWidth) t.x = 0.5;
  draw();
});

elBtnHoriz.addEventListener("click", () => {
  state.orientation = "horizontal";
  updateUI();
  resizeCanvasToFit();
});
elBtnVert.addEventListener("click", () => {
  state.orientation = "vertical";
  updateUI();
  resizeCanvasToFit();
});

elRatioSelect.addEventListener("change", () => {
  if (elRatioSelect.value === "free") {
    state.ratio.isFree = true;
    const w = Math.max(1, Math.floor(Number(elFreeW.value) || 1));
    const h = Math.max(1, Math.floor(Number(elFreeH.value) || 1));
    state.ratio.w = w;
    state.ratio.h = h;
  } else {
    state.ratio.isFree = false;
    const parts = elRatioSelect.value.split(":");
    state.ratio.w = Number(parts[0]) || 1;
    state.ratio.h = Number(parts[1]) || 1;
  }
  updateUI();
  resizeCanvasToFit();
});

elFreeW.addEventListener("change", () => {
  if (!state.ratio.isFree) return;
  const w = Math.max(1, Math.floor(Number(elFreeW.value) || 1));
  state.ratio.w = w;
  resizeCanvasToFit();
});
elFreeH.addEventListener("change", () => {
  if (!state.ratio.isFree) return;
  const h = Math.max(1, Math.floor(Number(elFreeH.value) || 1));
  state.ratio.h = h;
  resizeCanvasToFit();
});

elBtnSlots2.addEventListener("click", () => setSlotCount(2));
elBtnSlots3.addEventListener("click", () => setSlotCount(3));

elBtnRandomizeAll.addEventListener("click", () => randomizeAll());

elBtnQuickSave.addEventListener("click", () => quickSave());
elBtnSaveAs.addEventListener("click", () => saveAs());

function quickSave() {
  if (anyGifPresent()) exportGIF(defaultName("gif"));
  else exportJPEG(defaultName("jpg"));
}

function saveAs() {
  const ext = anyGifPresent() ? "gif" : "jpg";
  const name = prompt("File name", defaultName(ext));
  const safe = (name || "").trim();
  if (!safe) return;
  if (anyGifPresent()) exportGIF(safe.endsWith(".gif") ? safe : (safe + ".gif"));
  else exportJPEG((safe.endsWith(".jpg") || safe.endsWith(".jpeg")) ? safe : (safe + ".jpg"));
}

elBtnCancelExport.addEventListener("click", () => {
  state.exportCancel = true;
});

/* ---------- Init ---------- */

function initDefaultUI() {
  setTab("images");
  updateUI();
}

function initPWA() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

function initResizeObserver() {
  const ro = new ResizeObserver(() => resizeCanvasToFit());
  ro.observe(canvas.parentElement);
}

function init() {
  initPWA();
  initDefaultUI();
  initResizeObserver();
  resizeCanvasToFit();
  showToast(`Ready (${VERSION})`);
}

init();
