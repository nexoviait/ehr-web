import type { Prescription } from "@/types/api";

/** Money arrives as a decimal string in taka, e.g. "1234.50". */
export type Taka = string;

export type MedicineForm =
  | "tablet" | "capsule" | "syrup" | "suspension" | "solution" | "injection" | "saline" | "inhaler" | "drops" | "spray"
  | "cream" | "ointment" | "gel" | "lotion" | "powder" | "sachet" | "suppository" | "patch" | "other";

export const MEDICINE_FORMS: MedicineForm[] = ["tablet", "capsule", "syrup", "suspension", "solution", "injection", "saline", "inhaler", "drops", "spray", "cream", "ointment", "gel", "lotion", "powder", "sachet", "suppository", "patch", "other"];

export type StockStatus = "ok" | "low" | "out";
export type PaymentMethod = "cash" | "bkash" | "nagad" | "card";
export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" }, { value: "bkash", label: "bKash" }, { value: "nagad", label: "Nagad" }, { value: "card", label: "Card" },
];

export interface StockBatch {
  id: string;
  medicine_id: string;
  medicine?: { id: string; display_name: string };
  batch_no: string;
  expires_on: string | null;
  is_expired: boolean;
  quantity_received: number;
  quantity_on_hand: number;
  unit_cost: Taka;
  sale_price: Taka;
  received_on: string | null;
}

export interface Medicine {
  id: string;
  name: string;
  generic_name: string | null;
  strength: string | null;
  form: MedicineForm;
  /** "Napa 500mg Tablet" */
  display_name: string;
  manufacturer: string | null;
  barcode: string | null;
  sale_price: Taka;
  reorder_level: number;
  is_otc: boolean;
  is_active: boolean;
  /** Sellable units: on the shelf and not expired. */
  on_hand: number;
  stock_status: StockStatus;
  nearest_expiry: string | null;
  batches?: StockBatch[];
}

export type MedicineInput = {
  name: string; generic_name: string; strength: string; form: MedicineForm; manufacturer: string;
  barcode: string; sale_price: string; reorder_level: number; is_otc: boolean; is_active?: boolean;
};

export interface Supplier {
  id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  is_active: boolean;
  purchases_count?: number;
}

export interface Purchase {
  id: string;
  supplier: { id: string; name: string } | null;
  invoice_no: string | null;
  purchased_on: string;
  total_cost: Taka;
  notes: string | null;
  items?: StockBatch[];
  items_count?: number;
  created_by: { id: string; name: string } | null;
  created_at: string;
}

export type MovementType = "purchase" | "dispense" | "sale" | "adjustment" | "return";
export type AdjustReason = "damaged" | "expired" | "count" | "return" | "other";
export const ADJUST_REASONS: { value: AdjustReason; label: string }[] = [
  { value: "damaged", label: "Damaged / broken" },
  { value: "expired", label: "Expired, removed from shelf" },
  { value: "count", label: "Stock count correction" },
  { value: "return", label: "Returned to supplier" },
  { value: "other", label: "Other" },
];

export interface StockMovement {
  id: string;
  type: MovementType;
  quantity: number;
  balance_after: number;
  reason: AdjustReason | null;
  note: string | null;
  medicine?: { id: string; display_name: string };
  batch?: { id: string; batch_no: string; expires_on: string | null } | null;
  user?: { id: string; name: string } | null;
  reference: { type: "sale" | "purchase" | "return"; id: string; label: string } | null;
  created_at: string;
}

export interface SaleItem {
  id: string;
  medicine_id: string | null;
  prescription_item_id: string | null;
  medicine_name: string;
  batch_no: string | null;
  expires_on: string | null;
  quantity: number;
  unit_price: Taka;
  line_total: Taka;
  returned_quantity: number;
}

