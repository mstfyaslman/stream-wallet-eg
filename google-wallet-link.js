(() => {
  "use strict";
  if (document.getElementById("stream-google-wallet-entry")) return;

  const entry = document.createElement("section");
  entry.id = "stream-google-wallet-entry";
  entry.dir = "rtl";
  entry.setAttribute("aria-labelledby", "stream-google-wallet-title");
  entry.style.cssText = "margin:16px auto;padding:15px;border:1px solid #743044;border-radius:14px;background:linear-gradient(125deg,#0f1a33,#211321);color:#e8eefc;max-width:760px;font-family:Arial,sans-serif;line-height:1.8";
  const title = document.createElement("h2");
  title.id = "stream-google-wallet-title";
  title.textContent = "Google Wallet";
  title.style.cssText = "margin:0 0 6px;font-size:19px;color:#fff";
  const note = document.createElement("p");
  note.textContent = "افتح محفظة Google الرسمية لإدارة البطاقات والتذاكر والتصاريح المدعومة على حسابك. ستُفتح في التطبيق إذا كان جهازك يوجّه الرابط إليه، وإلا ستُفتح صفحة Google Wallet الرسمية.";
  note.style.cssText = "margin:0 0 12px;color:#b9c7df;font-size:13px";
  const link = document.createElement("a");
  link.href = "https://wallet.google.com/";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "فتح Google Wallet ↗";
  link.setAttribute("aria-label", "فتح موقع Google Wallet الرسمي أو التطبيق إذا كان مثبتًا");
  link.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 18px;border-radius:10px;background:#174f91;border:1px solid #4d83c1;color:#fff;text-decoration:none;font-weight:700";
  const install = document.createElement("a");
  install.href = "https://play.google.com/store/apps/details?id=com.google.android.apps.walletnfcrel";
  install.target = "_blank";
  install.rel = "noopener noreferrer";
  install.textContent = "صفحة التطبيق على Google Play";
  install.style.cssText = "display:inline-block;margin-inline-start:12px;color:#c8dcff;font-size:12px";
  const foot = document.createElement("p");
  foot.textContent = "ملاحظة لمصر: التطبيق متاح لحفظ بعض العناصر المدعومة، لكن الدفع اللاتلامسي عبر Google Wallet غير متاح حاليًا. هذا الرابط لا يضيف بطاقة دفع إلى Google Wallet ولا يفعّل التحصيل داخل Stream.";
  foot.style.cssText = "margin:10px 0 0;color:#e6b9c4;font-size:11px";
  entry.append(title, note, link, install, foot);

  const walletCard = document.querySelector("main.wallet");
  const hero = document.querySelector(".hero");
  const main = document.querySelector("main");
  if (walletCard) {
    const links = walletCard.querySelector(".links");
    (links || walletCard.querySelector("h1") || walletCard).insertAdjacentElement(links ? "afterend" : "afterend", entry);
  } else if (hero) {
    hero.insertAdjacentElement("afterend", entry);
  } else if (main) {
    main.insertBefore(entry, main.firstChild);
  } else {
    document.body.insertBefore(entry, document.body.firstChild);
  }
})();