# Tromsø Økonomi Dashboard – Implementasjonsplan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Bygge et interaktivt webdashboard som visualiserer Tromsø kommunes økonomi basert på åpne KOSTRA-data fra SSB.

**Architecture:** Next.js App Router henter cachet JSON-data (fra SSB PxWeb API) via Server Components og rendrer Tremor-baserte grafer og kort. Et eget script henter og oppdaterer data fra SSB ved behov og ved Vercel-bygging.

**Tech Stack:** Next.js 15, TypeScript, Tremor (@tremor/react), Tailwind CSS, SSB PxWeb API (JSON-stat)

---

## Task 1: Prosjektoppsett

**Files:**
- Create: `package.json` (via create-next-app)
- Create: `.gitignore`
- Create: `PROJECT_STATUS.md`

**Steg 1: Opprett Next.js-prosjekt**

```bash
cd /Users/torelindbergabodsvik/Projects/økonomi
npx create-next-app@latest . --typescript --tailwind --app --no-src-dir --import-alias "@/*" --turbopack
```

Svar på spørsmål:
- ESLint: Yes
- `src/` directory: No
- App Router: Yes
- Turbopack: Yes

**Steg 2: Installer Tremor og støttebiblioteker**

```bash
npm install @tremor/react
npm install -D tsx
```

**Steg 3: Opprett mappestruktur**

```bash
mkdir -p data scripts lib components
```

Forventet struktur:
```
/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── driftsregnskap/page.tsx
│   ├── gjeld/page.tsx
│   └── investeringer/page.tsx
├── components/
│   └── Navigation.tsx
├── lib/
│   ├── types.ts
│   └── ssb.ts
├── data/
│   └── (cachet JSON fra SSB)
├── scripts/
│   └── fetch-data.ts
└── docs/
```

**Steg 4: Oppdater .gitignore**

Legg til i `.gitignore`:
```
# Lokal arbeidsfil
PROJECT_STATUS.md

# Cachet SSB-data (hentes ved bygging)
data/
```

**Steg 5: Opprett PROJECT_STATUS.md**

```markdown
# Prosjektstatus

## Nåværende status
Task 1 fullført – prosjektoppsett.

## Sist utført (2026-03-09)
- Opprettet Next.js-prosjekt med Tremor og Tailwind

## Neste steg
- [ ] Task 2: Typer og SSB API-bibliotek
- [ ] Task 3: Henteskript

## Notater
Kommunenummer: 5401 (Tromsø etter 2020), 1902 (før 2020)
```

**Steg 6: Initialiser git og commit**

```bash
git init
git add .
git commit -m "init: opprett Next.js-prosjekt med Tremor og Tailwind"
```

---

## Task 2: TypeScript-typer og SSB API-bibliotek

**Files:**
- Create: `lib/types.ts`
- Create: `lib/ssb.ts`

**Steg 1: Skriv typer**

Opprett `lib/types.ts`:

```typescript
export interface Nøkkeltall {
  år: number;
  nettoDriftsresultatProsent: number;
  lånegjeldsPerInnbygger: number;
  frieInntekterPerInnbygger: number;
}

export interface DriftsregnskapPost {
  år: number;
  sektor: string;
  beløp: number; // 1000 kr
}

export interface GjeldsPost {
  år: number;
  lånegjeld: number; // 1000 kr
  renter: number;    // 1000 kr
  gjeldsPerInnbygger: number; // kr
}

export interface InvesteringsPost {
  år: number;
  sektor: string;
  beløp: number; // 1000 kr
}

export interface DashboardData {
  nøkkeltall: Nøkkeltall[];
  driftsregnskap: DriftsregnskapPost[];
  gjeld: GjeldsPost[];
  investeringer: InvesteringsPost[];
  sisteOppdatert: string;
}
```

**Steg 2: Skriv SSB API-hjelpefunksjoner**

Opprett `lib/ssb.ts`:

```typescript
const SSB_BASE = "https://data.ssb.no/api/v0/no/table";

// Henter data fra SSB PxWeb API
// tableId: SSB-tabellnummer
// query: JSON-spørring i PxWeb-format
export async function fetchSSBTable(
  tableId: string,
  query: object
): Promise<any> {
  const res = await fetch(`${SSB_BASE}/${tableId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(query),
  });

  if (!res.ok) {
    throw new Error(`SSB API feil for tabell ${tableId}: ${res.status}`);
  }

  return res.json();
}

