/* LEMON platform — personal drag-&-drop customization.
 *
 * What can be rearranged / hidden (per device):
 *   categories  — category tiles + category bar + filter chips + the category
 *                 buttons in the section nav all share ONE order/visibility
 *   mainNav     — top navigation buttons
 *   anav        — section-nav buttons (programs/help/partner; its category
 *                 buttons follow the shared "categories" order above)
 *   adminStats  — admin dashboard stat cards
 *   adminSections — admin dashboard sections
 *
 * Persistence: localStorage on THIS device/browser only
 * (key "lemon2027.platformCustomize.v1"), so the arrangement survives reloads.
 * The site is static — there is no server, account, or permission system —
 * so a customer's personal order never changes the shared official order
 * for anyone else, and it does not sync between devices.
 *
 * Input: pointer drag from the handle (mouse + touch), keyboard arrows on a
 * focused handle, eye button to hide/show, reset-to-default in the toolbar.
 * Icons are the central library's real SVGs (assets/lemon-icons/), one
 * approved icon per function — no PNG icons, no Emoji.
 */
(function (global) {
  "use strict";
  var KEY = "lemon2027.platformCustomize.v1";
  var SPRITE = "assets/lemon-icons/sprite.svg";
  var LISTS = ["categories", "mainNav", "anav", "adminStats", "adminSections"];

  function icon(name, variant, size) {
    if (global.LemonIcons) return global.LemonIcons.icon(name, { variant: variant || "outline", size: size || 20, sprite: SPRITE });
    return '<svg class="lemon-icon" width="' + (size || 20) + '" height="' + (size || 20) +
      '" aria-hidden="true"><use href="' + SPRITE + "#lemon-" + name + "-" + (variant || "outline") + '"/></svg>';
  }

  /* ---------- state ---------- */
  function blankState() {
    var s = { version: 1, lists: {} };
    LISTS.forEach(function (n) { s.lists[n] = { order: [], hidden: [] }; });
    return s;
  }
  function cleanIds(v) {
    if (!Array.isArray(v)) return [];
    var out = [];
    v.forEach(function (x) { if (typeof x === "string" && out.indexOf(x) === -1) out.push(x); });
    return out;
  }
  function load() {
    var s = blankState();
    try {
      var raw = JSON.parse(global.localStorage.getItem(KEY) || "null");
      if (raw && raw.lists) LISTS.forEach(function (n) {
        if (raw.lists[n]) s.lists[n] = { order: cleanIds(raw.lists[n].order), hidden: cleanIds(raw.lists[n].hidden) };
      });
    } catch (e) { /* private mode / corrupt value: fall back to defaults */ }
    return s;
  }
  var state = load();
  var customizing = false;
  var suppressClickUntil = 0;

  function save() {
    try { global.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable: session-only */ }
  }
  function listState(name) {
    if (!state.lists[name]) state.lists[name] = { order: [], hidden: [] };
    return state.lists[name];
  }
  function orderedIds(name, defaults) {
    var saved = listState(name).order.filter(function (id) { return defaults.indexOf(id) > -1; });
    defaults.forEach(function (id) { if (saved.indexOf(id) === -1) saved.push(id); });
    return saved;
  }
  function setOrder(name, ids) { listState(name).order = cleanIds(ids); save(); }
  function isHidden(name, id) { return listState(name).hidden.indexOf(id) > -1; }
  function setHidden(name, id, hide) {
    var h = listState(name).hidden;
    var i = h.indexOf(id);
    if (hide && i === -1) h.push(id);
    if (!hide && i > -1) h.splice(i, 1);
    save();
  }

  /* ---------- categories (shared order everywhere) ---------- */
  function sortedCategories(cats) {
    var ids = orderedIds("categories", cats.map(function (c) { return c.id; }));
    var byId = {};
    cats.forEach(function (c) { byId[c.id] = c; });
    var main = [], local = [];
    ids.forEach(function (id) { (byId[id].group === "local" ? local : main).push(byId[id]); });
    return main.concat(local); /* groups stay contiguous: main, then local services */
  }
  function isCatHidden(id) { return isHidden("categories", id); }

  /* ---------- DOM helpers ---------- */
  function itemsIn(container, list) {
    return Array.prototype.slice.call(container.querySelectorAll(":scope > [data-dnd-item]"))
      .filter(function (el) { return !list || el.getAttribute("data-dnd-list") === list; });
  }
  function reorderSlots(container, sorted) {
    var current = itemsIn(container);
    if (current.length !== sorted.length) return;
    var marks = current.map(function (el) {
      var m = document.createComment("dnd-slot");
      container.replaceChild(m, el);
      return m;
    });
    marks.forEach(function (m, i) { container.replaceChild(sorted[i], m); });
  }
  function labelOf(item) {
    return item.getAttribute("data-dnd-label") || (item.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60);
  }
  function hiddenFor(item) {
    var list = item.getAttribute("data-dnd-list"), id = item.getAttribute("data-dnd-id");
    if (list === "anav" && id.indexOf("cat:") === 0) return isCatHidden(id.slice(4));
    return isHidden(list, id);
  }

  function decorate(root) {
    (root || document).querySelectorAll("[data-dnd-item]:not([data-dnd-decorated])").forEach(function (item) {
      item.setAttribute("data-dnd-decorated", "1");
      var label = labelOf(item);
      var controls = document.createElement("span");
      controls.className = "dnd-controls";
      controls.innerHTML =
        '<button type="button" class="dnd-handle" aria-label="اسحب لترتيب «' + label +
          '» — أو ركّز هنا واستخدم مفاتيح الأسهم">' + icon("drag-handle", "outline", 18) + "</button>" +
        '<button type="button" class="dnd-eye" aria-pressed="false" aria-label="إخفاء أو إظهار «' + label + '">' +
          icon("eye", "outline", 18) + "</button>";
      item.appendChild(controls);
    });
    syncEyes(root || document);
  }
  function syncEyes(root) {
    root.querySelectorAll("[data-dnd-item]").forEach(function (item) {
      var eye = item.querySelector(":scope > .dnd-controls .dnd-eye");
      if (!eye) return;
      var hidden = hiddenFor(item);
      eye.setAttribute("aria-pressed", hidden ? "true" : "false");
      eye.innerHTML = icon(hidden ? "eye-off" : "eye", "outline", 18);
    });
  }

  /* ---------- static lists: main nav / section nav / admin ---------- */
  function wrapButtons(selector, list, idAttr) {
    document.querySelectorAll(selector).forEach(function (btn) {
      if (btn.parentElement && btn.parentElement.classList.contains("dnd-wrap")) return;
      var wrap = document.createElement("span");
      wrap.className = "dnd-wrap";
      wrap.setAttribute("data-dnd-item", "");
      wrap.setAttribute("data-dnd-list", list);
      wrap.setAttribute("data-dnd-id", btn.getAttribute(idAttr));
      wrap.setAttribute("data-dnd-label", (btn.textContent || "").trim());
      btn.parentNode.insertBefore(wrap, btn);
      wrap.appendChild(btn);
    });
  }
  function applyList(container, list) {
    if (!container) return;
    var items = itemsIn(container, list);
    if (!items.length) return;
    var ids = orderedIds(list, items.map(function (el) { return el.getAttribute("data-dnd-id"); }));
    if (list === "anav") {
      /* category buttons follow the shared categories order, in their slots */
      var catQueue = orderedIds("categories",
        ids.filter(function (k) { return k.indexOf("cat:") === 0; }).map(function (k) { return k.slice(4); }))
        .map(function (id) { return "cat:" + id; });
      ids = ids.map(function (k) { return k.indexOf("cat:") === 0 ? (catQueue.shift() || k) : k; });
    }
    var byId = {};
    items.forEach(function (el) { byId[el.getAttribute("data-dnd-id")] = el; });
    reorderSlots(container, ids.map(function (id) { return byId[id]; }));
    items.forEach(function (el) { el.classList.toggle("dnd-hidden", hiddenFor(el)); });
  }
  function applyStatic() {
    applyList(document.querySelector("nav.mainnav"), "mainNav");
    applyList(document.querySelector(".anav-in"), "anav");
    applyList(document.querySelector(".stat-grid"), "adminStats");
    applyList(document.getElementById("adminDash"), "adminSections");
  }
  function refresh() {
    if (typeof global.renderTiles === "function") global.renderTiles();
    if (typeof global.renderChips === "function") global.renderChips();
    if (typeof global.renderCatBar === "function") global.renderCatBar();
    applyStatic();
    decorate(document);
  }
  function announce(msg) {
    var live = document.getElementById("dndLive");
    if (live) live.textContent = msg;
  }
  function refocus(list, id, cls) {
    var el = document.querySelector('[data-dnd-list="' + list + '"][data-dnd-id="' + id + '"] .' + (cls || "dnd-handle"));
    if (el) el.focus();
  }

  /* ---------- committing an order ---------- */
  function commitOrder(item) {
    var list = item.getAttribute("data-dnd-list");
    var ids = itemsIn(item.parentElement, list).map(function (el) { return el.getAttribute("data-dnd-id"); });
    if (list === "categories") {
      var cats = global.CATEGORIES || [];
      var all = orderedIds("categories", cats.map(function (c) { return c.id; }));
      if (ids.length < all.length) { /* dragged inside one group (tiles): merge */
        var group = item.getAttribute("data-dnd-group");
        var groupOf = {};
        cats.forEach(function (c) { groupOf[c.id] = c.group; });
        var rest = all.filter(function (id) { return groupOf[id] !== group; });
        ids = group === "local" ? rest.concat(ids) : ids.concat(rest);
      }
      setOrder("categories", ids);
    } else if (list === "anav") {
      setOrder("anav", ids);
      setOrder("categories", ids.filter(function (k) { return k.indexOf("cat:") === 0; })
        .map(function (k) { return k.slice(4); }));
    } else {
      setOrder(list, ids);
    }
    /* capture before refresh(): re-rendering tiles/category bar detaches item */
    var siblings = itemsIn(item.parentElement, list);
    var position = siblings.indexOf(item) + 1, total = siblings.length, label = labelOf(item);
    refresh();
    announce("اتحفظ ترتيب «" + label + "» على جهازك — بقى رقم " + position + " من " + total);
  }
  function eligibleSiblings(item) {
    var list = item.getAttribute("data-dnd-list");
    var group = item.getAttribute("data-dnd-group") || "";
    return itemsIn(item.parentElement, list).filter(function (el) {
      if (el === item) return false;
      if (list === "categories") return (el.getAttribute("data-dnd-group") || "") === group;
      if (list === "anav" && item.getAttribute("data-dnd-id").indexOf("cat:") === 0)
        return el.getAttribute("data-dnd-id").indexOf("cat:") === 0 &&
               (el.getAttribute("data-dnd-group") || "") === group;
      return true;
    });
  }

  /* ---------- pointer drag (mouse + touch, from the handle) ---------- */
  function startDrag(e, item) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    var container = item.parentElement;
    var list = item.getAttribute("data-dnd-list");
    var horizontal = !(container.classList.contains("cat-tiles") ||
                       container.classList.contains("stat-grid") ||
                       container.id === "adminDash");
    var startX = e.clientX, startY = e.clientY, started = false, clone = null;
    var rect = item.getBoundingClientRect();

    function onMove(ev) {
      if (!started) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        started = true;
        clone = item.cloneNode(true);
        clone.classList.add("dnd-clone");
        clone.style.width = rect.width + "px";
        clone.style.height = rect.height + "px";
        clone.style.left = rect.left + "px";
        clone.style.top = rect.top + "px";
        document.body.appendChild(clone);
        item.classList.add("dnd-placeholder");
      }
      ev.preventDefault();
      clone.style.transform = "translate(" + (ev.clientX - startX) + "px," + (ev.clientY - startY) + "px) scale(1.02)";
      /* edge auto-scroll for the horizontal bars */
      var cr = container.getBoundingClientRect();
      if (container.scrollWidth > container.clientWidth) {
        if (ev.clientX < cr.left + 44) container.scrollBy({ left: -14 });
        else if (ev.clientX > cr.right - 44) container.scrollBy({ left: 14 });
      }
      var target = null, before = true, best = Infinity;
      eligibleSiblings(item).forEach(function (el) {
        var r = el.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var d = Math.hypot(ev.clientX - cx, ev.clientY - cy);
        if (d < best) {
          best = d; target = el;
          /* RTL: DOM-before is visually to the right / above */
          before = horizontal ? ev.clientX > cx
            : (ev.clientY < cy - r.height / 4 ||
               (Math.abs(ev.clientY - cy) <= r.height / 2 && ev.clientX > cx));
        }
      });
      document.querySelectorAll(".dnd-drop-before,.dnd-drop-after").forEach(function (el) {
        el.classList.remove("dnd-drop-before", "dnd-drop-after");
      });
      if (target) {
        target.classList.add(before ? "dnd-drop-before" : "dnd-drop-after");
        container.insertBefore(item, before ? target : target.nextSibling);
      }
    }
    function onUp() {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      if (clone) clone.remove();
      item.classList.remove("dnd-placeholder");
      document.querySelectorAll(".dnd-drop-before,.dnd-drop-after").forEach(function (el) {
        el.classList.remove("dnd-drop-before", "dnd-drop-after");
      });
      if (started) {
        suppressClickUntil = Date.now() + 400;
        var id = item.getAttribute("data-dnd-id");
        commitOrder(item);
        refocus(list, id);
      }
    }
    document.addEventListener("pointermove", onMove, { passive: false });
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
  }

  /* ---------- keyboard reorder ---------- */
  function keyboardMove(item, dir) { /* dir: +1 later in DOM, -1 earlier */
    var container = item.parentElement;
    var all = itemsIn(container, item.getAttribute("data-dnd-list"));
    var eligible = eligibleSiblings(item);
    var idx = all.indexOf(item);
    var target = null;
    for (var i = idx + dir; i >= 0 && i < all.length; i += dir) {
      if (eligible.indexOf(all[i]) > -1) { target = all[i]; break; }
    }
    if (!target) { announce("«" + labelOf(item) + "» وصل لآخر مكانه في الاتجاه ده"); return; }
    container.insertBefore(item, dir > 0 ? target.nextSibling : target);
    var list = item.getAttribute("data-dnd-list"), id = item.getAttribute("data-dnd-id");
    commitOrder(item);
    refocus(list, id);
  }

  /* ---------- customize mode ---------- */
  function setCustomizing(on) {
    customizing = !!on;
    document.body.classList.toggle("customizing", customizing);
    var bar = document.getElementById("customizeBar");
    if (bar) bar.hidden = !customizing;
    document.querySelectorAll("[data-customize-toggle]").forEach(function (b) {
      b.setAttribute("aria-pressed", customizing ? "true" : "false");
    });
    refresh(); /* hidden items reappear dimmed so they can be shown again */
    if (customizing) announce("وضع التخصيص شغال — اسحب من المقبض، أو ركّز عليه واستخدم الأسهم. الترتيب بيتحفظ على جهازك بس.");
  }

  function init() {
    wrapButtons("nav.mainnav > button[data-nav]", "mainNav", "data-nav");
    wrapButtons(".anav-in > button[data-anav]", "anav", "data-anav");
    /* category group for section-nav items: before the separator = main */
    var sep = document.querySelector(".anav-in .anav-sep");
    document.querySelectorAll('.anav-in [data-dnd-list="anav"]').forEach(function (el) {
      var id = el.getAttribute("data-dnd-id");
      if (id.indexOf("cat:") === 0 && sep)
        el.setAttribute("data-dnd-group",
          (el.compareDocumentPosition(sep) & Node.DOCUMENT_POSITION_FOLLOWING) ? "main" : "local");
    });
    if (!document.getElementById("dndLive")) {
      var live = document.createElement("div");
      live.id = "dndLive"; live.className = "dnd-live"; live.setAttribute("aria-live", "polite");
      document.body.appendChild(live);
    }
    applyStatic();
    decorate(document);

    document.querySelectorAll("[data-customize-toggle]").forEach(function (b) {
      b.addEventListener("click", function () { setCustomizing(!customizing); });
    });
    var done = document.getElementById("customizeDone");
    if (done) done.addEventListener("click", function () { setCustomizing(false); });
    var reset = document.getElementById("customizeReset");
    if (reset) reset.addEventListener("click", function () {
      if (!global.confirm("استعادة الترتيب الافتراضي وإظهار كل العناصر على جهازك؟")) return;
      state = blankState(); save(); refresh();
      announce("رجعنا للترتيب الافتراضي على جهازك");
      if (typeof global.toast === "function") global.toast("رجع الترتيب الافتراضي على جهازك");
    });
    var showAll = document.getElementById("customizeShowAll");
    if (showAll) showAll.addEventListener("click", function () {
      LISTS.forEach(function (n) { listState(n).hidden = []; });
      save(); refresh();
      announce("كل العناصر بقت ظاهرة على جهازك");
    });

    document.addEventListener("pointerdown", function (e) {
      if (!customizing) return;
      var handle = e.target.closest ? e.target.closest(".dnd-handle") : null;
      if (handle) startDrag(e, handle.closest("[data-dnd-item]"));
    });
    document.addEventListener("click", function (e) {
      var eye = e.target.closest ? e.target.closest(".dnd-eye") : null;
      if (eye && customizing) {
        var item = eye.closest("[data-dnd-item]");
        var list = item.getAttribute("data-dnd-list"), id = item.getAttribute("data-dnd-id");
        var hide = !hiddenFor(item);
        if (list === "anav" && id.indexOf("cat:") === 0) setHidden("categories", id.slice(4), hide);
        else setHidden(list, id, hide);
        refresh();
        refocus(list, id, "dnd-eye");
        announce((hide ? "اتخفى" : "ظهر") + " «" + labelOf(item) + "» على جهازك بس");
        return;
      }
      if (Date.now() < suppressClickUntil) { e.preventDefault(); e.stopPropagation(); return; }
      /* while customizing, tapping a card/nav item must not navigate away */
      if (customizing && e.target.closest && e.target.closest("[data-dnd-item]") &&
          !e.target.closest(".dnd-controls")) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
    document.addEventListener("keydown", function (e) {
      if (!customizing || !e.target.classList || !e.target.classList.contains("dnd-handle")) return;
      var item = e.target.closest("[data-dnd-item]");
      if (!item) return;
      /* RTL: ArrowLeft moves later (visually left), ArrowRight earlier */
      if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); keyboardMove(item, 1); }
      else if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); keyboardMove(item, -1); }
    });

    /* dynamic renders (tiles / category bar) get controls automatically */
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () { pending = false; decorate(document); });
    }).observe(document.body, { childList: true, subtree: true });
  }

  global.LemonCustomize = {
    init: init,
    icon: icon,
    sortedCategories: sortedCategories,
    isCatHidden: isCatHidden,
    isHidden: isHidden,
    isCustomizing: function () { return customizing; },
    setCustomizing: setCustomizing,
    refresh: refresh,
    KEY: KEY
  };
})(window);
