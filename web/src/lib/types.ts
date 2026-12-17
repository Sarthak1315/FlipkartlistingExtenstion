export type FieldTag =
  | "input"
  | "textarea"
  | "select"
  | "contenteditable"
  | "custom-select";

export interface CapturedField {
  key: string;
  label: string;
  tabName?: string;
  section?: string;
  tag: FieldTag;
  inputType?: string;
  name?: string;
  elementId?: string;
  dataTestId?: string;
  ariaLabel?: string;
  placeholder?: string;
  cssPath?: string;
  value: string | boolean | string[];
  displayText?: string;
  required?: boolean;
  included?: boolean;
}

export interface SavedImageSlot {
  slotIndex: number;
  slotLabel: string;
  url: string;
}

export interface TemplateSummary {
  sku?: string;
  product_title?: string;
  brand?: string;
  category?: string;
  vertical?: string;
  vid?: string;
  vertical_name?: string;
  images?: SavedImageSlot[];
  mrp?: number | null;
  selling_price?: number | null;
  stock_qty?: number | null;
  hsn?: string;
  gst_percent?: string;
  flipkart_listing_id?: string;
}

export type SellerAccountStatus = "active" | "paused";
export type FlipkartEnvironment = "production" | "sandbox";
export type FlipkartAuthFlow = "client_credentials" | "authorization_code";

export interface SellerAccount {
  id: string;
  user_id: string;
  account_name: string;
  seller_id: string;
  store_email: string;
  marketplace: string;
  environment: FlipkartEnvironment;
  auth_flow: FlipkartAuthFlow;
  app_id: string;
  has_app_secret: boolean;
  app_secret_masked: string;
  has_access_token: boolean;
  has_refresh_token: boolean;
  token_expires_at: string | null;
  refresh_expires_at: string | null;
  token_scope: string;
  last_synced_at: string | null;
  last_api_error: string;
  is_default: boolean;
  status: SellerAccountStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ListingTemplate {
  id: string;
  template_code: string;
  user_id: string;
  seller_account_id: string | null;
  name: string;
  category: string;
  brand: string;
  source_url: string;
  fields: CapturedField[];
  summary: TemplateSummary;
  usage_count: number;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
  seller_accounts?: Pick<SellerAccount, "id" | "account_name" | "seller_id"> | null;
}

export type ListingStatus =
  | "listed"
  | "active"
  | "inactive"
  | "draft"
  | "qc_pending"
  | "failed"
  | "archived";

export interface ListingRecord {
  id: string;
  user_id: string;
  seller_account_id: string | null;
  template_id: string | null;
  template_code: string;
  flipkart_listing_id: string;
  listing_id: string;
  sku: string;
  product_title: string;
  category: string;
  mrp: number | null;
  selling_price: number | null;
  stock_qty: number | null;
  hsn: string;
  tax_code: string;
  fulfillment_profile: string;
  dispatch_sla: number | null;
  shipping_provider: string;
  procurement_type: string;
  location_id: string;
  package_details: Record<string, unknown>;
  api_raw: Record<string, unknown>;
  synced_from_api: boolean;
  status: ListingStatus;
  listing_url: string;
  applied_fields: CapturedField[];
  notes: string;
  listed_at: string;
  created_at: string;
  updated_at: string;
  seller_accounts?: Pick<SellerAccount, "id" | "account_name" | "seller_id"> | null;
  listing_templates?: Pick<ListingTemplate, "id" | "template_code" | "name"> | null;
}
