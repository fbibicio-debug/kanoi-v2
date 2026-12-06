const $ = i => document.getElementById(i);
let S = null, t = null;
const lines = v => v.split("\n").map(x => x.trim()).filter(Boolean);

function save() {
  clearTimeout(t);
  t = setTimeout(async () => {
    S.on = $("on").checked;
    S.every = Math.max(1, +$("every").value || 20);
    S.dl = $("dl").checked; S.ds = $("ds").value || "06:00"; S.de = $("de").value || "10:00";
    S.sites = lines($("sites").value);
    S.tasks = lines($("tasks").value);
    S.snoozeMin = Math.max(1, +$("snoozeMin").value || 10);
    S.dismissMin = Math.max(1, +$("dismissMin").value || 5);
    S.blockMin = Math.max(1, +$("blockMin").value || 5);
    document.querySelectorAll("#wins .w").forEach((el, i) => {
      const [a, b] = el.querySelectorAll("input");
      if (S.wins[i]) { S.wins[i].a = a.value || "20:00"; S.wins[i].b = b.value || "23:00"; }
    });
    await chrome.storage.local.set({ settings: S });
    $("saved").classList.add("show"); setTimeout(() => $("saved").classList.remove("show"), 900);
  }, 250);
}
function renderWins() {
  $("wins").innerHTML = "";
  S.wins.forEach((w, i) => {
    const d = document.createElement("div"); d.className = "row w";
    d.innerHTML = `das <input type="time" value="${w.a}"> até <input type="time" value="${w.b}"> <button class="x" title="Remover">✕</button>`;
    d.querySelector("button").onclick = () => { S.wins.splice(i, 1); renderWins(); save(); };
    d.querySelectorAll("input").forEach(x => x.addEventListener("change", save));
    $("wins").appendChild(d);
  });
}
(async () => {
  const { settings } = await chrome.storage.local.get("settings");
  S = Object.assign({}, K.DEFAULTS, settings || {});
  S.wins = (S.wins || []).map(w => ({ ...w }));
  $("on").checked = S.on; $("every").value = S.every;
  $("dl").checked = S.dl; $("ds").value = S.ds; $("de").value = S.de;
  $("sites").value = S.sites.join("\n"); $("tasks").value = (S.tasks || []).join("\n");
  $("snoozeMin").value = S.snoozeMin; $("dismissMin").value = S.dismissMin; $("blockMin").value = S.blockMin;
  renderWins();
  ["on", "every", "dl", "ds", "de", "sites", "tasks", "snoozeMin", "dismissMin", "blockMin"].forEach(id => $(id).addEventListener("input", save));
  $("aw").onclick = () => { S.wins.push({ a: "21:00", b: "23:00" }); renderWins(); save(); };
})();
