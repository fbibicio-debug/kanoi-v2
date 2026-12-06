// Kanoi Bloqueador — roda em segundo plano (service worker do Chrome).
importScripts("shared.js");

/* ---------- estado (tudo fica em chrome.storage, o worker pode "dormir") ---------- */
let queue = Promise.resolve();
const serial = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };
const getS = async () => Object.assign({}, K.DEFAULTS, (await chrome.storage.local.get("settings")).settings || {});
const getR = async () => Object.assign({}, K.RT0, (await chrome.storage.local.get("rt")).rt || {});
// lê o estado, deixa fn alterar, grava de volta (uma operação por vez)
const mutate = fn => serial(async () => {
  const s = await getS(), rt = await getR();
  const out = await fn(rt, s);
  await chrome.storage.local.set({ rt });
  return out;
});

/* ---------- bloqueio de sites ---------- */
const blockedUrl = u => chrome.runtime.getURL("blocked.html") + "?u=" + u;

async function applyRules(s, rt) {
  const old = await chrome.declarativeNetRequest.getDynamicRules();
  const add = [];
  if (rt.blockUntil > Date.now()) {
    const base = chrome.runtime.getURL("blocked.html") + "?u=";
    K.parseSites(s.sites).forEach((site, i) => add.push({
      id: i + 1, priority: 1,
      action: { type: "redirect", redirect: { regexSubstitution: base + "\\1" } },
      condition: { regexFilter: K.regexFor(site), resourceTypes: ["main_frame"], isUrlFilterCaseSensitive: false }
    }));
  }
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map(r => r.id), addRules: add });
}

async function sweepTabs(s) {
  const sites = K.parseSites(s.sites);
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.filter(t => t.url && K.matchUrl(t.url, sites))
    .map(t => chrome.tabs.update(t.id, { url: blockedUrl(t.url) }).catch(() => {})));
}

async function startBlock(rt, s) {
  const now = Date.now();
  rt.blockUntil = now + s.blockMin * 60000;
  rt.blockAt = 0; rt.finalAt = 0; rt.promptOpenAt = 0; rt.promptTabId = null; rt.usedMs = 0; rt.lastPromptAt = now;
  chrome.alarms.create("blockEnd", { when: rt.blockUntil });
  await applyRules(s, rt);
  await sweepTabs(s);
}

/* ---------- aviso do Kanoi na página ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
function buildPrompt(kind, s) {
  const pool = [...K.SUG[kind]].sort(() => Math.random() - .5).slice(0, 3);
  const tasks = (s.tasks || []).filter(Boolean);
  const items = tasks.length ? ["Que tal adiantar: " + pick(tasks), ...pool.slice(0, 2)] : pool;
  return { mode: "prompt", kind, msg: pick(K.MSG[kind]), items, snoozeMin: s.snoozeMin };
}

async function showOverlay(rt, s, mode, tabId) {
  let tab = null;
  if (tabId) tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab && rt.promptTabId) tab = await chrome.tabs.get(rt.promptTabId).catch(() => null);
  if (!tab) [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || !/^https?:/.test(tab.url || "")) return false;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    const payload = mode === "final" ? { mode: "final", kind: rt.kind, msg: K.FINAL } : buildPrompt(rt.kind, s);
    await chrome.tabs.sendMessage(tab.id, Object.assign({ type: "kanoi-show" }, payload));
  } catch (e) { return false; }
  if (mode === "prompt") rt.promptOpenAt = Date.now();
  rt.promptTabId = tab.id;
  return true;
}

function notify(msg) {
  chrome.notifications.create({ type: "basic", iconUrl: "icons/icon128.png", title: "Kanoi", message: msg });
}

/* ---------- o que o usuário está fazendo agora? ---------- */
async function watching(s) {
  const out = { active: null, audible: false };
  if ((await chrome.idle.queryState(120)) !== "active") return out;       // parado ou tela bloqueada: não conta
  const sites = K.parseSites(s.sites);
  const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  let focused = true;
  try { focused = (await chrome.windows.getLastFocused()).focused !== false; } catch (e) {}
  if (t && focused && K.matchUrl(t.url, sites)) out.active = t;
  out.audible = (await chrome.tabs.query({ audible: true })).some(x => K.matchUrl(x.url, sites));
  return out;
}

/* ---------- o coração: roda a cada 30 s e quando você troca de aba ---------- */
function tick() {
  return mutate(async (rt, s) => {
    const now = Date.now();
    const gap = rt.lastTickAt ? Math.min(now - rt.lastTickAt, 65000) : 0;
    rt.lastTickAt = now;

    if (rt.blockUntil && now >= rt.blockUntil) { rt.blockUntil = 0; await applyRules(s, rt); }

    // chegou a hora do bloqueio: aviso final e depois bloqueia
    if (rt.blockAt && now >= rt.blockAt && !rt.finalAt) {
      rt.finalAt = now;
      if (!(await showOverlay(rt, s, "final"))) await startBlock(rt, s);
      return;
    }
    if (rt.finalAt && now - rt.finalAt > 9000) { await startBlock(rt, s); return; }

    if (!s.on || rt.blockAt || rt.finalAt || rt.blockUntil) { rt.lastWatch = false; return; }
    if (rt.promptOpenAt) { if (now - rt.promptOpenAt < 10 * 60000) return; rt.promptOpenAt = 0; }

    const kind = K.windowKind(s, new Date());
    if (!kind) { rt.lastWatch = false; return; }

    const w = await watching(s);
    const onSite = !!(w.active || w.audible);
    const delta = rt.lastWatch && onSite ? gap : 0;
    rt.lastWatch = onSite;
    if (!onSite) return;
    rt.usedMs += delta;

    const every = s.every * 60000;
    // de manhã (Dopamine loading) o primeiro aviso vem na hora; depois, a cada "every"
    const need = kind === "dopa" && now - rt.lastPromptAt >= every ? 0 : every;
    if (rt.usedMs < need) return;

    rt.kind = kind;
    const shown = w.active ? await showOverlay(rt, s, "prompt", w.active.id) : false;
    if (!shown) {                       // site tocando em segundo plano (ou página que não aceita aviso)
      notify(pick(K.MSG[kind]));
      rt.usedMs = 0; rt.lastPromptAt = now;
    }
  });
}
let lastKick = 0;
const kick = () => { const n = Date.now(); if (n - lastKick < 3000) return; lastKick = n; tick().catch(() => {}); };

