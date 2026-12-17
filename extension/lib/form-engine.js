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

  function normalizeText(str) {
    return String(str || "")
      .replace(/\s+/g, " ")
      .replace(/[*:\u00a0]+/g, " ")
      .trim()
      .toLowerCase();
  }

  function slugifyKey(str, fallbackIndex) {
    const slug = normalizeText(str)
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return slug || `field_${fallbackIndex}`;
  }

  function isDynamicId(id) {
    if (!id) return true;
    // Heuristic for React/MUI generated IDs like ":r1:", "mui-12", "react-select-3-input"
    if (/^:r[0-9a-z]+:/i.test(id)) return true;
    if (/^(mui|rc_select|react-select|headlessui)-/i.test(id)) return true;
    if (/\d{5,}/.test(id)) return true;
    return false;
  }

  function isElementVisible(el, doc) {
    if (!el || el.disabled) return false;
    if (el.closest && el.closest("#fliplist-shadow-host")) return false;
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
          return explicit.textContent.replace(/\s+/g, " ").trim();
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
      const txt = clone.textContent.replace(/\s+/g, " ").trim();
      if (txt) return txt;
    }

    // 3. aria-labelledby
    const labelledBy = el.getAttribute && el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const parts = labelledBy
        .split(/\s+/)
        .map((id) => doc.getElementById(id))
        .filter(Boolean)
        .map((n) => n.textContent.trim());
      if (parts.length) return parts.join(" ");
    }

    // 4. aria-label
    const ariaLabel = el.getAttribute && el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();

    // 5. Nearest form-group / row label
    const container =
      el.closest &&
      el.closest(
        ".form-group, .field-row, .attribute-row, [class*='field'], [class*='form-item'], [class*='input-group'], tr, td"
      );
    if (container) {
      const labelEl = container.querySelector(
        "label, .label, [class*='label'], [class*='title'], th"
      );
      if (labelEl && labelEl !== el && !labelEl.contains(el)) {
        const txt = labelEl.textContent.replace(/\s+/g, " ").trim();
        if (txt && txt.length < 120) return txt;
      }
      // Check previous cell in a table row
      if (container.tagName === "TD" && container.previousElementSibling) {
        const txt = container.previousElementSibling.textContent
          .replace(/\s+/g, " ")
          .trim();
        if (txt && txt.length < 120) return txt;
      }
    }

    // 6. Fallback to placeholder or name
    if (el.placeholder && el.placeholder.trim()) return el.placeholder.trim();
    if (el.name && el.name.trim()) return el.name.trim();
    return "";
  }

  function resolveSection(el) {
    const sectionRoot =
      el.closest &&
      el.closest("section, fieldset, [class*='section'], [class*='card'], [class*='panel']");
    if (!sectionRoot) return "";
    const heading = sectionRoot.querySelector(
      "h1, h2, h3, h4, legend, [role='heading'], [class*='section-title'], [class*='card-title']"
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

  function captureFormFields(doc) {
    if (!doc || !doc.querySelectorAll) return [];
    const fields = [];
    const seenRadioNames = new Set();

    const controls = doc.querySelectorAll(
      'input, textarea, select, [contenteditable="true"], [role="combobox"], [aria-haspopup="listbox"]'
    );

    controls.forEach((el) => {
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
          section: resolveSection(el),
          tag: "contenteditable",
          elementId: !isDynamicId(el.id) ? el.id : "",
          dataTestId: getDataTestId(el),
          ariaLabel: el.getAttribute("aria-label") || "",
          cssPath: buildCssPath(el),
          value: el.innerText || el.textContent || "",
          included: true,
        });
        return;
      }

      // Custom ARIA combobox / listbox trigger (when not already a native input/select)
      const role = el.getAttribute && el.getAttribute("role");
      const hasPopup = el.getAttribute && el.getAttribute("aria-haspopup");
      if (role === "combobox" || hasPopup === "listbox") {
        const label = resolveLabel(el, doc);
        const textVal = (el.textContent || "").replace(/\s+/g, " ").trim();
        fields.push({
          key: slugifyKey(getDataTestId(el) || label, fields.length + 1),
          label: label || `Dropdown ${fields.length + 1}`,
          section: resolveSection(el),
          tag: "custom-select",
          elementId: !isDynamicId(el.id) ? el.id : "",
          dataTestId: getDataTestId(el),
          ariaLabel: el.getAttribute("aria-label") || "",
          cssPath: buildCssPath(el),
          value: textVal,
          displayText: textVal,
          included: true,
        });
      }
    });

    return fields;
  }

  function extractSummary(fields) {
    const find = (patterns) => {
      for (const p of patterns) {
        const match = fields.find((f) => {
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

    return {
      product_title: find([/\bproduct\s*title\b/, /\btitle\b/, /\bproduct\s*name\b/]),
      sku: find([/\bseller\s*sku\b/, /\bsku\s*id\b/, /\bsku\b/]),
      brand: find([/\bbrand\b/]),
      category: find([/\bvertical\b/, /\bcategory\b/]),
      mrp: find([/\bmrp\b/, /\bmaximum\s*retail\s*price\b/]),
      selling_price: find([/\bselling\s*price\b/, /\byour\s*selling\s*price\b/, /\bprice\b/]),
      stock_qty: find([/\bstock\b/, /\binventory\b/, /\bquantity\b/, /\bqty\b/]),
      hsn: find([/\bhsn\b/]),
      flipkart_listing_id: find([/\bfsn\b/, /\blisting\s*id\b/]),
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
          score += 60;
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
    if (!targetValue) return false;
    el.click();
    await new Promise((r) => setTimeout(r, 180));
    const options = Array.from(
      doc.querySelectorAll('[role="option"], [role="listbox"] li, .ant-select-item-option')
    );
    const normalizedTarget = normalizeText(targetValue);
    const match = options.find(
      (opt) => normalizeText(opt.textContent) === normalizedTarget
    ) || options.find((opt) => normalizeText(opt.textContent).includes(normalizedTarget));

    if (match) {
      match.click();
      return true;
    }
    return false;
  }

  async function applyTemplateFields(doc, fields) {
    if (!doc || !Array.isArray(fields)) {
      return { matchedCount: 0, totalIncluded: 0, skippedFields: [] };
    }

    const includedFields = fields.filter((f) => f && f.included !== false);
    const allControls = Array.from(
      doc.querySelectorAll(
        'input, textarea, select, [contenteditable="true"], [role="combobox"], [aria-haspopup="listbox"]'
      )
    );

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
        field.tag === "custom-select" &&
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

      // Standard input / textarea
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

  return {
    captureFormFields,
    extractSummary,
    applyTemplateFields,
    normalizeText,
  };
});
