(() => {
  "use strict";
  if (window.__streamWalletChatGPTLoaded) return;
  window.__streamWalletChatGPTLoaded = true;

  const css = document.createElement("style");
  css.textContent = `
    .mmgpt-launch{position:fixed;z-index:100900;inset:auto 18px 18px auto;border:1px solid #34527d;border-radius:999px;background:#10213d;color:#fff;padding:11px 16px;font:700 13px Cairo,Arial,sans-serif;box-shadow:0 8px 28px #0008;cursor:pointer}
    .mmgpt-panel{position:fixed;z-index:100901;inset:auto 16px 78px auto;width:min(390px,calc(100vw - 24px));height:min(570px,calc(100dvh - 110px));display:none;flex-direction:column;overflow:hidden;background:#0f1a33;color:#e8eefc;border:1px solid #29436b;border-radius:18px;box-shadow:0 18px 55px #000b;font:14px/1.6 Cairo,Arial,sans-serif}
    .mmgpt-panel.open{display:flex}.mmgpt-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;background:#0b1428;border-bottom:1px solid #29436b}
    .mmgpt-head strong{font-size:14px}.mmgpt-head small{display:block;color:#9fb0d0;font-size:11px}
    .mmgpt-close{border:1px solid #40577e;border-radius:9px;background:transparent;color:#fff;padding:5px 9px;cursor:pointer}
    .mmgpt-log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
    .mmgpt-msg{max-width:94%;white-space:pre-wrap;overflow-wrap:anywhere;padding:9px 11px;border-radius:12px;background:#172746;border:1px solid #29436b}
    .mmgpt-msg.user{align-self:flex-start;background:#18345b}.mmgpt-msg.assistant{align-self:flex-end}
    .mmgpt-status{color:#9fb0d0;font-size:11px;padding:0 12px 6px;min-height:18px}
    .mmgpt-form{padding:10px;border-top:1px solid #29436b;display:flex;gap:7px;background:#0b1428}
    .mmgpt-input{min-width:0;flex:1;resize:none;max-height:110px;border:1px solid #40577e;border-radius:10px;background:#07101e;color:#fff;padding:9px;font:13px/1.5 Cairo,Arial,sans-serif}
    .mmgpt-send{border:0;border-radius:10px;background:#1877f2;color:#fff;padding:0 13px;font:700 12px Cairo,Arial,sans-serif;cursor:pointer}
    .mmgpt-send:disabled{opacity:.5;cursor:wait}
    @media(max-width:520px){.mmgpt-panel{inset:auto 8px 72px 8px;width:auto;height:min(70dvh,570px)}.mmgpt-launch{inset:auto 12px 12px auto}}
  `;
  document.head.appendChild(css);

  const launch = document.createElement("button");
  launch.className = "mmgpt-launch";
  launch.type = "button";
  launch.textContent = "✦ ChatGPT";
  launch.setAttribute("aria-expanded", "false");
  launch.setAttribute("aria-label", "فتح مساعد ChatGPT في Stream Wallet");

  const panel = document.createElement("section");
  panel.className = "mmgpt-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "مساعد ChatGPT");
  panel.innerHTML = `
    <header class="mmgpt-head"><div><strong>ChatGPT · Stream Wallet</strong><small>مساعد الموقع والمحفظة والدعم الفني</small></div><button class="mmgpt-close" type="button" aria-label="إغلاق">إغلاق</button></header>
    <div class="mmgpt-log" aria-live="polite"><div class="mmgpt-msg assistant">أهلاً بك. اسألني عن Stream Wallet أو Stream Sales أو الدعم الفني. لا ترسل كلمات مرور أو بيانات بطاقات أو مفاتيح سرية.</div></div>
    <div class="mmgpt-status" role="status">جارٍ التحقق من تفعيل خدمة ChatGPT…</div>
    <form class="mmgpt-form"><textarea class="mmgpt-input" rows="2" maxlength="7000" placeholder="اكتب رسالتك…" aria-label="رسالتك إلى ChatGPT"></textarea><button class="mmgpt-send" type="submit">إرسال</button></form>
  `;
  document.body.append(launch, panel);

  const log = panel.querySelector(".mmgpt-log");
  const status = panel.querySelector(".mmgpt-status");
  const form = panel.querySelector("form");
  const input = panel.querySelector("textarea");
  const send = panel.querySelector(".mmgpt-send");
  const close = panel.querySelector(".mmgpt-close");
  const history = [];

  function addMessage(role, text) {
    const item = document.createElement("div");
    item.className = "mmgpt-msg " + role;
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

  fetch("/api/openai", { method: "GET", headers: { "Accept": "application/json" }, cache: "no-store" })
    .then(r => r.ok ? r.json() : Promise.reject(new Error("تعذر فحص حالة الخدمة")))
    .then(data => {
      status.textContent = data.configured
        ? "متصل بالخادم · اكتب سؤالك"
        : "الواجهة جاهزة، لكن يلزم إضافة OPENAI_API_KEY في أسرار Cloudflare لتفعيل الردود.";
    })
    .catch(() => { status.textContent = "تعذر التحقق من الخدمة. تأكد من نشر وظائف Cloudflare Pages."; });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const prompt = input.value.trim();
    if (!prompt || send.disabled) return;
    addMessage("user", prompt);
    input.value = "";
    send.disabled = true;
    status.textContent = "ChatGPT يكتب الرد…";
    try {
      const response = await fetch("/api/openai", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ prompt: prompt, maxOutputTokens: 1800 })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذر الحصول على رد من ChatGPT.");
      if (typeof data.text !== "string" || !data.text.trim()) throw new Error("لم يصل رد نصي من ChatGPT.");
      addMessage("assistant", data.text.trim());
      status.textContent = "تم استلام الرد";
    } catch (error) {
      addMessage("assistant", error.message || "حدث خطأ أثناء الاتصال.");
      status.textContent = "تعذر إكمال الطلب";
    } finally {
      send.disabled = false;
      input.focus();
    }
  });
})();
