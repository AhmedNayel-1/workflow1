(function () {
  "use strict";
  var SEL = ".nf-f select, .af-dlg select", LIM = 8, openList = null;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function closeAll() { if (openList) { openList.remove(); openList = null; } }
  function enhance(sel) {
    if (sel.dataset.oxs || sel.multiple || sel.size > 1) return;
    sel.dataset.oxs = "1";
    var w = document.createElement("span"); w.className = "oxs";
    var b = document.createElement("button"); b.type = "button"; b.className = "oxs-btn";
    b.innerHTML = '<span class="oxs-t"></span><span class="oxs-ar">▾</span>';
    sel.classList.add("oxs-native"); sel.tabIndex = -1;
    sel.parentNode.insertBefore(w, sel); w.appendChild(sel); w.appendChild(b);
    function cur() { var o = sel.options[sel.selectedIndex]; return o ? o.textContent : ""; }
    function sync() {
      var o = sel.options[sel.selectedIndex];
      b.querySelector(".oxs-t").textContent = cur();
      b.classList.toggle("oxs-empty", !o || o.value === "");
      b.disabled = sel.disabled;
    }
    sync();
    sel.addEventListener("change", sync);
    new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    function open(full) {
      closeAll(); sync();
      var host = b.closest("dialog") || document.body, L = document.createElement("div");
      L.className = "oxs-list"; openList = L;
      var r = b.getBoundingClientRect(); L.style.top = r.bottom + "px"; L.style.left = r.left + "px"; L.style.minWidth = r.width + "px";
      var opts = Array.prototype.slice.call(sel.options), q = "", hi = -1;
      function draw() {
        var rows = opts.filter(function (o) { return !q || o.textContent.indexOf(q) > -1; });
        var more = !full && rows.length > LIM, hiddenN = more ? rows.length - LIM : 0; if (more) rows = rows.slice(0, LIM);
        L.innerHTML = (full ? '<input type="text" class="oxs-q" placeholder="بحث…">' : "") +
          rows.map(function (o) { return '<div class="oxs-it' + (o.index === sel.selectedIndex ? " sel" : "") + '" data-i="' + o.index + '">' + esc(o.textContent) + "</div>"; }).join("") +
          (!rows.length ? '<div class="oxs-none">لا نتائج</div>' : "") + (more ? '<div class="oxs-more" data-more>بحث أكثر… (' + hiddenN.toLocaleString("ar") + ' خيار آخر)</div>' : "");
        var qi = L.querySelector(".oxs-q"); if (qi) { qi.value = q; qi.focus(); qi.setSelectionRange(q.length, q.length); qi.addEventListener("input", function () { q = qi.value; draw(); }); }
      }
      draw(); host.appendChild(L);
      var rb = L.getBoundingClientRect(); if (rb.bottom > innerHeight - 8) { L.style.top = Math.max(8, r.top - rb.height) + "px"; }
      L.addEventListener("mousedown", function (e) { e.preventDefault(); });
      L.addEventListener("click", function (e) {
        e.stopPropagation();
        if (e.target.closest("[data-more]")) { full = true; draw(); return; }
        var it = e.target.closest(".oxs-it"); if (!it) return;
        sel.selectedIndex = +it.dataset.i; sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); closeAll(); b.focus();
      });
      L.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); closeAll(); b.focus(); } });
    }
    b.addEventListener("click", function (e) { e.stopPropagation(); if (openList) closeAll(); else open(false); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && openList) { e.stopPropagation(); e.preventDefault(); closeAll(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); var n = sel.selectedIndex + (e.key === "ArrowDown" ? 1 : -1);
        if (n >= 0 && n < sel.options.length) { sel.selectedIndex = n; sel.dispatchEvent(new Event("change", { bubbles: true })); }
      }
    });
  }

  function enhanceFile(inp) {
    if (inp.dataset.oxf) return; inp.dataset.oxf = "1";
    var b = document.createElement("button"); b.type = "button"; b.className = "oxs-btn oxf-btn oxs-empty";
    b.innerHTML = '<span class="oxs-t">ارفع ملفك</span><span class="oxs-ar oxf-ic">⬆</span>';
    inp.classList.add("oxs-native"); inp.tabIndex = -1;
    var w = document.createElement("span"); w.className = "oxs";
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp); w.appendChild(b);
    b.addEventListener("click", function (e) { e.stopPropagation(); inp.click(); });
    inp.addEventListener("change", function () {
      var n = inp.files ? inp.files.length : 0, t = b.querySelector(".oxs-t");
      t.textContent = n === 0 ? "ارفع ملفك" : (n === 1 ? inp.files[0].name : n + " ملفات");
      b.classList.toggle("oxs-empty", n === 0);
    });
  }
  var FSEL = ".nf-f input[type=file], .af-dlg input[type=file]";
  function scan(root) { (root || document).querySelectorAll(FSEL).forEach(enhanceFile); (root || document).querySelectorAll(SEL).forEach(enhance); }
  document.addEventListener("click", closeAll);
  document.addEventListener("scroll", closeAll, true);
  window.addEventListener("resize", closeAll);
  new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.matches && n.matches(SEL)) enhance(n); else if (n.matches && n.matches(FSEL)) enhanceFile(n); else scan(n); } }); }); }).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
