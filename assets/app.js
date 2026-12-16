import { DEFAULT_DATA } from "./default-data.js";
import { SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured } from "./config.js";

const $ = (selector) => document.querySelector(selector);
const esc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const cleanPhone = (value = "") => String(value).replace(/[^0-9+]/g, "");
const safeAssetUrl = (value = "", kind = "document") => {
  const url = String(value);
  if (/^https?:\/\//i.test(url)) return url;
  if (kind === "photo" && /^data:image\/(jpeg|png|webp);base64,/i.test(url)) return url;
  if (kind === "document" && /^(data:application\/pdf|data:image\/(jpeg|png|webp));base64,/i.test(url)) return url;
  return "";
};
const whatsappPhone = (value = "09148661251") => {
  let digits = String(value).replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `98${digits.slice(1)}`;
  if (!digits.startsWith("98")) digits = `98${digits}`;
  return digits;
};
let supabase = null;
let data = structuredClone(DEFAULT_DATA);

function toast(message) {
  const node = $("#siteToast");
  if (!node) return;
  node.textContent = message;
  node.classList.add("show");
  window.setTimeout(() => node.classList.remove("show"), 2800);
}


function setText(selector, value) {
  const element = $(selector);
  if (element) element.textContent = value ?? "";
}

function setPhoneLinks(phone) {
  const tel = cleanPhone(phone || DEFAULT_DATA.phone);
  const shown = String(phone || DEFAULT_DATA.phone).replace(/(\d{4})(\d{3})(\d{4})/, "$1 $2 $3");
  for (const selector of ["#heroCall", "#contactPhone", "#footerPhone"]) {
    const el = $(selector);
    if (el) { el.href = `tel:${tel}`; el.textContent = selector === "#heroCall" ? "⌕ تماس مستقیم" : shown; }
  }
  const wa = `https://wa.me/${whatsappPhone(phone || DEFAULT_DATA.phone)}`;
  for (const selector of ["#footerWhatsapp", "#chatWhatsapp"]) {
    const el = $(selector);
    if (el) el.href = wa;
  }
}

function renderServices(items = []) {
  const grid = $("#servicesGrid");
  if (!grid) return;
  const symbols = ["§", "◇", "⌑", "✧", "▤", "◎"];
  grid.innerHTML = items.length ? items.map((item, index) => `
    <article class="service-card" data-number="${String(index + 1).padStart(2, "0")}">
      <div class="service-icon">${symbols[index % symbols.length]}</div>
      <h3>${esc(item.title)}</h3><p>${esc(item.description)}</p>
      <div class="service-foot"><span>LEGAL SUPPORT</span><span>↙</span></div>
    </article>`).join("") : `<div class="empty-doc"><strong>خدماتی برای نمایش ثبت نشده است.</strong></div>`;
}

function renderDocuments(items = []) {
  const grid = $("#documentsGrid");
  if (!grid) return;
  if (!items.length) {
    grid.innerHTML = `<div class="empty-doc"><span>▤</span><strong>مدرکی هنوز منتشر نشده است</strong><small>پس از بارگذاری مدارک تأییدشده، این بخش به‌روزرسانی می‌شود.</small></div>`;
    return;
  }
  grid.innerHTML = items.map((item) => `
    <article class="document-card"><div class="doc-icon">▤</div><div><h3>${esc(item.title || "مدرک")}</h3><p>${esc(item.description || "")}</p><a href="${esc(safeAssetUrl(item.url, "document") || "#")}" target="_blank" rel="noopener">مشاهده مدرک ↗</a></div></article>
  `).join("");
}

function renderFaqs(items = []) {
  const list = $("#faqList");
  if (!list || !items.length) return;
  list.innerHTML = items.map((item) => `<details><summary>${esc(item.q)}<span>＋</span></summary><p>${esc(item.a)}</p></details>`).join("");
}

function render(dataToRender) {
  data = { ...structuredClone(DEFAULT_DATA), ...dataToRender };
  setText("#heroEyebrow", data.heroEyebrow || data.lawyerTitle);
  const title = $("#heroTitle");
  if (title) {
    const lines = String(data.heroTitle || "").split("؛");
    title.innerHTML = lines.length > 1 ? `${esc(lines[0])}؛<br><em>${esc(lines.slice(1).join("؛").trim())}</em>` : `<em>${esc(data.heroTitle)}</em>`;
  }
  setText("#heroText", data.heroText);
  setText("#experienceNumber", `${data.experience || "۵ سال"}`);
  setText("#factExperience", `${data.experience || "۵ سال"} سابقه`);
  setText("#lawyerName", data.lawyerName);
  setText("#lawyerTitle", data.lawyerTitle);
  setText("#aboutLead", data.aboutLead);
  setText("#aboutBody", data.aboutBody);
  setText("#feePrice", data.consultationPrice || "تماس بگیرید");
  setText("#feeNote", data.consultationNote || "برای اطلاع از هزینه و شیوه برگزاری مشاوره با دفتر تماس بگیرید.");
  setText("#footerLocation", data.city ? `نشانی/شهر: ${data.city}` : "برای هماهنگی زمان مشاوره تماس بگیرید.");
  const portrait = $("#heroPortrait");
  if (portrait) {
    portrait.innerHTML = safeAssetUrl(data.photoUrl, "photo")
      ? `<img class="portrait-image" src="${esc(safeAssetUrl(data.photoUrl, "photo"))}" alt="تصویر ${esc(data.lawyerName)}">`
      : `<div class="portrait-placeholder"><div class="portrait-halo"></div><svg viewBox="0 0 300 360" role="img" aria-label="جایگاه تصویر وکیل"><path d="M150 36c-40 0-67 31-67 78 0 30 12 57 30 70-35 15-65 41-77 83l-12 57h252l-12-57c-12-42-42-68-77-83 18-13 30-40 30-70 0-47-27-78-67-78Z" fill="#d5c3a4" opacity=".8"/><path d="M83 115c5-48 30-72 67-72s62 24 67 72c-24-17-44-26-67-26s-43 9-67 26Z" fill="#293b43"/><path d="M99 181c13 19 30 30 51 30s38-11 51-30c-6 55-22 81-51 81s-45-26-51-81Z" fill="#b58e70"/><path d="M55 324c12-63 45-94 95-94s83 31 95 94" fill="#263a43"/><path d="m126 232 24 37 24-37 18 92h-84Z" fill="#f4f0e8"/><path d="m147 269 3-9 3 9-3 15Z" fill="#c49c59"/></svg><span class="portrait-caption">تصویر وکیل از پنل مدیریت بارگذاری می‌شود</span></div>`;
  }
  setPhoneLinks(data.phone);
  renderServices(Array.isArray(data.services) ? data.services : []);
  renderDocuments(Array.isArray(data.documents) ? data.documents : []);
  renderFaqs(Array.isArray(data.faqs) ? data.faqs : []);
  document.title = `${data.lawyerName} | ${data.lawyerTitle}`;
}

async function initSupabase() {
  if (!isSupabaseConfigured) return;
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: row, error } = await supabase.from("site_content").select("content").eq("id", "main").maybeSingle();
    if (!error && row?.content) render(row.content);
    else if (error) console.warn("Could not load online site content:", error.message);
  } catch (error) {
    console.warn("Online features are not available:", error);
  }
}

