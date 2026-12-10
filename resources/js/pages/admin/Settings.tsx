import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Building2, ImageUp, LifeBuoy, Loader2, LogIn, Palette, PenLine, Trash2, Upload } from "lucide-react";
import { Card, PageHeader, Spinner } from "@/components/app-ui";
import { CardHead } from "@/components/dashboard";
import { BrandLogo } from "@/components/site";
import { useAdminSettings, useRemoveBrandAsset, useSaveSettings, useUploadBrandAsset, type BrandAsset } from "@/hooks/site";
import { focusFirstError, parseFormError, type FieldErrors } from "@/lib/form-errors";
import { cn } from "@/lib/utils";
import type { SiteSettings } from "@/types/api";

type TextKey = Exclude<keyof SiteSettings, "logo_url" | "favicon_url" | "signature_preview">;
type Values = Record<TextKey, string>;

const fieldCls = "h-11 w-full rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 aria-[invalid=true]:border-destructive";
const areaCls = "w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 aria-[invalid=true]:border-destructive";

/** Field metadata: label, limit and help, in the order shown. Limits match the server. */
const FIELDS: Record<TextKey, { label: string; max: number; hint?: string; placeholder?: string; multiline?: boolean; type?: string; required?: boolean }> = {
  site_name: { label: "Site name", max: 60, required: true, hint: "Shown in the header, the browser tab and emails." },
  site_tagline: { label: "Tagline", max: 120, hint: "One line under the name on phones, and the page description for search engines." },
  login_headline: { label: "Sign-in headline", max: 160, multiline: true, hint: "The large text beside the sign-in form on computers." },
  login_subtitle: { label: "Sign-in subtitle", max: 300, multiline: true, hint: "Optional. A sentence under the headline." },
  help_desk_title: { label: "Help desk text", max: 60, placeholder: "Emergency support 24/7", hint: "Leave both help desk fields empty to hide the help desk card." },
  help_desk_phone: { label: "Help desk phone", max: 40, type: "tel", placeholder: "+8809612345678", hint: "Tapping it calls this number." },
  phone: { label: "Phone", max: 40, type: "tel", placeholder: "+880 2 1234 5678" },
  email: { label: "Email", max: 120, type: "email", placeholder: "info@hospital.com" },
  website: { label: "Website", max: 200, type: "url", placeholder: "https://hospital.com" },
  address: { label: "Address", max: 300, multiline: true, placeholder: "House, road, area, city" },
  clinic_name: { label: "Name on documents", max: 120, hint: "Printed at the top of lab reports, receipts and sales reports. Leave empty to use the site name." },
  clinic_tagline: { label: "Subtitle on documents", max: 120, placeholder: "Diagnostic & Pathology Laboratory" },
  clinic_licence: { label: "Licence / registration", max: 120, placeholder: "DGHS Licence No. …" },
  receipt_footer: { label: "Receipt footer", max: 200, placeholder: "Thank you. Get well soon!" },
  report_footer: { label: "Lab report footer note", max: 300, multiline: true, hint: "Optional. Printed in small type at the bottom of every lab report page." },
  signatory_name: { label: "Signatory name", max: 120, placeholder: "Dr. Farhana Islam", hint: "Printed under the signature, e.g. the consultant pathologist." },
  signatory_title: { label: "Qualifications and designation", max: 200, placeholder: "MBBS, M.Phil (Pathology), Consultant Pathologist" },
};

const SECTIONS: { id: string; title: string; sub: string; icon: typeof Palette; keys: TextKey[]; extra?: "branding" | "signature" }[] = [
  { id: "branding", title: "Branding", sub: "Name, logo and browser icon", icon: Palette, keys: ["site_name", "site_tagline"], extra: "branding" },
  { id: "signin", title: "Sign-in page", sub: "What people read before they sign in", icon: LogIn, keys: ["login_headline", "login_subtitle"] },
  { id: "contact", title: "Contact and help desk", sub: "Shown in the app and printed on documents", icon: LifeBuoy, keys: ["help_desk_title", "help_desk_phone", "phone", "email", "website", "address"] },
  { id: "documents", title: "Documents", sub: "Letterhead and footers of PDFs", icon: Building2, keys: ["clinic_name", "clinic_tagline", "clinic_licence", "receipt_footer", "report_footer"] },
  { id: "signature", title: "Report signature", sub: "Who signs lab reports, and their signature", icon: PenLine, keys: ["signatory_name", "signatory_title"], extra: "signature" },
];

