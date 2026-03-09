/**
 * Henter kommuneøkonomidata fra SSB KOSTRA API for Tromsø
 *
 * Tabeller brukt:
 * - 12364: Finansielle grunnlagsdata, kommunekonsern (nøkkeltall, gjeld)
 * - 12362: Utgifter til tjenesteområdene, kommunekonsern (driftsregnskap, investeringer)
 * - 12328: Økonomisk oversikt drift (renteutgifter 2015–2019)
 * - 01222: Befolkning kvartalsvise endringar (innbyggertall)
 *
 * Tromsø byttet kommunenummer fra 1902 til 5401 ved kommunesammenslåing i 2020.
 * Vi bruker 1902 for 2015–2019 og 5401 for 2020–2023.
 */

import { writeFileSync, mkdirSync } from "fs";
import type {
  Nøkkeltall,
  DriftsregnskapPost,
  GjeldsPost,
  InvesteringsPost,
  DashboardData,
} from "../lib/types";

const SSB_BASE = "https://data.ssb.no/api/v0/no/table";

// Kommunenummer – Tromsø byttet fra 1902 til 5401 i 2020
const KOMM_GAMMEL = "1902"; // 2015–2019
const KOMM_NY = "5401"; // 2020–2023
const ÅR = ["2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023"];
const ÅR_GAMMEL = ÅR.filter((å) => parseInt(å) <= 2019);
const ÅR_NY = ÅR.filter((å) => parseInt(å) >= 2020);

