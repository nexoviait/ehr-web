import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, apiError } from "@/lib/api";
import type { Role, User, Wrapped } from "@/types/api";

/** Account changes show up in the user list, the doctor directory and the admin dashboard. */
function useUserMutation<T, R>(fn: (v: T) => Promise<R>, success: (r: R) => string, quiet = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r) => {
      toast.success(success(r));
      await Promise.all([["admin"], ["directory"], ["patients"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
    },
    onError: (e) => { if (!quiet) toast.error(apiError(e)); },
  });
}

const user = (r: { data: Wrapped<User> }) => r.data.data;

export type NewUser = {
  name: string;
  email: string;
  phone: string;
  roles: Role[];
  password: string | null;
  doctor?: { department_id: string; specialization: string; bmdc_number: string };
};

export const useCreateUser = () =>
  useUserMutation(
    (v: NewUser) => api.post<Wrapped<User>>("/admin/users", { ...v, phone: v.phone || null }).then(user),
    (u) => `Account created for ${u.name}`,
    true,
  );

export const useUpdateUser = () =>
  useUserMutation(
    (v: { id: string; name: string; email: string; phone: string }) =>
      api.patch<Wrapped<User>>(`/admin/users/${v.id}`, { name: v.name, email: v.email, phone: v.phone || null }).then(user),
    () => "Details saved",
    true,
  );

export const useSetRoles = () =>
  useUserMutation((v: { id: string; roles: Role[] }) => api.put<Wrapped<User>>(`/admin/users/${v.id}/roles`, { roles: v.roles }).then(user), () => "Roles updated");

export const useSetActive = () =>
  useUserMutation(
    (v: { id: string; active: boolean }) => api.post<Wrapped<User>>(`/admin/users/${v.id}/${v.active ? "activate" : "deactivate"}`).then(user),
    (u) => (u.is_active ? `${u.name} can sign in again` : `${u.name} is deactivated and signed out`),
  );

export const useSendPasswordReset = () =>
  useUserMutation((id: string) => api.post<{ message: string }>(`/admin/users/${id}/password-reset`).then((r) => r.data), (r) => r.message);