const toValues = (s: SiteSettings): Values =>
  Object.fromEntries((Object.keys(FIELDS) as TextKey[]).map((k) => [k, s[k] ?? ""])) as Values;

/** Administrators brand the site and edit every piece of public text in one place. */
export default function AdminSettings() {
  const settings = useAdminSettings();

  return (
    <>
      <PageHeader title="Settings" subtitle="Branding, contact details and the text people see across the site and on printed documents." />
      {settings.isLoading || !settings.data ? <Spinner /> : <SettingsForm initial={settings.data} />}
    </>
  );
}

function SettingsForm({ initial }: { initial: SiteSettings }) {
  const save = useSaveSettings();
  const [values, setValues] = useState<Values>(() => toValues(initial));
  const [saved, setSaved] = useState<Values>(() => toValues(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const form = useRef<HTMLFormElement>(null);
  const dirty = useMemo(() => (Object.keys(values) as TextKey[]).filter((k) => values[k] !== saved[k]), [values, saved]);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty.length]);

  function onChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const key = e.target.name as TextKey;
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!values.site_name.trim()) {
      const found = { site_name: "Enter the site name." };
      setErrors(found);
      focusFirstError(form.current, found);
      return;
    }
    const changes = Object.fromEntries(dirty.map((k) => [k, values[k].trim() || null]));
    save.mutate(changes, {
      onSuccess: (data) => { const next = toValues(data); setValues(next); setSaved(next); setErrors({}); },
      onError: (err) => { const f = parseFormError(err); setErrors(f.fields); focusFirstError(form.current, f.fields); },
    });
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="mx-auto max-w-4xl space-y-6">
      <nav aria-label="Settings sections" className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            <s.icon className="h-4 w-4" aria-hidden />{s.title}
          </a>
        ))}
      </nav>

      {SECTIONS.map((s) => (
        <Card key={s.id} className="scroll-mt-24 overflow-hidden p-0">
          <section id={s.id} aria-labelledby={`${s.id}-title`}>
            <CardHead title={s.title} sub={s.sub} />
            <div className="space-y-6 border-t border-border p-5">
              {s.extra === "branding" && <BrandAssets settings={initial} />}
              {s.extra === "signature" && <SignatureAsset settings={initial} name={values.signatory_name} title={values.signatory_title} />}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {s.keys.map((k) => (
                  <TextField key={k} name={k} value={values[k]} onChange={onChange} error={errors[k]} />
                ))}
              </div>
            </div>
          </section>
        </Card>
      ))}

      {/* Save bar: stays in reach while scrolling, above the phone tab bar. */}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-2 rounded-2xl border border-border bg-card/95 p-3 shadow-soft backdrop-blur sm:flex-row sm:items-center lg:bottom-4">
        <p className={cn("flex-1 text-sm", dirty.length ? "font-medium text-amber-700" : "text-muted-foreground")}>
          {dirty.length ? `${dirty.length} unsaved ${dirty.length === 1 ? "change" : "changes"}` : "All changes saved. Images save as soon as you upload them."}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button type="button" disabled={!dirty.length || save.isPending} onClick={() => { setValues(saved); setErrors({}); }} className="h-10 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted disabled:opacity-50">Discard</button>
          <button type="submit" disabled={!dirty.length || save.isPending} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-50">
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
          </button>
        </div>
      </div>
    </form>
  );
}

