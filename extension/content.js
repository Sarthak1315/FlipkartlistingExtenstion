(function () {
  "use strict";

  const Engine = globalThis.FlipListFormEngine;
  if (!Engine) return;

  let wizardBusy = false;
  let widgetStatusSetter = null;

  function setWidgetStatus(msg, kind = "") {
    if (typeof widgetStatusSetter === "function") {
      widgetStatusSetter(msg, kind);
    }
  }

  function sendBg(message) {
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) {
        resolve({
          ok: false,
          error: "Extension was updated — please refresh this Flipkart tab (F5).",
        });
        return;
      }
      try {
        chrome.runtime.sendMessage(message, (res) => {
          if (chrome.runtime.lastError) {
            resolve({
              ok: false,
              error: chrome.runtime.lastError.message || "Extension connection error.",
            });
            return;
          }
          resolve(res || { ok: false, error: "Background worker unavailable." });
        });
      } catch {
        resolve({
          ok: false,
          error: "Extension was updated — please refresh this Flipkart tab (F5).",
        });
      }
    });
  }

  async function runAutofillOnCurrentPage(template, includeWizard = true) {
    const stepInfo = Engine.detectFlipkartStep(document, window.location.href);
    const meta = template.summary || {};

    if (includeWizard && stepInfo.step === "vertical") {
      if (meta.vertical && meta.vid) {
        await chrome.storage.local.set({
          pendingAutofillJob: {
            template,
            expiresAt: Date.now() + 90_000,
          },
        });
        setWidgetStatus(
          `Selecting Vertical "${meta.vertical_name || meta.vertical}"...`,
          "ok"
        );
        window.location.hash = `dashboard/addListings/single?vertical=${encodeURIComponent(
          meta.vertical
        )}&vid=${encodeURIComponent(meta.vid)}`;
        return {
          ok: true,
          stage: "vertical",
          message: `Navigated to Vertical "${meta.vertical_name || meta.vertical}". Continuing to Brand step...`,
        };
      }
      return {
        ok: false,
        error:
          "This template does not have a saved Vertical/VID. Open Step 3 (Add Product Details) or pick a vertical first.",
      };
    }

    if (includeWizard && stepInfo.step === "brand") {
      const brandName = template.brand || meta.brand || "";
      if (!brandName) {
        return {
          ok: false,
          error: "No Brand saved in this template. Enter Brand manually to proceed to Step 3.",
        };
      }
      await chrome.storage.local.set({
        pendingAutofillJob: {
          template,
          expiresAt: Date.now() + 90_000,
        },
      });
      setWidgetStatus(`Checking Brand "${brandName}"...`, "ok");
      const brandRes = await Engine.runBrandStep(document, brandName);
      if (!brandRes.ok) {
        return { ok: false, error: brandRes.reason };
      }
      return {
        ok: true,
        stage: "brand",
        message: `Selected Brand "${brandName}" and clicked Create new listing...`,
      };
    }

    // Step 3 (details) or generic form
    await chrome.storage.local.remove(["pendingAutofillJob"]);
    setWidgetStatus("Filling all product tabs...", "ok");

    const result = await Engine.applyAllFlipkartTabs(document, template.fields || []);

    // Optional image attachment attempt if template saved image URLs
    let imageInfo = "";
    const savedImages = Array.isArray(meta.images) ? meta.images : [];
    if (savedImages.length > 0) {
      const imgRes = await sendBg({
        type: "FETCH_IMAGE_DATA_URLS",
        images: savedImages,
      });
      if (imgRes.ok && Array.isArray(imgRes.imageDataUrls) && imgRes.imageDataUrls.length > 0) {
        const attachRes = await Engine.tryAttachImages(document, imgRes.imageDataUrls);
        if (attachRes.uploadedCount > 0) {
          imageInfo = ` + ${attachRes.uploadedCount} images attached`;
        }
      }
    }

    await sendBg({
      type: "MARK_TEMPLATE_USED",
      templateId: template.template_code,
    });

    await chrome.storage.local.set({
      lastAppliedTemplate: {
        id: template.id,
        template_code: template.template_code,
        name: template.name,
      },
    });

    const msg = `Filled ${result.matchedCount}/${result.totalIncluded} fields${imageInfo} (${template.template_code})`;
    setWidgetStatus(msg, "ok");

    return {
      ok: true,
      stage: "details",
      matchedCount: result.matchedCount,
      totalIncluded: result.totalIncluded,
      skippedFields: result.skippedFields,
      message: msg,
    };
  }

  async function checkAndResumePendingJob() {
    if (wizardBusy) return;
    const data = await chrome.storage.local.get(["pendingAutofillJob"]);
    const job = data.pendingAutofillJob;
    if (!job || !job.template) return;
    if (job.expiresAt && Date.now() > job.expiresAt) {
      await chrome.storage.local.remove(["pendingAutofillJob"]);
      return;
    }

    const stepInfo = Engine.detectFlipkartStep(document, window.location.href);
    if (stepInfo.step === "brand" || stepInfo.step === "details") {
      wizardBusy = true;
      try {
        await new Promise((r) => setTimeout(r, 700));
        await runAutofillOnCurrentPage(job.template, true);
      } finally {
        wizardBusy = false;
      }
    }
  }

  // Listen for SPA hash/DOM transitions so Step 1 -> Step 2 -> Step 3 auto-resumes smoothly
  window.addEventListener("hashchange", () => {
    setTimeout(checkAndResumePendingJob, 650);
  });

  // Listen for commands from popup
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    (async () => {
      if (message.type === "PING") {
        sendResponse({ ok: true, url: window.location.href });
        return;
      }

      if (message.type === "CAPTURE_FORM") {
        const res = await Engine.captureAllFlipkartTabs(document, window.location.href);
        sendResponse({
          ok: true,
          ...res,
          sourceUrl: window.location.href,
        });
        return;
      }

      if (message.type === "APPLY_TEMPLATE") {
        if (message.template) {
          const res = await runAutofillOnCurrentPage(message.template, true);
          sendResponse(res);
          return;
        }
        const result = await Engine.applyAllFlipkartTabs(document, message.fields || []);
        sendResponse({ ok: true, ...result });
        return;
      }

      if (message.type === "EXTRACT_SUMMARY") {
        const fields = Engine.captureFormFields(document);
        const meta = Engine.extractFlipkartMeta(document, window.location.href);
        const summary = Engine.extractSummary(fields, meta);
        sendResponse({ ok: true, summary, fields });
      }
    })();

    return true;
  });

  // Floating Quick-Bar on Flipkart Seller Hub (Save by Name + Reuse by Name/ID)
  function mountQuickBar() {
    const existingHost = document.getElementById("fliplist-shadow-host");
    if (existingHost) existingHost.remove();

    const host = document.createElement("div");
    host.id = "fliplist-shadow-host";
    host.style.position = "fixed";
    host.style.right = "18px";
    host.style.bottom = "18px";
    host.style.zIndex = "2147483647";

    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        .bar {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          background: #ffffff;
          color: #14171f;
          border: 1px solid #d9d5cc;
          border-radius: 14px;
          box-shadow: 0 12px 30px rgba(20, 23, 31, 0.18);
          width: 310px;
          overflow: hidden;
        }
        .header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: #1d4ed8;
          color: #ffffff;
          padding: 9px 12px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .body {
          padding: 10px 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .body.hidden { display: none; }
        .row { display: flex; gap: 6px; align-items: center; }
        .section-lbl {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: #5b6270;
        }
        input, select {
          flex: 1;
          min-width: 0;
          border: 1px solid #d9d5cc;
          border-radius: 8px;
          padding: 6px 8px;
          font-size: 12px;
          background: #faf9f6;
          color: #14171f;
        }
        button {
          border: none;
          border-radius: 8px;
          padding: 6px 10px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .btn-primary { background: #1d4ed8; color: #fff; }
        .btn-amber { background: #f59e0b; color: #14171f; }
        .btn-secondary { background: #f6f5f1; color: #14171f; border: 1px solid #e5e2dc; flex: 1; }
        .divider { border-top: 1px solid #eeeae2; margin: 2px 0; }
        .status { font-size: 11px; color: #5b6270; line-height: 1.35; }
        .status.ok { color: #059669; font-weight: 600; }
        .status.err { color: #dc2626; font-weight: 600; }
      </style>
      <div class="bar">
        <div class="header" id="toggle-bar">
          <span>FlipList Sync</span>
          <span id="toggle-label">−</span>
        </div>
        <div class="body" id="bar-body">
          <div class="section-lbl">Reuse Saved Template (Name or ID)</div>
          <div class="row">
            <select id="tpl-select">
              <option value="">Pick saved template...</option>
            </select>
            <button class="btn-secondary" id="btn-reload" style="flex:0" title="Refresh">↻</button>
          </div>
          <div class="row">
            <input id="tpl-id-input" type="text" placeholder="Or type Name / TPL-..." />
            <button class="btn-primary" id="btn-apply">Auto-Fill</button>
          </div>
          <div class="divider"></div>
          <div class="section-lbl">Save Full Listing by Name</div>
          <div class="row">
            <input id="save-name-input" type="text" placeholder="Template Name (e.g. Inthera Cream)" />
            <button class="btn-amber" id="btn-capture">Save</button>
          </div>
          <div class="row">
            <button class="btn-secondary" id="btn-log">Log as Listed</button>
          </div>
          <div class="status" id="bar-status">Ready on Flipkart Seller Hub</div>
        </div>
      </div>
    `;

    document.body.appendChild(host);

    const bodyEl = shadow.getElementById("bar-body");
    const toggleLabel = shadow.getElementById("toggle-label");
    const statusEl = shadow.getElementById("bar-status");
    const selectEl = shadow.getElementById("tpl-select");
    const inputEl = shadow.getElementById("tpl-id-input");
    const saveNameInput = shadow.getElementById("save-name-input");

    function setStatus(msg, kind = "") {
      statusEl.textContent = msg;
      statusEl.className = `status ${kind}`;
    }
    widgetStatusSetter = setStatus;

    async function loadSavedList() {
      const res = await sendBg({ type: "FETCH_TEMPLATES" });
      if (!res.ok) return;
      selectEl.innerHTML = `<option value="">Pick saved template...</option>`;
      for (const tpl of res.templates || []) {
        const opt = document.createElement("option");
        opt.value = tpl.template_code;
        opt.textContent = `${tpl.name} (${tpl.template_code})`;
        selectEl.appendChild(opt);
      }
    }

    selectEl.addEventListener("change", () => {
      if (selectEl.value) inputEl.value = selectEl.value;
    });

    shadow.getElementById("btn-reload").addEventListener("click", loadSavedList);

    shadow.getElementById("toggle-bar").addEventListener("click", () => {
      const collapsed = bodyEl.classList.toggle("hidden");
      toggleLabel.textContent = collapsed ? "+" : "−";
    });

    shadow.getElementById("btn-apply").addEventListener("click", async () => {
      const idOrName = inputEl.value.trim() || selectEl.value;
      if (!idOrName) {
        setStatus("Pick a template or enter a Name / ID.", "err");
        return;
      }
      setStatus("Fetching template...");
      const res = await sendBg({ type: "LOOKUP_TEMPLATE", templateId: idOrName });
      if (!res.ok || !res.template) {
        setStatus(res.error || "Template not found or not signed in.", "err");
        return;
      }
      const applyRes = await runAutofillOnCurrentPage(res.template, true);
      if (!applyRes.ok) {
        setStatus(applyRes.error || "Autofill stopped.", "err");
      } else {
        setStatus(applyRes.message, "ok");
      }
    });

    shadow.getElementById("btn-capture").addEventListener("click", async () => {
      try {
        const auth = await sendBg({ type: "AUTH_STATUS" });
        if (!auth || !auth.authenticated) {
          setStatus(
            auth?.error || "Click the FlipList extension icon to sign in first.",
            "err"
          );
          return;
        }

        setStatus("Scanning all tabs (Images, Price/Stock, Descriptions)...", "ok");
        const captured = await Engine.captureAllFlipkartTabs(
          document,
          window.location.href
        );

        if (!captured.fields.length && !(captured.flipkartMeta?.images?.length)) {
          setStatus("No visible fields found. Open Step 3 (Add Product Details) first.", "err");
          return;
        }

        const typedName = saveNameInput.value.trim();
        const autoName =
          typedName ||
          captured.summary.product_title ||
          `${captured.flipkartMeta.vertical_name || "Flipkart"} - ${
            captured.flipkartMeta.brand || new Date().toLocaleDateString()
          }`;

        const saveRes = await sendBg({
          type: "SAVE_TEMPLATE",
          payload: {
            name: autoName,
            seller_account_id: auth.activeAccountId || null,
            category: captured.flipkartMeta.vertical_name || captured.summary.category || "",
            brand: captured.flipkartMeta.brand || captured.summary.brand || "",
            source_url: window.location.href,
            fields: captured.fields,
            summary: captured.summary,
          },
        });

        if (!saveRes.ok) {
          setStatus(saveRes.error || "Failed to save template.", "err");
          return;
        }

        const code = saveRes.template.template_code;
        inputEl.value = code;
        saveNameInput.value = "";
        setStatus(
          `Saved "${saveRes.template.name}" (${code}, ${captured.fields.length} fields)!`,
          "ok"
        );
        loadSavedList();
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "Capture failed.", "err");
      }
    });

    shadow.getElementById("btn-log").addEventListener("click", async () => {
      const fields = Engine.captureFormFields(document);
      const meta = Engine.extractFlipkartMeta(document, window.location.href);
      const summary = Engine.extractSummary(fields, meta);
      const stored = await chrome.storage.local.get([
        "activeAccountId",
        "lastAppliedTemplate",
      ]);
      const title = summary.product_title || stored.lastAppliedTemplate?.name || "";
      if (!title) {
        setStatus("Fill or generate Product Title before logging.", "err");
        return;
      }
      if (!stored.activeAccountId) {
        setStatus("Choose your Flipkart account in the extension popup first.", "err");
        return;
      }
      const payload = {
          seller_account_id: stored.activeAccountId,
          template_id: stored.lastAppliedTemplate?.id || null,
          template_code: stored.lastAppliedTemplate?.template_code || "",
          flipkart_listing_id: summary.flipkart_listing_id || "",
          sku: summary.sku || "",
          product_title: title,
          category: summary.category || "",
          mrp: summary.mrp || null,
          selling_price: summary.selling_price || null,
          stock_qty: summary.stock_qty || null,
          // Flipkart still has to approve it. Sync in the web app fills in the FSN later.
          status: "qc_pending",
          listing_url: window.location.href,
          applied_fields: fields,
      };
      let logRes = await sendBg({ type: "LOG_LISTING", payload });
      if (!logRes.ok && logRes.code === "SKU_REQUIRED") {
        // The SKU is only on the price tab, so it can't be read from the other tabs.
        const sku = window.prompt("Enter the Seller SKU you used for this listing:");
        if (!sku || !sku.trim()) {
          setStatus("Not logged. The SKU is needed to sync this listing.", "err");
          return;
        }
        logRes = await sendBg({ type: "LOG_LISTING", payload: { ...payload, sku: sku.trim() } });
      }
      if (!logRes.ok) {
        setStatus(logRes.error || "Failed to log listing.", "err");
        return;
      }
      setStatus(`Logged "${title.slice(0, 26)}" to online DB!`, "ok");
    });

    loadSavedList();
    setTimeout(checkAndResumePendingJob, 700);
  }

  if (document.body) {
    mountQuickBar();
  } else {
    window.addEventListener("DOMContentLoaded", mountQuickBar);
  }
})();
