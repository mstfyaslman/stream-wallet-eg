/* MyMusic x Nogoum FM 2 — independent radio integration.
 * Playback remains disabled until written permission and the official HTTPS stream URL are supplied.
 */
(function () {
  "use strict";
  if (document.getElementById("mymusic-nogoum-radio")) return;
  var config = window.MYMUSIC_RADIO_CONFIG || {
    stationName: "نجوم FM 2", authorized: false, streamUrl: "", stationWebsite: "",
    stationNote: "يُفعّل البث بعد موافقة المحطة واستلام رابط البث الرسمي المصرح باستخدامه.",
    myMusicAds: [], shoppingPartners: []
  };
  var root = document.createElement("section");
  root.id = "mymusic-nogoum-radio";
  root.dir = "rtl";
  root.setAttribute("aria-label", "راديو نجوم FM 2 داخل MyMusic");
  var style = document.createElement("style");
  style.textContent = "#mymusic-nogoum-radio{font-family:inherit;color:#f4f5f8;position:relative;z-index:30}#mymusic-nogoum-radio .mm-radio-launch{position:fixed;right:18px;bottom:18px;z-index:9998;border:1px solid #713044;background:#a51d35;color:#fff;border-radius:999px;padding:12px 17px;font:700 14px Arial,sans-serif;box-shadow:0 8px 28px #0009;cursor:pointer}#mymusic-nogoum-radio .mm-radio-panel{position:fixed;right:16px;bottom:76px;z-index:9999;width:min(365px,calc(100vw - 28px));max-height:min(78vh,650px);overflow:auto;background:#101622;border:1px solid #344056;border-radius:17px;padding:16px;box-shadow:0 18px 55px #000b;display:none}#mymusic-nogoum-radio .mm-radio-panel.open{display:block}#mymusic-nogoum-radio .mm-radio-head{display:flex;align-items:center;justify-content:space-between;gap:8px}#mymusic-nogoum-radio h2{font-size:18px;margin:0}#mymusic-nogoum-radio .mm-radio-muted{color:#aab4c5;font-size:12px;line-height:1.8;margin:8px 0}#mymusic-nogoum-radio .mm-radio-status{padding:10px 12px;background:#0a101a;border-right:3px solid #bd3650;border-radius:8px;font-size:12px;line-height:1.8;margin:12px 0}#mymusic-nogoum-radio .mm-radio-actions{display:flex;gap:8px;flex-wrap:wrap}#mymusic-nogoum-radio button{border:1px solid #6d2a3c;background:#a51d35;color:#fff;border-radius:9px;padding:9px 13px;font:700 13px Arial,sans-serif;cursor:pointer}#mymusic-nogoum-radio button:disabled{opacity:.45;cursor:not-allowed}#mymusic-nogoum-radio .mm-radio-close{background:#202b3c;border-color:#3a465a}#mymusic-nogoum-radio audio{width:100%;margin-top:12px}#mymusic-nogoum-radio .mm-radio-box{border:1px solid #29364a;background:#0b111b;border-radius:11px;padding:11px;margin-top:11px}#mymusic-nogoum-radio .mm-radio-box strong{font-size:13px}#mymusic-nogoum-radio .mm-radio-link{display:block;color:#ff9aaa;text-decoration:none;font-size:12px;padding-top:7px;overflow-wrap:anywhere}#mymusic-nogoum-radio .mm-radio-foot{font-size:11px;color:#8995a8;line-height:1.8;margin-top:12px}@media(max-width:480px){#mymusic-nogoum-radio .mm-radio-launch{right:12px;bottom:12px}#mymusic-nogoum-radio .mm-radio-panel{right:8px;bottom:66px}}";
  document.head.appendChild(style);
  var launch = document.createElement("button");
  launch.type = "button"; launch.className = "mm-radio-launch";
  launch.textContent = "♫ استمع إلى نجوم FM 2";
  var panel = document.createElement("div");
  panel.className = "mm-radio-panel"; panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false"); panel.setAttribute("aria-label", "مشغل نجوم FM 2");
  var head = document.createElement("div"); head.className = "mm-radio-head";
  var title = document.createElement("h2"); title.textContent = config.stationName || "نجوم FM 2";
  var close = document.createElement("button"); close.type = "button";
  close.className = "mm-radio-close"; close.textContent = "إغلاق";
  head.appendChild(title); head.appendChild(close);
  var intro = document.createElement("p"); intro.className = "mm-radio-muted";
  intro.textContent = "نافذة استماع مستقلة داخل مجلة MyMusic. يمكنك إبقاؤها مفتوحة أثناء تصفح أقسام المجلة.";
  var status = document.createElement("div"); status.className = "mm-radio-status";
  var stream = String(config.streamUrl || "").trim();
  var allowed = config.authorized === true && /^https:\/\//i.test(stream);
  status.textContent = allowed ? "البث الرسمي جاهز. اضغط تشغيل لبدء الاستماع." :
    String(config.stationNote || "البث غير مفعّل حالياً؛ ننتظر موافقة المحطة ورابط البث الرسمي المصرح به.");
  var actions = document.createElement("div"); actions.className = "mm-radio-actions";
  var play = document.createElement("button"); play.type = "button"; play.textContent = "تشغيل البث"; play.disabled = !allowed;
  var pause = document.createElement("button"); pause.type = "button"; pause.className = "mm-radio-close";
  pause.textContent = "إيقاف"; pause.disabled = true;
  actions.appendChild(play); actions.appendChild(pause);
  var audio = document.createElement("audio"); audio.controls = true; audio.preload = "none";
  audio.setAttribute("aria-label", "بث نجوم FM 2");
  var stationBox = document.createElement("div"); stationBox.className = "mm-radio-box";
  var stationTitle = document.createElement("strong"); stationTitle.textContent = "حقوق وإيرادات المحطة";
  var stationText = document.createElement("p"); stationText.className = "mm-radio-muted";
  stationText.textContent = "إيرادات بث نجوم FM 2 وإعلاناتها الإذاعية تخص المحطة، وفق الاتفاق المكتوب معها. لا تُضاف إعلانات MyMusic إلى صوت البث ولا يُقتطع منه أي مبلغ تلقائياً.";
  stationBox.appendChild(stationTitle); stationBox.appendChild(stationText);
  var myBox = document.createElement("div"); myBox.className = "mm-radio-box";
  var myTitle = document.createElement("strong"); myTitle.textContent = "مساحات MyMusic التجارية";
  var myText = document.createElement("p"); myText.className = "mm-radio-muted";
  myText.textContent = "إعلانات صفحات المجلة والرعايات الخاصة بها تخص MyMusic، وكذلك عمولات التسوق التي تنتج عن روابط شركاء معتمدين. لا توجد إعلانات أو روابط مدفوعة مفعّلة افتراضياً.";
  myBox.appendChild(myTitle); myBox.appendChild(myText);
  function addPartnerLinks(items, heading) {
    if (!Array.isArray(items) || !items.length) return;
    var box = document.createElement("div"); box.className = "mm-radio-box";
    var h = document.createElement("strong"); h.textContent = heading; box.appendChild(h);
    items.forEach(function (item) {
      if (!item || !item.url || !/^https:\/\//i.test(item.url)) return;
      var a = document.createElement("a"); a.className = "mm-radio-link"; a.href = item.url;
      a.target = "_blank"; a.rel = "sponsored nofollow noopener";
      a.textContent = String(item.label || "عرض من شريك MyMusic"); box.appendChild(a);
    });
    if (box.querySelector("a")) panel.appendChild(box);
  }
  var foot = document.createElement("p"); foot.className = "mm-radio-foot";
  foot.textContent = "هذه نافذة تكامل تجريبية. لا تعني وجود شراكة أو تصريح بث قائم. لا يبدأ التشغيل إلا بعد تفعيل التصريح وإضافة رابط البث الرسمي من المحطة.";
  panel.appendChild(head); panel.appendChild(intro); panel.appendChild(status);
  panel.appendChild(actions); panel.appendChild(audio); panel.appendChild(stationBox); panel.appendChild(myBox);
  addPartnerLinks(config.myMusicAds, "إعلانات ورعايات MyMusic");
  addPartnerLinks(config.shoppingPartners, "التسوق من شركاء MyMusic");
  panel.appendChild(foot); root.appendChild(launch); root.appendChild(panel); document.body.appendChild(root);
  function openPanel() { panel.classList.add("open"); launch.setAttribute("aria-expanded", "true"); }
  function closePanel() { panel.classList.remove("open"); launch.setAttribute("aria-expanded", "false"); }
  launch.addEventListener("click", function () { panel.classList.contains("open") ? closePanel() : openPanel(); });
  close.addEventListener("click", closePanel);
  play.addEventListener("click", function () {
    if (!allowed) return;
    if (!audio.src) audio.src = stream;
    audio.play().then(function () { status.textContent = "يتم تشغيل البث الرسمي لنجوم FM 2."; pause.disabled = false; })
      .catch(function () { status.textContent = "تعذر تشغيل البث. يرجى التحقق من رابط البث الرسمي وإعدادات المحطة."; });
  });
  pause.addEventListener("click", function () { audio.pause(); pause.disabled = true; status.textContent = "تم إيقاف الاستماع."; });
  audio.addEventListener("playing", function () { pause.disabled = false; });
  audio.addEventListener("pause", function () { pause.disabled = true; });
  audio.addEventListener("error", function () { status.textContent = "تعذر تحميل البث. قد يكون الرابط غير صحيح أو أن مصدر البث لا يسمح بالتشغيل من MyMusic."; });
})();