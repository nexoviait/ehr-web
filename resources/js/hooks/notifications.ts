import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Tone = "info" | "good" | "warn" | "bad";

export interface AppNotification {
  id: string;
  /** e.g. "appointment.confirmed", "report.new", "vaccine.due" */
  kind: string;
  title: string;
  body: string | null;
  /** A path inside the recipient's own portal. */
  url: string | null;
  tone: Tone;
  read_at: string | null;
  created_at: string;
}

export interface NotificationPage {
  data: AppNotification[];
  meta: { current_page: number; last_page: number; per_page: number; total: number; unread: number };
}

/** The signed-in person's notifications; checked every minute (and when the tab regains focus). */
export const useNotifications = (p: { unread?: boolean; page?: number; per_page?: number } = {}) =>
  useQuery({
    queryKey: ["notifications", p],
    queryFn: () => api.get<NotificationPage>("/notifications", { params: { unread: p.unread ? 1 : undefined, page: p.page, per_page: p.per_page } }).then((r) => r.data),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    placeholderData: keepPreviousData,
  });

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
}
