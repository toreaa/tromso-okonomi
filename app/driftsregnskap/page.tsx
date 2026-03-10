import { readFileSync } from "fs";
import path from "path";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DashboardData } from "@/lib/types";
import ChartWrapper from "@/components/ChartWrapper";

function loadData(): DashboardData {
  const filePath = path.join(process.cwd(), "data/dashboard.json");
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

export default function DriftsregnskapPage() {
  const data = loadData();

  const sektorer = [...new Set(data.driftsregnskap.map((d) => d.sektor))];
  const år = [...new Set(data.driftsregnskap.map((d) => d.år))].sort();

  const chartData = år.map((å) => {
    const row: Record<string, string | number> = { år: String(å) };
    for (const s of sektorer) {
      const post = data.driftsregnskap.find((d) => d.år === å && d.sektor === s);
      row[s] = post ? Math.round(post.beløp / 1000) : 0;
    }
    return row;
  });

  const sisteÅr = år.at(-1);
  const sisteÅrData = data.driftsregnskap
    .filter((d) => d.år === sisteÅr)
    .sort((a, b) => b.beløp - a.beløp);

  const totalSiste = sisteÅrData.reduce((sum, d) => sum + d.beløp, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Driftsregnskap</h1>
        <p className="text-sm text-muted-foreground mt-1">Netto driftsutgifter per tjenesteområde</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Utgifter per sektor</CardTitle>
          <p className="text-sm text-muted-foreground">Mill. kr per år</p>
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

      <Card>
        <CardHeader>
          <CardTitle>Fordeling {sisteÅr}</CardTitle>
          <p className="text-sm text-muted-foreground">
            Totalt: {Math.round(totalSiste / 1000).toLocaleString("nb-NO")} mill. kr
          </p>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tjenesteområde</TableHead>
                <TableHead className="text-right">Mill. kr</TableHead>
                <TableHead className="text-right">Andel</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sisteÅrData.map((post) => (
                <TableRow key={post.sektor}>
                  <TableCell>{post.sektor}</TableCell>
                  <TableCell className="text-right">
                    {Math.round(post.beløp / 1000).toLocaleString("nb-NO")}
                  </TableCell>
                  <TableCell className="text-right">
                    {((post.beløp / totalSiste) * 100).toFixed(1)} %
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
