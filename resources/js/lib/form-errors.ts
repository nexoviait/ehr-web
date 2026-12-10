import { AxiosError } from "axios";

export type FieldErrors = Record<string, string>;

/** What a form should show for a failed request: messages next to fields, and/or one message above the form. */
export interface FormFailure {
  fields: FieldErrors;
  message: string | null;
}

type ErrorBody = { message?: string; errors?: Record<string, string[]> };

/**
 * Turns any request failure into something a person can act on. Validation errors (422) go to
 * their fields; everything else (offline, rate limit, expired session, server fault) becomes one
 * plain-language message, never a raw status code.
 */
export function parseFormError(error: unknown): FormFailure {
  if (!(error instanceof AxiosError)) {
    return { fields: {}, message: "Something went wrong. Please try again." };
  }
  if (!error.response) {
    return { fields: {}, message: "We couldn't reach the server. Check your internet connection and try again." };
  }

  const { status } = error.response;
  const body = (error.response.data ?? {}) as ErrorBody;

  if (status === 422 && body.errors) {
    const fields = Object.fromEntries(Object.entries(body.errors).map(([key, messages]) => [key, messages[0] ?? ""]));
    return { fields, message: null };
  }
  if (status === 429) {
    const wait = Number(error.response.headers?.["retry-after"]);
    return { fields: {}, message: body.message ?? `Too many attempts. Please wait ${Number.isFinite(wait) ? `${wait} seconds` : "a minute"} and try again.` };
  }
  if (status === 419) return { fields: {}, message: "Your session expired. Please refresh the page and try again." };
  if (status >= 500) return { fields: {}, message: "Something went wrong on our side. Please try again in a moment." };

  return { fields: {}, message: body.message ?? "Something went wrong. Please try again." };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Client-side checks that mirror the server's rules, with the same wording. */
export const check = {
  email(value: string) {
    if (!value.trim()) return "Enter your email address.";
    if (!EMAIL.test(value.trim())) return "Enter a valid email address, like name@example.com.";
    return undefined;
  },
  required(value: string, message: string) {
    return value.trim() ? undefined : message;
  },
  newPassword(value: string, min = 8) {
    if (!value) return "Choose a password.";
    if (value.length < min) return `Use at least ${min} characters for your password.`;
    return undefined;
  },
  confirmation(value: string, password: string) {
    if (!value) return "Re-enter your password.";
    if (value !== password) return "The two passwords do not match.";
    return undefined;
  },
};

/** Drops the fields that passed, so `Object.keys(errors).length` says whether the form is valid. */
export const compact = (errors: Record<string, string | undefined>): FieldErrors =>
  Object.fromEntries(Object.entries(errors).filter((e): e is [string, string] => !!e[1]));

/** Moves focus to the first field with an error, the way assistive technology expects. */
export function focusFirstError(form: HTMLFormElement | null, errors: FieldErrors) {
  const first = Object.keys(errors)[0];
  if (!form || !first) return;
  (form.elements.namedItem(first) as HTMLElement | null)?.focus();
}
