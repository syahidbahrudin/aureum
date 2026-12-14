import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  archiveTable,
  articleTopicsTable,
  editorialArticlesTable,
  entityMentionsTable,
  ingestHistoryTable,
  ingestTable,
  publishersTable,
} from "@/lib/db/schema";
import { dayKeys, fillDays, runStatus, windowStart } from "@/lib/dashboard-stats";
import type {
  DailyIngestionPoint,
  EditorialState,
  GeneratedPublishedPoint,
  IngestRun,
  KpiMetric,
  PipelineCount,
  ProcessingStatus,
  PublisherVolume,
  StatusBreakdown,
} from "@/lib/types";

const CHART_DAYS = 14;
const PERIOD_DAYS = 30;
const RECENT_RUNS = 8;
const TOP_PUBLISHERS = 5;

const PROCESSING: ProcessingStatus[] = ["ready", "processing", "pending", "failed"];
const PIPELINE: EditorialState[] = [
  "draft",
  "in_review",
  "approved",
  "scheduled",
  "published",
  "unpublished",
];

export type DashboardData = {
  kpis: KpiMetric[];
  dailyIngestion: DailyIngestionPoint[];
  pipeline: PipelineCount[];
  processing: StatusBreakdown[];
  generatedPublished: GeneratedPublishedPoint[];
  publishers: PublisherVolume[];
  suggestions: {
    entitySuggestionsPending: number;
    topicSuggestionsPending: number;
    editorVerifiedLinks: number;
    aiSuggestedLinks: number;
  };
  recentRuns: IngestRun[];
};

const total = sql<number>`count(*)`.mapWith(Number);
const utcDay = (column: unknown) =>
  sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD')`;

const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;

