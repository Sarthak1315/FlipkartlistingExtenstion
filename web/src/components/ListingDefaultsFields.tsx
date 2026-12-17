"use client";

import {
  PROCUREMENT_TYPES,
  SHIPPING_PROVIDERS,
  type ListingDefaults,
  type SellerLocation,
} from "@/lib/flipkart-helpers";

const INPUT = "mt-1 w-full rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 text-sm";
const LABEL = "block text-xs font-semibold text-[#5B6270]";

interface Props {
  value: ListingDefaults;
  onChange: (next: ListingDefaults) => void;
  locations: SellerLocation[];
  loadingLocations: boolean;
  /** Left out until the account has saved credentials. */
  onLoadLocations?: () => void;
}

export function ListingDefaultsFields({
  value,
  onChange,
  locations,
  loadingLocations,
  onLoadLocations,
}: Props) {
  const field = (key: keyof ListingDefaults) => ({
    value: value[key] ?? "",
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
    ) => onChange({ ...value, [key]: e.target.value }),
  });

  return (
    <div className="space-y-3 rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
      <div>
        <div className="text-xs font-bold text-[#14171F]">Listing defaults</div>
        <p className="mt-0.5 text-[11px] text-[#5B6270]">
          Used when publishing to this account, unless the listing has its own values.
        </p>
      </div>

      <div>
        <label className={LABEL} htmlFor="default-location">
          Location ID
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="default-location"
            type="text"
            list="seller-locations"
            placeholder={onLoadLocations ? "Load locations or type the ID" : "Save & test first"}
            {...field("location_id")}
            className="w-full rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 font-mono text-sm"
          />
          <button
            type="button"
            onClick={onLoadLocations}
            disabled={!onLoadLocations || loadingLocations}
            className="shrink-0 rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 text-xs font-semibold hover:bg-[#F6F5F1] disabled:opacity-50"
          >
            {loadingLocations ? "Loading..." : "Load locations"}
          </button>
        </div>
        <datalist id="seller-locations">
          {locations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {[loc.name, loc.status].filter(Boolean).join(" - ")}
            </option>
          ))}
        </datalist>
        {locations.length > 0 && (
          <p className="mt-1 text-[11px] text-[#5B6270]">
            Found: {locations.map((l) => (l.name ? `${l.name} (${l.id})` : l.id)).join(", ")}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor="default-manufacturer">
            Manufacturer name and address
          </label>
          <textarea
            id="default-manufacturer"
            rows={2}
            {...field("manufacturer")}
            className={INPUT}
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="default-packer">
            Packer name and address
          </label>
          <textarea id="default-packer" rows={2} {...field("packer")} className={INPUT} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={LABEL} htmlFor="default-country">
            Country of origin
          </label>
          <input
            id="default-country"
            type="text"
            maxLength={2}
            placeholder="IN"
            {...field("country_of_origin")}
            className={`${INPUT} uppercase`}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="default-importer">
            Importer (only if not made in India)
          </label>
          <input id="default-importer" type="text" {...field("importer")} className={INPUT} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={LABEL} htmlFor="default-sla">
            Dispatch SLA (days)
          </label>
          <input
            id="default-sla"
            type="number"
            min={0}
            {...field("dispatch_sla")}
            className={INPUT}
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="default-provider">
            Shipping by
          </label>
          <select id="default-provider" {...field("shipping_provider")} className={INPUT}>
            <option value="">Not set</option>
            {SHIPPING_PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="default-procurement">
            Procurement
          </label>
          <select id="default-procurement" {...field("procurement_type")} className={INPUT}>
            <option value="">Not set</option>
            {PROCUREMENT_TYPES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["shipping_local", "Local delivery fee"],
            ["shipping_zonal", "Zonal delivery fee"],
            ["shipping_national", "National delivery fee"],
          ] as const
        ).map(([key, label]) => (
          <div key={key}>
            <label className={LABEL} htmlFor={`default-${key}`}>
              {label}
            </label>
            <input
              id={`default-${key}`}
              type="number"
              min={0}
              {...field(key)}
              className={INPUT}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