export type ReturnReason = "changed_mind" | "wrong_item" | "damaged" | "expired" | "adverse_reaction" | "other";
/** Label, and whether goods returned for this reason go back on the shelf. */
export const RETURN_REASONS: { value: ReturnReason; label: string; restock: boolean }[] = [
  { value: "changed_mind", label: "Customer changed mind", restock: true },
  { value: "wrong_item", label: "Wrong item given", restock: true },
  { value: "damaged", label: "Damaged / opened", restock: false },
  { value: "expired", label: "Expired or near expiry", restock: false },
  { value: "adverse_reaction", label: "Adverse reaction", restock: false },
  { value: "other", label: "Other", restock: true },
];

export interface SaleReturnRecord {
  id: string;
  return_no: string;
  amount: Taka;
  reason: ReturnReason;
  note: string | null;
  restocked: boolean;
  refund_method: PaymentMethod;
  by: string | null;
  created_at: string;
}

export type SaleStatus = "completed" | "partially_returned" | "returned";

export interface SalesSummary {
  count: number;
  gross: Taka;
  discount: Taka;
  refunded: Taka;
  net: Taka;
  profit: Taka;
  average_bill: Taka;
  returns_count: number;
  by_payment: { method: PaymentMethod; count: number; total: Taka }[];
  previous?: { count: number; net: Taka; profit: Taka };
}

export interface Sale {
  id: string;
  invoice_no: string;
  type: "dispense" | "walk_in";
  prescription_id: string | null;
  patient: { id: string; name: string } | null;
  customer_name: string | null;
  customer_phone: string | null;
  subtotal: Taka;
  discount: Taka;
  total: Taka;
  cost: Taka;
  refunded: Taka;
  net_total: Taka;
  status: SaleStatus;
  profit: Taka;
  payment_method: PaymentMethod;
  items?: SaleItem[];
  returns?: SaleReturnRecord[];
  items_count?: number;
  sold_by: { id: string; name: string } | null;
  created_at: string;
}

/** What the lookup suggests for one prescribed line. */
export interface DispensePlanLine {
  prescription_item_id: string;
  medication: string;
  dosage: string;
  duration: string;
  suggested_quantity: number | null;
  matches: Medicine[];
}

export interface LookupResult {
  data: Prescription;
  plan: DispensePlanLine[];
}

export interface DispenseResult {
  data: Prescription;
  sale: Sale | null;
}

export interface DayTotal { date: string; count: number; total: Taka; cost?: Taka; profit?: Taka }
export interface TopMedicine { name: string; quantity: number; revenue: Taka; profit: Taka }

export interface BatchAlert {
  batch_id: string;
  medicine_id: string;
  medicine: string;
  batch_no: string;
  expires_on: string;
  days_left: number;
  quantity: number;
}

export interface PharmacyOverview {
  sales_today: { count: number; total: Taka };
  sales_month: { count: number; total: Taka; profit: Taka };
  awaiting_dispensing: number;
  dispensed_today: number;
  stock: {
    medicines: number; stocked: number; low_stock: number; out_of_stock: number; expiring_30: number; expiring_90: number;
    expired_batches: number; value_cost: Taka; value_retail: Taka;
  };
  alerts: {
    low_stock: { id: string; medicine: string; on_hand: number; reorder_level: number }[];
    expiring: BatchAlert[];
    expired: BatchAlert[];
  };
  sales_last_7_days: DayTotal[];
  top_medicines: TopMedicine[];
}

export interface SalesReport {
  from: string;
  to: string;
  totals: { count: number; units: number; subtotal: Taka; discount: Taka; total: Taka; cost: Taka; profit: Taka; dispensing_count: number; walk_in_count: number };
  by_day: DayTotal[];
  by_payment: { method: PaymentMethod; count: number; total: Taka }[];
  top_medicines: TopMedicine[];
}

export interface StockReport {
  totals: { medicines: number; units: number; value_cost: Taka; value_retail: Taka };
  items: { id: string; name: string; generic_name: string | null; on_hand: number; reorder_level: number; status: StockStatus; nearest_expiry: string | null; value_cost: Taka; value_retail: Taka }[];
}
