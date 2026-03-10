import { readFileSync } from "fs";
import path from "path";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardData } from "@/lib/types";
import ChartWrapper from "@/components/ChartWrapper";

function loadData(): DashboardData {
  const filePath = path.join(process.cwd(), "data/dashboard.json");
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

export default function GjeldsPage() {
  const data = loadData();
  const siste = data.gjeld.at(-1);

  const chartData = data.gjeld.map((g) => ({
    år: String(g.år),
    "Lånegjeld (mill. kr)": Math.round(g.lånegjeld / 1000),
    "Renter (mill. kr)": Math.abs(Math.round(g.renter / 1000)),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Gjeld og renter</h1>
        <p className="text-sm text-muted-foreground mt-1">Netto lånegjeld og renteutgifter over tid</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Netto lånegjeld
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {siste ? Math.round(siste.lånegjeld / 1000).toLocaleString("nb-NO") : "–"} mill. kr
            </div>
            <p className="text-xs text-muted-foreground">{siste?.år}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Gjeld per innbygger
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {siste?.gjeldsPerInnbygger.toLocaleString("nb-NO")} kr
            </div>
            <p className="text-xs text-muted-foreground">{siste?.år}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lånegjeld og renter over tid</CardTitle>
          <p className="text-sm text-muted-foreground">Mill. kr</p>
        </CardHeader>
        <CardContent>
          <ChartWrapper
            data={chartData}
            type="line"
            dataKey={["Lånegjeld (mill. kr)", "Renter (mill. kr)"]}
            height={300}
          />
        </CardContent>
      </Card>
    </div>
  );
}
