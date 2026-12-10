import { useEffect, useState } from "react";
import { Cross } from "lucide-react";
import { useSite } from "@/hooks/site";
import { cn } from "@/lib/utils";

const FALLBACK_NAME = "EHR-BD";

/** Keeps the tab title and favicon in step with Settings (the server also renders them on first load). */
export function SiteHead() {
  const site = useSite().data;
  useEffect(() => {
    if (!site) return;
    document.title = site.site_name;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = Object.assign(document.createElement("link"), { rel: "icon" });
      document.head.appendChild(link);
    }
    link.href = site.favicon_url ?? "/favicon.ico";
  }, [site]);
  return null;
}

const SIZES = {
  md: { tile: "h-10 w-10", height: "h-10", wide: "max-w-[170px]", onBrandWide: "h-8", text: "text-base sm:text-lg", cross: "h-5 w-5" },
  lg: { tile: "h-16 w-16", height: "h-16", wide: "max-w-[260px]", onBrandWide: "h-11", text: "text-2xl", cross: "h-7 w-7" },
} as const;

/**
 * The site's mark and name. With an uploaded logo the image is the mark; a wide logo (one that
 * already spells the name) is shown alone. `onBrand` puts it on a white tile for red backgrounds.
 */
export function BrandLogo({ size = "md", onBrand = false, compact = false, className }: { size?: keyof typeof SIZES; onBrand?: boolean; compact?: boolean; className?: string }) {
  const site = useSite().data;
  const name = site?.site_name ?? FALLBACK_NAME;
  const [wide, setWide] = useState(false);
  const z = SIZES[size];
  const tile = cn("shrink-0 overflow-hidden", size === "lg" ? "rounded-2xl" : "rounded-xl", onBrand && "bg-white shadow-lg shadow-black/10");

  return (
    <div className={cn("flex min-w-0 items-center", size === "lg" ? "gap-4" : "gap-3", className)}>
      {site?.logo_url ? (
        wide ? (
          // A wide logo already spells the name: show it alone, on a white strip on red.
          <span className={cn(tile, "flex items-center", onBrand && cn("px-3", z.height))}>
            <img src={site.logo_url} alt={name} className={cn("w-auto object-contain", onBrand ? z.onBrandWide : z.height, z.wide)} />
          </span>
        ) : (
          // A square mark fills its tile (a little inset on white so it doesn't touch the edges).
          <span className={cn(tile, "grid place-items-center", z.tile, onBrand && "p-1.5")}>
            <img
              src={site.logo_url}
              alt=""
              onLoad={(e) => setWide(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight) > 1.8)}
              className="h-full w-full object-contain"
            />
          </span>
        )
      ) : (
        <span className={cn(tile, "grid place-items-center", z.tile, !onBrand && "bg-primary text-primary-foreground", onBrand && "text-primary")}>
          <Cross className={cn(z.cross, "fill-current")} aria-hidden />
        </span>
      )}
      {!(site?.logo_url && wide) && (
        <span className={cn("font-bold leading-tight tracking-tight", onBrand ? "text-current" : "text-primary", compact ? "truncate text-lg" : z.text)}>{name}</span>
      )}
    </div>
  );
}