export async function getDashboardData(now: Date): Promise<DashboardData> {
  // "current" is the last 30 days; "previous" is the 30 days before that.
  const current = new Date(now.getTime() - PERIOD_MS);
  const previous = new Date(current.getTime() - PERIOD_MS);
  const chartStart = windowStart(now, CHART_DAYS);
  const keys = dayKeys(now, CHART_DAYS);

  const [
    [sources],
    [ingested],
    [drafts],
    [published],
    processingRows,
    ingestionRows,
    pipelineRows,
    generatedRows,
    publishedRows,
    publisherRows,
    [mentions],
    [topicLinks],
    runRows,
  ] = await Promise.all([
    db
      .select({ value: count() })
      .from(ingestTable)
      .where(and(eq(ingestTable.status, "active"), isNull(ingestTable.deletedAt))),
    db
      .select({
        current: sql<number>`count(*) filter (where ${archiveTable.createdAt} >= ${current})`.mapWith(Number),
        previous: sql<number>`count(*) filter (where ${archiveTable.createdAt} < ${current})`.mapWith(Number),
      })
      .from(archiveTable)
      .where(and(isNull(archiveTable.deletedAt), gte(archiveTable.createdAt, previous))),
    db
      .select({
        current: sql<number>`count(*) filter (where ${editorialArticlesTable.createdAt} >= ${current})`.mapWith(Number),
        previous: sql<number>`count(*) filter (where ${editorialArticlesTable.createdAt} < ${current})`.mapWith(Number),
      })
      .from(editorialArticlesTable)
      .where(
        and(
          isNull(editorialArticlesTable.deletedAt),
          gte(editorialArticlesTable.createdAt, previous),
        ),
      ),
    db
      .select({
        current: sql<number>`count(*) filter (where ${editorialArticlesTable.publishedAt} >= ${current})`.mapWith(Number),
        previous: sql<number>`count(*) filter (where ${editorialArticlesTable.publishedAt} < ${current})`.mapWith(Number),
      })
      .from(editorialArticlesTable)
      .where(
        and(
          isNull(editorialArticlesTable.deletedAt),
          gte(editorialArticlesTable.publishedAt, previous),
        ),
      ),
    db
      .select({ status: archiveTable.processingStatus, value: total })
      .from(archiveTable)
      .where(isNull(archiveTable.deletedAt))
      .groupBy(archiveTable.processingStatus),
    db
      .select({
        day: utcDay(ingestHistoryTable.startedAt),
        new: sql<number>`coalesce(sum(${ingestHistoryTable.newCount}), 0)`.mapWith(Number),
        revised: sql<number>`coalesce(sum(${ingestHistoryTable.revisedCount}), 0)`.mapWith(Number),
        duplicate: sql<number>`coalesce(sum(${ingestHistoryTable.duplicateCount}), 0)`.mapWith(Number),
        failed: sql<number>`coalesce(sum(${ingestHistoryTable.failedCount}), 0)`.mapWith(Number),
      })
      .from(ingestHistoryTable)
      .where(gte(ingestHistoryTable.startedAt, chartStart))
      .groupBy(utcDay(ingestHistoryTable.startedAt)),
    db
      .select({ status: editorialArticlesTable.status, value: total })
      .from(editorialArticlesTable)
      .where(isNull(editorialArticlesTable.deletedAt))
      .groupBy(editorialArticlesTable.status),
    db
      .select({ day: utcDay(editorialArticlesTable.createdAt), value: total })
      .from(editorialArticlesTable)
      .where(
        and(
          isNull(editorialArticlesTable.deletedAt),
          gte(editorialArticlesTable.createdAt, chartStart),
        ),
      )
      .groupBy(utcDay(editorialArticlesTable.createdAt)),
    db
      .select({ day: utcDay(editorialArticlesTable.publishedAt), value: total })
      .from(editorialArticlesTable)
      .where(
        and(
          isNull(editorialArticlesTable.deletedAt),
          gte(editorialArticlesTable.publishedAt, chartStart),
        ),
      )
      .groupBy(utcDay(editorialArticlesTable.publishedAt)),
    db
      .select({ publisher: publishersTable.name, value: total })
      .from(archiveTable)
      .innerJoin(ingestTable, eq(archiveTable.ingestId, ingestTable.id))
      .innerJoin(publishersTable, eq(ingestTable.publisherId, publishersTable.id))
      .where(isNull(archiveTable.deletedAt))
      .groupBy(publishersTable.name)
      .orderBy(desc(total), publishersTable.name)
      .limit(TOP_PUBLISHERS),
    db
      .select({
        suggested: sql<number>`count(*) filter (where ${entityMentionsTable.status} = 'suggested')`.mapWith(Number),
        accepted: sql<number>`count(*) filter (where ${entityMentionsTable.status} = 'accepted')`.mapWith(Number),
      })
      .from(entityMentionsTable),
    db
      .select({
        suggested: sql<number>`count(*) filter (where ${articleTopicsTable.status} = 'suggested')`.mapWith(Number),
        accepted: sql<number>`count(*) filter (where ${articleTopicsTable.status} = 'accepted')`.mapWith(Number),
      })
      .from(articleTopicsTable),
    db
      .select({
        id: ingestHistoryTable.id,
        sourceId: ingestHistoryTable.ingestId,
        sourceName: ingestTable.name,
        status: ingestHistoryTable.status,
        newCount: ingestHistoryTable.newCount,
        revisedCount: ingestHistoryTable.revisedCount,
        duplicateCount: ingestHistoryTable.duplicateCount,
        failedCount: ingestHistoryTable.failedCount,
        error: ingestHistoryTable.error,
        startedAt: ingestHistoryTable.startedAt,
        finishedAt: ingestHistoryTable.finishedAt,
      })
      .from(ingestHistoryTable)
      .innerJoin(ingestTable, eq(ingestHistoryTable.ingestId, ingestTable.id))
      .orderBy(desc(ingestHistoryTable.startedAt))
      .limit(RECENT_RUNS),
  ]);

  const processingBy = new Map(processingRows.map((row) => [row.status, row.value]));
  const pipelineBy = new Map(pipelineRows.map((row) => [row.status, row.value]));
  const generatedBy = new Map(generatedRows.map((row) => [row.day, row.value]));
  const publishedBy = new Map(publishedRows.map((row) => [row.day, row.value]));
  const pendingCount =
    (processingBy.get("pending") ?? 0) + (processingBy.get("processing") ?? 0);

  return {
    kpis: [
      { id: "active-sources", label: "Active sources", value: sources.value, deltaLabel: "now" },
      {
        id: "ingested",
        label: "Articles ingested (30d)",
        value: ingested.current,
        delta: ingested.current - ingested.previous,
        deltaLabel: "vs prior 30d",
      },
      {
        id: "generated",
        label: "Drafts created (30d)",
        value: drafts.current,
        delta: drafts.current - drafts.previous,
        deltaLabel: "vs prior 30d",
      },
      {
        id: "published",
        label: "Published (30d)",
        value: published.current,
        delta: published.current - published.previous,
        deltaLabel: "vs prior 30d",
      },
      { id: "pending-processing", label: "Pending processing", value: pendingCount, deltaLabel: "now" },
      {
        id: "failed-processing",
        label: "Failed processing",
        value: processingBy.get("failed") ?? 0,
        deltaLabel: "now",
      },
    ],
    dailyIngestion: fillDays(keys, ingestionRows, { new: 0, revised: 0, duplicate: 0, failed: 0 }),
    pipeline: PIPELINE.map((state) => ({ state, count: pipelineBy.get(state) ?? 0 })),
    processing: PROCESSING.map((status) => ({ status, count: processingBy.get(status) ?? 0 })),
    generatedPublished: fillDays(
      keys,
      keys.map((day) => ({
        day,
        generated: generatedBy.get(day) ?? 0,
        published: publishedBy.get(day) ?? 0,
      })),
      { generated: 0, published: 0 },
    ),
    publishers: publisherRows.map((row) => ({ publisher: row.publisher, count: row.value })),
    suggestions: {
      entitySuggestionsPending: mentions.suggested,
      topicSuggestionsPending: topicLinks.suggested,
      editorVerifiedLinks: mentions.accepted + topicLinks.accepted,
      aiSuggestedLinks: mentions.suggested + topicLinks.suggested,
    },
    recentRuns: runRows.map((row) => ({
      id: String(row.id),
      sourceId: String(row.sourceId),
      sourceName: row.sourceName,
      startedAt: row.startedAt.toISOString(),
      finishedAt: row.finishedAt?.toISOString() ?? null,
      status: runStatus(row.status, row.failedCount),
      newCount: row.newCount,
      revisedCount: row.revisedCount,
      duplicateCount: row.duplicateCount,
      failedCount: row.failedCount,
      errorMessage: row.error ?? undefined,
    })),
  };
}