// Hjelper: trekker ut verdier fra JSON-stat respons
export function extractValues(jsonStat: any): {
  dims: Record<string, string[]>;
  values: number[];
} {
  const dims: Record<string, string[]> = {};
  for (const [key, dim] of Object.entries(jsonStat.dimension as Record<string, any>)) {
    dims[key] = Object.keys(dim.category.label);
  }
  return { dims, values: jsonStat.value };
}
```

**Steg 3: Commit**

```bash
git add lib/types.ts lib/ssb.ts
git commit -m "feat: legg til TypeScript-typer og SSB API-bibliotek"
```

---

## Task 3: Utforsk SSB API og skriv henteskript

**Files:**
- Create: `scripts/fetch-data.ts`
- Create: `data/dashboard.json` (generert)

**Steg 1: Utforsk SSB KOSTRA-tabeller**

Kjør dette for å finne relevante tabeller for Tromsø (kommunenummer 5401):

```bash
# Hent metadata for KOSTRA nøkkeltall-tabell
curl -s "https://data.ssb.no/api/v0/no/table/12163" | head -100
```

Relevante SSB-tabeller å undersøke:
- **12163**: Netto driftsutgifter per funksjon, kommuner
- **06944**: Nøkkeltall for kommuner (KOSTRA)
- **12177**: Investeringsregnskap

Se SSBs statistikkbank: https://www.ssb.no/statbank/list/kommregnko

**Steg 2: Skriv henteskriptet**

Opprett `scripts/fetch-data.ts`:

```typescript
import { writeFileSync, mkdirSync } from "fs";
import { fetchSSBTable, extractValues } from "../lib/ssb";
import type { DashboardData, Nøkkeltall, DriftsregnskapPost, GjeldsPost, InvesteringsPost } from "../lib/types";

// Tromsø kommunenummer (5401 etter 2020)
const KOMMUNENR = "5401";
const ÅR = ["2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023"];

// --- Nøkkeltall (SSB tabell 12163 eller 06944) ---
async function hentNøkkeltall(): Promise<Nøkkeltall[]> {
  // Query-format for PxWeb API
  const query = {
    query: [
      { code: "KOKkommuneregion0000", selection: { filter: "item", values: [KOMMUNENR] } },
      { code: "ContentsCode", selection: { filter: "item", values: [
        "KOSnetto_dr", // Netto driftsresultat i % av brutto driftsinntekter
        "KOSlanegjeld", // Netto lånegjeld per innbygger
        "KOSfrieinnt0", // Frie inntekter per innbygger
      ]}},
      { code: "Tid", selection: { filter: "item", values: ÅR } },
    ],
    response: { format: "json-stat2" },
  };

  // MERK: Tabell-ID og variabelnavn må verifiseres mot SSB sin API
  // Kjør: curl https://data.ssb.no/api/v0/no/table/06944 for å se tilgjengelige variabler
  const data = await fetchSSBTable("06944", query);

  // Parse JSON-stat og bygg Nøkkeltall-objekter
  // Implementer parsing basert på faktisk API-respons
  console.log("Nøkkeltall rådata:", JSON.stringify(data, null, 2).slice(0, 500));

  // TODO: Implementer faktisk parsing etter å ha sett API-responsen
  return [];
}

async function hentDriftsregnskap(): Promise<DriftsregnskapPost[]> {
  // Hent netto driftsutgifter per funksjon
  // Tabell 12163 inneholder data per KOSTRA-funksjon (sektor)
  const query = {
    query: [
      { code: "Region", selection: { filter: "item", values: [KOMMUNENR] } },
      { code: "Tid", selection: { filter: "item", values: ÅR } },
    ],
    response: { format: "json-stat2" },
  };

  // Verifiser tabell-ID og variabelnavn
  const data = await fetchSSBTable("12163", query);
  console.log("Driftsregnskap rådata:", JSON.stringify(data, null, 2).slice(0, 500));

  return [];
}

