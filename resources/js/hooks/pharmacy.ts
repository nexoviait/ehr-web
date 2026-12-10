import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, apiError } from "@/lib/api";
import type { Paginated, Wrapped } from "@/types/api";
import type {
  AdjustReason, DispenseResult, ReturnReason, SalesSummary, LookupResult, Medicine, MedicineInput, PaymentMethod, PharmacyOverview, Purchase,
  Sale, SalesReport, StockMovement, StockReport, Supplier,
} from "@/types/pharmacy";

const get = <T,>(url: string, params?: object) => api.get<T>(url, { params }).then((r) => r.data);
const clean = (p: object) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== "" && v !== undefined && v !== null));

/** Any stock or sale change refreshes every pharmacy view (and the prescription queue). */
const PHARMACY: QueryKey[] = [["pharmacy"], ["prescriptions"]];

function useMutate<TVars, TResult>(fn: (v: TVars) => Promise<TResult>, success?: string, quietErrors = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      if (success) toast.success(success);
      await Promise.all(PHARMACY.map((queryKey) => qc.invalidateQueries({ queryKey })));
    },
    // Forms that show validation inline pass quietErrors and render the error themselves.
    onError: (error) => { if (!quietErrors) toast.error(apiError(error)); },
  });
}

// ------------------------------------------------------------------ Reads

export const usePharmacyOverview = () =>
  useQuery({ queryKey: ["pharmacy", "overview"], queryFn: () => get<Wrapped<PharmacyOverview>>("/pharmacy/overview").then((r) => r.data), refetchInterval: 60_000 });

export type MedicineFilters = { search?: string; stock?: "" | "low" | "out" | "expiring" | "in"; otc?: boolean; page?: number; per_page?: number; include_inactive?: boolean };

export const useMedicines = (p: MedicineFilters = {}, enabled = true) => {
  const params = clean({ ...p, otc: p.otc === undefined ? undefined : p.otc ? 1 : 0, include_inactive: p.include_inactive ? 1 : undefined });
  return useQuery({ queryKey: ["pharmacy", "medicines", params], queryFn: () => get<Paginated<Medicine>>("/pharmacy/medicines", params), placeholderData: keepPreviousData, enabled });
};

export const useMedicine = (id: string | null) =>
  useQuery({ queryKey: ["pharmacy", "medicine", id], queryFn: () => get<Wrapped<Medicine>>(`/pharmacy/medicines/${id}`).then((r) => r.data), enabled: !!id });

export const useStockMovements = (p: { medicine_id?: string; type?: string; page?: number; per_page?: number } = {}, enabled = true) => {
  const params = clean(p);
  return useQuery({ queryKey: ["pharmacy", "movements", params], queryFn: () => get<Paginated<StockMovement>>("/pharmacy/stock-movements", params), placeholderData: keepPreviousData, enabled });
};

export const useSuppliers = (search = "") =>
  useQuery({ queryKey: ["pharmacy", "suppliers", search], queryFn: () => get<Paginated<Supplier>>("/pharmacy/suppliers", clean({ search })).then((r) => r.data), placeholderData: keepPreviousData });

export const usePurchases = (p: { page?: number; supplier_id?: string; from?: string; to?: string } = {}) => {
  const params = clean(p);
  return useQuery({ queryKey: ["pharmacy", "purchases", params], queryFn: () => get<Paginated<Purchase>>("/pharmacy/purchases", params), placeholderData: keepPreviousData });
};

export const usePurchase = (id: string | null) =>
  useQuery({ queryKey: ["pharmacy", "purchase", id], queryFn: () => get<Wrapped<Purchase>>(`/pharmacy/purchases/${id}`).then((r) => r.data), enabled: !!id });

export type SaleFilters = { search?: string; type?: "" | "dispense" | "walk_in"; status?: "" | "completed" | "returned"; payment_method?: "" | PaymentMethod; from?: string; to?: string; page?: number; per_page?: number };

/** Bills plus a summary of everything the filters match (net of refunds, vs previous period). */
export const useSales = (p: SaleFilters = {}) => {
  const params = clean(p);
  return useQuery({ queryKey: ["pharmacy", "sales", params], queryFn: () => get<Paginated<Sale> & { summary: SalesSummary }>("/pharmacy/sales", params), placeholderData: keepPreviousData });
};

