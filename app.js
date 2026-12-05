/**
 * Somis Nut House standalone box-builder demo.
 * Item names and sample prices come from the V1 catalog
 * /workspace/somis-redesign/v1-build/products-v2.json
 * (the same catalog used for the staging / GitHub Pages V1 demo).
 * This page is not connected to WooCommerce, a cart, or payments.
 */
(function () {
  "use strict";

  const BOX_SIZES = [
    { count: 3, label: "3 items", caption: "Mini Snack Pack size" },
    { count: 5, label: "5 items", caption: "Snack Pack / Fruit / Combo" },
    { count: 8, label: "8 items", caption: "Gourmet size" },
    { count: 10, label: "10 items", caption: "VIP size" }
  ];

  const DEFAULT_SIZE = 5; // Snack Pack / Fruit / Combo; capacity always follows the selected size
  const ORDER_BOX_LIMIT = 8; // per-order limit on the number of boxes, not items in a box
  let currentSize = DEFAULT_SIZE;
  let addSeq = 0;
  let tray = []; // overflow items: { id, addedAt }

  // Real Somis names and catalog prices, labeled as sample prices in the UI.
  const ITEMS = [
    { id: "smoked-almonds", name: "Smoked Almonds", short: "Smoked Almonds", size: "16 oz", price: 11.75, icon: "almond", source: "Almonds, Smoked, 16 oz" },
    { id: "salted-cashews", name: "Salted Cashews", short: "Salted Cashews", size: "16 oz", price: 9.45, icon: "cashew", source: "Cashews, Salted, 16 oz" },
    { id: "salted-pistachios", name: "Salted Pistachios", short: "Pistachios", size: "16 oz", price: 16.99, icon: "pistachio", source: "Pistachios, Salted, 16 oz" },
    { id: "deluxe-mixed", name: "Deluxe Mixed Nuts", short: "Mixed Nuts", size: "16 oz", price: 12.45, icon: "mixed", source: "Deluxe Mixed Nuts, Salted, 16 oz" },
    { id: "macadamias", name: "Macadamia Nuts", short: "Macadamias", size: "16 oz", price: 17.99, icon: "macadamia", source: "Macadamia Nuts, Salted, 16 oz" },
    { id: "pecan-halves", name: "Pecan Halves", short: "Pecan Halves", size: "16 oz", price: 15.95, icon: "pecan", source: "Shelled Junior Mamoth Pecan Halves, Raw, 16 oz" },
    { id: "glazed-walnuts", name: "Glazed Walnuts", short: "Glazed Walnuts", size: "8 oz", price: 3.99, icon: "walnut", source: "Glazed Walnuts, 8 oz" },
    { id: "glazed-pecans", name: "Glazed Pecan Halves", short: "Glazed Pecans", size: "8 oz", price: 8.30, icon: "pecan-glaze", source: "Glazed Pecan Halves, 8 oz" },
    { id: "toffee-cashews", name: "Butter Toffee Cashews", short: "Toffee Cashews", size: "8 oz", price: 8.25, icon: "toffee", source: "Butter Toffee Cashews, 8 oz" },
    { id: "almond-clusters", name: "Milk Chocolate Almond Clusters", short: "Almond Clusters", size: "8 oz", price: 11.49, icon: "cluster", source: "Milk Chocolate Almond Clusters, 8 oz" },
    { id: "pecan-turtles", name: "Dark Chocolate Pecan Turtles", short: "Pecan Turtles", size: "8 oz", price: 13.25, icon: "turtle", source: "Dark Chocolate Pecan Turtles, 8 oz" },
    { id: "saltwater-taffy", name: "Saltwater Taffy", short: "Taffy", size: "8 oz", price: 4.99, icon: "taffy", source: "Saltwater Taffy, Assorted, 8 oz" }
  ];

  const byId = Object.fromEntries(ITEMS.map((it) => [it.id, it]));

  const DESIGN_W = 640;
  const DESIGN_H = 540;

  function layoutForSize(n) {
    const cx = 320;
    const cy = 310;
    if (n === 3) {
      const r = 58;
      const gap = 140;
      return {
        radius: r,
        positions: [-1, 0, 1].map(function (i) { return { x: cx + i * gap, y: cy }; })
      };
    }
    if (n === 5) {
      // 3 over 2, so it still fits a phone width
      const r = 50;
      const gapX = 128;
      const gapY = 124;
      const topY = cy - gapY / 2;
      const botY = cy + gapY / 2;
      return {
        radius: r,
        positions: [
          { x: cx - gapX, y: topY },
          { x: cx, y: topY },
          { x: cx + gapX, y: topY },
          { x: cx - gapX / 2, y: botY },
          { x: cx + gapX / 2, y: botY }
        ]
      };
    }
    if (n === 8) {
      const r = 48;
      const gapX = 114;
      const gapY = 122;
      const originX = cx - 1.5 * gapX;
      const originY = cy - gapY / 2;
      const pts = [];
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 4; col++) {
          pts.push({ x: originX + col * gapX, y: originY + row * gapY });
        }
      }
      return { radius: r, positions: pts };
    }
    // 10: 5x2
    const r = 40;
    const gapX = 88;
    const gapY = 118;
    const originX = cx - 2 * gapX;
    const originY = cy - gapY / 2;
    const pts = [];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        pts.push({ x: originX + col * gapX, y: originY + row * gapY });
      }
    }
    return { radius: r, positions: pts };
  }

  let layout = layoutForSize(currentSize);
  let SLOT_R = layout.radius;
  let SLOT_POS = layout.positions;
  let slots = Array(currentSize).fill(null); // { id, group } | null

  let stage, boxLayer, itemLayer, highlight, fullBadge;
  let iconImages = {};
  let dragging = null;
  let animating = false;

  function money(n) {
    return "$" + n.toFixed(2);
  }

  function iconSVG(kind, size) {
    const s = size || 64;
    const body = {
      almond:
        '<ellipse cx="32" cy="34" rx="15" ry="23" transform="rotate(-28 32 34)" fill="#c9a06a" stroke="#6b3e26" stroke-width="1.8"/>' +
        '<ellipse cx="32" cy="34" rx="7" ry="14" transform="rotate(-28 32 34)" fill="#efe0c0" opacity=".75"/>' +
        '<path d="M28 18 Q24 28 30 44" fill="none" stroke="#8b5a2b" stroke-width="1.2" opacity=".5"/>',
      cashew:
        '<path d="M18 28c0-10 10-16 20-14 8 2 16 4 18 12 2 8-4 12-10 10-3-1-5-4-5-8 0-5-3-8-8-8-7 0-13 6-13 14 0 10 8 18 18 16 6-1 11-4 14-8" fill="none" stroke="#d4a24c" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M18 28c0-10 10-16 20-14 8 2 16 4 18 12 2 8-4 12-10 10-3-1-5-4-5-8 0-5-3-8-8-8-7 0-13 6-13 14 0 10 8 18 18 16 6-1 11-4 14-8" fill="none" stroke="#f3d7a0" stroke-width="5" stroke-linecap="round"/>',
      pistachio:
        '<ellipse cx="32" cy="34" rx="14" ry="20" transform="rotate(-8 32 34)" fill="#e8d9a8" stroke="#8a6a30" stroke-width="1.6"/>' +
        '<path d="M26 22c2 8 1 16 3 24" fill="none" stroke="#2A1806" stroke-width="1.2" opacity=".35"/>' +
        '<path d="M29 24c.5 8 0 16 2 22" fill="#7dad4a" stroke="#3d6b22" stroke-width="1"/>' +
        '<ellipse cx="33" cy="34" rx="5" ry="11" fill="#8fc25a"/>',
      mixed:
        '<ellipse cx="22" cy="36" rx="10" ry="15" transform="rotate(-30 22 36)" fill="#c9a06a" stroke="#6b3e26" stroke-width="1.4"/>' +
        '<ellipse cx="40" cy="28" rx="9" ry="13" transform="rotate(20 40 28)" fill="#b07840" stroke="#5a3218" stroke-width="1.4"/>' +
        '<circle cx="36" cy="44" r="9" fill="#efe0c0" stroke="#8b5a2b" stroke-width="1.4"/>',
      macadamia:
        '<circle cx="32" cy="33" r="18" fill="#f3e6c4" stroke="#a67c3a" stroke-width="1.8"/>' +
        '<circle cx="32" cy="33" r="11" fill="#fff8e6"/>' +
        '<ellipse cx="26" cy="28" rx="4" ry="3" fill="#d4a24c" opacity=".55"/>',
      pecan:
        '<ellipse cx="32" cy="34" rx="12" ry="22" transform="rotate(-15 32 34)" fill="#8a4b22" stroke="#4a2410" stroke-width="1.6"/>' +
        '<path d="M32 14c-4 8-4 20 0 40" fill="none" stroke="#d4a07a" stroke-width="1.4"/>' +
        '<ellipse cx="28" cy="32" rx="5" ry="12" transform="rotate(-15 28 32)" fill="#c47a40" opacity=".55"/>',
      "pecan-glaze":
        '<ellipse cx="32" cy="34" rx="12" ry="22" transform="rotate(-15 32 34)" fill="#8a4b22" stroke="#4a2410" stroke-width="1.6"/>' +
        '<path d="M32 14c-4 8-4 20 0 40" fill="none" stroke="#d4a07a" stroke-width="1.4"/>' +
        '<path d="M22 24q10-8 20 2" fill="none" stroke="#ffe9a0" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>' +
        '<circle cx="26" cy="22" r="2" fill="#fff6cc"/>',
      walnut:
        '<circle cx="32" cy="33" r="18" fill="#7a4a24" stroke="#3c2415" stroke-width="1.6"/>' +
        '<path d="M32 16c-2 8 2 14 0 34M20 28c8 2 16 2 24 6M20 40c8-4 16-2 24 2" fill="none" stroke="#c9a06a" stroke-width="1.5"/>' +
        '<path d="M18 26q8-10 14-2" fill="none" stroke="#ffe9a0" stroke-width="2" stroke-linecap="round" opacity=".7"/>',
      toffee:
        '<path d="M16 30c0-10 12-16 22-14 8 2 18 5 20 13 2 8-4 12-11 10-3-1-5-4-5-8 0-4-3-7-8-7-7 0-12 6-12 14 0 9 8 16 17 15 7-1 12-4 15-8" fill="none" stroke="#b5651d" stroke-width="11" stroke-linecap="round"/>' +
        '<path d="M16 30c0-10 12-16 22-14 8 2 18 5 20 13 2 8-4 12-11 10-3-1-5-4-5-8 0-4-3-7-8-7-7 0-12 6-12 14 0 9 8 16 17 15 7-1 12-4 15-8" fill="none" stroke="#e8b15a" stroke-width="6" stroke-linecap="round"/>',
      cluster:
        '<circle cx="26" cy="36" r="13" fill="#7a3f1e" stroke="#3c2415" stroke-width="1.3"/>' +
        '<circle cx="40" cy="34" r="12" fill="#8b4a24" stroke="#3c2415" stroke-width="1.3"/>' +
        '<circle cx="33" cy="24" r="11" fill="#a05a2c" stroke="#3c2415" stroke-width="1.3"/>' +
        '<ellipse cx="28" cy="22" rx="7" ry="5" transform="rotate(-30 28 22)" fill="#c9a06a"/>' +
        '<path d="M22 22q8-6 14 2" fill="none" stroke="#ffe9a0" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>',
      turtle:
        '<ellipse cx="32" cy="38" rx="20" ry="14" fill="#3c2415"/>' +
        '<ellipse cx="32" cy="28" rx="16" ry="14" fill="#4a2c0b" stroke="#2A1806" stroke-width="1.2"/>' +
        '<ellipse cx="18" cy="40" rx="6" ry="5" fill="#5a3218"/>' +
        '<ellipse cx="46" cy="40" rx="6" ry="5" fill="#5a3218"/>' +
        '<ellipse cx="32" cy="46" rx="6" ry="4" fill="#5a3218"/>' +
        '<ellipse cx="30" cy="26" rx="8" ry="5" transform="rotate(-20 30 26)" fill="#8a4b22"/>' +
        '<path d="M22 22q10-8 18 2" fill="none" stroke="#e8c17a" stroke-width="1.6" stroke-linecap="round" opacity=".65"/>',
      taffy:
        '<path d="M10 32c6-4 6 4 12 0 0-10 8-14 20-14s20 4 20 14c6 4 6-4 12 0-6 4-6-4-12 0 0 10-8 14-20 14S22 42 22 32c-6 4-6-4-12 0z" fill="#f4b4c8" stroke="#b5657a" stroke-width="1.4"/>' +
        '<path d="M22 24c4 4 4 12 0 16M42 24c-4 4-4 12 0 16" fill="none" stroke="#fff" stroke-width="1.4" opacity=".7"/>'
    }[kind] || bodyMissing();

    function bodyMissing() {
      return '<circle cx="32" cy="32" r="18" fill="#c9a06a" stroke="#6b3e26" stroke-width="1.6"/>';
    }

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="' +
      s +
      '" height="' +
      s +
      '">' +
      body +
      "</svg>"
    );
  }

  function loadIcon(kind, size) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(iconSVG(kind, size));
    });
  }

  function firstEmpty() {
    return slots.findIndex(function (s) { return !s; });
  }

  function filledCount() {
    return slots.filter(Boolean).length;
  }

  function runningTotal() {
    return slots.reduce(function (sum, s) {
      return s ? sum + byId[s.id].price : sum;
    }, 0);
  }

  function updateChrome() {
    const n = filledCount();
    const left = currentSize - n;
    const spotWord = left === 1 ? "spot" : "spots";
    document.getElementById("counter").textContent =
      n + " of " + currentSize + " items · " + left + " " + spotWord + " left";
    document.getElementById("total").textContent = money(runningTotal());
    const fill = document.getElementById("meter-fill");
    fill.style.width = (n / currentSize) * 100 + "%";
    fill.classList.toggle("full", n === currentSize);

    const msg = document.getElementById("message");
    if (n === currentSize) {
      msg.hidden = false;
      msg.textContent =
        "This box is full (" + n + " of " + currentSize +
        "). Remove an item or pick a bigger box.";
    } else {
      msg.hidden = true;
      msg.textContent = "";
    }

    if (fullBadge) fullBadge.visible(n === currentSize);
    if (boxLayer) boxLayer.batchDraw();
    if (itemLayer) itemLayer.batchDraw();
    publishState();
  }

  function designToPage(pt) {
    if (!stage) return { x: 0, y: 0 };
    const t = boxLayer.getAbsoluteTransform().point(pt);
    const r = stage.container().getBoundingClientRect();
    return { x: r.left + t.x, y: r.top + t.y };
  }

  function currentState() {
    return {
      ready: !!stage,
      count: filledCount(),
      items: slots.filter(Boolean).map(function (s) { return s.id; }),
      total: runningTotal(),
      size: currentSize,
      max: currentSize,
      full: filledCount() === currentSize,
      message: document.getElementById("message").textContent,
      slotCenters: stage ? SLOT_POS.map(designToPage) : [],
      tray: tray.map(function (x) { return x.id; }),
      trayCount: tray.length,
      trayTotal: tray.reduce(function (sum, x) {
        return sum + (byId[x.id] ? byId[x.id].price : 0);
      }, 0)
    };
  }

  function publishState() {
    // Live getter so slot page coordinates stay correct after scroll.
    Object.defineProperty(window, "__boxState", {
      configurable: true,
      get: currentState
    });
  }

  function pageToDesign(clientX, clientY) {
    const r = stage.container().getBoundingClientRect();
    const t = boxLayer.getAbsoluteTransform().copy().invert();
    return t.point({ x: clientX - r.left, y: clientY - r.top });
  }

  function isInsideBox(clientX, clientY) {
    const wrap = document.getElementById("stage-wrap").getBoundingClientRect();
    if (clientX >= wrap.left && clientX <= wrap.right && clientY >= wrap.top && clientY <= wrap.bottom) {
      return true;
    }
    const p = pageToDesign(clientX, clientY);
    return p.x >= 70 && p.x <= 570 && p.y >= 115 && p.y <= 500;
  }

  function isInsideTray(clientX, clientY) {
    const el = document.getElementById("hold-tray");
    if (!el || el.hidden) return false;
    const r = el.getBoundingClientRect();
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  }

  function nearestSlot(clientX, clientY) {
    if (!SLOT_POS.length) return -1;
    const p = pageToDesign(clientX, clientY);
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < SLOT_POS.length; i++) {
      const dx = SLOT_POS[i].x - p.x;
      const dy = SLOT_POS[i].y - p.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function nearestEmptySlot(clientX, clientY) {
    const empty = firstEmpty();
    if (empty < 0) return -1;
    const p = pageToDesign(clientX, clientY);
    let best = empty;
    let bestD = Infinity;
    for (let i = 0; i < SLOT_POS.length; i++) {
      if (slots[i]) continue;
      const dx = SLOT_POS[i].x - p.x;
      const dy = SLOT_POS[i].y - p.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function showHighlight(index) {
    if (!highlight) return;
    if (index < 0) {
      highlight.visible(false);
      boxLayer.batchDraw();
      return;
    }
    highlight.position(SLOT_POS[index]);
    highlight.visible(true);
    boxLayer.batchDraw();
  }

  function addItemToSlot(item, index, addedAt, quiet) {
    if (index < 0 || slots[index]) return false;
    const pos = SLOT_POS[index];
    const img = iconImages[item.icon];
    const group = new Konva.Group({
      x: pos.x,
      y: pos.y,
      draggable: true,
      name: "packed-item",
      itemId: item.id
    });

    const iconSize = Math.min(64, Math.round(SLOT_R * 1.4));
    group.add(new Konva.Circle({
      radius: SLOT_R - 4,
      fill: "#fff8ea",
      shadowColor: "rgba(42,24,6,0.25)",
      shadowBlur: 8,
      shadowOffset: { x: 0, y: 2 }
    }));

    if (img) {
      group.add(new Konva.Image({
        image: img,
        x: -iconSize / 2,
        y: -iconSize / 2 - 6,
        width: iconSize,
        height: iconSize
      }));
    }

    const showLabel = (boxLayer.scaleX() || 1) >= 0.7;
    group.add(new Konva.Text({
      text: item.short || item.name,
      y: 26,
      width: 100,
      x: -50,
      align: "center",
      fontSize: 11,
      fontFamily: "Poppins, system-ui, sans-serif",
      fontStyle: "600",
      fill: "#2A1806",
      visible: showLabel,
      name: "slot-label"
    }));

    group.setAttr("didDrag", false);

    group.on("dragstart", function () {
      group.setAttr("didDrag", true);
      group.moveToTop();
    });

    group.on("dragend", function () {
      const abs = group.getAbsolutePosition();
      const r = stage.container().getBoundingClientRect();
      const clientX = r.left + abs.x;
      const clientY = r.top + abs.y;
      if (isInsideTray(clientX, clientY)) {
        moveSlotToTray(index);
        return;
      }
      // Snap back into the same well (still in the box).
      group.position({ x: pos.x, y: pos.y });
      itemLayer.batchDraw();
      setTimeout(function () { group.setAttr("didDrag", false); }, 0);
    });

    group.on("click tap", function () {
      if (group.getAttr("didDrag")) return;
      removeFromSlot(index);
    });

    const seq = addedAt != null ? addedAt : (++addSeq);
    if (seq > addSeq) addSeq = seq;
    itemLayer.add(group);
    slots[index] = { id: item.id, group: group, addedAt: seq };
    itemLayer.batchDraw();
    if (!quiet) updateChrome();
    return true;
  }

  function removeFromSlot(index) {
    const entry = slots[index];
    if (!entry) return;
    entry.group.destroy();
    slots[index] = null;
    itemLayer.batchDraw();
    updateChrome();
  }

  function clearBox() {
    slots.forEach(function (_, i) {
      if (slots[i]) {
        slots[i].group.destroy();
        slots[i] = null;
      }
    });
    tray = [];
    if (itemLayer) itemLayer.batchDraw();
    renderTray();
    updateChrome();
  }

  function moveSlotToTray(index) {
    const entry = slots[index];
    if (!entry) return;
    const rec = { id: entry.id, addedAt: entry.addedAt };
    entry.group.destroy();
    slots[index] = null;
    tray.push(rec);
    if (itemLayer) itemLayer.batchDraw();
    renderTray();
    updateChrome();
  }

  function removeTrayItem(index) {
    if (index < 0 || index >= tray.length) return;
    tray.splice(index, 1);
    renderTray();
    updateChrome();
  }

  function returnTrayToBox(quiet) {
    while (tray.length && firstEmpty() >= 0) {
      const rec = tray.shift();
      addItemToSlot(byId[rec.id], firstEmpty(), rec.addedAt, true);
    }
    if (!quiet) {
      renderTray();
      updateChrome();
    }
  }

  function renderTray() {
    const root = document.getElementById("hold-tray");
    const list = document.getElementById("tray-items");
    if (!root || !list) return;
    if (!tray.length) {
      root.hidden = true;
      list.innerHTML = "";
      return;
    }
    root.hidden = false;
    list.innerHTML = "";
    tray.forEach(function (rec, i) {
      const item = byId[rec.id];
      if (!item) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tray-item";
      btn.dataset.trayIndex = String(i);
      btn.dataset.item = item.id;
      btn.setAttribute("aria-label", item.name + " in the didn't-fit tray");
      btn.innerHTML =
        '<span class="icon">' + iconSVG(item.icon, 44) + "</span>" +
        '<span class="name">' + (item.short || item.name) + "</span>";
      btn.addEventListener("pointerdown", function (e) {
        if (e.button != null && e.button !== 0) return;
        e.preventDefault();
        startTrayDrag(btn, rec, e);
      });
      list.appendChild(btn);
    });
  }

  function animateOverflowToTray(fromList) {
    if (!fromList || !fromList.length) return;
    const els = document.querySelectorAll("#tray-items .tray-item");
    const start = els.length - fromList.length;
    fromList.forEach(function (m, i) {
      const el = els[start + i];
      if (!el) return;
      const to = el.getBoundingClientRect();
      const dx = m.x - (to.left + to.width / 2);
      const dy = m.y - (to.top + to.height / 2);
      el.style.transition = "none";
      el.style.transform = "translate(" + dx + "px, " + dy + "px)";
      el.getBoundingClientRect();
      el.style.transition = "transform 0.4s ease";
      el.style.transform = "translate(0, 0)";
      el.addEventListener("transitionend", function done() {
        el.style.transition = "";
        el.style.transform = "";
        el.removeEventListener("transitionend", done);
      });
    });
  }

  function startTrayDrag(btn, rec, e) {
    if (dragging) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const trayIndex = Number(btn.dataset.trayIndex);
    dragging = {
      kind: "tray",
      rec: rec,
      trayIndex: trayIndex,
      pointerId: e.pointerId,
      ghost: null,
      moved: false
    };

    function onMove(ev) {
      if (!dragging || ev.pointerId !== dragging.pointerId) return;
      ev.preventDefault();
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragging.moved && (dx * dx + dy * dy) > 64) {
        dragging.moved = true;
        dragging.ghost = createGhost(byId[rec.id], ev.clientX, ev.clientY);
        btn.style.opacity = "0.35";
      }
      if (dragging.ghost) {
        dragging.ghost.style.left = ev.clientX + "px";
        dragging.ghost.style.top = ev.clientY + "px";
      }
      if (dragging.moved && isInsideBox(ev.clientX, ev.clientY)) {
        if (firstEmpty() >= 0) showHighlight(nearestEmptySlot(ev.clientX, ev.clientY));
        else showHighlight(nearestSlot(ev.clientX, ev.clientY));
      } else {
        showHighlight(-1);
      }
    }

    function onUp(ev) {
      if (!dragging || ev.pointerId !== dragging.pointerId) return;
      ev.preventDefault();
      const moved = dragging.moved;
      const idx = dragging.trayIndex;
      const x = ev.clientX;
      const y = ev.clientY;
      if (dragging.ghost) dragging.ghost.remove();
      btn.style.opacity = "";
      dragging = null;
      showHighlight(-1);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      if (!moved) {
        removeTrayItem(idx);
        return;
      }
      dropTrayItemOnBox(idx, x, y);
    }

    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
  }

  function dropTrayItemOnBox(trayIndex, clientX, clientY) {
    if (trayIndex < 0 || trayIndex >= tray.length) return;
    if (!isInsideBox(clientX, clientY)) return;
    const rec = tray[trayIndex];
    const item = byId[rec.id];
    const empty = firstEmpty();
    if (empty >= 0) {
      const dest = nearestEmptySlot(clientX, clientY);
      tray.splice(trayIndex, 1);
      addItemToSlot(item, dest, rec.addedAt, true);
      renderTray();
      updateChrome();
      return;
    }
    // Box is full: swap with the occupied slot under the pointer.
    const dest = nearestSlot(clientX, clientY);
    if (dest < 0 || !slots[dest]) return;
    const outgoing = { id: slots[dest].id, addedAt: slots[dest].addedAt };
    slots[dest].group.destroy();
    slots[dest] = null;
    tray.splice(trayIndex, 1);
    addItemToSlot(item, dest, rec.addedAt, true);
    tray.push(outgoing);
    renderTray();
    updateChrome();
  }

  function tryAddFromPointer(item, clientX, clientY) {
    if (filledCount() >= currentSize) {
      const msg = document.getElementById("message");
      msg.hidden = false;
      msg.textContent =
        "This box is full (" + currentSize + " of " + currentSize +
        "). Remove an item or pick a bigger box.";
      publishState();
      return false;
    }
    if (!isInsideBox(clientX, clientY)) return false;
    const index = nearestEmptySlot(clientX, clientY);
    return addItemToSlot(item, index);
  }

  function createGhost(item, x, y) {
    const ghost = document.createElement("div");
    ghost.id = "drag-ghost";
    ghost.innerHTML =
      '<span class="icon">' + iconSVG(item.icon, 56) + "</span>" +
      '<span class="name">' + item.name + "</span>";
    ghost.style.left = x + "px";
    ghost.style.top = y + "px";
    document.body.appendChild(ghost);
    return ghost;
  }

  function startPaletteDrag(item, e) {
    if (dragging) return;
    dragging = { item: item, pointerId: e.pointerId, ghost: createGhost(item, e.clientX, e.clientY) };

    function onMove(ev) {
      if (!dragging || ev.pointerId !== dragging.pointerId) return;
      ev.preventDefault();
      dragging.ghost.style.left = ev.clientX + "px";
      dragging.ghost.style.top = ev.clientY + "px";
      if (filledCount() < currentSize && isInsideBox(ev.clientX, ev.clientY)) {
        showHighlight(nearestEmptySlot(ev.clientX, ev.clientY));
      } else {
        showHighlight(-1);
      }
    }

    function onUp(ev) {
      if (!dragging || ev.pointerId !== dragging.pointerId) return;
      ev.preventDefault();
      const itemNow = dragging.item;
      const x = ev.clientX;
      const y = ev.clientY;
      dragging.ghost.remove();
      dragging = null;
      showHighlight(-1);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      tryAddFromPointer(itemNow, x, y);
    }

    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
  }

  function renderPalette() {
    const root = document.getElementById("palette");
    root.innerHTML = "";
    ITEMS.forEach(function (item) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "palette-item";
      btn.dataset.item = item.id;
      btn.setAttribute(
        "aria-label",
        item.name + ", " + item.size + ", sample price " + money(item.price)
      );
      btn.innerHTML =
        '<span class="icon">' + iconSVG(item.icon, 56) + "</span>" +
        '<span class="name">' + item.name + "</span>" +
        '<span class="meta">' + item.size + "</span>" +
        '<span class="price">' + money(item.price) + "</span>";

      btn.addEventListener("pointerdown", function (e) {
        if (e.button != null && e.button !== 0) return;
        e.preventDefault();
        startPaletteDrag(item, e);
      });

      root.appendChild(btn);
    });
  }

  function updateSizeButtons() {
    document.querySelectorAll(".size-btn").forEach(function (btn) {
      const selected = Number(btn.dataset.size) === currentSize;
      btn.classList.toggle("is-selected", selected);
      btn.setAttribute("aria-pressed", selected ? "true" : "false");
    });
  }

  function applySize(next) {
    next = Number(next);
    const prevSize = currentSize;
    const packed = slots.filter(Boolean).slice().sort(function (a, b) {
      return a.addedAt - b.addedAt;
    });
    const keepers = packed.slice(0, next);
    const overflow = packed.slice(next);
    const overflowFrom = overflow.map(function (e) {
      const abs = e.group.getAbsolutePosition();
      const r = stage.container().getBoundingClientRect();
      return { id: e.id, x: r.left + abs.x, y: r.top + abs.y };
    });

    slots.forEach(function (_, i) {
      if (slots[i]) {
        slots[i].group.destroy();
        slots[i] = null;
      }
    });
    if (itemLayer) itemLayer.destroyChildren();

    currentSize = next;
    layout = layoutForSize(currentSize);
    SLOT_R = layout.radius;
    SLOT_POS = layout.positions;
    slots = Array(currentSize).fill(null);
    if (boxLayer) {
      drawBox();
      resizeStage();
    }

    keepers.forEach(function (e, i) {
      addItemToSlot(byId[e.id], i, e.addedAt, true);
    });
    overflow.forEach(function (e) {
      tray.push({ id: e.id, addedAt: e.addedAt });
    });
    // Growing: pull tray items back into free slots, in tray order.
    if (next > prevSize) {
      returnTrayToBox(true);
    }

    updateSizeButtons();
    renderTray();
    updateChrome();
    animateOverflowToTray(overflowFrom);
  }

  // Size switch: never confirms, never empties the customer's picks.
  // Shrink below the current count: last-added overflow slides into the tray.
  // Grow: tray items auto-fill free slots, in order, until the box is full.
  function requestSizeChange(next) {
    next = Number(next);
    if (next === currentSize) return;
    applySize(next);
  }

  function drawBox() {
    boxLayer.destroyChildren();

    // Floor shadow
    boxLayer.add(new Konva.Ellipse({
      x: 320, y: 508, radiusX: 230, radiusY: 22,
      fill: "rgba(42,24,6,0.18)"
    }));

    // Lid, slightly behind the open box
    boxLayer.add(new Konva.Rect({
      x: 86, y: 36, width: 468, height: 86, cornerRadius: 14,
      fillLinearGradientStartPoint: { x: 0, y: 0 },
      fillLinearGradientEndPoint: { x: 0, y: 86 },
      fillLinearGradientColorStops: [0, "#e8c17a", 0.5, "#c9a06a", 1, "#8B5A2B"],
      stroke: "#5a3218",
      strokeWidth: 2,
      shadowColor: "rgba(42,24,6,0.25)",
      shadowBlur: 12,
      shadowOffset: { x: 0, y: 4 }
    }));

    // Ribbon on the lid
    boxLayer.add(new Konva.Rect({
      x: 300, y: 36, width: 40, height: 86,
      fillLinearGradientStartPoint: { x: 0, y: 0 },
      fillLinearGradientEndPoint: { x: 40, y: 0 },
      fillLinearGradientColorStops: [0, "#d4a24c", 0.5, "#F2C14E", 1, "#d4a24c"]
    }));
    boxLayer.add(new Konva.Text({
      x: 86, y: 62, width: 468, align: "center",
      text: "Somis Nut House",
      fontFamily: "Fraunces, Georgia, serif",
      fontStyle: "italic",
      fontSize: 26,
      fill: "#2A1806"
    }));

    // Box body
    boxLayer.add(new Konva.Rect({
      x: 70, y: 116, width: 500, height: 384, cornerRadius: 18,
      fillLinearGradientStartPoint: { x: 0, y: 0 },
      fillLinearGradientEndPoint: { x: 0, y: 384 },
      fillLinearGradientColorStops: [0, "#c9a06a", 0.45, "#a4723c", 1, "#6b3e26"],
      stroke: "#4A2C0B",
      strokeWidth: 3,
      shadowColor: "rgba(42,24,6,0.3)",
      shadowBlur: 16,
      shadowOffset: { x: 0, y: 8 }
    }));

    // Inner tray
    boxLayer.add(new Konva.Rect({
      x: 92, y: 138, width: 456, height: 338, cornerRadius: 12,
      fill: "#f3e2c0",
      stroke: "#8B5A2B",
      strokeWidth: 2
    }));

    // Tissue / liner that “fills” as a warm inner mat
    boxLayer.add(new Konva.Rect({
      x: 100, y: 146, width: 440, height: 322, cornerRadius: 10,
      fill: "#fff6e4"
    }));

    // Empty wells
    SLOT_POS.forEach(function (p, i) {
      boxLayer.add(new Konva.Circle({
        x: p.x, y: p.y, radius: SLOT_R,
        fill: "#efe0c4",
        stroke: "#c4a06a",
        strokeWidth: 2,
        dash: [6, 5]
      }));
      boxLayer.add(new Konva.Text({
        x: p.x - 20, y: p.y - 8, width: 40, align: "center",
        text: String(i + 1),
        fontSize: 13,
        fontFamily: "Poppins, system-ui, sans-serif",
        fill: "#c4a06a"
      }));
    });

    highlight = new Konva.Circle({
      radius: SLOT_R + 4,
      stroke: "#FF6A13",
      strokeWidth: 4,
      visible: false,
      listening: false
    });
    boxLayer.add(highlight);

    fullBadge = new Konva.Label({
      x: 320,
      y: 14,
      visible: false,
      listening: false,
      offsetX: 70
    });
    fullBadge.add(new Konva.Tag({
      fill: "#C8213F",
      cornerRadius: 8
    }));
    fullBadge.add(new Konva.Text({
      text: "  Box is full  ",
      fontSize: 16,
      fontFamily: "Poppins, system-ui, sans-serif",
      fontStyle: "700",
      fill: "#fff",
      padding: 6
    }));
    boxLayer.add(fullBadge);

    boxLayer.draw();
  }

  function resizeStage() {
    const wrap = document.getElementById("stage-wrap");
    const parent = wrap.parentElement;
    const layoutW = document.documentElement.clientWidth || window.innerWidth;
    const measured = Math.min(
      wrap.clientWidth || 0,
      (parent && parent.clientWidth) || Infinity,
      Math.max(260, layoutW - 24)
    );
    const w = Math.max(260, measured || (layoutW - 24));
    const isNarrow = layoutW <= 840;
    const maxH = isNarrow ? Math.min(320, Math.max(240, (window.innerHeight || 600) * 0.38)) : 520;
    const scale = Math.min(w / DESIGN_W, maxH / DESIGN_H);
    const h = Math.round(DESIGN_H * scale);
    stage.width(w);
    stage.height(h);
    const ox = (w - DESIGN_W * scale) / 2;
    boxLayer.scale({ x: scale, y: scale });
    boxLayer.position({ x: ox, y: 0 });
    itemLayer.scale({ x: scale, y: scale });
    itemLayer.position({ x: ox, y: 0 });
    wrap.style.height = h + "px";
    const showLabel = scale >= 0.7;
    itemLayer.find(".slot-label").forEach(function (node) {
      node.visible(showLabel);
    });
    stage.batchDraw();
    publishState();
  }

  async function init() {
    renderPalette();

    const kinds = Array.from(new Set(ITEMS.map(function (it) { return it.icon; })));
    const loaded = await Promise.all(kinds.map(function (k) { return loadIcon(k, 128); }));
    kinds.forEach(function (k, i) { iconImages[k] = loaded[i]; });

    stage = new Konva.Stage({
      container: "stage",
      width: 100,
      height: 100
    });
    boxLayer = new Konva.Layer();
    itemLayer = new Konva.Layer();
    stage.add(boxLayer);
    stage.add(itemLayer);
    drawBox();
    resizeStage();

    window.addEventListener("resize", resizeStage);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", resizeStage);
    }

    // Keep iOS from scrolling the page mid-drag on the canvas.
    const canvasHost = document.getElementById("stage-wrap");
    canvasHost.addEventListener("touchmove", function (e) {
      if (dragging) e.preventDefault();
    }, { passive: false });

    document.getElementById("clear-btn").addEventListener("click", clearBox);

    document.querySelectorAll(".size-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        requestSizeChange(btn.dataset.size);
      });
    });

    updateSizeButtons();
    renderTray();
    updateChrome();
    window.__boxReady = true;
    publishState();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