async function main() {
  console.log("Henter data fra SSB...");

  mkdirSync("data", { recursive: true });

  // Kjør og logg for å forstå API-strukturen
  const nøkkeltall = await hentNøkkeltall();
  const driftsregnskap = await hentDriftsregnskap();

  const dashboard: DashboardData = {
    nøkkeltall,
    driftsregnskap,
    gjeld: [],
    investeringer: [],
    sisteOppdatert: new Date().toISOString(),
  };

  writeFileSync("data/dashboard.json", JSON.stringify(dashboard, null, 2));
  console.log("Data lagret til data/dashboard.json");
}

main().catch(console.error);
```

**Steg 3: Kjør skriptet og les API-responsen**

```bash
npx tsx scripts/fetch-data.ts 2>&1 | head -200
```

Les output nøye – API-responsen viser de faktiske variabelnavnene og strukturen. Bruk disse til å implementere den faktiske parsingen i steg 4.

**Steg 4: Implementer faktisk parsing**

Basert på API-output fra steg 3, oppdater `scripts/fetch-data.ts` med korrekte:
- Tabell-ID-er
- Variabelnavn (ContentsCodes)
- Parsing-logikk for JSON-stat2-format

JSON-stat2 har denne strukturen:
```json
{
  "dimension": {
    "Tid": { "category": { "label": { "2023": "2023", ... } } },
    "ContentsCode": { "category": { "label": { "KOSnetto_dr": "Netto driftsresultat..." } } }
  },
  "value": [1.2, 3.4, ...],
  "size": [9, 3]
}
```

**Steg 5: Verifiser at data/dashboard.json ser fornuftig ut**

```bash
cat data/dashboard.json
```

Sjekk at nøkkeltall for Tromsø ser rimelige ut (f.eks. netto driftsresultat mellom -5% og 5%).

**Steg 6: Legg til build-script i package.json**

I `package.json`, oppdater `scripts`-seksjonen:
```json
"scripts": {
  "dev": "next dev --turbopack",
  "build": "npm run fetch-data && next build",
  "fetch-data": "tsx scripts/fetch-data.ts",
  "start": "next start",
  "lint": "next lint"
}
```

**Steg 7: Commit**

```bash
git add scripts/fetch-data.ts data/dashboard.json package.json
git commit -m "feat: legg til SSB-henteskript og cachet data"
```

---

## Task 4: Layout og navigasjon

**Files:**
- Modify: `app/layout.tsx`
- Create: `components/Navigation.tsx`

**Steg 1: Skriv navigasjonskomponent**

Opprett `components/Navigation.tsx`:

```typescript
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const nav = [
  { href: "/", label: "Oversikt" },
  { href: "/driftsregnskap", label: "Driftsregnskap" },
  { href: "/gjeld", label: "Gjeld" },
  { href: "/investeringer", label: "Investeringer" },
];

