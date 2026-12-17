(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FlipListFormEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const IGNORED_INPUT_TYPES = new Set([
    "hidden",
    "password",
    "file",
    "submit",
    "button",
    "reset",
    "image",
  ]);

  const PLACEHOLDER_DROPDOWN_TEXTS = new Set([
    "select",
    "select...",
    "-- select --",
    "choose",
    "choose...",
  ]);

  const FLIPKART_TAB_DEFS = [
    { canonical: "Image addition", pattern: /^image addition/i },
    {
      canonical: "Price, Stock and Shipping Information",
      pattern: /^price,\s*stock and shipping information/i,
    },
    { canonical: "Product Description", pattern: /^product description/i },
    {
      canonical: "Additional Description (Optional)",
      pattern: /^additional description/i,
    },
  ];

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function normalizeText(str) {
    return String(str || "")
      .replace(/\s+/g, " ")
      .replace(/[*:\u00a0]+/g, " ")
      .trim()
      .toLowerCase();
  }

  function cleanLabelText(str) {
    return String(str || "")
      .replace(/\s+/g, " ")
      .replace(/\s*\*\s*$/g, "")
      .replace(/\s+i$/g, "")
      .trim();
  }

  function slugifyKey(str, fallbackIndex) {
    const slug = normalizeText(str)
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return slug || `field_${fallbackIndex}`;
  }

  function isDynamicId(id) {
    if (!id) return true;
    if (/^:r[0-9a-z]+:/i.test(id)) return true;
    if (/^(mui|rc_select|react-select|headlessui)-/i.test(id)) return true;
    if (/\d{5,}/.test(id)) return true;
    return false;
  }

  function getAccessibleDocuments(rootDoc) {
    const docs = [];
    const seen = new Set();
    function visit(d) {
      if (!d || seen.has(d)) return;
      seen.add(d);
      docs.push(d);
      try {
        const frames = d.querySelectorAll ? Array.from(d.querySelectorAll("iframe")) : [];
        for (const frame of frames) {
          try {
            if (frame.contentDocument) visit(frame.contentDocument);
          } catch {
            // Ignore cross-origin iframe
          }
        }
      } catch {
        // Ignore
      }
    }
    visit(rootDoc);
    return docs;
  }

  function isElementVisible(el, doc) {
    if (!el || el.disabled) return false;
    if (el.closest && el.closest("#fliplist-shadow-host")) return false;
    if (el.closest && el.closest("nav") && !el.closest("form")) return false;
    const ph = (el.placeholder || "").toLowerCase();
    if (
      ph.startsWith("search fsn") ||
      ph.startsWith("search lid") ||
      ph.startsWith("search rate card") ||
      ph.startsWith("search profit")
    ) {
      return false;
    }
    const win = doc && doc.defaultView ? doc.defaultView : null;
    if (win && typeof win.getComputedStyle === "function") {
      const style = win.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
    }
    if (el.type === "hidden") return false;
    return true;
  }

  function resolveLabel(el, doc) {
    // 1. Explicit <label for="id">
    if (el.id) {
      try {
        const escaped =
          typeof CSS !== "undefined" && CSS.escape ? CSS.escape(el.id) : el.id;
        const explicit = doc.querySelector(`label[for="${escaped}"]`);
        if (explicit && explicit.textContent) {
          return cleanLabelText(explicit.textContent);
        }
      } catch {
        // Ignore invalid selector
      }
    }

    // 2. Wrapping <label>
    const parentLabel = el.closest ? el.closest("label") : null;
    if (parentLabel && parentLabel.textContent) {
      const clone = parentLabel.cloneNode(true);
      clone
        .querySelectorAll("input, select, textarea")
        .forEach((node) => node.remove());
      const txt = cleanLabelText(clone.textContent);
      if (txt) return txt;
    }

    // 3. aria-labelledby
    const labelledBy = el.getAttribute && el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const parts = labelledBy
        .split(/\s+/)
        .map((id) => doc.getElementById(id))
        .filter(Boolean)
        .map((n) => cleanLabelText(n.textContent));
      if (parts.length) return parts.join(" ");
    }

    // 4. aria-label
    const ariaLabel = el.getAttribute && el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim()) return cleanLabelText(ariaLabel);

    // 5. Nearest Flipkart row / form-group container (walk up to 4 ancestors)
    let row = el.parentElement;
    for (let depth = 0; row && depth < 5; depth += 1) {
      if (row.tagName === "BODY" || row.tagName === "FORM") break;
      const labelEl = row.querySelector(
        "label, .label, [class*='label' i], [class*='field-name' i], [class*='title' i], th"
      );
      if (labelEl && labelEl !== el && !labelEl.contains(el)) {
        const txt = cleanLabelText(labelEl.textContent);
        if (txt && txt.length < 120 && !PLACEHOLDER_DROPDOWN_TEXTS.has(txt.toLowerCase())) {
          return txt;
        }
      }
      // Check previous sibling column in a flex/grid row (common in Flipkart Seller Hub)
      if (el.parentElement && row.children && row.children.length >= 2) {
        const firstChild = row.children[0];
        if (firstChild && firstChild !== el && !firstChild.contains(el)) {
          const txt = cleanLabelText(firstChild.textContent);
          if (txt && txt.length > 1 && txt.length < 100 && !txt.includes("\n\n")) {
            return txt;
          }
        }
      }
      row = row.parentElement;
    }

    // 6. Fallback to placeholder or name
    if (el.placeholder && el.placeholder.trim()) return cleanLabelText(el.placeholder);
    if (el.name && el.name.trim()) return el.name.trim();
    return "";
  }

  function resolveSection(el) {
    const sectionRoot =
      el.closest &&
      el.closest("section, fieldset, [class*='section' i], [class*='card' i], [class*='panel' i]");
    if (!sectionRoot) return "";
    const heading = sectionRoot.querySelector(
      "h1, h2, h3, h4, legend, [role='heading'], [class*='section-title' i], [class*='card-title' i]"
    );
    if (heading && !heading.contains(el)) {
      const txt = heading.textContent.replace(/\s+/g, " ").trim();
      if (txt && txt.length < 100) return txt;
    }
    return "";
  }

  function buildCssPath(el) {
    const parts = [];
    let curr = el;
    let depth = 0;
    while (curr && curr.nodeType === 1 && depth < 5) {
      let part = curr.tagName.toLowerCase();
      if (curr.id && !isDynamicId(curr.id)) {
        part += `#${curr.id}`;
        parts.unshift(part);
        break;
      }
      if (curr.parentElement) {
        const siblings = Array.from(curr.parentElement.children).filter(
          (c) => c.tagName === curr.tagName
        );
        if (siblings.length > 1) {
          part += `:nth-of-type(${siblings.indexOf(curr) + 1})`;
        }
      }
      parts.unshift(part);
      curr = curr.parentElement;
      depth += 1;
    }
    return parts.join(" > ");
  }

  function getDataTestId(el) {
    return (
      (el.getAttribute &&
        (el.getAttribute("data-testid") ||
          el.getAttribute("data-test-id") ||
          el.getAttribute("data-qa"))) ||
      ""
    );
  }

  function isCustomDropdownTrigger(el, doc) {
    if (!el || !isElementVisible(el, doc)) return false;
    const tag = el.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return false;
    if (el.querySelector && el.querySelector("input, textarea, select")) return false;

    const role = el.getAttribute && el.getAttribute("role");
    const hasPopup = el.getAttribute && el.getAttribute("aria-haspopup");
    if (role === "combobox" || hasPopup === "listbox") return true;

    const cls = typeof el.className === "string" ? el.className.toLowerCase() : "";
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    const isSelectLikeClass =
      cls.includes("select") || cls.includes("dropdown") || cls.includes("combobox");
    const hasChevron = Boolean(el.querySelector && el.querySelector("svg"));

    if (
      (isSelectLikeClass || (tag === "button" && hasChevron) || PLACEHOLDER_DROPDOWN_TEXTS.has(text.toLowerCase())) &&
      text.length > 0 &&
      text.length < 80
    ) {
      // Ensure it is inside a labeled field row so we don't pick random nav buttons
      const label = resolveLabel(el, doc);
      return Boolean(label);
    }
    return false;
  }

  function findFormControls(doc) {
    const native = Array.from(
      doc.querySelectorAll('input, textarea, select, [contenteditable="true"]')
    );
    const potentialCustom = Array.from(
      doc.querySelectorAll(
        '[role="combobox"], [aria-haspopup="listbox"], [class*="select" i], [class*="dropdown" i], button'
      )
    );
    const custom = [];
    for (const el of potentialCustom) {
      if (native.includes(el)) continue;
      if (!isCustomDropdownTrigger(el, doc)) continue;
      // Avoid duplicate parent/child triggers
      if (custom.some((existing) => existing.contains(el) || el.contains(existing))) {
        continue;
      }
      custom.push(el);
    }
    return { native, custom };
  }

  function captureFormFields(doc, tabName = "") {
    if (!doc || !doc.querySelectorAll) return [];
    const fields = [];
    const seenRadioNames = new Set();
    const { native, custom } = findFormControls(doc);

    native.forEach((el) => {
      if (!isElementVisible(el, doc)) return;
      const tagName = el.tagName.toLowerCase();

      if (tagName === "input") {
        const inputType = (el.type || "text").toLowerCase();
        if (IGNORED_INPUT_TYPES.has(inputType)) return;

        if (inputType === "radio") {
          const groupName = el.name || "";
          if (groupName && seenRadioNames.has(groupName)) return;
          if (groupName) seenRadioNames.add(groupName);

          const groupRadios = groupName
            ? Array.from(doc.querySelectorAll(`input[type="radio"][name="${groupName}"]`))
            : [el];
          const checkedRadio = groupRadios.find((r) => r.checked);
          const groupLabel = resolveLabel(el, doc) || groupName;
          fields.push({
            key: slugifyKey(groupName || groupLabel, fields.length + 1),
            label: groupLabel,
            tabName: tabName || undefined,
            section: resolveSection(el),
            tag: "input",
            inputType: "radio",
            name: groupName,
            elementId: !isDynamicId(el.id) ? el.id : "",
            dataTestId: getDataTestId(el),
            ariaLabel: el.getAttribute("aria-label") || "",
            cssPath: buildCssPath(el),
            value: checkedRadio ? checkedRadio.value : "",
            displayText: checkedRadio ? resolveLabel(checkedRadio, doc) : "",
            required: Boolean(el.required),
            included: true,
          });
          return;
        }

        if (inputType === "checkbox") {
          const label = resolveLabel(el, doc);
          fields.push({
            key: slugifyKey(el.name || label, fields.length + 1),
            label: label || el.name || `Checkbox ${fields.length + 1}`,
            tabName: tabName || undefined,
            section: resolveSection(el),
            tag: "input",
            inputType: "checkbox",
            name: el.name || "",
            elementId: !isDynamicId(el.id) ? el.id : "",
            dataTestId: getDataTestId(el),
            ariaLabel: el.getAttribute("aria-label") || "",
            cssPath: buildCssPath(el),
            value: Boolean(el.checked),
            required: Boolean(el.required),
            included: true,
          });
          return;
        }

        const label = resolveLabel(el, doc);
        fields.push({
          key: slugifyKey(el.name || getDataTestId(el) || label, fields.length + 1),
          label: label || el.name || `Input ${fields.length + 1}`,
          tabName: tabName || undefined,
          section: resolveSection(el),
          tag: "input",
          inputType,
          name: el.name || "",
          elementId: !isDynamicId(el.id) ? el.id : "",
          dataTestId: getDataTestId(el),
          ariaLabel: el.getAttribute("aria-label") || "",
          placeholder: el.placeholder || "",
          cssPath: buildCssPath(el),
          value: el.value ?? "",
          required: Boolean(el.required),
          included: true,
        });
        return;
      }

      if (tagName === "textarea") {
        const label = resolveLabel(el, doc);
        fields.push({
          key: slugifyKey(el.name || getDataTestId(el) || label, fields.length + 1),
          label: label || el.name || `Textarea ${fields.length + 1}`,
          tabName: tabName || undefined,
          section: resolveSection(el),
          tag: "textarea",
          name: el.name || "",
          elementId: !isDynamicId(el.id) ? el.id : "",
          dataTestId: getDataTestId(el),
          ariaLabel: el.getAttribute("aria-label") || "",
          placeholder: el.placeholder || "",
          cssPath: buildCssPath(el),
          value: el.value ?? "",
          required: Boolean(el.required),
          included: true,
        });
        return;
      }

      if (tagName === "select") {
        const label = resolveLabel(el, doc);
        const selectedOptions = Array.from(el.selectedOptions || []);
        const value = el.multiple
          ? selectedOptions.map((o) => o.value)
          : el.value ?? "";
        const displayText = selectedOptions.map((o) => o.text.trim()).join(", ");
        fields.push({
          key: slugifyKey(el.name || getDataTestId(el) || label, fields.length + 1),
          label: label || el.name || `Select ${fields.length + 1}`,
          tabName: tabName || undefined,
          section: resolveSection(el),
          tag: "select",
          name: el.name || "",
          elementId: !isDynamicId(el.id) ? el.id : "",
          dataTestId: getDataTestId(el),
          ariaLabel: el.getAttribute("aria-label") || "",
          cssPath: buildCssPath(el),
          value,
          displayText,
          required: Boolean(el.required),
          included: true,
        });
        return;
      }

      if (el.getAttribute && el.getAttribute("contenteditable") === "true") {
        const label = resolveLabel(el, doc);
        fields.push({
          key: slugifyKey(getDataTestId(el) || label, fields.length + 1),
          label: label || `Rich Text ${fields.length + 1}`,
          tabName: tabName || undefined,
          section: resolveSection(el),
          tag: "contenteditable",
          elementId: !isDynamicId(el.id) ? el.id : "",
          dataTestId: getDataTestId(el),
          ariaLabel: el.getAttribute("aria-label") || "",
          cssPath: buildCssPath(el),
          value: el.innerText || el.textContent || "",
          included: true,
        });
      }
    });

    custom.forEach((el) => {
      const label = resolveLabel(el, doc);
      if (!label) return;
      const rawText = (el.textContent || "").replace(/\s+/g, " ").trim();
      const val = PLACEHOLDER_DROPDOWN_TEXTS.has(rawText.toLowerCase()) ? "" : rawText;
      fields.push({
        key: slugifyKey(getDataTestId(el) || label, fields.length + 1),
        label,
        tabName: tabName || undefined,
        section: resolveSection(el),
        tag: "custom-select",
        elementId: !isDynamicId(el.id) ? el.id : "",
        dataTestId: getDataTestId(el),
        ariaLabel: (el.getAttribute && el.getAttribute("aria-label")) || "",
        cssPath: buildCssPath(el),
        value: val,
        displayText: val,
        included: true,
      });
    });

    return fields;
  }

  function extractSummary(fields, flipkartMeta = {}) {
    const find = (patterns, pool = fields) => {
      for (const p of patterns) {
        const match = pool.find((f) => {
          const text = `${f.label || ""} ${f.name || ""} ${f.key || ""} ${f.placeholder || ""}`.toLowerCase();
          return p.test(text);
        });
        if (match && typeof match.value === "string" && match.value.trim()) {
          return match.value.trim();
        }
        if (match && match.displayText && match.displayText.trim()) {
          return match.displayText.trim();
        }
      }
      return "";
    };

    const fallbackTitle = [flipkartMeta.brand, flipkartMeta.vertical_name]
      .filter(Boolean)
      .join(" ")
      .trim();

    return {
      product_title:
        find([/\bproduct\s*title\b/, /\btitle\b/, /\bproduct\s*name\b/, /\bmodel\s*name\b/]) ||
        fallbackTitle,
      // Seller Hub's "... my top SKU?" prompts are captured as custom selects, not real SKUs.
      sku: find(
        [/\bseller\s*sku\b/, /\bsku\s*id\b/, /\bsku\b/],
        fields.filter((f) => f.tag !== "custom-select")
      ),
      brand: flipkartMeta.brand || find([/\bbrand\b/]),
      category: flipkartMeta.vertical_name || find([/\bvertical\b/, /\bcategory\b/]),
      vertical: flipkartMeta.vertical || "",
      vid: flipkartMeta.vid || "",
      vertical_name: flipkartMeta.vertical_name || "",
      images: Array.isArray(flipkartMeta.images) ? flipkartMeta.images : [],
      mrp: find([/\bmrp\b/, /\bmaximum\s*retail\s*price\b/]),
      selling_price: find([/\bselling\s*price\b/, /\byour\s*selling\s*price\b/, /\bprice\b/]),
      stock_qty: find([/\bstock\b/, /\binventory\b/, /\bquantity\b/, /\bqty\b/]),
      hsn: find([/\bhsn\b/]),
      flipkart_listing_id: find([/\bfsn\b/, /\blisting\s*id\b/]),
    };
  }

  function parseFlipkartUrl(url) {
    const raw = String(url || "");
    const hashIdx = raw.indexOf("#");
    const hashPart = hashIdx >= 0 ? raw.slice(hashIdx + 1) : raw;
    const qIdx = hashPart.indexOf("?");
    const route = qIdx >= 0 ? hashPart.slice(0, qIdx) : hashPart;
    const params = new URLSearchParams(qIdx >= 0 ? hashPart.slice(qIdx + 1) : "");
    return {
      route,
      isAddListing: route.includes("addListings/single"),
      vertical: params.get("vertical") || "",
      vid: params.get("vid") || "",
      brand: params.get("brand") || "",
      requestId: params.get("requestId") || "",
    };
  }

  function findFlipkartSubTabs(rootDoc) {
    const found = new Map();
    for (const doc of getAccessibleDocuments(rootDoc)) {
      const candidates = Array.from(
        doc.querySelectorAll("button, [role='tab'], a, div, span")
      );
      for (const el of candidates) {
        if (!isElementVisible(el, doc)) continue;
        if (el.children && el.children.length > 3) continue;
        const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (!txt || txt.length > 75) continue;
        for (const def of FLIPKART_TAB_DEFS) {
          if (def.pattern.test(txt)) {
            if (!found.has(def.canonical)) {
              found.set(def.canonical, el);
            } else {
              const prev = found.get(def.canonical);
              if (prev.contains(el)) found.set(def.canonical, el);
            }
            break;
          }
        }
      }
    }
    return found;
  }

  function detectFlipkartStep(doc, url) {
    const parsed = parseFlipkartUrl(url);
    const tabs = findFlipkartSubTabs(doc);
    if (tabs.size > 0 || parsed.requestId) {
      return { step: "details", parsed, tabs };
    }
    const bodyText = (doc.body && doc.body.textContent) || "";
    if (parsed.vertical || /Check for the Brand you want to sell/i.test(bodyText)) {
      return { step: "brand", parsed, tabs };
    }
    if (parsed.isAddListing || /Select The Vertical For Your Product/i.test(bodyText)) {
      return { step: "vertical", parsed, tabs };
    }
    return { step: "other", parsed, tabs };
  }

  function extractFlipkartMeta(doc, url) {
    const parsed = parseFlipkartUrl(url);
    let verticalName = "";
    let brand = parsed.brand || "";

    // Read breadcrumb values under "Select Vertical" / "Select Brand"
    const allEls = Array.from(doc.querySelectorAll("div, span, p"));
    for (const el of allEls) {
      if (el.children && el.children.length > 2) continue;
      const txt = (el.textContent || "").trim();
      if (txt === "Select Vertical" && el.nextElementSibling) {
        verticalName = el.nextElementSibling.textContent.trim();
      }
      if (txt === "Select Brand" && el.nextElementSibling && !brand) {
        const candidate = el.nextElementSibling.textContent.trim();
        if (candidate && candidate !== "Add Product Details") brand = candidate;
      }
    }

    if (!verticalName && parsed.vertical) {
      verticalName = parsed.vertical
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    }

    return {
      vertical: parsed.vertical,
      vid: parsed.vid,
      vertical_name: verticalName,
      brand,
    };
  }

  function captureUploadedImages(doc) {
    const images = [];
    const seenUrls = new Set();
    const imgs = Array.from(doc.querySelectorAll("img"));
    imgs.forEach((img) => {
      if (!isElementVisible(img, doc)) return;
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("data:image/svg")) return;
      const alt = (img.getAttribute("alt") || "").toLowerCase();
      if (src.toLowerCase().includes("sample") || alt.includes("sample")) return;
      if (src.includes("logo") || src.includes("icon") || src.includes("avatar")) return;
      const width = img.naturalWidth || img.width || 0;
      const height = img.naturalHeight || img.height || 0;
      if (width > 0 && width < 40 && height > 0 && height < 40) return;
      if (!src.startsWith("http") && !src.startsWith("data:image")) return;
      if (seenUrls.has(src)) return;
      seenUrls.add(src);
      const slotCard = img.closest("[class*='slot' i], [class*='image' i], [class*='thumb' i]");
      const slotLabel = slotCard
        ? cleanLabelText(slotCard.textContent).slice(0, 40)
        : `Image ${images.length + 1}`;
      images.push({
        slotIndex: images.length,
        slotLabel: slotLabel || `Image ${images.length + 1}`,
        url: src,
      });
    });
    return images.slice(0, 9);
  }

  function clickTabElement(tabEl) {
    if (!tabEl) return;
    const clickable =
      (tabEl.closest && tabEl.closest("[role='tab'], button, a")) || tabEl;
    dispatchClickSequence(clickable);
    if (clickable !== tabEl) dispatchClickSequence(tabEl);
  }

  function captureAllAccessibleFields(rootDoc, tabName = "") {
    const merged = [];
    for (const d of getAccessibleDocuments(rootDoc)) {
      merged.push(...captureFormFields(d, tabName));
    }
    return merged;
  }

  async function captureAllFlipkartTabs(doc, url) {
    const meta = extractFlipkartMeta(doc, url);
    const initialFields = captureAllAccessibleFields(doc);
    const tabs = findFlipkartSubTabs(doc);

    if (tabs.size === 0) {
      const images = captureUploadedImages(doc);
      const fullMeta = { ...meta, images };
      return {
        fields: initialFields,
        summary: extractSummary(initialFields, fullMeta),
        flipkartMeta: fullMeta,
        tabCounts: { Current: initialFields.length },
      };
    }

    const allFields = [];
    const seenKeys = new Set();
    const tabCounts = {};
    let images = [];

    // 1. Capture uploaded images if Image addition tab exists
    if (tabs.has("Image addition")) {
      clickTabElement(tabs.get("Image addition"));
      await sleep(350);
      images = captureUploadedImages(doc);
      tabCounts["Image addition"] = images.length;
    }

    // 2. Capture all detail tabs sequentially
    const detailTabNames = [
      "Price, Stock and Shipping Information",
      "Product Description",
      "Additional Description (Optional)",
    ];

    for (const tabName of detailTabNames) {
      const tabEl = tabs.get(tabName);
      if (!tabEl) continue;
      clickTabElement(tabEl);
      await sleep(450);
      const captured = captureAllAccessibleFields(doc, tabName);
      let count = 0;
      for (const f of captured) {
        const dedupeKey = `${tabName}::${f.tag}::${f.key}::${f.cssPath || normalizeText(f.label)}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);
        allFields.push(f);
        count += 1;
      }
      tabCounts[tabName] = count;
    }

    const finalFields = allFields.length > 0 ? allFields : initialFields;
    const fullMeta = { ...meta, images };
    return {
      fields: finalFields,
      summary: extractSummary(finalFields, fullMeta),
      flipkartMeta: fullMeta,
      tabCounts,
    };
  }

  function setNativeValue(el, value) {
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    const proto =
      el.tagName === "TEXTAREA"
        ? (win && win.HTMLTextAreaElement ? win.HTMLTextAreaElement.prototype : HTMLTextAreaElement.prototype)
        : el.tagName === "SELECT"
          ? (win && win.HTMLSelectElement ? win.HTMLSelectElement.prototype : HTMLSelectElement.prototype)
          : (win && win.HTMLInputElement ? win.HTMLInputElement.prototype : HTMLInputElement.prototype);

    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
  }

  function dispatchReactEvents(el) {
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    const EventCtor = (win && win.Event) || Event;
    el.dispatchEvent(new EventCtor("input", { bubbles: true }));
    el.dispatchEvent(new EventCtor("change", { bubbles: true }));
    el.dispatchEvent(new EventCtor("blur", { bubbles: true }));
  }

  function dispatchClickSequence(el) {
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    const MouseCtor = (win && win.MouseEvent) || (typeof MouseEvent !== "undefined" ? MouseEvent : null);
    if (MouseCtor) {
      el.dispatchEvent(new MouseCtor("mousedown", { bubbles: true }));
      el.dispatchEvent(new MouseCtor("mouseup", { bubbles: true }));
    }
    el.click();
  }

  function findBestCandidate(field, candidates, doc) {
    let bestEl = null;
    let bestScore = 0;

    const targetLabel = normalizeText(field.label);
    const targetAria = normalizeText(field.ariaLabel);
    const targetPlaceholder = normalizeText(field.placeholder);
    const targetSection = normalizeText(field.section);

    for (const el of candidates) {
      if (!isElementVisible(el, doc)) continue;
      let score = 0;

      const elTestId = getDataTestId(el);
      if (field.dataTestId && elTestId && field.dataTestId === elTestId) {
        score += 100;
      }
      if (field.name && el.name && field.name === el.name) {
        score += 80;
      }
      if (field.elementId && el.id && field.elementId === el.id) {
        score += 75;
      }

      const elLabel = normalizeText(resolveLabel(el, doc));
      if (targetLabel && elLabel) {
        if (targetLabel === elLabel) {
          score += 65;
        } else if (elLabel.includes(targetLabel) || targetLabel.includes(elLabel)) {
          score += 35;
        }
      }

      const elAria = normalizeText(el.getAttribute && el.getAttribute("aria-label"));
      if (targetAria && elAria && targetAria === elAria) {
        score += 45;
      }

      const elPlaceholder = normalizeText(el.placeholder);
      if (targetPlaceholder && elPlaceholder && targetPlaceholder === elPlaceholder) {
        score += 30;
      }

      if (targetSection) {
        const elSection = normalizeText(resolveSection(el));
        if (elSection && elSection === targetSection) {
          score += 15;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }

    if (bestScore >= 35) return bestEl;

    if (field.cssPath) {
      try {
        const fallback = doc.querySelector(field.cssPath);
        if (fallback && isElementVisible(fallback, doc)) return fallback;
      } catch {
        // Ignore invalid cssPath
      }
    }
    return null;
  }

  function highlightElement(el) {
    if (!el || !el.style) return;
    const prevOutline = el.style.outline;
    const prevTransition = el.style.transition;
    el.style.transition = "outline 0.2s ease";
    el.style.outline = "2px solid #059669";
    setTimeout(() => {
      el.style.outline = prevOutline;
      el.style.transition = prevTransition;
    }, 1800);
  }

  async function applyCustomDropdown(el, targetValue, doc) {
    const wanted = String(targetValue ?? "").trim();
    if (!wanted) return true; // Nothing to select for empty saved dropdown

    dispatchClickSequence(el);
    await sleep(220);

    const normalizedTarget = normalizeText(wanted);
    let match = null;

    for (let attempt = 0; attempt < 3 && !match; attempt += 1) {
      const options = Array.from(
        doc.querySelectorAll(
          '[role="option"], [role="listbox"] li, [role="listbox"] div, [class*="option" i], [class*="menu-item" i], [class*="dropdown-item" i], ul li'
        )
      ).filter((opt) => {
        if (!isElementVisible(opt, doc)) return false;
        if (el.contains(opt)) return false;
        const txt = (opt.textContent || "").trim();
        return txt.length > 0 && txt.length < 120;
      });

      match =
        options.find((opt) => normalizeText(opt.textContent) === normalizedTarget) ||
        options.find((opt) => normalizeText(opt.textContent).startsWith(normalizedTarget)) ||
        options.find((opt) => normalizeText(opt.textContent).includes(normalizedTarget));

      if (!match) await sleep(150);
    }

    if (match) {
      dispatchClickSequence(match);
      await sleep(100);
      return true;
    }

    // Close menu if no match
    dispatchClickSequence(el);
    return false;
  }

  async function applyTemplateFields(doc, fields) {
    if (!doc || !Array.isArray(fields)) {
      return { matchedCount: 0, totalIncluded: 0, skippedFields: [] };
    }

    const includedFields = fields.filter((f) => f && f.included !== false);
    const { native, custom } = findFormControls(doc);
    const allControls = [...native, ...custom];

    let matchedCount = 0;
    const skippedFields = [];

    for (const field of includedFields) {
      if (field.inputType === "radio" && field.name) {
        const radios = Array.from(
          doc.querySelectorAll(`input[type="radio"][name="${field.name}"]`)
        );
        const matchRadio = radios.find(
          (r) =>
            r.value === String(field.value) ||
            normalizeText(resolveLabel(r, doc)) === normalizeText(field.displayText || field.value)
        );
        if (matchRadio) {
          matchRadio.checked = true;
          dispatchReactEvents(matchRadio);
          highlightElement(matchRadio);
          matchedCount += 1;
          continue;
        }
      }

      const target = findBestCandidate(field, allControls, doc);
      if (!target) {
        skippedFields.push(field.label || field.key);
        continue;
      }

      const tag = target.tagName.toLowerCase();

      if (tag === "input" && (target.type || "").toLowerCase() === "checkbox") {
        const desired = Boolean(field.value);
        if (target.checked !== desired) {
          target.checked = desired;
          dispatchReactEvents(target);
        }
        highlightElement(target);
        matchedCount += 1;
        continue;
      }

      if (tag === "select") {
        const opts = Array.from(target.options || []);
        if (target.multiple && Array.isArray(field.value)) {
          const wanted = new Set(field.value.map((v) => String(v)));
          opts.forEach((opt) => {
            opt.selected = wanted.has(opt.value) || wanted.has(opt.text.trim());
          });
          dispatchReactEvents(target);
          highlightElement(target);
          matchedCount += 1;
          continue;
        }
        const strVal = String(field.value ?? "");
        const strText = normalizeText(field.displayText || strVal);
        const optMatch =
          opts.find((o) => o.value === strVal) ||
          opts.find((o) => normalizeText(o.text) === strText);
        if (optMatch) {
          setNativeValue(target, optMatch.value);
          dispatchReactEvents(target);
          highlightElement(target);
          matchedCount += 1;
          continue;
        }
      }

      if (target.getAttribute && target.getAttribute("contenteditable") === "true") {
        target.textContent = String(field.value ?? "");
        dispatchReactEvents(target);
        highlightElement(target);
        matchedCount += 1;
        continue;
      }

      if (
        (field.tag === "custom-select" || isCustomDropdownTrigger(target, doc)) &&
        tag !== "input" &&
        tag !== "select" &&
        tag !== "textarea"
      ) {
        const ok = await applyCustomDropdown(
          target,
          field.displayText || field.value,
          doc
        );
        if (ok) {
          highlightElement(target);
          matchedCount += 1;
        } else {
          skippedFields.push(field.label || field.key);
        }
        continue;
      }

      setNativeValue(target, String(field.value ?? ""));
      dispatchReactEvents(target);
      highlightElement(target);
      matchedCount += 1;
    }

    return {
      matchedCount,
      totalIncluded: includedFields.length,
      skippedFields,
    };
  }

  async function applyAcrossDocs(rootDoc, fields) {
    const docs = getAccessibleDocuments(rootDoc);
    let remaining = fields;
    let totalMatched = 0;
    const totalIncluded = (fields || []).filter((f) => f && f.included !== false).length;

    for (const d of docs) {
      if (!remaining.length) break;
      const res = await applyTemplateFields(d, remaining);
      totalMatched += res.matchedCount;
      remaining = remaining.filter((f) =>
        res.skippedFields.includes(f.label || f.key)
      );
    }

    return {
      matchedCount: totalMatched,
      totalIncluded,
      skippedFields: remaining.map((f) => f.label || f.key),
    };
  }

  async function applyAllFlipkartTabs(doc, fields) {
    const tabs = findFlipkartSubTabs(doc);
    if (tabs.size === 0) {
      return applyAcrossDocs(doc, fields);
    }

    const grouped = new Map();
    for (const f of fields || []) {
      const t = f.tabName || "Price, Stock and Shipping Information";
      if (!grouped.has(t)) grouped.set(t, []);
      grouped.get(t).push(f);
    }

    let matchedCount = 0;
    let totalIncluded = 0;
    const skippedFields = [];

    for (const [tabName, tabFields] of grouped.entries()) {
      const tabEl = tabs.get(tabName);
      if (tabEl) {
        clickTabElement(tabEl);
        await sleep(450);
      }
      const res = await applyAcrossDocs(doc, tabFields);
      matchedCount += res.matchedCount;
      totalIncluded += res.totalIncluded;

      // Second pass for dependent fields revealed dynamically on this tab
      if (res.skippedFields.length > 0) {
        await sleep(320);
        const retryFields = tabFields.filter((f) =>
          res.skippedFields.includes(f.label || f.key)
        );
        if (retryFields.length > 0) {
          const retry = await applyAcrossDocs(doc, retryFields);
          matchedCount += retry.matchedCount;
          skippedFields.push(...retry.skippedFields);
          continue;
        }
      }
      skippedFields.push(...res.skippedFields);
    }

    return { matchedCount, totalIncluded, skippedFields };
  }

  async function tryAttachImages(doc, imageDataUrls) {
    if (!Array.isArray(imageDataUrls) || imageDataUrls.length === 0) {
      return { uploadedCount: 0, totalImages: 0 };
    }
    const tabs = findFlipkartSubTabs(doc);
    if (tabs.has("Image addition")) {
      tabs.get("Image addition").click();
      await sleep(350);
    }
    const fileInput = doc.querySelector('input[type="file"]');
    if (!fileInput || typeof DataTransfer === "undefined") {
      return { uploadedCount: 0, totalImages: imageDataUrls.length };
    }

    let uploadedCount = 0;
    try {
      const dt = new DataTransfer();
      for (let i = 0; i < imageDataUrls.length; i += 1) {
        const item = imageDataUrls[i];
        if (!item || !item.dataUrl) continue;
        const resp = await fetch(item.dataUrl);
        const blob = await resp.blob();
        const ext = (blob.type && blob.type.split("/")[1]) || "jpg";
        const file = new File([blob], `product-image-${i + 1}.${ext}`, {
          type: blob.type || "image/jpeg",
        });
        dt.items.add(file);
        uploadedCount += 1;
      }
      if (dt.files.length > 0) {
        fileInput.files = dt.files;
        dispatchReactEvents(fileInput);
      }
    } catch {
      return { uploadedCount: 0, totalImages: imageDataUrls.length };
    }
    return { uploadedCount, totalImages: imageDataUrls.length };
  }

  function findButtonByText(doc, regex) {
    const btns = Array.from(doc.querySelectorAll("button, [role='button']"));
    return (
      btns.find((b) => isElementVisible(b, doc) && regex.test((b.textContent || "").trim())) ||
      null
    );
  }

  async function runBrandStep(doc, brandName) {
    if (!brandName) return { ok: false, reason: "No brand name saved in template." };
    const brandInput =
      doc.querySelector('input[type="text"]') ||
      Array.from(doc.querySelectorAll("input")).find((i) => isElementVisible(i, doc));
    if (!brandInput) {
      return { ok: false, reason: "Brand input box not found." };
    }

    setNativeValue(brandInput, brandName);
    dispatchReactEvents(brandInput);
    await sleep(150);

    const checkBtn = findButtonByText(doc, /^check brand$/i);
    if (checkBtn) {
      checkBtn.click();
    }

    // Poll up to 6 seconds for "Create new listing" button
    for (let i = 0; i < 20; i += 1) {
      await sleep(300);
      const createBtn = findButtonByText(doc, /^create new listing$/i);
      if (createBtn) {
        createBtn.click();
        return { ok: true };
      }
    }
    return { ok: false, reason: 'Timed out waiting for "Create new listing" button.' };
  }

  return {
    captureFormFields,
    captureAllFlipkartTabs,
    captureUploadedImages,
    extractSummary,
    extractFlipkartMeta,
    parseFlipkartUrl,
    detectFlipkartStep,
    findFlipkartSubTabs,
    applyTemplateFields,
    applyAllFlipkartTabs,
    tryAttachImages,
    runBrandStep,
    normalizeText,
  };
});