async function fetchSSB(tableId: string, query: object): Promise<any> {
  const res = await fetch(`${SSB_BASE}/${tableId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(query),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `SSB API-feil ${res.status} for tabell ${tableId}: ${text.slice(0, 300)}`
    );
  }
  return res.json();
}

/**
 * Hjelpefunksjon: sorterer dimensjonsindekser og returnerer nøklene i rekkefølge
 */
function getDimKeys(data: any, dim: string): string[] {
  const cat = data.dimension[dim]?.category;
  if (!cat) return [];
  const idx = cat.index ?? {};
  return Object.entries(idx)
    .sort((a: any, b: any) => a[1] - b[1])
    .map(([k]) => k);
}

/**
 * Trekker ut verdier fra en json-stat2-respons til et oppslags-map.
 * Nøkkel: "${regionKode}_${konseptKode}_${årstall}"
 * Forutsetter at dimensjonene er [Region, Konsept, (ContentsCode), Tid].
 */
function parseJsonStat2Map(
  data: any,
  regionDim: string,
  konseptDim: string,
  tidDim: string = "Tid"
): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  const dimOrder: string[] = data.id;
  const dimKeys: Record<string, string[]> = {};
  for (const dim of dimOrder) {
    dimKeys[dim] = getDimKeys(data, dim);
  }
  const dimSizes = dimOrder.map((d) => dimKeys[d].length);
  const values: (number | null)[] = data.value;

  function linearIdx(coordMap: Record<string, number>): number {
    let idx = 0;
    let stride = 1;
    for (let i = dimOrder.length - 1; i >= 0; i--) {
      idx += (coordMap[dimOrder[i]] ?? 0) * stride;
      stride *= dimSizes[i];
    }
    return idx;
  }

  const regions = dimKeys[regionDim] ?? [];
  const konsepter = dimKeys[konseptDim] ?? [];
  const år = dimKeys[tidDim] ?? [];

  // Find positions for the three key dimensions
  const posReg = dimOrder.indexOf(regionDim);
  const posKon = dimOrder.indexOf(konseptDim);
  const posTid = dimOrder.indexOf(tidDim);

  for (let ri = 0; ri < regions.length; ri++) {
    for (let ki = 0; ki < konsepter.length; ki++) {
      for (let yi = 0; yi < år.length; yi++) {
        const coordMap: Record<string, number> = {};
        // Set all dims to 0, then override the three we care about
        for (const dim of dimOrder) coordMap[dim] = 0;
        coordMap[regionDim] = ri;
        coordMap[konseptDim] = ki;
        coordMap[tidDim] = yi;

        const linIdx = linearIdx(coordMap);
        const key = `${regions[ri]}_${konsepter[ki]}_${år[yi]}`;
        result[key] = values[linIdx] ?? null;
      }
    }
  }

  return result;
}

/** Henter befolkningstall (antall innbyggere) per år for Tromsø */
async function hentBefolkning(): Promise<Record<string, number>> {
  const alleKvartaler = [
    ...ÅR_GAMMEL.map((å) => `${å}K4`),
    ...ÅR_NY.map((å) => `${å}K4`),
  ];

  const data = await fetchSSB("01222", {
    query: [
      {
        code: "Region",
        selection: { filter: "item", values: [KOMM_GAMMEL, KOMM_NY] },
      },
      {
        code: "ContentsCode",
        selection: { filter: "item", values: ["Folketallet1"] },
      },
      { code: "Tid", selection: { filter: "item", values: alleKvartaler } },
    ],
    response: { format: "json-stat2" },
  });

  // Dimensjoner: [Region, ContentsCode, Tid]
  const regions = getDimKeys(data, "Region");
  const tider = getDimKeys(data, "Tid");
  const values: (number | null)[] = data.value;
  const nT = tider.length;

  const befolkning: Record<string, number> = {};

  for (let ri = 0; ri < regions.length; ri++) {
    for (let ti = 0; ti < nT; ti++) {
      const linIdx = ri * 1 * nT + ti;
      const kvartal = tider[ti];
      const år = kvartal.replace("K4", "");
      const reg = regions[ri];
      const v = values[linIdx];

      if (reg === KOMM_GAMMEL && parseInt(år) <= 2019 && v) {
        befolkning[år] = v;
      } else if (reg === KOMM_NY && parseInt(år) >= 2020 && v) {
        befolkning[år] = v;
      }
    }
  }

  return befolkning;
}

/** Henter finansielle nøkkeltall: netto driftsresultat %, gjeld per innb., frie inntekter per innb. */
async function hentNøkkeltall(
  befolkning: Record<string, number>
): Promise<Nøkkeltall[]> {
  const data = await fetchSSB("12364", {
    query: [
      {
        code: "KOKkommuneregion0000",
        selection: { filter: "item", values: [KOMM_GAMMEL, KOMM_NY] },
      },
      {
        code: "KOKartkap0000",
        selection: {
          filter: "item",
          values: [
            "AGD23", // Netto driftsresultat (1000 kr)
            "KG32", // Langsiktig gjeld ekskl. pensjonsforpliktelser (1000 kr)
            "AG11", // Frie inntekter (1000 kr)
            "AGD13", // Brutto driftsinntekter i alt (for %-beregning)
          ],
        },
      },
      { code: "Tid", selection: { filter: "item", values: ÅR } },
    ],
    response: { format: "json-stat2" },
  });

  const v = parseJsonStat2Map(data, "KOKkommuneregion0000", "KOKartkap0000");

  const nøkkeltall: Nøkkeltall[] = [];

  for (const år of ÅR) {
    const komm = parseInt(år) <= 2019 ? KOMM_GAMMEL : KOMM_NY;
    const innbyggere = befolkning[år] ?? 75000;

    const nettoDrift = v[`${komm}_AGD23_${år}`];
    const gjeld = v[`${komm}_KG32_${år}`];
    const frieInntekter = v[`${komm}_AG11_${år}`];
    const bruttoInntekter = v[`${komm}_AGD13_${år}`];

    // Hopp over år uten data
    if (nettoDrift === null && gjeld === null && frieInntekter === null) {
      continue;
    }

    const nettoDriftsresultatProsent =
      nettoDrift !== null && bruttoInntekter !== null && bruttoInntekter > 0
        ? Math.round((nettoDrift / bruttoInntekter) * 1000) / 10
        : 0;

    nøkkeltall.push({
      år: parseInt(år),
      nettoDriftsresultatProsent,
      lånegjeldsPerInnbygger:
        gjeld !== null ? Math.round((gjeld * 1000) / innbyggere) : 0,
      frieInntekterPerInnbygger:
        frieInntekter !== null
          ? Math.round((frieInntekter * 1000) / innbyggere)
          : 0,
    });
  }

  return nøkkeltall;
}

/**
 * Henter driftsregnskap per sektor (netto driftsutgifter per funksjon/tjenesteområde).
 * Bruker tabell 12362 med AGD2 = Netto driftsutgifter.
 */
async function hentDriftsregnskap(): Promise<DriftsregnskapPost[]> {
  // FGK-koder = aggregerte sektorer i KOSTRA
  const funksjonskoder: Record<string, string> = {
    FGK7: "Barnehage",
    FGK8b: "Grunnskole",
    FGK9: "Helse og omsorg",
    FGK12: "Sosialtjeneste",
    FGK2: "Kultur",
    FGK5: "Samferdsel",
    FGK17: "Brann og ulykkesvern",
    FGK16: "Kommunale boliger",
  };

  const data = await fetchSSB("12362", {
    query: [
      {
        code: "KOKkommuneregion0000",
        selection: { filter: "item", values: [KOMM_GAMMEL, KOMM_NY] },
      },
      {
        code: "KOKfunksjon0000",
        selection: { filter: "item", values: Object.keys(funksjonskoder) },
      },
      {
        code: "KOKart0000",
        selection: { filter: "item", values: ["AGD2"] }, // Netto driftsutgifter
      },
      {
        code: "ContentsCode",
        selection: { filter: "item", values: ["KOSbelop0000"] },
      },
      { code: "Tid", selection: { filter: "item", values: ÅR } },
    ],
    response: { format: "json-stat2" },
  });

  return parseSektorData(data, funksjonskoder, "DriftsregnskapPost");
}

/** Henter investeringsutgifter per sektor */
async function hentInvesteringer(): Promise<InvesteringsPost[]> {
  const funksjonskoder: Record<string, string> = {
    FGK7: "Barnehage",
    FGK8b: "Grunnskole",
    FGK9: "Helse og omsorg",
    FGK2: "Kultur",
    FGK5: "Samferdsel",
    FGK16: "Kommunale boliger",
  };

  const data = await fetchSSB("12362", {
    query: [
      {
        code: "KOKkommuneregion0000",
        selection: { filter: "item", values: [KOMM_GAMMEL, KOMM_NY] },
      },
      {
        code: "KOKfunksjon0000",
        selection: { filter: "item", values: Object.keys(funksjonskoder) },
      },
      {
        code: "KOKart0000",
        selection: { filter: "item", values: ["AGI5"] }, // Brutto investeringsutgifter
      },
      {
        code: "ContentsCode",
        selection: { filter: "item", values: ["KOSbelop0000"] },
      },
      { code: "Tid", selection: { filter: "item", values: ÅR } },
    ],
    response: { format: "json-stat2" },
  });

  return parseSektorData(data, funksjonskoder, "InvesteringsPost");
}

/**
 * Hjelpefunksjon: parser json-stat2 med [Region, Funksjon, Art, ContentsCode, Tid]
 * og returnerer poster for drift eller investering.
 */
function parseSektorData(
  data: any,
  funksjonskoder: Record<string, string>,
  _type: "DriftsregnskapPost" | "InvesteringsPost"
): Array<{ år: number; sektor: string; beløp: number }> {
  const dimOrder: string[] = data.id;
  const dimKeys: Record<string, string[]> = {};
  for (const dim of dimOrder) {
    dimKeys[dim] = getDimKeys(data, dim);
  }
  const dimSizes = dimOrder.map((d) => dimKeys[d].length);
  const values: (number | null)[] = data.value;

  function linearIdx(coordMap: Record<string, number>): number {
    let idx = 0;
    let stride = 1;
    for (let i = dimOrder.length - 1; i >= 0; i--) {
      idx += (coordMap[dimOrder[i]] ?? 0) * stride;
      stride *= dimSizes[i];
    }
    return idx;
  }

  const regions = dimKeys["KOKkommuneregion0000"];
  const funksjoner = dimKeys["KOKfunksjon0000"];
  const år_liste = dimKeys["Tid"];
  const poster: Array<{ år: number; sektor: string; beløp: number }> = [];

  for (let ri = 0; ri < regions.length; ri++) {
    const komm = regions[ri];
    const erGammel = komm === KOMM_GAMMEL;

    for (let fi = 0; fi < funksjoner.length; fi++) {
      const funk = funksjoner[fi];
      const sektornavn = funksjonskoder[funk] ?? funk;

      for (let yi = 0; yi < år_liste.length; yi++) {
        const år = år_liste[yi];
        const årsInt = parseInt(år);

        // Bruk gammel kode for 2015–2019, ny for 2020+
        if (erGammel && årsInt >= 2020) continue;
        if (!erGammel && årsInt < 2020) continue;

        const coordMap: Record<string, number> = {};
        for (const dim of dimOrder) coordMap[dim] = 0;
        coordMap["KOKkommuneregion0000"] = ri;
        coordMap["KOKfunksjon0000"] = fi;
        // KOKart0000 og ContentsCode er alltid 0 (bare én verdi valgt)
        coordMap["Tid"] = yi;

        const linIdx = linearIdx(coordMap);
        const v = values[linIdx];

        if (v !== null && v !== undefined) {
          poster.push({ år: årsInt, sektor: sektornavn, beløp: v });
        }
      }
    }
  }

  return poster;
}

/**
 * Henter gjeldsdata: lånegjeld, renteutgifter og gjeld per innbygger.
 * - Lånegjeld: tabell 12364 KG32 (langsiktig gjeld ekskl. pensjon)
 * - Renter 2015–2019: tabell 12328 AG42 (renteutgifter, provisjoner)
 * - Renter 2020–2023: tabell 12364 AGD24 (renter netto inkl. utbytte)
 */
async function hentGjeld(
  befolkning: Record<string, number>
): Promise<GjeldsPost[]> {
  // Hent gjeld fra tabell 12364
  const dataGjeld = await fetchSSB("12364", {
    query: [
      {
        code: "KOKkommuneregion0000",
        selection: { filter: "item", values: [KOMM_GAMMEL, KOMM_NY] },
      },
      {
        code: "KOKartkap0000",
        selection: {
          filter: "item",
          values: ["KG32", "AGD24"],
        },
      },
      { code: "Tid", selection: { filter: "item", values: ÅR } },
    ],
    response: { format: "json-stat2" },
  });

  const vGjeld = parseJsonStat2Map(
    dataGjeld,
    "KOKkommuneregion0000",
    "KOKartkap0000"
  );

  // Hent renteutgifter 2015–2019 fra tabell 12328
  const dataRenter = await fetchSSB("12328", {
    query: [
      {
        code: "KOKkommuneregion0000",
        selection: { filter: "item", values: [KOMM_GAMMEL] },
      },
      {
        code: "KOKart0000",
        selection: { filter: "item", values: ["AG42"] }, // Renteutgifter, provisjoner
      },
      { code: "Tid", selection: { filter: "item", values: ÅR_GAMMEL } },
    ],
    response: { format: "json-stat2" },
  });

  const vRenter = parseJsonStat2Map(
    dataRenter,
    "KOKkommuneregion0000",
    "KOKart0000"
  );

  const poster: GjeldsPost[] = [];

  for (const år of ÅR) {
    const komm = parseInt(år) <= 2019 ? KOMM_GAMMEL : KOMM_NY;
    const innbyggere = befolkning[år] ?? 75000;

    const gjeld = vGjeld[`${komm}_KG32_${år}`];

    // Hent renter fra riktig tabell avhengig av periode
    let renter: number | null = null;
    if (parseInt(år) <= 2019) {
      renter = vRenter[`${KOMM_GAMMEL}_AG42_${år}`];
    } else {
      renter = vGjeld[`${KOMM_NY}_AGD24_${år}`];
    }

    if (gjeld !== null) {
      poster.push({
        år: parseInt(år),
        lånegjeld: gjeld,
        renter: renter ?? 0,
        gjeldsPerInnbygger: Math.round((gjeld * 1000) / innbyggere),
      });
    }
  }

  return poster;
}

async function main() {
  console.log("Starter henting av kommuneøkonomidata fra SSB KOSTRA...");
  mkdirSync("data", { recursive: true });

  console.log("Henter befolkningstall...");
  const befolkning = await hentBefolkning();
  console.log(
    "Befolkning:",
    Object.entries(befolkning)
      .map(([å, b]) => `${å}=${b.toLocaleString("nb")}`)
      .join(", ")
  );

  console.log("Henter nøkkeltall...");
  const nøkkeltall = await hentNøkkeltall(befolkning);

  console.log("Henter driftsregnskap...");
  const driftsregnskap = await hentDriftsregnskap();

  console.log("Henter gjeld...");
  const gjeld = await hentGjeld(befolkning);

  console.log("Henter investeringer...");
  const investeringer = await hentInvesteringer();

  const dashboard: DashboardData = {
    nøkkeltall,
    driftsregnskap,
    gjeld,
    investeringer,
    sisteOppdatert: new Date().toISOString(),
  };

  writeFileSync(
    "data/dashboard.json",
    JSON.stringify(dashboard, null, 2),
    "utf-8"
  );

  console.log("\nLagret data/dashboard.json");
  console.log(`  nøkkeltall:     ${nøkkeltall.length} poster`);
  console.log(`  driftsregnskap: ${driftsregnskap.length} poster`);
  console.log(`  gjeld:          ${gjeld.length} poster`);
  console.log(`  investeringer:  ${investeringer.length} poster`);

  if (nøkkeltall.length > 0) {
    const siste = nøkkeltall[nøkkeltall.length - 1];
    console.log(`\nSiste nøkkeltall (${siste.år}):`);
    console.log(
      `  Netto driftsresultat:       ${siste.nettoDriftsresultatProsent.toFixed(1)}%`
    );
    console.log(
      `  Lånegjeld per innb.:        ${siste.lånegjeldsPerInnbygger.toLocaleString("nb")} kr`
    );
    console.log(
      `  Frie inntekter per innb.:   ${siste.frieInntekterPerInnbygger.toLocaleString("nb")} kr`
    );
  }

  if (gjeld.length > 0) {
    const sisteGjeld = gjeld[gjeld.length - 1];
    console.log(`\nSiste gjeld (${sisteGjeld.år}):`);
    console.log(
      `  Lånegjeld:    ${sisteGjeld.lånegjeld.toLocaleString("nb")} 1000 kr`
    );
    console.log(
      `  Renter:       ${sisteGjeld.renter.toLocaleString("nb")} 1000 kr`
    );
    console.log(
      `  Per innb.:    ${sisteGjeld.gjeldsPerInnbygger.toLocaleString("nb")} kr`
    );
  }
}

main().catch((err) => {
  console.error("Feil under henting:", err);
  process.exit(1);
});