function setupForm() {
  const form = $("#appointmentForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const request = {
      name: String(formData.get("name") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      topic: String(formData.get("topic") || "").trim(),
      message: String(formData.get("message") || "").trim(),
      status: "new"
    };
    if (!request.name || !request.phone || !request.topic) {
      $("#formFeedback").textContent = "لطفاً فیلدهای ضروری را تکمیل کنید.";
      return;
    }
    const feedback = $("#formFeedback");
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    submit.textContent = "در حال ثبت…";
    if (supabase) {
      try {
        const { error } = await supabase.from("appointments").insert(request);
        if (error) throw error;
        feedback.textContent = "درخواست شما ثبت شد. دفتر برای هماهنگی با شما تماس می‌گیرد.";
        toast("درخواست مشاوره ثبت شد.");
        form.reset();
      } catch (error) {
        console.error(error);
        feedback.textContent = "ثبت آنلاین در دسترس نیست؛ لطفاً از تماس یا واتساپ استفاده کنید.";
        openWhatsApp(request);
      }
    } else {
      feedback.textContent = "برای ارسال درخواست، پیام آماده‌شده در واتساپ باز می‌شود.";
      openWhatsApp(request);
    }
    submit.disabled = false;
    submit.innerHTML = 'ارسال درخواست <span>←</span>';
  });
}