export default function Navigation() {
  const pathname = usePathname();

  return (
    <nav className="border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold text-gray-900">
              Tromsø Kommune
            </span>
            <span className="text-sm text-gray-500">Økonomi</span>
          </div>
          <div className="flex gap-6">
            {nav.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={
                  pathname === href
                    ? "text-sm font-medium text-blue-600 border-b-2 border-blue-600 pb-1"
                    : "text-sm font-medium text-gray-500 hover:text-gray-900"
                }
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
}
```

**Steg 2: Oppdater layout.tsx**

Erstatt innholdet i `app/layout.tsx`:

```typescript
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Navigation from "@/components/Navigation";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Tromsø Økonomi",
  description: "Oversikt over Tromsø kommunes økonomi",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="no">
      <body className={`${inter.className} bg-gray-50 min-h-screen`}>
        <Navigation />
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </body>
    </html>
  );
}
```

**Steg 3: Verifiser at appen starter**

```bash
npm run dev
```

Åpne http://localhost:3000 – du skal se navigasjonsbar og tom side.

**Steg 4: Commit**

```bash
git add app/layout.tsx components/Navigation.tsx
git commit -m "feat: legg til layout og navigasjon"
```

---

## Task 5: Oversiktsside

**Files:**
- Modify: `app/page.tsx`

**Steg 1: Skriv oversiktssiden**

Erstatt `app/page.tsx`:

```typescript
import { readFileSync } from "fs";
import path from "path";
import { Card, Metric, Text, AreaChart, Title, Subtitle } from "@tremor/react";
import type { DashboardData } from "@/lib/types";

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
        <h1 className="text-2xl font-bold text-gray-900">Økonomi Tromsø kommune</h1>
        <p className="text-sm text-gray-500 mt-1">
          Siste oppdatert: {new Date(data.sisteOppdatert).toLocaleDateString("nb-NO")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <Text>Netto driftsresultat</Text>
          <Metric>{siste?.nettoDriftsresultatProsent.toFixed(1)} %</Metric>
          <Text className="text-gray-500 text-sm">{siste?.år}</Text>
        </Card>
        <Card>
          <Text>Lånegjeld per innbygger</Text>
          <Metric>{siste?.lånegjeldsPerInnbygger.toLocaleString("nb-NO")} kr</Metric>
          <Text className="text-gray-500 text-sm">{siste?.år}</Text>
        </Card>
        <Card>
          <Text>Frie inntekter per innbygger</Text>
          <Metric>{siste?.frieInntekterPerInnbygger.toLocaleString("nb-NO")} kr</Metric>
          <Text className="text-gray-500 text-sm">{siste?.år}</Text>
        </Card>
      </div>

      <Card>
        <Title>Netto driftsresultat over tid</Title>
        <Subtitle>Prosent av brutto driftsinntekter</Subtitle>
        <AreaChart
          className="mt-4 h-48"
          data={trendData}
          index="år"
          categories={["Netto driftsresultat %"]}
          colors={["blue"]}
          valueFormatter={(v) => `${v.toFixed(1)} %`}
        />
      </Card>
    </div>
  );
}
```

**Steg 2: Verifiser i nettleser**

```bash
npm run dev
```

Åpne http://localhost:3000 – du skal se KPI-kort og graf.

**Steg 3: Commit**

```bash
git add app/page.tsx
git commit -m "feat: legg til oversiktsside med nøkkeltall"
```

---

## Task 6: Driftsregnskapsside

**Files:**
- Create: `app/driftsregnskap/page.tsx`

**Steg 1: Skriv driftsregnskapssiden**

Opprett `app/driftsregnskap/page.tsx`:

```typescript
import { readFileSync } from "fs";
import path from "path";
import { Card, BarChart, Title, Subtitle, Table, TableHead, TableRow, TableHeaderCell, TableBody, TableCell } from "@tremor/react";
import type { DashboardData } from "@/lib/types";

