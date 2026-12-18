import { DEFAULT_DATA } from "./default-data.js";
import { SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured } from "./config.js";

const $ = (selector) => document.querySelector(selector);
const esc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const safeHref = (value = "") => /^(https:\/\/|http:\/\/|data:(application\/pdf|image\/))/i.test(String(value)) ? String(value) : "#";
let data = structuredClone(DEFAULT_DATA);
let supabase = null;
let adminUser = null;
let pendingPhotoFile = null;

function toast(message) {
  const element = $("#adminToast");
  element.textContent = message;
  element.classList.add("show");
  window.setTimeout(() => element.classList.remove("show"), 3000);
}
function showMessage(selector, message, isError = false) {
  const el = $(selector);
  if (!el) return;
  el.textContent = message;
  el.style.color = isError ? "#a64e4e" : "#59796e";
}
function mergeData(value) {
  return { ...structuredClone(DEFAULT_DATA), ...(value && typeof value === "object" ? value : {}) };
}
function localData() {
  try {
    const saved = localStorage.getItem("zahraLawContent");
    return saved ? mergeData(JSON.parse(saved)) : structuredClone(DEFAULT_DATA);
  } catch { return structuredClone(DEFAULT_DATA); }
}
function setModeStatus(online) {
  const status = $("#connectionStatus");
  if (online) {
    status.innerHTML = "<i></i> اتصال امن آنلاین";
    status.style.background = "#e6eee7";
    status.style.color = "#53705f";
  } else {
    status.innerHTML = "<i></i> پیش‌نمایش محلی";
    status.style.background = "#fbf0d9";
    status.style.color = "#795b2e";
    status.querySelector("i").style.background = "#c99d50";
  }
}
function showTab(tab) {
  document.querySelectorAll(".side-nav button").forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
  document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.dataset.panel === tab));
  const titles = { experiences: "تجربه‌های وکالت", chat: "پیام‌ها و گفت‌وگو", overview: "نمای کلی", profile: "معرفی وکیل", services: "خدمات حقوقی", documents: "مدارک و فایل‌ها", price: "هزینه مشاوره", requests: "درخواست‌های مشاوره" };
  $("#pageTitle").textContent = titles[tab] || "مدیریت";
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function updateStats() {
  $("#statServices").textContent = (data.services || []).length;
  $("#statDocuments").textContent = (data.documents || []).length;
  $("#statExperience").textContent = data.experience || "—";
  $("#statRequests").textContent = $("#requestBadge").textContent || "۰";
  $("#serviceCount").textContent = `${(data.services || []).length} خدمت`;
  $("#documentCount").textContent = `${(data.documents || []).length} فایل`;
  $("#pricePreviewValue").textContent = data.consultationPrice || "تماس بگیرید";
}

async function persistData(successSelector = null) {
  if (supabase && adminUser) {
    const { error } = await supabase.from("site_content").update({ content: data, updated_at: new Date().toISOString() }).eq("id", "main");
    if (error) throw error;
  } else {
    try { localStorage.setItem("zahraLawContent", JSON.stringify(data)); }
    catch (error) { throw new Error("فضای ذخیره‌سازی مرورگر کافی نیست. حجم عکس یا فایل را کم کنید یا پنل آنلاین را فعال کنید."); }
  }
  updateStats();
  if (successSelector) showMessage(successSelector, supabase ? "تغییرات در سایت ذخیره شد." : "در این مرورگر ذخیره شد؛ برای عموم منتشر نشده است.");
}