function openWhatsApp(request) {
  const text = [
    "سلام، برای درخواست مشاوره حقوقی پیام می‌دهم.",
    `نام: ${request.name}`,
    `شماره تماس: ${request.phone}`,
    `موضوع: ${request.topic}`,
    request.message ? `توضیح کوتاه: ${request.message}` : ""
  ].filter(Boolean).join("\n");
  const url = `https://wa.me/${whatsappPhone(data.phone)}?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function setupChat() {
  const panel = $("#chatPanel");
  const launcher = $("#chatLauncher");
  const close = $("#chatClose");
  const messages = $("#chatMessages");
  const quick = $("#chatQuick");
  const answers = {
    consult: "برای ثبت درخواست، از بخش «درخواست مشاوره» فرم را تکمیل کنید یا مستقیماً تماس بگیرید.",
    fee: `هزینه مشاوره: ${data.consultationPrice || "برای اطلاع، لطفاً تماس بگیرید."} ${data.consultationNote || ""}`,
    docs: "لطفاً مدارک پرونده یا اطلاعات محرمانه را در این چت ارسال نکنید. درباره روش امن تحویل مدارک، با دفتر هماهنگ کنید.",
    human: "برای ارتباط مستقیم از دکمه واتساپ پایین این پنجره یا شماره تماس درج‌شده در سایت استفاده کنید."
  };
  function addBubble(text, type) {
    const bubble = document.createElement("div");
    bubble.className = `chat-bubble ${type}`;
    bubble.textContent = text;
    messages.appendChild(bubble);
    messages.scrollTop = messages.scrollHeight;
  }
  launcher.addEventListener("click", () => { panel.classList.add("open"); panel.setAttribute("aria-hidden", "false"); });
  close.addEventListener("click", () => { panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true"); });
  quick.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-answer]");
    if (!button) return;
    const key = button.dataset.answer;
    addBubble(button.textContent, "user");
    window.setTimeout(() => addBubble(answers[key], "bot"), 180);
  });
}

function setupNavigation() {
  const toggle = $("#menuToggle");
  const nav = $("#mainNav");
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); }
  });
  window.addEventListener("scroll", () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? (window.scrollY / max) * 100 : 0;
    $("#scrollProgress").style.width = `${progress}%`;
  }, { passive: true });
}

function setupReveal() {
  const nodes = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) { nodes.forEach((node) => node.classList.add("visible")); return; }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("visible"); observer.unobserve(entry.target); }
    });
  }, { threshold: .12 });
  nodes.forEach((node) => observer.observe(node));
}

async function main() {
  let publishedData = structuredClone(DEFAULT_DATA);
  try {
    const response = await fetch("./site-content.json", { cache: "no-store" });
    if (response.ok) publishedData = { ...publishedData, ...(await response.json()) };
  } catch (error) {
    console.info("Using built-in website content.", error);
  }
  render(publishedData);
  await initSupabase();
  setupForm();
  setupChat();
  setupNavigation();
  setupReveal();
  setText("#yearNow", new Date().getFullYear());
}

main();
