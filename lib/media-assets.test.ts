import assert from "node:assert/strict";
import test from "node:test";
import { groupUses, mediaKind, mediaSize, mediaSource, toMediaAsset, type MediaAssetRow } from "./media-assets";

const base: MediaAssetRow = {
  id: 7,
  filename: "crop.jpg",
  mimeType: "image/jpeg",
  width: 1200,
  height: 800,
  origin: "upload",
  sourceUrl: "https://example.com/crop.jpg",
  credit: null,
  altText: null,
  prompt: null,
  model: null,
  cropCount: 1,
};

test("origin maps to the library tabs", () => {
  assert.equal(mediaKind("upload"), "uploaded");
  assert.equal(mediaKind("external"), "external");
  assert.equal(mediaKind("ai"), "ai");
});

test("source label", () => {
  assert.equal(mediaSource({ origin: "upload", cropCount: 1 }), "Article image crop");
  assert.equal(mediaSource({ origin: "upload", cropCount: 0 }), "Upload");
  assert.equal(mediaSource({ origin: "external", cropCount: 0 }), "External link");
  assert.equal(mediaSource({ origin: "ai", cropCount: 0 }), "AI-generated");
});

test("groupUses counts each target once and keeps labels per asset", () => {
  const uses = groupUses([
    { assetId: 7, kind: "entity", targetId: 1, label: "Anwar Ibrahim" },
    { assetId: 7, kind: "entity", targetId: 1, label: "Anwar Ibrahim" },
    { assetId: 7, kind: "topic", targetId: 1, label: "Budget 2027" },
    { assetId: 9, kind: "article", targetId: 3, label: "Rate decision" },
  ]);
  assert.deepEqual(uses.get(7), ["Entity: Anwar Ibrahim", "Topic: Budget 2027"]);
  assert.deepEqual(uses.get(9), ["Article: Rate decision"]);
  assert.equal(uses.get(8), undefined);
});

test("toMediaAsset fills fallbacks for missing fields", () => {
  const asset = toMediaAsset(base);
  assert.equal(asset.id, "7");
  assert.equal(asset.kind, "uploaded");
  assert.equal(asset.credit, "No credit");
  assert.equal(asset.altText, "crop.jpg");
  assert.equal(asset.source, "Article image crop");
  assert.deepEqual(asset.usedBy, []);
  assert.equal("model" in asset, false);

  const ai = toMediaAsset(
    { ...base, origin: "ai", sourceUrl: null, model: "gpt-image-1", prompt: "a map", altText: " Map " },
    ["Article: Transit plan"],
  );
  assert.equal(ai.credit, "AI-generated");
  assert.equal(ai.url, "");
  assert.equal(ai.altText, "Map");
  assert.equal(ai.model, "gpt-image-1");
  assert.deepEqual(ai.usedBy, ["Article: Transit plan"]);
});

test("mediaSize", () => {
  assert.equal(mediaSize(2400, 1600), "2400×1600");
  assert.equal(mediaSize(null, 1600), "Size unknown");
  assert.equal(mediaSize(0, 0), "Size unknown");
});
