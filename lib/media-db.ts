import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  editorialArticlesTable,
  editorialRevisionsTable,
  entityTable,
  mediaAssetsTable,
  mediaCropsTable,
  mediaUsagesTable,
  topicTable,
} from "@/lib/db/schema";
import { groupUses, toMediaAsset, type MediaUseRow } from "@/lib/media-assets";
import type { MediaAsset } from "@/lib/types";

const cropCount = sql<number>`count(${mediaCropsTable.id})`.mapWith(Number);
const live = isNull(mediaAssetsTable.deletedAt);
// An editorial article's title and cover live on its current revision.
const currentRevision = and(
  eq(editorialRevisionsTable.editorialArticleId, editorialArticlesTable.id),
  eq(editorialRevisionsTable.isCurrent, true),
);
const articleLabel = sql<string>`coalesce(${editorialRevisionsTable.title}, ${editorialArticlesTable.slug})`;

/** Every asset that is not deleted, newest first, with what uses it. */
export async function listMediaAssets(): Promise<MediaAsset[]> {
  const [assets, usageEntities, usageArticles, primaryImages, topicImages, covers] =
    await Promise.all([
      db
        .select({
          id: mediaAssetsTable.id,
          filename: mediaAssetsTable.filename,
          mimeType: mediaAssetsTable.mimeType,
          width: mediaAssetsTable.width,
          height: mediaAssetsTable.height,
          origin: mediaAssetsTable.origin,
          sourceUrl: mediaAssetsTable.sourceUrl,
          credit: mediaAssetsTable.credit,
          altText: mediaAssetsTable.altText,
          prompt: mediaAssetsTable.prompt,
          model: mediaAssetsTable.model,
          cropCount,
        })
        .from(mediaAssetsTable)
        .leftJoin(mediaCropsTable, eq(mediaCropsTable.assetId, mediaAssetsTable.id))
        .where(live)
        .groupBy(mediaAssetsTable.id)
        .orderBy(desc(mediaAssetsTable.createdAt), desc(mediaAssetsTable.id)),
      db
        .select({ assetId: mediaUsagesTable.assetId, targetId: entityTable.id, label: entityTable.name })
        .from(mediaUsagesTable)
        .innerJoin(entityTable, eq(entityTable.id, mediaUsagesTable.entityId))
        .where(isNull(entityTable.deletedAt)),
      db
        .select({
          assetId: mediaUsagesTable.assetId,
          targetId: editorialArticlesTable.id,
          label: articleLabel,
        })
        .from(mediaUsagesTable)
        .innerJoin(
          editorialArticlesTable,
          eq(editorialArticlesTable.id, mediaUsagesTable.editorialArticleId),
        )
        .leftJoin(editorialRevisionsTable, currentRevision)
        .where(isNull(editorialArticlesTable.deletedAt)),
      db
        .select({
          assetId: sql<number>`${entityTable.primaryImageAssetId}`.mapWith(Number),
          targetId: entityTable.id,
          label: entityTable.name,
        })
        .from(entityTable)
        .where(and(isNotNull(entityTable.primaryImageAssetId), isNull(entityTable.deletedAt))),
      db
        .select({
          assetId: sql<number>`${topicTable.imageAssetId}`.mapWith(Number),
          targetId: topicTable.id,
          label: topicTable.name,
        })
        .from(topicTable)
        .where(and(isNotNull(topicTable.imageAssetId), isNull(topicTable.deletedAt))),
      db
        .select({
          assetId: sql<number>`${editorialRevisionsTable.coverAssetId}`.mapWith(Number),
          targetId: editorialArticlesTable.id,
          label: editorialRevisionsTable.title,
        })
        .from(editorialRevisionsTable)
        .innerJoin(editorialArticlesTable, currentRevision)
        .where(
          and(
            isNotNull(editorialRevisionsTable.coverAssetId),
            isNull(editorialArticlesTable.deletedAt),
          ),
        ),
    ]);

  const uses: MediaUseRow[] = [
    ...usageEntities.map((r) => ({ ...r, kind: "entity" as const })),
    ...primaryImages.map((r) => ({ ...r, kind: "entity" as const })),
    ...topicImages.map((r) => ({ ...r, kind: "topic" as const })),
    ...usageArticles.map((r) => ({ ...r, kind: "article" as const })),
    ...covers.map((r) => ({ ...r, kind: "article" as const })),
  ];
  const usedBy = groupUses(uses);

  return assets.map((row) => toMediaAsset(row, usedBy.get(row.id)));
}
