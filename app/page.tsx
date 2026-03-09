import { readFileSync } from "fs";
import path from "path";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardData } from "@/lib/types";
import ChartWrapper from "@/components/ChartWrapper";

function loadData(): DashboardData {
  const filePath = path.join(process.cwd(), "data/dashboard.json");
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

export default function OversiktPage() {
  const data = loadData();
  const siste = data.nøkkeltall.at(-1);

  const trendData = data.nøkkeltall.map((n) => ({
    år: String(n.år),
    "Netto driftsresultat %": n.nettoDriftsresultatProsent,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Økonomi Tromsø kommune</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Siste oppdatert: {new Date(data.sisteOppdatert).toLocaleDateString("nb-NO")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Netto driftsresultat
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {siste?.nettoDriftsresultatProsent.toFixed(1)} %
            </div>
            <p className="text-xs text-muted-foreground">{siste?.år}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Lånegjeld per innbygger
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {siste?.lånegjeldsPerInnbygger.toLocaleString("nb-NO")} kr
            </div>
            <p className="text-xs text-muted-foreground">{siste?.år}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Frie inntekter per innbygger
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {siste?.frieInntekterPerInnbygger.toLocaleString("nb-NO")} kr
            </div>
            <p className="text-xs text-muted-foreground">{siste?.år}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Netto driftsresultat over tid</CardTitle>
          <p className="text-sm text-muted-foreground">Prosent av brutto driftsinntekter</p>
        </CardHeader>
        <CardContent>
          <ChartWrapper data={trendData} type="area" dataKey="Netto driftsresultat %" />
        </CardContent>
      </Card>
    </div>
  );
}
