import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, apiError } from "@/lib/api";
import type { SiteSettings, Wrapped } from "@/types/api";

/** The site's name, logo and public text. Public; changes rarely, so it is kept for a while. */
export const useSite = () =>
  useQuery({ queryKey: ["site"], queryFn: () => api.get<Wrapped<SiteSettings>>("/site").then((r) => r.data.data), staleTime: 5 * 60_000 });

export const useAdminSettings = () =>
  useQuery({ queryKey: ["admin", "settings"], queryFn: () => api.get<Wrapped<SiteSettings>>("/admin/settings").then((r) => r.data.data) });

function useSettingsMutation<T>(fn: (v: T) => Promise<SiteSettings>, success: string, quiet = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      toast.success(success);
      qc.setQueryData(["site"], data);
      qc.setQueryData(["admin", "settings"], data);
    },
    onError: (e) => { if (!quiet) toast.error(apiError(e)); },
  });
}

export const useSaveSettings = () =>
  useSettingsMutation((v: Partial<SiteSettings>) => api.put<Wrapped<SiteSettings>>("/admin/settings", v).then((r) => r.data.data), "Settings saved", true);

/** Uploadable images: the logo and favicon are public; the report signature is not. */
export type BrandAsset = "logo" | "favicon" | "signature";

export const useUploadBrandAsset = () =>
  useSettingsMutation((v: { kind: BrandAsset; file: File }) => {
    const body = new FormData();
    body.append("file", v.file);
    return api.post<Wrapped<SiteSettings>>(`/admin/settings/${v.kind}`, body).then((r) => r.data.data);
  }, "Image updated", true);

export const useRemoveBrandAsset = () =>
  useSettingsMutation((kind: BrandAsset) => api.delete<Wrapped<SiteSettings>>(`/admin/settings/${kind}`).then((r) => r.data.data), "Image removed");
