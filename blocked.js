// Tela de pausa: mostra a contagem e devolve você ao site quando acabar.
const raw = location.href.split("?u=")[1] || "";
const target = /^https?:\/\//i.test(raw) ? raw : "";
try { if (target) document.getElementById("site").textContent = "Bloqueado: " + new URL(target).hostname; } catch (e) {}
const bt = document.getElementById("bt");
let done = false;

function leave() {
  if (done) return; done = true; clearInterval(iv);
  bt.textContent = "0:00";
  if (target) location.replace(target);
  else document.getElementById("msg").textContent = "Pronto! Já pode voltar.";
}
async function loop() {
  const { rt } = await chrome.storage.local.get("rt");
  const left = ((rt && rt.blockUntil) || 0) - Date.now();
  if (left <= 0) return leave();
  const s = Math.ceil(left / 1000);
  bt.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
const iv = setInterval(loop, 500);
loop();
