"use client";

import { X } from "lucide-react";
import { useState } from "react";
import type { FlipkartListingDetails } from "@/lib/flipkart-helpers";
import { sendToFlipkart } from "@/lib/sync-client";
import type { ListingRecord } from "@/lib/types";

const INPUT = "mt-1 w-full rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 text-sm";
const LABEL = "block text-xs font-semibold text-[#5B6270]";

interface Props {
  kind: "price" | "inventory";
  item: ListingRecord;
  onClose: () => void;
  onSaved: (listing: ListingRecord, message: string) => void;
}

export function QuickEditModal({ kind, item, onClose, onSaved }: Props) {
  const locations = (item.api_raw as FlipkartListingDetails).locations ?? [];
  const stockAt = (id: string) => String(locations.find((l) => l.id === id)?.inventory ?? "");
  const firstLocation = item.location_id || locations[0]?.id || "";

  const [mrp, setMrp] = useState(String(item.mrp ?? ""));
  const [sellingPrice, setSellingPrice] = useState(String(item.selling_price ?? ""));
  const [locationId, setLocationId] = useState(firstLocation);
  const [inventory, setInventory] = useState(stockAt(firstLocation));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const { listing, warnings } = await sendToFlipkart({
        seller_account_id: item.seller_account_id ?? "",
        mode: kind,
        sku: item.sku,
        edits:
          kind === "price"
            ? { mrp, selling_price: sellingPrice }
            : { inventory, location_id: locationId },
      });
      onSaved(
        listing,
        `${kind === "price" ? "Price" : "Stock"} updated on Flipkart for "${item.sku}".${
          warnings.length ? ` Flipkart warned: ${warnings.join(" ")}` : ""
        }`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the server.");
    } finally {
      setSending(false);
    }
  }

  const numberInput = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    min: number
  ) => (
    <div>
      <label className={LABEL} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT}
      />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-edit-heading"
        className="w-full max-w-sm rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between">
          <div className="min-w-0">
            <h2 id="quick-edit-heading" className="font-display text-lg font-bold">
              {kind === "price" ? "Change price" : "Change stock"}
            </h2>
            <p className="truncate font-mono text-xs text-[#5B6270]">
              {item.sku} - {item.seller_accounts?.account_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-[#5B6270] hover:bg-[#F6F5F1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3">
          {kind === "price" ? (
            <div className="grid grid-cols-2 gap-3">
              {numberInput("quick-mrp", "MRP (₹)", mrp, setMrp, 1)}
              {numberInput("quick-price", "Selling price (₹)", sellingPrice, setSellingPrice, 1)}
            </div>
          ) : (
            <>
              {locations.length > 1 && (
                <div>
                  <label className={LABEL} htmlFor="quick-location">
                    Location
                  </label>
                  <select
                    id="quick-location"
                    value={locationId}
                    onChange={(e) => {
                      setLocationId(e.target.value);
                      setInventory(stockAt(e.target.value));
                    }}
                    className={INPUT}
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {numberInput("quick-stock", "Stock", inventory, setInventory, 0)}
            </>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E5E2DC] px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="rounded-xl bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {sending ? "Sending..." : "Update on Flipkart"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
