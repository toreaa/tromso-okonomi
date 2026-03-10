import { readFileSync } from "fs";
import path from "path";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardData } from "@/lib/types";
import ChartWrapper from "@/components/ChartWrapper";

function loadData(): DashboardData {
  const filePath = path.join(process.cwd(), "data/dashboard.json");
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

export default function InvesteringerPage() {
  const data = loadData();

  const sektorer = [...new Set(data.investeringer.map((d) => d.sektor))];
  const år = [...new Set(data.investeringer.map((d) => d.år))].sort();

  const chartData = år.map((å) => {
    const row: Record<string, string | number> = { år: String(å) };
    for (const s of sektorer) {
      const post = data.investeringer.find((d) => d.år === å && d.sektor === s);
      row[s] = post ? Math.round(post.beløp / 1000) : 0;
    }
    return row;
  });

  const sisteÅr = år.at(-1);
  const totalSiste = data.investeringer
    .filter((d) => d.år === sisteÅr)
    .reduce((sum, d) => sum + d.beløp, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Investeringer</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Brutto investeringsutgifter per tjenesteområde — {sisteÅr}: {Math.round(totalSiste / 1000).toLocaleString("nb-NO")} mill. kr
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Investeringer per år og sektor</CardTitle>
          <p className="text-sm text-muted-foreground">Mill. kr</p>
        </CardHeader>
        <CardContent>
          <ChartWrapper
            data={chartData}
            type="bar"
            dataKey={sektorer}
            stacked={true}
            height={350}
          />
        </CardContent>
      </Card>
    </div>
  );
}
