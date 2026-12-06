// Código compartilhado entre o fundo (background), as páginas e os testes.
const K = {
  DEFAULTS: {
    on: true,
    every: 20,                                   // avisar a cada X min de uso
    wins: [{ a: "20:00", b: "23:00" }],          // horários de doomscrolling
    dl: true, ds: "06:00", de: "10:00",          // Dopamine loading (manhã)
    sites: ["tiktok.com", "instagram.com", "facebook.com", "x.com", "twitter.com", "reddit.com", "kwai.com", "youtube.com/shorts"],
    tasks: [],                                   // "coisas para fazer no lugar"
    snoozeMin: 10, dismissMin: 5, blockMin: 5
  },
  RT0: { usedMs: 0, lastPromptAt: 0, lastTickAt: 0, lastWatch: false, blockAt: 0, blockUntil: 0, finalAt: 0, promptOpenAt: 0, promptTabId: null, kind: "doom" },
  SUG: {
    dopa: ["Beber um copo de água", "Arrumar a cama", "Alongar por 5 minutos", "Respirar fundo por 2 minutos", "Escrever as 3 prioridades do dia", "Dar uma caminhada curta", "Ler algumas páginas de um livro", "Tomar um pouco de sol"],
    doom: ["Levantar e esticar o corpo", "Beber água", "Ler algumas páginas de um livro", "Desenhar ou rabiscar algo", "Organizar a mesa", "Ouvir uma música sem tela", "Escrever uma ideia no papel", "Dar uma volta de 5 minutos"]
  },
  MSG: {
    dopa: ["Bom dia! Deixa o prazer fácil pra mais tarde, tá? Bora fazer algo mais tranquilo?", "Ei, ainda é cedo pra rede social e vídeo curto. Seu cérebro agradece se você esperar um pouquinho.", "Psiu! De manhã o ritmo é calmo. Que tal uma dessas aqui?"],
    doom: ["Ei, faz um tempinho que você tá rolando a tela, né? Que tal uma pausa?", "Será que esse scroll tá te fazendo bem? Olha o que dá pra fazer no lugar.", "Opa, acho que já deu de rolar a tela por agora. Bora trocar por algo legal?"]
  },
  FINAL: "Isso mesmo? Só estou fazendo o que você me pediu.",

  mins(h) { const [a, b] = String(h || "0:0").split(":"); return +a * 60 + +b; },
  inWin(n, a, b) { a = K.mins(a); b = K.mins(b); return a <= b ? n >= a && n < b : n >= a || n < b; },
  windowKind(s, d) {
    const n = d.getHours() * 60 + d.getMinutes();
    if (s.dl && K.inWin(n, s.ds, s.de)) return "dopa";
    if ((s.wins || []).some(w => K.inWin(n, w.a, w.b))) return "doom";
    return null;
  },
  // "https://www.TikTok.com/foo" -> {host:"tiktok.com", path:""}; "youtube.com/shorts" -> {host:"youtube.com", path:"/shorts"}
  normSite(raw) {
    let s = String(raw || "").trim().toLowerCase();
    if (!s) return null;
    s = s.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
    if (!s) return null;
    const i = s.indexOf("/");
    const host = i < 0 ? s : s.slice(0, i), path = i < 0 ? "" : s.slice(i);
    if (!/^[a-z0-9.-]+$/.test(host)) return null;
    return { host, path };
  },
  parseSites(list) { return (list || []).map(K.normSite).filter(Boolean); },
  matchUrl(url, sites) {
    try {
      const u = new URL(url);
      if (!/^https?:$/.test(u.protocol)) return false;
      const h = u.hostname.toLowerCase(), p = u.pathname.toLowerCase();
      return sites.some(s => (h === s.host || h.endsWith("." + s.host)) && (!s.path || p === s.path || p.startsWith(s.path + "/")));
    } catch (e) { return false; }
  },
  regexFor(s) {
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return "^(https?://([^/?#]*\\.)?" + esc(s.host) + "(:[0-9]+)?" + esc(s.path) + "([/?#].*)?)$";
  }
};
