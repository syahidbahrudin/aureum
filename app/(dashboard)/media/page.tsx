import { connection } from "next/server";
import { MediaLibrary } from "@/components/media/media-library";
import { listMediaAssets } from "@/lib/media-db";
import type { MediaAsset } from "@/lib/types";

export const instant = false;

function Heading() {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Media Library</h1>
      <p className="text-muted-foreground">
        Uploads, ingested images, and AI-generated assets with credit and usage
        references.
      </p>
    </div>
  );
}

export default async function MediaPage() {
  await connection();

  let assets: MediaAsset[] | null = null;
  try {
    assets = await listMediaAssets();
  } catch (error) {
    console.error("media library load failed", error instanceof Error ? error.message : "unknown");
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <Heading />
      {assets === null ? (
        <p role="alert" className="text-sm text-destructive">
          The media library could not be loaded. Check the database connection.
        </p>
      ) : assets.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No media yet. Images appear here once enrichment crops an article image
          or an editor adds one.
        </p>
      ) : (
        <MediaLibrary assets={assets} />
      )}
    </div>
  );
}
