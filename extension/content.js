(function () {
  "use strict";

  const Engine = globalThis.FlipListFormEngine;
  if (!Engine) return;

  // Listen for commands from popup
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    (async () => {
      if (message.type === "PING") {
        sendResponse({ ok: true, url: window.location.href });
        return;
      }

      if (message.type === "CAPTURE_FORM") {
        const fields = Engine.captureFormFields(document);
        const summary = Engine.extractSummary(fields);
        sendResponse({
          ok: true,
          fields,
          summary,
          sourceUrl: window.location.href,
        });
        return;
      }

      if (message.type === "APPLY_TEMPLATE") {
        const result = await Engine.applyTemplateFields(
          document,
          message.fields || []
        );
        // Second pass after 350ms for dynamic category fields rendered by React
        if (result.skippedFields.length > 0) {
          await new Promise((r) => setTimeout(r, 350));
          const retryFields = (message.fields || []).filter((f) =>
            result.skippedFields.includes(f.label || f.key)
          );
          if (retryFields.length > 0) {
            const retryResult = await Engine.applyTemplateFields(document, retryFields);
            result.matchedCount += retryResult.matchedCount;
            result.skippedFields = retryResult.skippedFields;
          }
        }
        sendResponse({ ok: true, ...result });
        return;
      }

      if (message.type === "EXTRACT_SUMMARY") {
        const fields = Engine.captureFormFields(document);
        const summary = Engine.extractSummary(fields);
        sendResponse({ ok: true, summary, fields });
      }
    })();

    return true;
  });

  // Inject unobtrusive floating quick-bar on Flipkart Seller Hub
  function mountQuickBar() {
    if (document.getElementById("fliplist-shadow-host")) return;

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
          box-shadow: 0 12px 30px rgba(20, 23, 31, 0.16);
          width: 280px;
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
        .row {
          display: flex;
          gap: 6px;
        }
        input {
          flex: 1;
          min-width: 0;
          border: 1px solid #d9d5cc;
          border-radius: 8px;
          padding: 6px 8px;
          font-size: 12px;
          font-family: ui-monospace, SFMono-Regular, monospace;
          text-transform: uppercase;
        }
        button {
          border: none;
          border-radius: 8px;
          padding: 6px 10px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .btn-primary { background: #1d4ed8; color: #fff; }
        .btn-secondary { background: #f6f5f1; color: #14171f; border: 1px solid #e5e2dc; flex: 1; }
        .status {
          font-size: 11px;
          color: #5b6270;
          line-height: 1.35;
        }
        .status.ok { color: #059669; font-weight: 600; }
        .status.err { color: #dc2626; font-weight: 600; }
      </style>
      <div class="bar">
        <div class="header" id="toggle-bar">
          <span>FlipList Sync</span>
          <span id="toggle-label">−</span>
        </div>
        <div class="body" id="bar-body">
          <div class="row">
            <input id="tpl-id-input" type="text" placeholder="Template ID (TPL-...)" />
            <button class="btn-primary" id="btn-apply">Fill</button>
          </div>
          <div class="row">
            <button class="btn-secondary" id="btn-capture">Capture Form</button>
            <button class="btn-secondary" id="btn-log">Log Listed</button>
          </div>
          <div class="status" id="bar-status">Ready on Flipkart Seller Hub</div>
        </div>
      </div>
    `;

    document.body.appendChild(host);

    const bodyEl = shadow.getElementById("bar-body");
    const toggleLabel = shadow.getElementById("toggle-label");
    const statusEl = shadow.getElementById("bar-status");
    const inputEl = shadow.getElementById("tpl-id-input");

    function setStatus(msg, kind = "") {
      statusEl.textContent = msg;
      statusEl.className = `status ${kind}`;
    }

    shadow.getElementById("toggle-bar").addEventListener("click", () => {
      const collapsed = bodyEl.classList.toggle("hidden");
      toggleLabel.textContent = collapsed ? "+" : "−";
    });

    shadow.getElementById("btn-apply").addEventListener("click", async () => {
      const id = inputEl.value.trim();
      if (!id) {
        setStatus("Enter a Template ID first.", "err");
        return;
      }
      setStatus("Fetching template...");
      chrome.runtime.sendMessage(
        { type: "LOOKUP_TEMPLATE", templateId: id },
        async (res) => {
          if (!res || !res.ok) {
            setStatus(res?.error || "Template not found or not signed in.", "err");
            return;
          }
          const tpl = res.template;
          const result = await Engine.applyTemplateFields(document, tpl.fields || []);
          chrome.runtime.sendMessage({
            type: "MARK_TEMPLATE_USED",
            templateId: tpl.template_code,
          });
          await chrome.storage.local.set({
            lastAppliedTemplate: {
              id: tpl.id,
              template_code: tpl.template_code,
              name: tpl.name,
            },
          });
          setStatus(
            `Filled ${result.matchedCount}/${result.totalIncluded} fields from ${tpl.template_code}`,
            "ok"
          );
        }
      );
    });

    shadow.getElementById("btn-capture").addEventListener("click", () => {
      const fields = Engine.captureFormFields(document);
      if (!fields.length) {
        setStatus("No visible form fields detected on this page.", "err");
        return;
      }
      const summary = Engine.extractSummary(fields);
      const defaultName =
        summary.product_title ||
        `${summary.category || "Flipkart"} Template (${new Date().toLocaleDateString()})`;

      chrome.runtime.sendMessage({ type: "AUTH_STATUS" }, (auth) => {
        if (!auth || !auth.authenticated) {
          setStatus("Open FlipList extension icon to sign in first.", "err");
          return;
        }
        chrome.runtime.sendMessage(
          {
            type: "SAVE_TEMPLATE",
            payload: {
              name: defaultName,
              seller_account_id: auth.activeAccountId || null,
              category: summary.category || "",
              brand: summary.brand || "",
              source_url: window.location.href,
              fields,
              summary,
            },
          },
          (saveRes) => {
            if (!saveRes || !saveRes.ok) {
              setStatus(saveRes?.error || "Failed to save template.", "err");
              return;
            }
            const code = saveRes.template.template_code;
            inputEl.value = code;
            setStatus(`Saved! Template ID: ${code} (${fields.length} fields)`, "ok");
          }
        );
      });
    });

    shadow.getElementById("btn-log").addEventListener("click", async () => {
      const fields = Engine.captureFormFields(document);
      const summary = Engine.extractSummary(fields);
      const stored = await chrome.storage.local.get([
        "activeAccountId",
        "lastAppliedTemplate",
      ]);
      const title = summary.product_title || stored.lastAppliedTemplate?.name || "";
      if (!title) {
        setStatus("No Product Title detected on page to log.", "err");
        return;
      }
      chrome.runtime.sendMessage(
        {
          type: "LOG_LISTING",
          payload: {
            seller_account_id: stored.activeAccountId || null,
            template_id: stored.lastAppliedTemplate?.id || null,
            template_code: stored.lastAppliedTemplate?.template_code || "",
            flipkart_listing_id: summary.flipkart_listing_id || "",
            sku: summary.sku || "",
            product_title: title,
            category: summary.category || "",
            mrp: summary.mrp || null,
            selling_price: summary.selling_price || null,
            stock_qty: summary.stock_qty || null,
            status: "listed",
            listing_url: window.location.href,
            applied_fields: fields,
          },
        },
        (logRes) => {
          if (!logRes || !logRes.ok) {
            setStatus(logRes?.error || "Failed to log listing.", "err");
            return;
          }
          setStatus(`Logged "${title.slice(0, 28)}" to online DB!`, "ok");
        }
      );
    });
  }

  if (document.body) {
    mountQuickBar();
  } else {
    window.addEventListener("DOMContentLoaded", mountQuickBar);
  }
})();