function loadData(): DashboardData {
  const filePath = path.join(process.cwd(), "data/dashboard.json");
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

export default function DriftsregnskapPage() {
  const data = loadData();

  // Bygg chartdata: ett objekt per år med beløp per sektor
  const sektorer = [...new Set(data.driftsregnskap.map((d) => d.sektor))];
  const år = [...new Set(data.driftsregnskap.map((d) => d.år))].sort();

  const chartData = år.map((å) => {
    const row: Record<string, string | number> = { år: String(å) };
    for (const s of sektorer) {
      const post = data.driftsregnskap.find((d) => d.år === å && d.sektor === s);
      row[s] = post ? Math.round(post.beløp / 1000) : 0; // Mill. kr
    }
    return row;
  });

  const sisteÅrData = data.driftsregnskap
    .filter((d) => d.år === år.at(-1))
    .sort((a, b) => b.beløp - a.beløp);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Driftsregnskap</h1>

      <Card>
        <Title>Netto driftsutgifter per sektor</Title>
        <Subtitle>Mill. kr per år</Subtitle>
        <BarChart
          className="mt-4 h-64"
          data={chartData}
          index="år"
          categories={sektorer}
          stack={true}
          valueFormatter={(v) => `${v} mill.`}
        />
      </Card>

      <Card>
        <Title>Fordeling {år.at(-1)}</Title>
        <Table className="mt-4">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Sektor</TableHeaderCell>
              <TableHeaderCell className="text-right">Beløp (mill. kr)</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sisteÅrData.map((post) => (
              <TableRow key={post.sektor}>
                <TableCell>{post.sektor}</TableCell>
                <TableCell className="text-right">
                  {Math.round(post.beløp / 1000).toLocaleString("nb-NO")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
```

**Steg 2: Verifiser i nettleser**

Åpne http://localhost:3000/driftsregnskap

**Steg 3: Commit**

```bash
git add app/driftsregnskap/page.tsx
git commit -m "feat: legg til driftsregnskapsside"
```

---

## Task 7: Gjeldsside

**Files:**
- Create: `app/gjeld/page.tsx`

**Steg 1: Skriv gjeldssiden**

Opprett `app/gjeld/page.tsx`:

```typescript
import { readFileSync } from "fs";
import path from "path";
import { Card, LineChart, Title, Subtitle, Metric, Text } from "@tremor/react";
import type { DashboardData } from "@/lib/types";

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
    "Renter (mill. kr)": Math.round(g.renter / 1000),
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Gjeld og renter</h1>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <Text>Netto lånegjeld</Text>
          <Metric>{siste ? Math.round(siste.lånegjeld / 1000).toLocaleString("nb-NO") : "–"} mill. kr</Metric>
          <Text className="text-gray-500 text-sm">{siste?.år}</Text>
        </Card>
        <Card>
          <Text>Gjeld per innbygger</Text>
          <Metric>{siste?.gjeldsPerInnbygger.toLocaleString("nb-NO")} kr</Metric>
          <Text className="text-gray-500 text-sm">{siste?.år}</Text>
        </Card>
      </div>

      <Card>
        <Title>Lånegjeld og renter over tid</Title>
        <Subtitle>Mill. kr</Subtitle>
        <LineChart
          className="mt-4 h-64"
          data={chartData}
          index="år"
          categories={["Lånegjeld (mill. kr)", "Renter (mill. kr)"]}
          colors={["red", "orange"]}
          valueFormatter={(v) => `${v.toLocaleString("nb-NO")} mill.`}
        />
      </Card>
    </div>
  );
}
```

**Steg 2: Verifiser i nettleser**

Åpne http://localhost:3000/gjeld

**Steg 3: Commit**

```bash
git add app/gjeld/page.tsx
git commit -m "feat: legg til gjeldsside"
```

---

## Task 8: Investeringsside

**Files:**
- Create: `app/investeringer/page.tsx`

**Steg 1: Skriv investeringssiden**

Opprett `app/investeringer/page.tsx`:

```typescript
import { readFileSync } from "fs";
import path from "path";
import { Card, BarChart, Title, Subtitle } from "@tremor/react";
import type { DashboardData } from "@/lib/types";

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

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Investeringer</h1>

      <Card>
        <Title>Investeringer per år og sektor</Title>
        <Subtitle>Mill. kr</Subtitle>
        <BarChart
          className="mt-4 h-64"
          data={chartData}
          index="år"
          categories={sektorer}
          stack={true}
          valueFormatter={(v) => `${v} mill.`}
        />
      </Card>
    </div>
  );
}
```

**Steg 2: Verifiser i nettleser**

Åpne http://localhost:3000/investeringer

**Steg 3: Commit**

```bash
git add app/investeringer/page.tsx
git commit -m "feat: legg til investeringsside"
```

---

## Task 9: Vercel-konfigurasjon og deploy

**Files:**
- Create: `vercel.json`

**Steg 1: Opprett vercel.json**

```json
{
  "buildCommand": "npm run build",
  "framework": "nextjs"
}
```

`npm run build` kjører allerede `fetch-data` + `next build` fra Task 3.

**Steg 2: Sjekk at build fungerer lokalt**

```bash
npm run build
```

Forventet: Vellykket build uten feil.

**Steg 3: Commit**

```bash
git add vercel.json
git commit -m "feat: legg til Vercel-konfigurasjon"
```

**Steg 4: Opprett GitHub-repo og push**

```bash
gh repo create tromsø-økonomi --public --push --source=.
```

Eller manuelt via GitHub og `git remote add origin` + `git push -u origin main`.

**Steg 5: Koble til Vercel**

Gå til https://vercel.com/new og importer GitHub-repoet. Vercel oppdager Next.js automatisk.

---

## Viktige merknader

**SSB API-utforskning (Task 3):**
SSB endrer av og til tabell-ID-er og variabelnavn. Kjør alltid skriptet med logging først for å se faktisk API-respons, og juster query deretter.

Nyttige ressurser:
- SSB Statistikkbank: https://www.ssb.no/statbank/list/kommregnko
- PxWeb API-dokumentasjon: https://www.ssb.no/api/pxwebapi
- KOSTRA-veileder: https://www.ssb.no/offentlig-sektor/kostra

**Tremor-versjon:**
Tremor har gått gjennom store endringer. Verifiser at import-syntaksen stemmer med installert versjon:
```bash
npm list @tremor/react
```
Sjekk https://tremor.so/docs for gjeldende API.
