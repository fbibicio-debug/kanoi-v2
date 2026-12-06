// Balão do Kanoi que aparece por cima do site. Injetado só quando há um aviso para mostrar.
(() => {
  if (window.__kanoiLoaded) return;
  window.__kanoiLoaded = true;
  let host = null, timer = null;
  const send = m => { try { chrome.runtime.sendMessage(m); } catch (e) {} };
  const remove = () => { clearTimeout(timer); if (host) { host.remove(); host = null; } };

  const CSS = `
  *{box-sizing:border-box}
  .cw{display:flex;flex-direction:column;align-items:flex-end;gap:24px;max-width:min(330px,calc(100vw - 32px));animation:pop .35s cubic-bezier(.3,1.6,.5,1);font-family:ui-rounded,"Baloo 2","Nunito","SF Pro Rounded",system-ui,sans-serif}
  @keyframes pop{from{transform:translateY(40px) scale(.8);opacity:0}to{transform:none;opacity:1}}
  .bub{position:relative;background:#fffdf9;color:#3b2518;border:3px solid #3b2518;border-radius:26px 26px 26px 10px;padding:12px 14px;box-shadow:4px 4px 0 rgba(59,37,24,.28)}
  .bub::before{content:"";position:absolute;right:30px;bottom:-21px;border-left:13px solid transparent;border-right:13px solid transparent;border-top:20px solid #3b2518}
  .bub::after{content:"";position:absolute;right:34px;bottom:-14px;border-left:9px solid transparent;border-right:9px solid transparent;border-top:15px solid #fffdf9}
  small{color:#b8651c;font-weight:700;font-size:13px}
  p{margin:2px 0 8px;font-weight:700;font-size:18px;line-height:1.25;color:#3b2518}
  ul{margin:0 0 10px;padding-left:18px;font-weight:500;font-size:16px;color:#3b2518}li{margin:3px 0}
  .b{display:flex;gap:6px;flex-wrap:wrap}
  button{background:#fff0e0;color:#3b2518;border:2px solid #3b2518;border-radius:12px;font-family:inherit;font-weight:700;font-size:14px;padding:7px 10px;cursor:pointer}
  button.p{background:#ff9a4d}
  .sq{width:56px;height:56px;margin-right:12px;background:#ffa24f;border-radius:12px;border:2px solid rgba(74,48,34,.35);position:relative;animation:bob 2.4s ease-in-out infinite;flex:none}
  .sq b{position:absolute;top:18px;width:8px;height:8px;border-radius:50%;background:#4a3022}.sq b:first-child{left:14px}.sq b:last-child{right:14px}
  .sq::after{content:"";position:absolute;left:19px;top:32px;width:14px;height:7px;border-bottom:2.5px solid #4a3022;border-radius:0 0 14px 14px}
  @keyframes bob{50%{transform:translateY(-6px)}}`;

  function render(p) {
    remove();
    let sure = false;
    host = document.createElement("div");
    host.id = "kanoi-overlay-host";
    host.style.cssText = "all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647;";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${CSS}</style><div class="cw"><div class="bub"><small>Kanoi</small><p id="kn-m"></p><ul id="kn-l"></ul>
      <div class="b" id="kn-b"><button class="p" id="kn-c1"></button><button id="kn-c2"></button><button id="kn-c3"></button></div></div>
      <div class="sq"><b></b><b></b></div></div>`;
    const $ = id => root.getElementById(id);
    const answer = choice => { send({ type: "kanoi-answer", choice }); remove(); };

    $("kn-m").textContent = p.msg;
    if (p.mode === "final") {
      $("kn-l").remove(); $("kn-b").hidden = true;
      timer = setTimeout(() => { send({ type: "kanoi-final-done" }); remove(); }, 4000);
    } else {
      p.items.forEach(t => { const li = document.createElement("li"); li.textContent = t; $("kn-l").appendChild(li); });
      const labels = () => {
        $("kn-c1").textContent = sure ? "Tá, você tem razão" : "Beleza, vou lá";
        $("kn-c2").textContent = "Me dá " + p.snoozeMin + " min";
        $("kn-c2").style.display = sure ? "none" : "";
        $("kn-c3").textContent = sure ? "Dispensar mesmo" : "Dispensar";
      };
      labels();
      $("kn-c1").onclick = () => answer("ok");
      $("kn-c2").onclick = () => answer("snooze");
      $("kn-c3").onclick = () => {
        if (p.kind === "doom" && !sure) {           // no doomscrolling o Kanoi pergunta uma vez antes
          sure = true; $("kn-m").textContent = "Tem certeza? Não acho que isso é bom..."; $("kn-l").innerHTML = ""; labels(); return;
        }
        answer("dismiss");
      };
    }
    (document.body || document.documentElement).appendChild(host);
  }

  chrome.runtime.onMessage.addListener(m => { if (m && m.type === "kanoi-show") render(m); });
})();
