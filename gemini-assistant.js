(() => {
  "use strict";
  if (window.__streamGeminiAssistantLoaded) return;
  window.__streamGeminiAssistantLoaded = true;

  const style = document.createElement("style");
  style.textContent = `
    .sw-gemini-launch{position:fixed;z-index:100900;inset:auto auto 18px 18px;border:1px solid #6b3044;border-radius:999px;background:#24101a;color:#fff;padding:11px 16px;font:700 13px Cairo,Arial,sans-serif;box-shadow:0 8px 28px #0008;cursor:pointer}
    .sw-gemini-panel{position:fixed;z-index:100901;inset:auto auto 78px 16px;width:min(390px,calc(100vw - 24px));height:min(570px,calc(100dvh - 110px));display:none;flex-direction:column;overflow:hidden;background:#101827;color:#e8eefc;border:1px solid #633044;border-radius:18px;box-shadow:0 18px 55px #000b;font:14px/1.6 Cairo,Arial,sans-serif}
    .sw-gemini-panel.open{display:flex}.sw-gemini-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;background:#190d15;border-bottom:1px solid #633044}
    .sw-gemini-head strong{font-size:14px}.sw-gemini-head small{display:block;color:#c4a7b2;font-size:11px}
    .sw-gemini-close{border:1px solid #704456;border-radius:9px;background:transparent;color:#fff;padding:5px 9px;cursor:pointer}
    .sw-gemini-log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
    .sw-gemini-msg{max-width:94%;white-space:pre-wrap;overflow-wrap:anywhere;padding:9px 11px;border-radius:12px;background:#172746;border:1px solid #29436b}
    .sw-gemini-msg.user{align-self:flex-start;background:#18345b}.sw-gemini-msg.assistant{align-self:flex-end}
    .sw-gemini-status{color:#c4a7b2;font-size:11px;padding:0 12px 6px;min-height:18px}
    .sw-gemini-form{padding:10px;border-top:1px solid #633044;display:flex;gap:7px;background:#190d15}
    .sw-gemini-input{min-width:0;flex:1;resize:none;max-height:110px;border:1px solid #704456;border-radius:10px;background:#07101e;color:#fff;padding:9px;font:13px/1.5 Cairo,Arial,sans-serif}
    .sw-gemini-send{border:0;border-radius:10px;background:#8d2948;color:#fff;padding:0 13px;font:700 12px Cairo,Arial,sans-serif;cursor:pointer}
    .sw-gemini-send:disabled{opacity:.5;cursor:wait}
    @media(max-width:520px){.sw-gemini-panel{inset:auto 8px 72px 8px;width:auto;height:min(70dvh,570px)}.sw-gemini-launch{inset:auto auto 12px 12px}}
  `;
  document.head.appendChild(style);

  const launch = document.createElement("button");
  launch.className = "sw-gemini-launch";
  launch.type = "button";
  launch.textContent = "✦ Gemini";
  launch.setAttribute("aria-expanded", "false");
  launch.setAttribute("aria-label", "فتح مساعد Gemini");

  const panel = document.createElement("section");
  panel.className = "sw-gemini-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "مساعد Gemini");
  panel.innerHTML = `
    <header class="sw-gemini-head"><div><strong>Gemini · Stream Wallet</strong><small>مساعد الذكاء الاصطناعي</small></div><button class="sw-gemini-close" type="button" aria-label="إغلاق">إغلاق</button></header>
    <div class="sw-gemini-log" aria-live="polite"><div class="sw-gemini-msg assistant">أهلاً بك. اسألني عن خدمات Stream Wallet أو Stream Sales. لا ترسل كلمات مرور أو بيانات بطاقات أو مفاتيح سرية.</div></div>
    <div class="sw-gemini-status" role="status">جاهز عند إرسال أول سؤال.</div>
    <form class="sw-gemini-form"><textarea class="sw-gemini-input" rows="2" maxlength="5000" placeholder="اكتب سؤالك…" aria-label="رسالتك إلى Gemini"></textarea><button class="sw-gemini-send" type="submit">إرسال</button></form>
  `;
  document.body.append(launch, panel);

  const log = panel.querySelector(".sw-gemini-log");
  const status = panel.querySelector(".sw-gemini-status");
  const form = panel.querySelector("form");
  const input = panel.querySelector("textarea");
  const send = panel.querySelector(".sw-gemini-send");
  const close = panel.querySelector(".sw-gemini-close");

  function addMessage(role, text) {
    const item = document.createElement("div");
    item.className = "sw-gemini-msg " + role;
    item.textContent = text;
    log.appendChild(item);
    log.scrollTop = log.scrollHeight;
  }
  function setOpen(open) {
    panel.classList.toggle("open", open);
    launch.setAttribute("aria-expanded", String(open));
    if (open) input.focus();
  }
  launch.addEventListener("click", () => setOpen(!panel.classList.contains("open")));
  close.addEventListener("click", () => setOpen(false));

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const prompt = input.value.trim();
    if (!prompt || send.disabled) return;
    addMessage("user", prompt);
    input.value = "";
    send.disabled = true;
    status.textContent = "Gemini يعالج سؤالك…";
    try {
      const response = await fetch("/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ prompt, maxOutputTokens: 1200 })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذر الحصول على رد من Gemini.");
      if (typeof data.text !== "string" || !data.text.trim()) throw new Error("لم يصل رد نصي من Gemini.");
      addMessage("assistant", data.text.trim());
      status.textContent = "تم استلام الرد من Gemini";
    } catch (error) {
      addMessage("assistant", error.message || "حدث خطأ أثناء الاتصال.");
      status.textContent = "تعذر إكمال الطلب";
    } finally {
      send.disabled = false;
      input.focus();
    }
  });
})();
