const $ = i => document.getElementById(i);
const fmt = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
async function refresh() {
  const r = await chrome.runtime.sendMessage({ type: "kanoi-status" });
  $("on").checked = r.on;
  let t;
  if (r.blockLeft) t = "🔒 Pausa forçada: faltam " + fmt(r.blockLeft);
  else if (r.pending) t = "⏳ O bloqueio começa em " + fmt(r.pending);
  else if (!r.on) t = "Kanoi pausado.";
  else if (r.kind === "dopa") t = "☀️ Janela de Dopamine loading agora. Aviso rápido nos sites da lista.";
  else if (r.kind === "doom") t = "🌙 Janela de doomscrolling agora. Já usou " + Math.floor(r.usedMs / 60000) + " de " + r.every + " min.";
  else t = "Fora dos seus horários. Descansa! 😌";
  $("st").textContent = t;
}
$("on").onchange = async e => {
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({ settings: Object.assign({}, K.DEFAULTS, settings || {}, { on: e.target.checked }) });
  refresh();
};
$("test").onclick = async () => {
  const r = await chrome.runtime.sendMessage({ type: "kanoi-test" });
  $("msg").textContent = r.ok ? "" : r.why === "busy" ? "O Kanoi já está ocupado agora." : "Abra uma página de site (http/https) para testar.";
  if (r.ok) window.close();
};
$("opt").onclick = () => chrome.runtime.openOptionsPage();
refresh(); setInterval(refresh, 1000);
