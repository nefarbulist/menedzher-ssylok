const KEY = "bookmarks-v1";
const THEME_KEY = "theme";
const $ = (s) => document.querySelector(s);

let bookmarks = load();
let view = "all";
let activeTags = new Set();
let editingId = null;

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(bookmarks)); } catch {}
}
function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 1800);
}
function normUrl(u) { return u.trim().replace(/\/+$/, "").toLowerCase(); }
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function fmt(ts) {
  return ts ? new Date(ts).toLocaleDateString("ru-RU") : "ещё не открывали";
}

function visible() {
  const q = $("#search").value.trim().toLowerCase();
  const sort = $("#sort").value;
  let list = bookmarks.filter((b) => b.archived === (view === "archive"));
  if (q) list = list.filter((b) =>
    [b.title, b.desc, b.url, ...b.tags].join(" ").toLowerCase().includes(q));
  if (activeTags.size) list = list.filter((b) =>
    [...activeTags].every((t) => b.tags.includes(t)));
  const by = {
    added: (a, b) => b.created - a.created,
    visited: (a, b) => (b.visitedAt || 0) - (a.visitedAt || 0),
    count: (a, b) => b.visits - a.visits,
  }[sort];
  return list.sort(by);
}

function renderTags() {
  const box = $("#tags");
  box.replaceChildren();
  const counts = {};
  bookmarks.filter((b) => b.archived === (view === "archive"))
    .forEach((b) => b.tags.forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
  Object.keys(counts).sort().forEach((t) => {
    const row = el("label", "tag-row");
    const cb = el("input");
    cb.type = "checkbox";
    cb.checked = activeTags.has(t);
    cb.onchange = () => { cb.checked ? activeTags.add(t) : activeTags.delete(t); render(); };
    row.append(cb, el("span", "", t), el("small", "", counts[t]));
    box.append(row);
  });
  if (!Object.keys(counts).length) box.append(el("small", "host", "Тегов пока нет"));
}

function card(b) {
  const c = el("article", "card");
  const link = el("a", "", "");
  link.href = b.url; link.target = "_blank"; link.rel = "noopener noreferrer";
  const h = el("h3", "", b.title);
  link.append(h);
  c.append(link, el("div", "host", new URL(b.url).hostname));
  if (b.desc) c.append(el("p", "desc", b.desc));
  if (b.tags.length) {
    const chips = el("div", "chips");
    b.tags.forEach((t) => chips.append(el("span", "chip", t)));
    c.append(chips);
  }
  c.append(el("div", "meta",
    `Открыто: ${b.visits} · Последний раз: ${fmt(b.visitedAt)} · Добавлено: ${fmt(b.created)}`));
  const act = el("div", "actions");
  const btn = (text, fn, cls = "") => {
    const x = el("button", "small " + cls, text);
    x.type = "button"; x.onclick = fn; act.append(x);
  };
  btn("Открыть", () => visit(b.id));
  btn("Копировать", () => copy(b.url));
  btn("Изменить", () => openForm(b.id));
  btn(b.archived ? "Вернуть" : "В архив", () => { b.archived = !b.archived; save(); render(); toast(b.archived ? "Отправлено в архив" : "Возвращено"); });
  btn("Удалить", () => remove(b.id), "danger");
  c.append(act);
  link.onclick = (e) => { e.preventDefault(); visit(b.id); };
  return c;
}

function render() {
  renderTags();
  const list = visible();
  const box = $("#list");
  box.replaceChildren(...list.map(card));
  const empty = $("#empty");
  empty.hidden = list.length > 0;
  empty.textContent = bookmarks.length === 0
    ? "Пока пусто. Нажмите «Добавить закладку», чтобы сохранить первую ссылку."
    : "Ничего не найдено. Измените запрос или снимите фильтры по тегам.";
}

function visit(id) {
  const b = bookmarks.find((x) => x.id === id);
  b.visits++; b.visitedAt = Date.now();
  save(); render();
  window.open(b.url, "_blank", "noopener,noreferrer");
}
async function copy(url) {
  try { await navigator.clipboard.writeText(url); toast("Ссылка скопирована"); }
  catch { toast("Не удалось скопировать"); }
}
function remove(id) {
  if (!confirm("Удалить закладку навсегда?")) return;
  bookmarks = bookmarks.filter((b) => b.id !== id);
  save(); render(); toast("Закладка удалена");
}

const dialog = $("#dialog"), form = $("#form");
function openForm(id = null) {
  editingId = id;
  form.reset(); $("#error").textContent = "";
  $("#dialog-title").textContent = id ? "Изменить закладку" : "Новая закладка";
  if (id) {
    const b = bookmarks.find((x) => x.id === id);
    form.title.value = b.title; form.desc.value = b.desc;
    form.url.value = b.url; form.tags.value = b.tags.join(", ");
  }
  dialog.showModal();
}
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const url = form.url.value.trim();
  if (!/^https?:\/\//i.test(url)) { $("#error").textContent = "Ссылка должна начинаться с http:// или https://"; return; }
  const dup = bookmarks.find((b) => normUrl(b.url) === normUrl(url) && b.id !== editingId);
  if (dup) { $("#error").textContent = `Такая ссылка уже есть: «${dup.title}»`; return; }
  const tags = [...new Set(form.tags.value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];
  const data = { title: form.title.value.trim(), desc: form.desc.value.trim(), url, tags };
  if (editingId) Object.assign(bookmarks.find((b) => b.id === editingId), data);
  else bookmarks.push({ id: crypto.randomUUID(), ...data, created: Date.now(), visits: 0, visitedAt: null, archived: false });
  save(); dialog.close(); render();
  toast(editingId ? "Изменения сохранены" : "Закладка добавлена");
});
$("#cancel").onclick = () => dialog.close();
$("#add").onclick = () => openForm();
$("#search").oninput = render;
$("#sort").onchange = render;
document.querySelectorAll(".nav-btn").forEach((b) => (b.onclick = () => {
  view = b.dataset.view; activeTags.clear();
  document.querySelectorAll(".nav-btn").forEach((x) => x.classList.toggle("active", x === b));
  render();
}));

function applyTheme(t) { document.documentElement.dataset.theme = t; }
let theme = localStorage.getItem(THEME_KEY) ||
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
applyTheme(theme);
$("#theme").onclick = () => {
  theme = theme === "dark" ? "light" : "dark";
  applyTheme(theme);
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
};
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement.tagName !== "INPUT" && !dialog.open) { e.preventDefault(); $("#search").focus(); }
});
render();
