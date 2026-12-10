import { api } from "@/lib/api";

/**
 * Downloads the generated lab report PDF. Like report files, it needs the session, so it is
 * fetched as a blob and saved through a temporary link (the server names the file).
 */
export async function downloadReportPdf(reportId: string, fallbackName = "lab-report.pdf") {
  const { data, headers } = await api.get<Blob>(`/test-reports/${reportId}/pdf`, { responseType: "blob" });
  const disposition = String(headers["content-disposition"] ?? "");
  const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: decodeURIComponent(name) });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Opens a protected test-report file. Files are only served to signed-in users with
 * access, so they are fetched with the session (not linked directly) and shown as a blob.
 */
export async function openReportFile(reportId: string, fileName?: string | null) {
  // Open the tab synchronously (inside the click) so popup blockers allow it.
  const tab = window.open("", "_blank");

  let url: string;
  try {
    const { data, headers } = await api.get<Blob>(`/test-reports/${reportId}/file`, { responseType: "blob" });
    url = URL.createObjectURL(new Blob([data], { type: String(headers["content-type"] ?? data.type) }));
  } catch (error) {
    // Don't leave the user on an empty tab while the error toast shows behind it.
    tab?.close();
    throw error;
  }

  if (tab) {
    tab.location.href = url;
  } else {
    const a = Object.assign(document.createElement("a"), { href: url, download: fileName ?? "report" });
    a.click();
  }
  // Keep the blob alive long enough for the viewer to load and the user to save it.
  setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
}
