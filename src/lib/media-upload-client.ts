/** Chunked media upload: Vercel functions reject bodies > ~4.5 MB, so large
 * files are sent in 3 MB parts and reassembled server-side. */
const CHUNK_SIZE = 3 * 1024 * 1024;
const DIRECT_LIMIT = 3.5 * 1024 * 1024;

export interface MediaUploadResult {
  items: unknown[];
  warning?: string;
}

async function postForm(form: FormData): Promise<Record<string, unknown>> {
  const response = await fetch("/api/admin/media/upload", { method: "POST", body: form });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new Error(String(payload.error ?? "بارگذاری فایل ناموفق بود"));
  return payload;
}

export async function uploadMediaFiles(
  files: File[],
  category?: string | null,
): Promise<MediaUploadResult> {
  const items: unknown[] = [];
  const warnings: string[] = [];
  const small = files.filter((f) => f.size <= DIRECT_LIMIT);
  const large = files.filter((f) => f.size > DIRECT_LIMIT);

  if (small.length > 0) {
    const form = new FormData();
    for (const file of small) form.append("files", file);
    if (category) form.append("category", category);
    const payload = await postForm(form);
    items.push(...((payload.items as unknown[]) ?? []));
    if (payload.warning) warnings.push(String(payload.warning));
  }

  for (const file of large) {
    const chunkIds: string[] = [];
    for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
      const form = new FormData();
      form.append("mode", "chunk");
      form.append("file", file.slice(offset, offset + CHUNK_SIZE), `${file.name}.part`);
      const payload = await postForm(form);
      chunkIds.push(String(payload.chunkId));
    }
    const form = new FormData();
    form.append("mode", "finalize");
    form.append("filename", file.name);
    form.append("mimeType", file.type);
    form.append("chunkIds", JSON.stringify(chunkIds));
    if (category) form.append("category", category);
    const payload = await postForm(form);
    items.push(...((payload.items as unknown[]) ?? []));
    if (payload.warning) warnings.push(String(payload.warning));
  }

  return { items, warning: warnings.join("؛ ") || undefined };
}
