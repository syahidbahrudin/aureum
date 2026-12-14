import { GeneratedVsPublished } from "@/components/dashboard/generated-vs-published";
import { IngestionChart } from "@/components/dashboard/ingestion-chart";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { PipelineChart } from "@/components/dashboard/pipeline-chart";
import { PublishersBar } from "@/components/dashboard/publishers-bar";
import { RecentRuns } from "@/components/dashboard/recent-runs";
import { StatusDonut } from "@/components/dashboard/status-donut";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { connection } from "next/server";
import { getDashboardData, type DashboardData } from "@/lib/dashboard-db";
import { formatDateTime, formatNumber } from "@/lib/format";

export const instant = false;

function Heading({ asOf }: { asOf?: string }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Ingestion volume, editorial output, and processing health at a glance.
        </p>
      </div>
      {asOf ? (
        <Badge variant="outline" className="shrink-0 self-start">
          Live data as of {asOf} UTC
        </Badge>
      ) : null}
    </div>
  );
}

export default async function DashboardPage() {
  await connection();
  const now = new Date();

  let data: DashboardData | null = null;
  try {
    data = await getDashboardData(now);
  } catch (error) {
    console.error("dashboard load failed", error instanceof Error ? error.message : "unknown");
  }

  if (!data) {
    return (
      <div className="flex flex-1 flex-col gap-6 p-6">
        <Heading />
        <p role="alert" className="text-sm text-destructive">
          Dashboard figures could not be loaded. Check the database connection.
        </p>
      </div>
    );
  }

  const ai = data.suggestions;

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <Heading asOf={formatDateTime(now.toISOString())} />

      <KpiCards metrics={data.kpis} />

      <div className="grid gap-4 lg:grid-cols-2">
        <IngestionChart data={data.dailyIngestion} />
        <PipelineChart data={data.pipeline} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <StatusDonut data={data.processing} />
        <div className="lg:col-span-2">
          <GeneratedVsPublished data={data.generatedPublished} />
        </div>
      </div>

      <PublishersBar data={data.publishers} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            AI suggestions vs editor-verified
          </CardTitle>
          <CardDescription>
            Entity and topic links awaiting review versus verified by editors.
            Suggestions are not treated as facts until accepted.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-2xl font-semibold tabular-nums">
              {formatNumber(ai.entitySuggestionsPending)}
            </p>
            <p className="text-sm text-muted-foreground">
              Entity suggestions pending
            </p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">
              {formatNumber(ai.topicSuggestionsPending)}
            </p>
            <p className="text-sm text-muted-foreground">
              Topic suggestions pending
            </p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">
              {formatNumber(ai.editorVerifiedLinks)}
            </p>
            <p className="text-sm text-muted-foreground">Editor-verified links</p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">
              {formatNumber(ai.aiSuggestedLinks)}
            </p>
            <p className="text-sm text-muted-foreground">
              AI-suggested links (unverified)
            </p>
          </div>
        </CardContent>
      </Card>

      <RecentRuns runs={data.recentRuns} />
    </div>
  );
}
