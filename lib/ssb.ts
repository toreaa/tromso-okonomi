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

// Hjelper: trekker ut dimensjonskeys og verdier fra JSON-stat2 respons
export function extractValues(jsonStat: any): {
  dims: Record<string, string[]>;
  values: (number | null)[];
} {
  const dims: Record<string, string[]> = {};
  for (const [key, dim] of Object.entries(jsonStat.dimension as Record<string, any>)) {
    dims[key] = Object.keys(dim.category.label);
  }
  return { dims, values: jsonStat.value };
}
