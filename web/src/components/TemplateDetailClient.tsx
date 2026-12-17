"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Code2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type {
  CapturedField,
  ListingRecord,
  ListingTemplate,
  SellerAccount,
} from "@/lib/types";
import { CopyIdBadge } from "./CopyIdBadge";

interface TemplateDetailClientProps {
  template: ListingTemplate;
  accounts: SellerAccount[];
  relatedListings: ListingRecord[];
}

export function TemplateDetailClient({
  template,
  accounts,
  relatedListings,
}: TemplateDetailClientProps) {
  const router = useRouter();
  const [name, setName] = useState(template.name);
  const [templateCode, setTemplateCode] = useState(template.template_code);
  const [sellerAccountId, setSellerAccountId] = useState(
    template.seller_account_id ?? ""
  );
  const [category, setCategory] = useState(template.category ?? "");
  const [brand, setBrand] = useState(template.brand ?? "");
  const [fields, setFields] = useState<CapturedField[]>(
    Array.isArray(template.fields) ? template.fields : []
  );
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState(
    JSON.stringify(template.fields ?? [], null, 2)
  );
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleJsonMode() {
    setError(null);
    if (!jsonMode) {
      setJsonText(JSON.stringify(fields, null, 2));
      setJsonMode(true);
    } else {
      try {
        const parsed = JSON.parse(jsonText);
        if (!Array.isArray(parsed)) {
          setError("JSON must be an array of field objects.");
          return;
        }
        setFields(parsed);
        setJsonMode(false);
      } catch {
        setError("Invalid JSON syntax. Fix JSON before switching back.");
      }
    }
  }

  async function handleSave() {
    setError(null);
    setSavedBanner(false);

    let fieldsToSave = fields;
    if (jsonMode) {
      try {
        const parsed = JSON.parse(jsonText);
        if (!Array.isArray(parsed)) {
          setError("JSON must be an array of field objects.");
          return;
        }
        fieldsToSave = parsed;
        setFields(parsed);
      } catch {
        setError("Invalid JSON syntax.");
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/templates/${template.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          template_code: templateCode.trim(),
          seller_account_id: sellerAccountId || null,
          category: category.trim(),
          brand: brand.trim(),
          fields: fieldsToSave,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to update template.");
        return;
      }
      setTemplateCode(json.template.template_code);
      setFields(json.template.fields ?? []);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
      router.refresh();
    } catch {
      setError("Network error while saving changes.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/templates"
            className="rounded-xl border border-[#E5E2DC] bg-white p-2 text-[#14171F] hover:bg-[#FAF9F6]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold">{name || "Template"}</h1>
              <CopyIdBadge code={templateCode} />
            </div>
            <p className="mt-0.5 text-xs text-[#5B6270]">
              {fields.length} captured form fields • Reused {template.usage_count ?? 0} times
              {template.source_url ? ` • Captured from ${template.source_url}` : ""}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1E40AF] disabled:opacity-50"
        >
          {savedBanner ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving..." : savedBanner ? "Saved!" : "Save Changes"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Template Metadata */}
      <div className="grid gap-4 rounded-2xl border border-[#E5E2DC] bg-white p-5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B6270]">
            Template Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B6270]">
            Template ID
          </label>
          <input
            type="text"
            value={templateCode}
            onChange={(e) => setTemplateCode(e.target.value.toUpperCase())}
            className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 font-mono text-sm uppercase outline-none focus:border-[#1D4ED8] focus:bg-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B6270]">
            Seller Account
          </label>
          <select
            value={sellerAccountId}
            onChange={(e) => setSellerAccountId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
          >
            <option value="">Any / Unassigned</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.account_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B6270]">
            Brand / Category
          </label>
          <div className="mt-1 flex gap-2">
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Brand"
              className="w-1/2 rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-2.5 py-2 text-xs outline-none focus:border-[#1D4ED8]"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="w-1/2 rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-2.5 py-2 text-xs outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>
      </div>

      {/* Form Fields Editor */}
      <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E2DC] pb-4">
          <div>
            <h2 className="font-display text-base font-bold">
              Captured Flipkart Form Fields
            </h2>
            <p className="text-xs text-[#5B6270]">
              Toggle which fields to autofill or adjust their saved values before reusing this Template ID.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleJsonMode}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2DC] px-3 py-1.5 text-xs font-semibold text-[#14171F] hover:bg-[#F6F5F1]"
            >
              <Code2 className="h-3.5 w-3.5" />
              {jsonMode ? "Table View" : "JSON View"}
            </button>
            {!jsonMode && (
              <button
                type="button"
                onClick={() =>
                  setFields((prev) => [
                    ...prev,
                    {
                      key: `custom_field_${prev.length + 1}`,
                      label: "New Field",
                      tag: "input",
                      inputType: "text",
                      value: "",
                      included: true,
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Field
              </button>
            )}
          </div>
        </div>

        {jsonMode ? (
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            rows={18}
            className="mt-4 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] p-4 font-mono text-xs outline-none focus:border-[#1D4ED8]"
          />
        ) : fields.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#5B6270]">
            No fields captured yet. Add a field above or capture directly from Flipkart Seller Hub.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] text-[11px] uppercase tracking-wider text-[#5B6270]">
                  <th className="py-2 pr-3">Fill</th>
                  <th className="py-2 pr-3">Label</th>
                  <th className="py-2 pr-3">Section</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Saved Value</th>
                  <th className="py-2 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {fields.map((field, idx) => (
                  <tr key={`${field.key}-${idx}`} className="align-top">
                    <td className="py-2.5 pr-3">
                      <input
                        type="checkbox"
                        checked={field.included !== false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFields((prev) =>
                            prev.map((f, i) =>
                              i === idx ? { ...f, included: checked } : f
                            )
                          );
                        }}
                        className="mt-1.5 h-4 w-4 accent-[#1D4ED8]"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFields((prev) =>
                            prev.map((f, i) =>
                              i === idx ? { ...f, label: val } : f
                            )
                          );
                        }}
                        className="w-44 rounded-lg border border-[#E5E2DC] px-2.5 py-1.5 font-medium outline-none focus:border-[#1D4ED8]"
                      />
                      {field.name && (
                        <div className="mt-0.5 font-mono text-[10px] text-[#5B6270]">
                          name={field.name}
                        </div>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="text"
                        value={field.section ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFields((prev) =>
                            prev.map((f, i) =>
                              i === idx ? { ...f, section: val } : f
                            )
                          );
                        }}
                        placeholder="General"
                        className="w-32 rounded-lg border border-[#E5E2DC] px-2 py-1.5 outline-none focus:border-[#1D4ED8]"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <span className="inline-block rounded-md bg-[#F6F5F1] px-2 py-1 font-mono text-[11px] text-[#5B6270]">
                        {field.tag}
                        {field.inputType ? `:${field.inputType}` : ""}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      {typeof field.value === "boolean" ? (
                        <label className="inline-flex items-center gap-2 pt-1.5">
                          <input
                            type="checkbox"
                            checked={field.value}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setFields((prev) =>
                                prev.map((f, i) =>
                                  i === idx ? { ...f, value: checked } : f
                                )
                              );
                            }}
                            className="h-4 w-4 accent-[#1D4ED8]"
                          />
                          <span>{field.value ? "Checked" : "Unchecked"}</span>
                        </label>
                      ) : field.tag === "textarea" ? (
                        <textarea
                          rows={2}
                          value={Array.isArray(field.value) ? field.value.join(", ") : String(field.value ?? "")}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFields((prev) =>
                              prev.map((f, i) =>
                                i === idx ? { ...f, value: val } : f
                              )
                            );
                          }}
                          className="w-64 rounded-lg border border-[#E5E2DC] px-2.5 py-1.5 outline-none focus:border-[#1D4ED8]"
                        />
                      ) : (
                        <input
                          type="text"
                          value={Array.isArray(field.value) ? field.value.join(", ") : String(field.value ?? "")}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFields((prev) =>
                              prev.map((f, i) =>
                                i === idx ? { ...f, value: val } : f
                              )
                            );
                          }}
                          className="w-64 rounded-lg border border-[#E5E2DC] px-2.5 py-1.5 outline-none focus:border-[#1D4ED8]"
                        />
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setFields((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded-lg p-1.5 text-[#5B6270] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Listings created from this template */}
      <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
        <h2 className="font-display text-base font-bold">
          Listings Created Using {templateCode}
        </h2>
        {relatedListings.length === 0 ? (
          <p className="mt-2 text-xs text-[#5B6270]">
            No listings logged with this Template ID yet.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#E5E2DC]">
            {relatedListings.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-semibold">{item.product_title}</div>
                  <div className="text-xs text-[#5B6270]">
                    {item.sku && <span className="font-mono">SKU: {item.sku} </span>}
                    {item.flipkart_listing_id && (
                      <span className="font-mono">• FSN: {item.flipkart_listing_id}</span>
                    )}
                  </div>
                </div>
                <span className="rounded-full bg-[#F6F5F1] px-2.5 py-0.5 text-xs font-semibold capitalize">
                  {item.status.replace("_", " ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
