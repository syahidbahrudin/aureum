import type { MediaAsset, MediaAssetKind } from "@/lib/types";

export type MediaOrigin = "external" | "upload" | "ai";

export type MediaAssetRow = {
  id: number;
  filename: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  origin: MediaOrigin;
  sourceUrl: string | null;
  credit: string | null;
  altText: string | null;
  prompt: string | null;
  model: string | null;
  cropCount: number;
};

export type MediaUseKind = "entity" | "topic" | "article";

export type MediaUseRow = {
  assetId: number;
  kind: MediaUseKind;
  targetId: number;
  label: string;
};

const KIND_BY_ORIGIN: Record<MediaOrigin, MediaAssetKind> = {
  upload: "uploaded",
  external: "external",
  ai: "ai",
};

const USE_PREFIX: Record<MediaUseKind, string> = {
  entity: "Entity",
  topic: "Topic",
  article: "Article",
};

export function mediaKind(origin: MediaOrigin): MediaAssetKind {
  return KIND_BY_ORIGIN[origin];
}

/** Where the asset came from, in words an editor recognises. */
export function mediaSource(row: Pick<MediaAssetRow, "origin" | "cropCount">): string {
  if (row.origin === "ai") return "AI-generated";
  if (row.origin === "external") return "External link";
  return row.cropCount > 0 ? "Article image crop" : "Upload";
}

/**
 * One label per entity, topic or article that uses an asset. The same target can
 * be reached through more than one column (a usage row and a primary image), so
 * it is counted once.
 */
export function groupUses(rows: MediaUseRow[]): Map<number, string[]> {
  const seen = new Map<number, Set<string>>();
  const labels = new Map<number, string[]>();
  for (const row of rows) {
    const key = `${row.kind}:${row.targetId}`;
    const keys = seen.get(row.assetId) ?? new Set<string>();
    if (keys.has(key)) continue;
    keys.add(key);
    seen.set(row.assetId, keys);
    const list = labels.get(row.assetId) ?? [];
    list.push(`${USE_PREFIX[row.kind]}: ${row.label}`);
    labels.set(row.assetId, list);
  }
  return labels;
}

export function toMediaAsset(row: MediaAssetRow, usedBy: string[] = []): MediaAsset {
  const kind = mediaKind(row.origin);
  const credit = row.credit?.trim() || (kind === "ai" ? "AI-generated" : "No credit");
  return {
    id: String(row.id),
    filename: row.filename,
    kind,
    mimeType: row.mimeType,
    width: row.width,
    height: row.height,
    url: row.sourceUrl?.trim() ?? "",
    credit,
    source: mediaSource(row),
    altText: row.altText?.trim() || row.filename,
    usedBy,
    ...(row.prompt ? { prompt: row.prompt } : {}),
    ...(row.model ? { model: row.model } : {}),
  };
}

/** "2400×1600", or a plain fallback when the size was never recorded. */
export function mediaSize(width: number | null, height: number | null): string {
  return width && height ? `${width}×${height}` : "Size unknown";
}
