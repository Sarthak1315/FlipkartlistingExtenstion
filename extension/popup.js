(function () {
  "use strict";

  let state = {
    serverUrl: "https://autoflip.everonlab.in",
    user: null,
    sellerAccounts: [],
    activeAccountId: "",
    templates: [],
    scannedForm: null,
    lastAppliedTemplate: null,
  };

  const els = {
    connectionStatus: document.getElementById("connection-status"),
    authedActions: document.getElementById("authed-actions"),
    loginView: document.getElementById("login-view"),
    mainView: document.getElementById("main-view"),
    loginForm: document.getElementById("login-form"),
    loginError: document.getElementById("login-error"),
    serverUrl: document.getElementById("server-url"),
    loginEmail: document.getElementById("login-email"),
    loginPassword: document.getElementById("login-password"),
    btnLogin: document.getElementById("btn-login"),
    btnOpenWeb: document.getElementById("btn-open-web"),
    btnLogout: document.getElementById("btn-logout"),
    accountSelect: document.getElementById("seller-account-select"),
    statusBanner: document.getElementById("status-banner"),
    lookupIdInput: document.getElementById("lookup-id-input"),
    btnApplyById: document.getElementById("btn-apply-by-id"),
    btnRefreshTemplates: document.getElementById("btn-refresh-templates"),
    templateSearch: document.getElementById("template-search"),
    templatesList: document.getElementById("templates-list"),
    btnScanPage: document.getElementById("btn-scan-page"),
    capturePreview: document.getElementById("capture-preview"),
    captureCount: document.getElementById("capture-count"),
    captureCategory: document.getElementById("capture-category"),
    captureFieldsMini: document.getElementById("capture-fields-mini"),
    saveTplName: document.getElementById("save-tpl-name"),
    saveTplCode: document.getElementById("save-tpl-code"),
    btnSaveTemplate: document.getElementById("btn-save-template"),
    savedResult: document.getElementById("saved-result"),
    savedTplCode: document.getElementById("saved-tpl-code"),
    btnCopySavedCode: document.getElementById("btn-copy-saved-code"),
    logForm: document.getElementById("log-listing-form"),
    btnPrefillLog: document.getElementById("btn-prefill-log"),
    logTitle: document.getElementById("log-title"),
    logSku: document.getElementById("log-sku"),
    logFsn: document.getElementById("log-fsn"),
    logTplCode: document.getElementById("log-tpl-code"),
    logStatus: document.getElementById("log-status"),
    logMrp: document.getElementById("log-mrp"),
    logPrice: document.getElementById("log-price"),
    logStock: document.getElementById("log-stock"),
  };

  function sendBg(message) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, (res) => {
        resolve(res || { ok: false, error: "No response from background service worker." });
      });
    });
  }

  function showBanner(text, kind = "ok") {
    els.statusBanner.textContent = text;
    els.statusBanner.className = `alert ${kind}`;
    els.statusBanner.style.display = "block";
  }

  function hideBanner() {
    els.statusBanner.style.display = "none";
  }

  async function ensureContentScriptOnActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      throw new Error("No active browser tab found.");
    }
    try {
      const ping = await chrome.tabs.sendMessage(tab.id, { type: "PING" });
      if (ping && ping.ok) return tab.id;
    } catch {
      // Inject on demand if tab was opened before extension reload
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["lib/form-engine.js", "content.js"],
      });
      return tab.id;
    }
    return tab.id;
  }

  async function sendToActiveTab(message) {
    const tabId = await ensureContentScriptOnActiveTab();
    return chrome.tabs.sendMessage(tabId, message);
  }

  function populateAccounts() {
    els.accountSelect.innerHTML = `<option value="">All / Unassigned</option>`;
    for (const acc of state.sellerAccounts) {
      const opt = document.createElement("option");
      opt.value = acc.id;
      opt.textContent = acc.seller_id
        ? `${acc.account_name} (${acc.seller_id})`
        : acc.account_name;
      if (acc.id === state.activeAccountId) opt.selected = true;
      els.accountSelect.appendChild(opt);
    }
  }

  function renderTemplates(filterText = "") {
    const q = filterText.trim().toLowerCase();
    const list = state.templates.filter((t) => {
      if (state.activeAccountId && t.seller_account_id && t.seller_account_id !== state.activeAccountId) {
        return false;
      }
      if (!q) return true;
      return (
        t.template_code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        (t.brand || "").toLowerCase().includes(q) ||
        (t.category || "").toLowerCase().includes(q)
      );
    });

    if (!list.length) {
      els.templatesList.innerHTML = `<div class="empty">No matching templates found.</div>`;
      return;
    }

    els.templatesList.innerHTML = "";
    for (const tpl of list) {
      const item = document.createElement("div");
      item.className = "tpl-item";
      const fieldCount = Array.isArray(tpl.fields) ? tpl.fields.length : 0;
      item.innerHTML = `
        <div style="min-width:0; flex:1">
          <div class="tpl-name">${escapeHtml(tpl.name)}</div>
          <div class="tpl-meta">
            <span class="code-pill">${escapeHtml(tpl.template_code)}</span>
            <span> • ${fieldCount} fields • ${tpl.usage_count ?? 0} uses</span>
          </div>
        </div>
        <button class="btn primary" data-apply-code="${escapeHtml(tpl.template_code)}">Fill</button>
      `;
      item.querySelector("[data-apply-code]").addEventListener("click", () => {
        els.lookupIdInput.value = tpl.template_code;
        applyTemplateById(tpl.template_code);
      });
      els.templatesList.appendChild(item);
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function loadTemplates() {
    const res = await sendBg({ type: "FETCH_TEMPLATES" });
    if (res.ok) {
      state.templates = res.templates || [];
      renderTemplates(els.templateSearch.value);
    } else {
      els.templatesList.innerHTML = `<div class="empty">${escapeHtml(res.error)}</div>`;
    }
  }

  async function applyTemplateById(rawId) {
    const id = (rawId || "").trim();
    if (!id) {
      showBanner("Please enter a Template Name or ID first.", "error");
      return;
    }
    hideBanner();
    els.btnApplyById.disabled = true;
    els.btnApplyById.textContent = "Filling...";
    try {
      const res = await sendBg({ type: "LOOKUP_TEMPLATE", templateId: id });
      if (!res.ok || !res.template) {
        showBanner(res.error || `Template "${id}" not found.`, "error");
        return;
      }

      const tpl = res.template;
      const fillRes = await sendToActiveTab({
        type: "APPLY_TEMPLATE",
        template: tpl,
        fields: tpl.fields || [],
      });

      if (!fillRes.ok) {
        showBanner(fillRes.error || "Could not autofill this page.", "error");
        return;
      }

      state.lastAppliedTemplate = tpl;
      await chrome.storage.local.set({
        lastAppliedTemplate: {
          id: tpl.id,
          template_code: tpl.template_code,
          name: tpl.name,
        },
      });

      // Pre-fill log listing tab with template info
      els.logTplCode.value = tpl.template_code;
      if (tpl.summary?.product_title && !els.logTitle.value) {
        els.logTitle.value = tpl.summary.product_title;
      }
      if (tpl.summary?.sku && !els.logSku.value) {
        els.logSku.value = tpl.summary.sku;
      }
      if (tpl.summary?.mrp != null) els.logMrp.value = String(tpl.summary.mrp);
      if (tpl.summary?.selling_price != null) {
        els.logPrice.value = String(tpl.summary.selling_price);
      }
      if (tpl.summary?.stock_qty != null) {
        els.logStock.value = String(tpl.summary.stock_qty);
      }

      showBanner(
        fillRes.message ||
          `Applied ${tpl.name} (${tpl.template_code}): filled ${fillRes.matchedCount ?? 0}/${fillRes.totalIncluded ?? 0} fields.`,
        "ok"
      );
      loadTemplates();
    } catch (err) {
      showBanner(
        err instanceof Error ? err.message : "Could not autofill this page.",
        "error"
      );
    } finally {
      els.btnApplyById.disabled = false;
      els.btnApplyById.textContent = "Autofill";
    }
  }

  function showAuthedUI() {
    els.loginView.style.display = "none";
    els.mainView.style.display = "block";
    els.authedActions.style.display = "flex";
    els.connectionStatus.textContent = state.user?.email || "Connected";
    populateAccounts();
    loadTemplates();
  }

  function showLoginUI() {
    els.mainView.style.display = "none";
    els.authedActions.style.display = "none";
    els.loginView.style.display = "block";
    els.connectionStatus.textContent = "Not signed in";
    els.serverUrl.value = state.serverUrl;
  }

  async function init() {
    const auth = await sendBg({ type: "AUTH_STATUS" });
    state.serverUrl = auth.serverUrl || "https://autoflip.everonlab.in";
    if (auth.authenticated) {
      state.user = auth.user;
      state.sellerAccounts = auth.sellerAccounts || [];
      state.activeAccountId = auth.activeAccountId || "";
      showAuthedUI();
    } else {
      showLoginUI();
    }
  }

  document.getElementById("btn-use-prod-url")?.addEventListener("click", () => {
    els.serverUrl.value = "https://autoflip.everonlab.in";
  });

  // Tab switching
  document.querySelectorAll(".tab").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      tabBtn.classList.add("active");
      document.getElementById(`tab-${tabBtn.dataset.tab}`).classList.add("active");
      hideBanner();
    });
  });

  // Login submit
  els.loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.loginError.style.display = "none";
    els.btnLogin.disabled = true;
    els.btnLogin.textContent = "Signing in...";
    const res = await sendBg({
      type: "AUTH_LOGIN",
      serverUrl: els.serverUrl.value.trim(),
      email: els.loginEmail.value.trim(),
      password: els.loginPassword.value,
    });
    els.btnLogin.disabled = false;
    els.btnLogin.textContent = "Sign in & Sync";
    if (!res.ok) {
      els.loginError.textContent = res.error || "Sign in failed.";
      els.loginError.style.display = "block";
      return;
    }
    state.serverUrl = res.serverUrl;
    state.user = res.user;
    state.sellerAccounts = res.sellerAccounts || [];
    state.activeAccountId = res.activeAccountId || "";
    showAuthedUI();
  });

  els.btnLogout.addEventListener("click", async () => {
    await sendBg({ type: "AUTH_LOGOUT" });
    state.user = null;
    showLoginUI();
  });

  els.btnOpenWeb.addEventListener("click", () => {
    chrome.tabs.create({ url: `${state.serverUrl}/dashboard` });
  });

  els.accountSelect.addEventListener("change", async () => {
    state.activeAccountId = els.accountSelect.value;
    await sendBg({
      type: "SET_ACTIVE_ACCOUNT",
      accountId: state.activeAccountId,
    });
    renderTemplates(els.templateSearch.value);
  });

  els.btnApplyById.addEventListener("click", () => {
    applyTemplateById(els.lookupIdInput.value);
  });

  els.btnRefreshTemplates.addEventListener("click", loadTemplates);
  els.templateSearch.addEventListener("input", () => {
    renderTemplates(els.templateSearch.value);
  });

  // Scan Flipkart form
  els.btnScanPage.addEventListener("click", async () => {
    hideBanner();
    els.savedResult.style.display = "none";
    els.btnScanPage.disabled = true;
    els.btnScanPage.textContent = "Scanning form...";
    try {
      const res = await sendToActiveTab({ type: "CAPTURE_FORM" });
      if (!res || !res.ok || (!res.fields?.length && !res.flipkartMeta?.images?.length)) {
        showBanner("Open Step 3 (Add Product Details) with filled fields first.", "error");
        return;
      }
      state.scannedForm = res;
      const imgCount = res.flipkartMeta?.images?.length || 0;
      els.captureCount.textContent = `${res.fields.length} fields${
        imgCount ? ` + ${imgCount} images` : ""
      } captured`;
      els.captureCategory.textContent =
        res.flipkartMeta?.vertical_name || res.summary?.category || "Flipkart Form";
      els.saveTplName.value =
        res.summary?.product_title ||
        `${res.flipkartMeta?.vertical_name || "Listing"} - ${
          res.flipkartMeta?.brand || "Template"
        }`;

      els.captureFieldsMini.innerHTML = res.fields
        .slice(0, 14)
        .map(
          (f) =>
            `<div class="mini-row"><span>${escapeHtml(
              f.tabName ? `[${f.tabName.split(",")[0]}] ${f.label}` : f.label
            )}</span><strong>${escapeHtml(String(f.value ?? ""))}</strong></div>`
        )
        .join("");

      els.capturePreview.style.display = "flex";
      showBanner(
        `Scanned ${res.fields.length} fields across tabs! Enter a Template Name and save.`,
        "ok"
      );
    } catch (err) {
      showBanner(
        err instanceof Error ? err.message : "Could not scan active tab.",
        "error"
      );
    } finally {
      els.btnScanPage.disabled = false;
      els.btnScanPage.textContent = "1. Scan All Tabs & Images";
    }
  });

  // Save scanned template to online DB
  els.btnSaveTemplate.addEventListener("click", async () => {
    if (!state.scannedForm?.fields?.length) {
      showBanner("Scan the page form first.", "error");
      return;
    }
    const name = els.saveTplName.value.trim();
    if (!name) {
      showBanner("Please enter a Template Name.", "error");
      return;
    }
    els.btnSaveTemplate.disabled = true;
    els.btnSaveTemplate.textContent = "Saving to DB...";
    try {
      const res = await sendBg({
        type: "SAVE_TEMPLATE",
        payload: {
          name,
          template_code: els.saveTplCode.value.trim() || undefined,
          seller_account_id: state.activeAccountId || null,
          category:
            state.scannedForm.flipkartMeta?.vertical_name ||
            state.scannedForm.summary?.category ||
            "",
          brand:
            state.scannedForm.flipkartMeta?.brand ||
            state.scannedForm.summary?.brand ||
            "",
          source_url: state.scannedForm.sourceUrl || "",
          fields: state.scannedForm.fields,
          summary: state.scannedForm.summary || {},
        },
      });
      if (!res.ok) {
        showBanner(res.error || "Failed to save template.", "error");
        return;
      }
      const code = res.template.template_code;
      els.savedTplCode.textContent = code;
      els.savedResult.style.display = "block";
      els.lookupIdInput.value = code;
      showBanner(`Saved template ${code} to online DB!`, "ok");
      loadTemplates();
    } finally {
      els.btnSaveTemplate.disabled = false;
      els.btnSaveTemplate.textContent = "2. Save Template to Online DB";
    }
  });

  els.btnCopySavedCode.addEventListener("click", async () => {
    const code = els.savedTplCode.textContent;
    await navigator.clipboard.writeText(code);
    els.btnCopySavedCode.textContent = "Copied!";
    setTimeout(() => {
      els.btnCopySavedCode.textContent = "Copy ID";
    }, 1500);
  });

  // Read page summary into Log Listing tab
  els.btnPrefillLog.addEventListener("click", async () => {
    try {
      const res = await sendToActiveTab({ type: "EXTRACT_SUMMARY" });
      if (res?.summary) {
        if (res.summary.product_title) els.logTitle.value = res.summary.product_title;
        if (res.summary.sku) els.logSku.value = res.summary.sku;
        if (res.summary.flipkart_listing_id) {
          els.logFsn.value = res.summary.flipkart_listing_id;
        }
        if (res.summary.mrp) els.logMrp.value = res.summary.mrp;
        if (res.summary.selling_price) els.logPrice.value = res.summary.selling_price;
        if (res.summary.stock_qty) els.logStock.value = res.summary.stock_qty;
        state.scannedForm = res;
        showBanner("Pulled listing details from active page.", "ok");
      }
    } catch (err) {
      showBanner(
        err instanceof Error ? err.message : "Could not read page fields.",
        "error"
      );
    }
  });

  // Submit listing to DB
  els.logForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = els.logTitle.value.trim();
    if (!title) return;
    if (!state.activeAccountId) {
      showBanner("Choose the Flipkart account you listed this in first.", "error");
      return;
    }

    const btn = document.getElementById("btn-submit-log");
    btn.disabled = true;
    btn.textContent = "Saving...";
    try {
      const stored = await chrome.storage.local.get(["lastAppliedTemplate"]);
      const res = await sendBg({
        type: "LOG_LISTING",
        payload: {
          seller_account_id: state.activeAccountId || null,
          template_id: stored.lastAppliedTemplate?.id || null,
          template_code:
            els.logTplCode.value.trim() ||
            stored.lastAppliedTemplate?.template_code ||
            "",
          flipkart_listing_id: els.logFsn.value.trim(),
          sku: els.logSku.value.trim(),
          product_title: title,
          mrp: els.logMrp.value || null,
          selling_price: els.logPrice.value || null,
          stock_qty: els.logStock.value || null,
          status: els.logStatus.value,
          applied_fields: state.scannedForm?.fields || [],
        },
      });
      if (!res.ok) {
        showBanner(res.error || "Failed to log listing.", "error");
        return;
      }
      showBanner(`Saved "${title}" to Listed Items view!`, "ok");
    } finally {
      btn.disabled = false;
      btn.textContent = "Save to Listed Items View";
    }
  });

  init();
})();