export const useReturnSale = () =>
  useMutate(
    (v: { saleId: string; items: { sale_item_id: string; quantity: number }[]; reason: ReturnReason; note: string }) =>
      api.post<Wrapped<Sale>>(`/pharmacy/sales/${v.saleId}/returns`, { items: v.items, reason: v.reason, note: v.note || null }).then((r) => r.data.data),
    "Return recorded",
    true,
  );

export const useSale = (id: string | null) =>
  useQuery({ queryKey: ["pharmacy", "sale", id], queryFn: () => get<Wrapped<Sale>>(`/pharmacy/sales/${id}`).then((r) => r.data), enabled: !!id });

export const useSalesReport = (from: string, to: string) =>
  useQuery({ queryKey: ["pharmacy", "report", "sales", from, to], queryFn: () => get<Wrapped<SalesReport>>("/pharmacy/reports/sales", { from, to }).then((r) => r.data), placeholderData: keepPreviousData });

export const useStockReport = () =>
  useQuery({ queryKey: ["pharmacy", "report", "stock"], queryFn: () => get<Wrapped<StockReport>>("/pharmacy/reports/stock").then((r) => r.data) });

// ------------------------------------------------------------------ Writes

/** Prescription lookup by code, with a dispensing plan (matches + suggested quantities). */
export const useDispenseLookup = () =>
  useMutation({ mutationFn: (code: string) => get<LookupResult>("/prescriptions/lookup", { code }) });

export type DispenseLine = { prescription_item_id: string; medicine_id: string; quantity: number };

export const useDispenseWithBill = () =>
  useMutate(
    (v: { code: string; items: DispenseLine[]; payment_method: PaymentMethod; discount: string }) =>
      api.post<DispenseResult>("/prescriptions/dispense", v).then((r) => r.data),
    "Dispensed and billed",
    true,
  );

export const useCreateSale = () =>
  useMutate(
    (v: { customer_name: string; customer_phone: string; items: { medicine_id: string; quantity: number }[]; payment_method: PaymentMethod; discount: string }) =>
      api.post<Wrapped<Sale>>("/pharmacy/sales", v).then((r) => r.data.data),
    "Sale completed",
    true,
  );

export const useSaveMedicine = () =>
  useMutate(
    (v: { id?: string; data: Partial<MedicineInput> }) =>
      (v.id ? api.patch<Wrapped<Medicine>>(`/pharmacy/medicines/${v.id}`, v.data) : api.post<Wrapped<Medicine>>("/pharmacy/medicines", v.data)).then((r) => r.data.data),
    "Medicine saved",
    true,
  );

export const useSaveSupplier = () =>
  useMutate(
    (v: { id?: string; data: Partial<Omit<Supplier, "id">> }) =>
      (v.id ? api.patch<Wrapped<Supplier>>(`/pharmacy/suppliers/${v.id}`, v.data) : api.post<Wrapped<Supplier>>("/pharmacy/suppliers", v.data)).then((r) => r.data.data),
    "Supplier saved",
    true,
  );

export type PurchaseLine = { medicine_id: string; batch_no: string; expires_on: string; quantity: number; unit_cost: string; sale_price: string };

export const useReceivePurchase = () =>
  useMutate(
    (v: { supplier_id: string; invoice_no: string; purchased_on: string; notes: string; items: PurchaseLine[] }) =>
      api.post<Wrapped<Purchase>>("/pharmacy/purchases", {
        ...v,
        supplier_id: v.supplier_id || null,
        items: v.items.map((i) => ({ ...i, sale_price: i.sale_price || null })),
      }).then((r) => r.data.data),
    "Stock received",
    true,
  );

export const useAdjustStock = () =>
  useMutate(
    (v: { stock_batch_id: string; quantity: number; reason: AdjustReason; note: string }) =>
      api.post<Wrapped<StockMovement>>("/pharmacy/stock-adjustments", v).then((r) => r.data.data),
    "Stock adjusted",
    true,
  );