function fillProfile() {
  const form = $("#profileForm");
  for (const [key, value] of Object.entries(data)) {
    if (form.elements[key]) form.elements[key].value = value ?? "";
  }
  renderPhoto();
}
function renderPhoto() {
  const preview = $("#photoPreview");
  if (data.photoUrl) preview.innerHTML = `<img src="${esc(data.photoUrl)}" alt="پیش‌نمایش تصویر">`;
  else preview.textContent = "ز پ";
}
function renderServiceEditor() {
  const list = $("#serviceEditorList");
  list.innerHTML = (data.services || []).map((item, index) => `
    <div class="service-edit-row" data-index="${index}">
      <label>عنوان<input data-service-field="title" value="${esc(item.title)}" maxlength="70"></label>
      <label>توضیح<textarea data-service-field="description" rows="2" maxlength="240">${esc(item.description)}</textarea></label>
      <button type="button" class="remove-item" data-remove-service="${index}" aria-label="حذف خدمت">×</button>
    </div>`).join("") || `<div class="empty-state">هنوز خدمتی ثبت نشده است.</div>`;
}
function renderDocumentsEditor() {
  const list = $("#documentEditorList");
  list.innerHTML = (data.documents || []).map((doc, index) => `
    <div class="document-edit-row"><span>▤</span><div><b>${esc(doc.title || "مدرک")}</b><small>${esc(doc.description || doc.fileName || "")}</small></div><a href="${esc(safeHref(doc.url))}" target="_blank" rel="noopener" aria-label="مشاهده">↗</a><button type="button" data-remove-document="${index}">حذف</button></div>`).join("") || `<div class="empty-state">فایلی برای نمایش وجود ندارد.</div>`;
}
function populateForms() {
  fillProfile();
  renderServiceEditor();
  renderDocumentsEditor();
  $("#priceForm").elements.consultationPrice.value = data.consultationPrice || "";
  $("#priceForm").elements.consultationNote.value = data.consultationNote || "";
  updateStats();
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("خواندن فایل با خطا روبه‌رو شد."));
    reader.readAsDataURL(file);
  });
}
function safeFileName(fileName) {
  return String(fileName).normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-").slice(-90) || "upload";
}
async function uploadToStorage(file, folder) {
  const path = `${folder}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await supabase.storage.from("law-documents").upload(path, file, { upsert: false, contentType: file.type || "application/octet-stream" });
  if (error) throw error;
  const { data: urlData } = supabase.storage.from("law-documents").getPublicUrl(path);
  return { url: urlData.publicUrl, path };
}

async function handlePhoto(file) {
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast("فقط تصویر JPG، PNG یا WebP پذیرفته می‌شود."); return; }
  if (file.size > 3 * 1024 * 1024) { toast("حجم تصویر باید کمتر از ۳ مگابایت باشد."); return; }
  pendingPhotoFile = file;
  try {
    if (supabase) {
      const uploaded = await uploadToStorage(file, "profiles");
      data.photoUrl = uploaded.url;
      data.photoPath = uploaded.path;
    } else {
      data.photoUrl = await fileToDataUrl(file);
      data.photoPath = "";
    }
    await persistData("#profileMessage");
    renderPhoto();
    toast("تصویر به‌روزرسانی شد.");
  } catch (error) { toast(error.message || "ذخیره تصویر موفق نبود."); }
  finally { pendingPhotoFile = null; $("#photoFile").value = ""; }
}

async function addDocument(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const file = $("#documentFile").files[0];
  if (!file) { showMessage("#documentMessage", "ابتدا یک فایل انتخاب کنید.", true); return; }
  if (file.size > 5 * 1024 * 1024) { showMessage("#documentMessage", "حجم فایل باید کمتر از ۵ مگابایت باشد.", true); return; }
  const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) { showMessage("#documentMessage", "نوع فایل مجاز نیست.", true); return; }
  const title = String(form.elements.title.value).trim();
  const description = String(form.elements.description.value).trim();
  if (!title) return;
  const submit = form.querySelector("button[type=submit]");
  if (submit) submit.disabled = true;
  try {
    let url = ""; let path = "";
    if (supabase) {
      ({ url, path } = await uploadToStorage(file, "documents"));
    } else {
      if (file.size > 2 * 1024 * 1024) throw new Error("در حالت محلی حجم فایل باید حداکثر ۲ مگابایت باشد؛ برای فایل‌های بزرگ‌تر پنل آنلاین را فعال کنید.");
      url = await fileToDataUrl(file);
    }
    data.documents = [...(data.documents || []), { title, description, fileName: file.name, url, path }];
    await persistData("#documentMessage");
    renderDocumentsEditor();
    form.reset();
    $("#selectedFileName").textContent = "فایلی انتخاب نشده است";
    toast("مدرک اضافه شد.");
  } catch (error) { showMessage("#documentMessage", error.message || "بارگذاری فایل موفق نبود.", true); }
  finally { if (submit) submit.disabled = false; }
}

async function removeDocument(index) {
  const doc = data.documents[index];
  try {
    if (supabase && doc?.path) {
      const { error } = await supabase.storage.from("law-documents").remove([doc.path]);
      if (error) console.warn("Could not remove storage object:", error.message);
    }
    data.documents.splice(index, 1);
    await persistData();
    renderDocumentsEditor();
    toast("مدرک حذف شد.");
  } catch (error) { toast(error.message || "حذف انجام نشد."); }
}

function setupProfile() {
  $("#profileForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = ["lawyerName", "lawyerTitle", "experience", "phone", "city", "heroTitle", "heroText", "aboutLead", "aboutBody"];
    for (const field of fields) data[field] = String(form.elements[field].value || "").trim();
    try { await persistData("#profileMessage"); toast("اطلاعات معرفی ذخیره شد."); }
    catch (error) { showMessage("#profileMessage", error.message, true); }
  });
  $("#photoFile").addEventListener("change", (event) => handlePhoto(event.target.files[0]));
  $("#removePhoto").addEventListener("click", async () => {
    try {
      if (supabase && data.photoPath) {
        const { error } = await supabase.storage.from("law-documents").remove([data.photoPath]);
        if (error) console.warn(error.message);
      }
      data.photoUrl = ""; data.photoPath = "";
      await persistData("#profileMessage");
      renderPhoto(); toast("تصویر حذف شد.");
    } catch (error) { toast(error.message); }
  });
}

function setupServices() {
  $("#serviceEditorList").addEventListener("input", (event) => {
    const target = event.target.closest("[data-service-field]");
    if (!target) return;
    const row = target.closest("[data-index]");
    const index = Number(row.dataset.index);
    data.services[index][target.dataset.serviceField] = target.value;
  });
  $("#serviceEditorList").addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove-service]");
    if (!remove) return;
    data.services.splice(Number(remove.dataset.removeService), 1);
    renderServiceEditor(); updateStats();
  });
  $("#addServiceBtn").addEventListener("click", () => {
    const title = $("#newServiceTitle").value.trim();
    const description = $("#newServiceDescription").value.trim();
    if (!title || !description) { toast("عنوان و توضیح خدمت را وارد کنید."); return; }
    data.services.push({ title, description });
    $("#newServiceTitle").value = ""; $("#newServiceDescription").value = "";
    renderServiceEditor(); updateStats();
  });
  $("#saveServicesBtn").addEventListener("click", async () => {
    try { await persistData("#servicesMessage"); toast("خدمات ذخیره شد."); }
    catch (error) { showMessage("#servicesMessage", error.message, true); }
  });
}

function setupDocuments() {
  $("#documentForm").addEventListener("submit", addDocument);
  $("#documentFile").addEventListener("change", (event) => { $("#selectedFileName").textContent = event.target.files[0]?.name || "فایلی انتخاب نشده است"; });
  $("#documentEditorList").addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove-document]");
    if (remove) removeDocument(Number(remove.dataset.removeDocument));
  });
}

function setupPrice() {
  $("#priceForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    data.consultationPrice = String(event.currentTarget.elements.consultationPrice.value).trim() || "تماس بگیرید";
    data.consultationNote = String(event.currentTarget.elements.consultationNote.value).trim();
    try { await persistData("#priceMessage"); updateStats(); toast("تعرفه مشاوره ذخیره شد."); }
    catch (error) { showMessage("#priceMessage", error.message, true); }
  });
  $("#priceForm").elements.consultationPrice.addEventListener("input", (event) => { $("#pricePreviewValue").textContent = event.target.value || "تماس بگیرید"; });
}

async function loadRequests() {
  const list = $("#requestsList");
  if (!supabase || !adminUser) {
    list.innerHTML = `<div class="empty-state">در حالت پیش‌نمایش، درخواست‌ها از طریق واتساپ ارسال می‌شوند و در این پنل ذخیره نمی‌شوند. با فعال‌سازی پایگاه داده، درخواست‌های آنلاین اینجا نمایش داده می‌شوند.</div>`;
    $("#requestBadge").textContent = "۰"; updateStats(); return;
  }
  list.innerHTML = `<div class="empty-state">در حال دریافت درخواست‌ها…</div>`;
  try {
    const { data: rows, error } = await supabase.from("appointments").select("id,name,phone,topic,message,status,created_at").order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    $("#requestBadge").textContent = String(rows.length);
    updateStats();
    list.innerHTML = rows.length ? rows.map((row) => {
      const date = row.created_at ? new Date(row.created_at).toLocaleString("fa-IR") : "";
      const contacted = row.status === "contacted";
      return `<article class="request-card"><div><h4>${esc(row.name)} <span class="request-status ${contacted ? "contacted" : ""}">${contacted ? "پیگیری شد" : "جدید"}</span></h4><p>موضوع: ${esc(row.topic)} · ${esc(row.message || "بدون توضیح")}</p><small>${esc(date)}</small></div><a href="tel:${esc(row.phone)}">${esc(row.phone)}</a><button type="button" data-mark-contacted="${esc(row.id)}" ${contacted ? "disabled" : ""}>${contacted ? "انجام شد" : "علامت‌گذاری پیگیری"}</button></article>`;
    }).join("") : `<div class="empty-state">هنوز درخواستی ثبت نشده است.</div>`;
  } catch (error) {
    list.innerHTML = `<div class="empty-state">دریافت درخواست‌ها انجام نشد: ${esc(error.message)}</div>`;
  }
}

function setupRequests() {
  $("#refreshRequests").addEventListener("click", loadRequests);
  $("#requestsList").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-mark-contacted]");
    if (!button || !supabase) return;
    const { error } = await supabase.from("appointments").update({ status: "contacted" }).eq("id", button.dataset.markContacted);
    if (error) toast("به‌روزرسانی وضعیت انجام نشد."); else { toast("وضعیت درخواست تغییر کرد."); loadRequests(); }
  });
}

function exportJson() {
  const content = JSON.stringify(data, null, 2);
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = "site-content.json"; anchor.click();
  URL.revokeObjectURL(url);
  toast("فایل پشتیبان آماده شد.");
}
async function importJson(file) {
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("ساختار فایل معتبر نیست.");
    data = mergeData(parsed);
    await persistData();
    populateForms();
    toast("اطلاعات بازیابی شد.");
  } catch (error) { toast(error.message || "خواندن فایل انجام نشد."); }
}

function setupNavigation() {
  $("#sideNav").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-tab]");
    if (button) showTab(button.dataset.tab);
  });
  document.querySelectorAll("[data-goto]").forEach((button) => button.addEventListener("click", () => showTab(button.dataset.goto)));
  $("#exportDataBtn").addEventListener("click", exportJson);
  $("#importDataFile").addEventListener("change", (event) => { if (event.target.files[0]) importJson(event.target.files[0]); event.target.value = ""; });
}

async function isAuthorized(user) {
  const { data: row, error } = await supabase.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return !error && Boolean(row);
}
function showDashboard() {
  $("#loginCard").hidden = true;
  $("#dashboard").hidden = false;
  $("#logoutBtn").hidden = !supabase;
  $("#previewNotice").hidden = Boolean(supabase);
  $("#setupNotice").hidden = true;
  populateForms();
  loadRequests();
}
async function remoteLogin(email, password) {
  const { data: login, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!(await isAuthorized(login.user))) {
    await supabase.auth.signOut();
    throw new Error("این حساب در فهرست مدیران مجاز نیست.");
  }
  adminUser = login.user;
  const { data: row, error: loadError } = await supabase.from("site_content").select("content").eq("id", "main").single();
  if (loadError) throw loadError;
  data = mergeData(row.content);
  showDashboard();
  setModeStatus(true);
}

async function init() {
  setupNavigation(); setupProfile(); setupServices(); setupDocuments(); setupPrice(); setupRequests();
  if (!isSupabaseConfigured) {
    data = localData();
    setModeStatus(false);
    $("#previewNotice").hidden = false;
    $("#setupNotice").hidden = false;
    showDashboard();
    return;
  }
  $("#previewNotice").hidden = true;
  $("#setupNotice").hidden = true;
  $("#dashboard").hidden = true;
  $("#loginCard").hidden = false;
  $("#logoutBtn").hidden = true;
  setModeStatus(false);
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    window.zSupabase = supabase;
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      if (await isAuthorized(sessionData.session.user)) {
        adminUser = sessionData.session.user;
        const { data: row, error } = await supabase.from("site_content").select("content").eq("id", "main").single();
        if (error) throw error;
        data = mergeData(row.content);
        showDashboard(); setModeStatus(true);
      } else {
        await supabase.auth.signOut();
        $("#loginMessage").textContent = "حساب واردشده مجوز مدیریت ندارد.";
      }
    }
  } catch (error) {
    $("#loginMessage").textContent = `اتصال به سامانه ممکن نشد: ${error.message}`;
  }
  $("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    $("#loginMessage").textContent = "در حال بررسی اطلاعات…";
    try { await remoteLogin(form.elements.email.value.trim(), form.elements.password.value); }
    catch (error) { $("#loginMessage").textContent = error.message || "ورود انجام نشد."; }
    finally { button.disabled = false; }
  });
  $("#logoutBtn").addEventListener("click", async () => {
    await supabase.auth.signOut();
    adminUser = null;
    $("#dashboard").hidden = true; $("#loginCard").hidden = false; $("#logoutBtn").hidden = true;
    $("#loginMessage").textContent = "از حساب خارج شدید.";
    setModeStatus(false);
  });
}

init();
