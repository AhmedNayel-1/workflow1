/* المحادثات بنمط Odoo: قائمة منسدلة من الشريط العلوي، نافذة عائمة أسفل الصفحة، وفقاعة مصغّرة بشارة غير مقروء. */
(() => {
  "use strict";
  const btn = document.querySelector('[data-ox-chat="toggle"]');
  const legacy = document.getElementById("chat-body");
  if (!btn || !legacy) return;
  const U = { state: legacy.dataset.url, read: legacy.dataset.read, direct: legacy.dataset.direct, groups: legacy.dataset.groups, send: legacy.dataset.send };
  const csrf = () => { const m = document.querySelector('meta[name="csrf-token"]'); return (m && m.content) || ""; };
  const ss = { get: (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    });
    kids.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(c)); });
    return el;
  };
  const api = async (url, opts = {}) => {
    const o = { credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" }, ...opts };
    if (o.method && o.method !== "GET") o.headers["X-CSRFToken"] = csrf();
    const r = await fetch(url, o);
    if (!r.ok) { let m = "تعذّر تنفيذ الطلب."; try { m = (await r.json()).error || m; } catch (e) {} throw new Error(m); }
    return r.json();
  };
  const post = (url, body) => api(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: JSON.stringify(body) });
  const ini = (t) => { const w = (t || "").trim().split(/\s+/).filter((x) => x && !x.endsWith(".")); return w.length > 1 ? w[0][0] + w[1][0] : (w[0] || t || "؟").slice(0, 2); };
  const EMOJI = ["😀", "😂", "😊", "😍", "👍", "🙏", "👏", "🎉", "❤️", "😢", "😮", "🤝", "✅", "❌", "⚠️", "📎", "⏰", "👌"];

  const S = { st: null, cur: ss.get("oxc.cur"), min: !!ss.get("oxc.min"), pop: false, view: "list", filter: "all", q: "", timer: null, lastKey: "" };

  const pop = h("div", { class: "oxc-pop", hidden: true, role: "dialog", "aria-label": "المحادثات" });
  const win = h("div", { class: "oxc-win", hidden: true, role: "dialog" });
  const dock = h("div", { class: "oxc-dock", hidden: true });
  document.body.append(pop, win, dock);

  const setBadge = (n) => { const b = document.getElementById("chat-badge"); if (b) { b.textContent = n; b.hidden = !n; } };
  const conv = (id) => S.st && S.st.conversations.find((c) => c.id === id);
  const place = () => { const r = btn.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(r.left - 8, window.innerWidth - pop.offsetWidth - 8)) + "px"; };

  async function load() {
    try {
      S.st = await api(U.state + (S.cur ? "?conversation_id=" + S.cur : ""));
      setBadge(S.st.total_unread);
      if (S.cur && !conv(S.cur)) { S.cur = null; ss.set("oxc.cur", null); }
      if (S.cur && !S.min) { const c = conv(S.cur); if (c && c.unread_count) post(U.read, { conversation_id: S.cur }).catch(() => {}); }
      render();
    } catch (e) { /* صامت أثناء الاستعلام الدوري */ }
  }
  function schedule() {
    const need = S.pop || S.cur;
    if (need && !S.timer) S.timer = setInterval(load, 6000);
    if (!need && S.timer) { clearInterval(S.timer); S.timer = null; }
  }

  function render() { renderPop(); renderWin(); renderDock(); schedule(); }

  function renderPop() {
    pop.hidden = !S.pop; if (!S.pop || !S.st) return;
    const keepQ = pop.querySelector(".oxc-search"); const hadFocus = keepQ && document.activeElement === keepQ;
    pop.textContent = "";
    const search = h("input", { class: "oxc-search", type: "search", placeholder: S.view === "dir" ? "ابحث عن زميل" : "ابحث في المحادثات", value: S.q, oninput: (e) => { S.q = e.target.value; renderPop(); } });
    pop.append(h("div", { class: "oxc-top" },
      h("button", { class: "oxc-new", type: "button", text: S.view === "dir" ? "رجوع" : "+ محادثة", onclick: () => { S.view = S.view === "dir" ? "list" : "dir"; S.q = ""; S.group = false; renderPop(); } }), search));
    if (S.view === "dir") renderDir(); else renderList();
    place();
    if (hadFocus || S.focusSearch) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); S.focusSearch = false; }
  }
  function renderList() {
    const filters = [["all", "الكل"], ["unread", "غير مقروء"], ["group", "مجموعات"]];
    pop.append(h("div", { class: "oxc-filters" }, filters.map(([k, t]) => h("button", { class: "oxc-chip" + (S.filter === k ? " on" : ""), type: "button", text: t, onclick: () => { S.filter = k; renderPop(); } }))));
    const q = S.q.trim();
    const list = S.st.conversations.filter((c) => (S.filter === "all" || (S.filter === "unread" && c.unread_count) || (S.filter === "group" && c.type === "GROUP")) && (!q || (c.display_title || "").includes(q)));
    const box = h("div", { class: "oxc-list" });
    if (!list.length) box.append(h("div", { class: "oxc-empty", text: "لا توجد محادثات. اضغط «+ محادثة» لبدء واحدة." }));
    list.forEach((c) => {
      const lm = c.last_message; const online = c.peer_id && S.st.online_user_ids.includes(c.peer_id);
      box.append(h("button", { class: "oxc-item", type: "button", onclick: () => openConv(c.id) },
        h("span", { class: "oxc-av" }, ini(c.display_title), c.peer_id ? h("i", { class: online ? "on" : "" }) : null),
        h("span", { class: "oxc-body" }, h("b", { text: c.display_title }), h("small", { text: lm ? (lm.text || (lm.attachment ? "📎 " + lm.attachment.name : "—")) : "—" })),
        c.unread_count ? h("span", { class: "oxc-badge", text: c.unread_count }) : null));
    });
    pop.append(box);
  }
  function renderDir() {
    const q = S.q.trim(); const picked = (S.picked = S.picked || new Set());
    const gname = h("input", { placeholder: "اسم المجموعة", "aria-label": "اسم المجموعة" });
    pop.append(h("div", { class: "oxc-filters" },
      h("button", { class: "oxc-chip" + (S.group ? " on" : ""), type: "button", text: "مجموعة جديدة", onclick: () => { S.group = !S.group; picked.clear(); renderPop(); } })));
    if (S.group) pop.append(h("div", { class: "oxc-grp" }, gname, h("button", { class: "oxc-new", type: "button", text: "إنشاء", onclick: async () => {
      if (!gname.value.trim() || !picked.size) return; try { const r = await post(U.groups, { name: gname.value.trim(), member_ids: Array.from(picked) }); picked.clear(); S.group = false; await load(); openConv(r.conversation.id); } catch (e) {} } })));
    const box = h("div", { class: "oxc-list" });
    S.st.chat_users.filter((u) => u.id !== S.st.current_user_id && (!q || (u.full_name || "").includes(q) || (u.job_title || "").includes(q))).forEach((u) => {
      const row = h("button", { class: "oxc-item", type: "button", onclick: async () => {
        if (S.group) { picked.has(u.id) ? picked.delete(u.id) : picked.add(u.id); row.style.background = picked.has(u.id) ? "var(--ox-teal-soft)" : ""; return; }
        try { const r = await post(U.direct, { target_user_id: u.id }); await load(); openConv(r.conversation.id); } catch (e) {} } },
        h("span", { class: "oxc-av" }, ini(u.full_name), h("i", { class: u.is_online ? "on" : "" })),
        h("span", { class: "oxc-body" }, h("b", { text: u.full_name }), h("small", { text: u.job_title || u.unit })));
      box.append(row);
    });
    pop.append(box);
  }

  function openConv(id) {
    S.cur = id; S.min = false; S.pop = false; S.q = ""; S.view = "list";
    ss.set("oxc.cur", id); ss.set("oxc.min", false); S.lastKey = ""; load();
  }
  function closeWin() { S.cur = null; S.min = false; ss.set("oxc.cur", null); ss.set("oxc.min", false); S.lastKey = ""; render(); }
  function minimize() { S.min = true; ss.set("oxc.min", true); render(); }
  function restore() { S.min = false; ss.set("oxc.min", false); S.lastKey = ""; load(); }

  function renderWin() {
    const c = S.cur && conv(S.cur);
    win.hidden = !(c && !S.min && S.st);
    if (win.hidden) return;
    const msgs = (S.st.messages || []).filter((m) => m.conversation_id === S.cur);
    const key = S.cur + ":" + msgs.length + ":" + (msgs.length ? msgs[msgs.length - 1].id : 0);
    if (!win.firstChild) buildWin();
    win.querySelector(".oxc-head b").textContent = c.display_title;
    if (key === S.lastKey) return; S.lastKey = key;
    const box = win.querySelector(".oxc-msgs"); const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60 || !box.children.length;
    box.textContent = "";
    if (!msgs.length) box.append(h("div", { class: "oxc-empty", text: "ابدأ المحادثة بكتابة رسالة." }));
    msgs.forEach((m) => { const me = m.sender_id === S.st.current_user_id;
      box.append(h("div", { class: "oxc-msg" + (me ? " me" : "") }, me || c.type !== "GROUP" ? null : h("b", { text: m.sender_name }), m.text || null,
        m.attachment ? h("div", {}, h("a", { href: m.attachment.download_url, text: "📎 " + m.attachment.name })) : null, h("small", { text: m.time_short }))); });
    if (atEnd) box.scrollTop = box.scrollHeight;
  }
  function buildWin() {
    const ta = h("textarea", { rows: "1", placeholder: "اكتب رسالة…", "aria-label": "رسالة" });
    const file = h("input", { type: "file", hidden: true }); const fl = h("span", { class: "oxc-file" });
    const emo = h("div", { class: "oxc-emo", hidden: true }, EMOJI.map((e) => h("button", { type: "button", text: e, onclick: () => { ta.value += e; emo.hidden = true; ta.focus(); } })));
    const send = async () => {
      if (!ta.value.trim() && !file.files.length) return;
      const fd = new FormData(); fd.append("conversation_id", S.cur); fd.append("text", ta.value); if (file.files[0]) fd.append("attachment", file.files[0]);
      try { await api(U.send, { method: "POST", body: fd }); ta.value = ""; file.value = ""; fl.textContent = ""; S.lastKey = ""; load(); } catch (e) { fl.textContent = e.message; }
    };
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
    file.addEventListener("change", () => { fl.textContent = file.files[0] ? file.files[0].name : ""; });
    win.append(
      h("div", { class: "oxc-head" }, h("b"), h("button", { class: "oxc-ib", type: "button", "aria-label": "تصغير", text: "—", onclick: minimize }), h("button", { class: "oxc-ib", type: "button", "aria-label": "إغلاق", text: "✕", onclick: closeWin })),
      h("div", { class: "oxc-msgs" }),
      h("div", { class: "oxc-comp" }, emo, ta, fl,
        h("button", { class: "oxc-ib", type: "button", "aria-label": "إيموجي", text: "☺", onclick: () => { emo.hidden = !emo.hidden; } }),
        h("button", { class: "oxc-ib", type: "button", "aria-label": "إرفاق", text: "📎", onclick: () => file.click() }), file,
        h("button", { class: "oxc-ib", type: "button", "aria-label": "إرسال", text: "➤", onclick: send })));
  }

  function renderDock() {
    const c = S.cur && conv(S.cur);
    dock.hidden = !(c && S.min); dock.textContent = "";
    if (dock.hidden) return;
    dock.append(
      h("button", { class: "oxc-more", type: "button", "aria-label": "كل المحادثات", text: "…", onclick: () => { S.pop = true; render(); } }),
      h("button", { class: "oxc-bubble", type: "button", "aria-label": "فتح المحادثة: " + c.display_title, title: c.display_title, onclick: restore }, ini(c.display_title), c.unread_count ? h("span", { class: "oxc-badge", text: c.unread_count }) : null));
  }

  btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); S.pop = !S.pop; S.view = "list"; S.q = ""; S.focusSearch = S.pop; if (S.pop) { pop.hidden = false; load(); } render(); });
  document.addEventListener("click", (e) => { if (S.pop && !pop.contains(e.target) && !btn.contains(e.target) && !dock.contains(e.target)) { S.pop = false; render(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.pop) { S.pop = false; render(); } });
  window.addEventListener("resize", place);
  if (S.cur) load();
})();