chrome.alarms.onAlarm.addListener(() => tick().catch(() => {}));
chrome.tabs.onActivated.addListener(kick);
chrome.windows.onFocusChanged.addListener(kick);

chrome.tabs.onUpdated.addListener(async (id, ch, tab) => {
  if (!ch.url && ch.status !== "loading" && ch.status !== "complete") return;
  const [s, rt] = await Promise.all([getS(), getR()]);
  // durante o bloqueio, qualquer navegação (inclusive sem recarregar a página) vai para a tela de pausa
  if (rt.blockUntil > Date.now() && tab.url && K.matchUrl(tab.url, K.parseSites(s.sites))) {
    chrome.tabs.update(id, { url: blockedUrl(tab.url) }).catch(() => {});
    return;
  }
  if (ch.status === "loading" && id === rt.promptTabId && rt.promptOpenAt) {   // saiu da página com o aviso aberto
    await mutate(async r => { if (r.promptTabId === id) { r.promptOpenAt = 0; r.promptTabId = null; r.usedMs = 0; r.lastPromptAt = Date.now(); } });
  }
  if (ch.status === "complete") kick();
});
chrome.tabs.onRemoved.addListener(id => mutate(async r => {
  if (r.promptTabId === id && r.promptOpenAt) { r.promptOpenAt = 0; r.promptTabId = null; r.usedMs = 0; r.lastPromptAt = Date.now(); }
}));

/* ---------- mensagens das páginas ---------- */
chrome.runtime.onMessage.addListener((m, sender, send) => {
  (async () => {
    if (m.type === "kanoi-answer") {
      await mutate(async (rt, s) => {
        const now = Date.now();
        rt.promptOpenAt = 0; rt.promptTabId = null; rt.usedMs = 0; rt.lastPromptAt = now;
        if (m.choice === "snooze" || m.choice === "dismiss") {
          rt.blockAt = now + (m.choice === "snooze" ? s.snoozeMin : s.dismissMin) * 60000;
          chrome.alarms.create("blockAt", { when: rt.blockAt });
        }
      });
      send({ ok: true });
    } else if (m.type === "kanoi-final-done") {
      await mutate(async (rt, s) => { if (rt.finalAt && !rt.blockUntil) await startBlock(rt, s); });
      send({ ok: true });
    } else if (m.type === "kanoi-test") {
      const r = await mutate(async (rt, s) => {
        if (rt.blockAt || rt.finalAt || rt.blockUntil || rt.promptOpenAt) return { ok: false, why: "busy" };
        rt.kind = K.windowKind(s, new Date()) === "dopa" ? "dopa" : "doom";
        return { ok: await showOverlay(rt, s, "prompt"), why: "page" };
      });
      send(r);
    } else if (m.type === "kanoi-status") {
      const [s, rt] = await Promise.all([getS(), getR()]);
      send({ on: s.on, kind: K.windowKind(s, new Date()), usedMs: rt.usedMs, every: s.every,
             blockLeft: Math.max(0, rt.blockUntil - Date.now()), pending: rt.blockAt ? Math.max(0, rt.blockAt - Date.now()) : 0 });
    }
  })().catch(e => send({ ok: false, error: String(e) }));
  return true;
});

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.settings) serial(async () => applyRules(await getS(), await getR())).catch(() => {});
});

/* ---------- inicialização ---------- */
async function init() {
  if (!(await chrome.alarms.get("tick"))) chrome.alarms.create("tick", { periodInMinutes: 0.5 });
  await serial(async () => {
    const s = await getS(), rt = await getR(), now = Date.now();
    if (rt.blockUntil && rt.blockUntil <= now) { rt.blockUntil = 0; await chrome.storage.local.set({ rt }); }
    if (rt.blockUntil) chrome.alarms.create("blockEnd", { when: rt.blockUntil });
    if (rt.blockAt) chrome.alarms.create("blockAt", { when: Math.max(rt.blockAt, now + 500) });
    await applyRules(s, rt);
  });
}
chrome.runtime.onInstalled.addListener(async d => {
  if (!(await chrome.storage.local.get("settings")).settings) await chrome.storage.local.set({ settings: K.DEFAULTS });
  if (d.reason === "install") chrome.runtime.openOptionsPage();
  init();
});
chrome.runtime.onStartup.addListener(init);
init().catch(() => {});