function TextField({ name, value, onChange, error }: { name: TextKey; value: string; onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void; error?: string }) {
  const f = FIELDS[name];
  const id = `setting-${name}`;
  const common = {
    id, name, value, onChange, maxLength: f.max, placeholder: f.placeholder,
    "aria-invalid": error ? true : undefined, "aria-describedby": `${id}-help`,
  };
  return (
    <div className={cn(f.multiline && "sm:col-span-2")}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">{f.label}{f.required && <span className="text-destructive"> *</span>}</label>
        <span className={cn("text-[11px] tabular-nums", value.length > f.max * 0.9 ? "text-amber-700" : "text-muted-foreground")}>{value.length}/{f.max}</span>
      </div>
      {f.multiline ? <textarea {...common} rows={2} className={areaCls} /> : <input {...common} type={f.type ?? "text"} className={fieldCls} />}
      <p id={`${id}-help`} className={cn("mt-1 text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error ?? f.hint}</p>
    </div>
  );
}

// ------------------------------------------------------------------ logo and favicon

function BrandAssets({ settings }: { settings: SiteSettings }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[3fr_2fr]">
      <AssetPicker
        kind="logo"
        title="Logo"
        url={settings.logo_url}
        accept="image/png,image/jpeg,image/webp"
        hint="PNG, JPG or WebP, up to 2 MB. A transparent PNG works best. A wide logo that includes the name is shown on its own."
        preview={
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="flex h-16 items-center rounded-xl border border-border bg-card px-4"><BrandLogo compact /></div>
            <div className="flex h-16 items-center rounded-xl bg-gradient-primary px-4 text-primary-foreground"><BrandLogo onBrand compact /></div>
          </div>
        }
      />
      <AssetPicker
        kind="favicon"
        title="Favicon"
        url={settings.favicon_url}
        accept="image/png,image/x-icon,.ico"
        hint="Square PNG or ICO, 16 to 1024 pixels, up to 512 KB. Shown in the browser tab and bookmarks."
        preview={
          <div className="flex h-16 items-end rounded-xl bg-muted px-3">
            <div className="flex h-10 w-full max-w-56 items-center gap-2 rounded-t-lg bg-card px-3 text-xs shadow-soft">
              <img src={settings.favicon_url ?? "/favicon.ico"} alt="" className="h-4 w-4 object-contain" />
              <span className="truncate font-medium">{settings.site_name}</span>
            </div>
          </div>
        }
      />
    </div>
  );
}

// ------------------------------------------------------------------ report signature

/** The signature printed on lab reports, previewed as it will appear above the signatory's name. */
function SignatureAsset({ settings, name, title }: { settings: SiteSettings; name: string; title: string }) {
  const image = settings.signature_preview ?? null;
  return (
    <AssetPicker
      kind="signature"
      title="Signature"
      url={image}
      accept="image/png,image/jpeg,image/webp"
      hint="PNG, JPG or WebP, up to 1 MB. Sign in dark ink on white paper and scan it, or use a transparent PNG. It is never shown on the website, only printed on lab reports."
      preview={
        <div className="flex justify-end rounded-xl border border-border bg-white px-5 py-4 text-right text-zinc-900">
          <div className="w-64">
            <div className="flex h-14 items-end justify-end">
              {image ? <img src={image} alt="Signature" className="max-h-14 max-w-full object-contain" /> : <span className="text-xs text-zinc-400">No signature uploaded</span>}
            </div>
            <div className="mt-1 border-t border-zinc-400 pt-1 text-xs">
              <p className="font-semibold">{name.trim() || "Signatory name"}</p>
              {title.trim() && <p className="text-zinc-500">{title.trim()}</p>}
              <p className="text-zinc-500">Authorised signatory</p>
            </div>
          </div>
        </div>
      }
    />
  );
}

function AssetPicker({ kind, title, url, accept, hint, preview }: { kind: BrandAsset; title: string; url: string | null; accept: string; hint: string; preview: ReactNode }) {
  const upload = useUploadBrandAsset();
  const remove = useRemoveBrandAsset();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = upload.isPending || remove.isPending;

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    upload.mutate({ kind, file }, { onError: (err) => { const f = parseFormError(err); setError(f.fields.file ?? f.message ?? "Upload failed."); } });
  }

  return (
    <div className="rounded-xl border border-border p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium"><ImageUp className="h-4 w-4 text-muted-foreground" aria-hidden />{title}</p>
        {url
          ? <span className="text-xs font-medium text-emerald-700">{kind === "signature" ? "Uploaded" : "Custom"}</span>
          : <span className="text-xs text-muted-foreground">{kind === "signature" ? "Not uploaded" : "Default"}</span>}
      </div>
      {preview}
      <div className="mt-3 flex flex-wrap gap-2">
        <input ref={input} type="file" accept={accept} onChange={pick} className="sr-only" aria-label={`Upload ${title.toLowerCase()}`} />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium hover:bg-muted disabled:opacity-60">
          {upload.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {url ? "Replace" : "Upload"}
        </button>
        {url && (
          <button type="button" disabled={busy} onClick={() => { setError(null); remove.mutate(kind); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-destructive hover:bg-destructive/5 disabled:opacity-60">
            <Trash2 className="h-4 w-4" /> Remove
          </button>
        )}
      </div>
      <p className={cn("mt-2 text-xs", error ? "text-destructive" : "text-muted-foreground")} role={error ? "alert" : undefined}>{error ?? hint}</p>
    </div>
  );
}

