# Design: Tromsø Økonomi Dashboard

## Mål

Et webbasert dashboard for å visualisere og analysere Tromsø kommunes økonomi. Henter åpne data fra SSB/KOSTRA og presenterer dem på en oversiktlig måte.

## Stack

- **Frontend:** Next.js (App Router) + Tremor + Tailwind CSS
- **Data:** SSB PxWeb API (KOSTRA) → cachet som JSON-filer
- **Deploy:** Vercel

## Arkitektur

```
SSB PxWeb API (gratis, åpent)
    ↓ (hentes ved byggetid / manuell refresh)
/data/*.json (cachet lokalt)
    ↓
Next.js Server Components (leser JSON)
    ↓
Tremor-komponenter (grafer, kort, tabeller)
    ↓
Browser
```

Et script (`scripts/fetch-data.ts`) henter og lagrer data fra SSB. Kjøres lokalt ved behov og som del av Vercel build-prosessen.

## Sider

### `/` – Oversikt
- Nøkkeltallskort: netto driftsresultat, lånegjeld, frie inntekter
- Linjegraf: utvikling siste 10 år (netto driftsresultat %)
- Siste oppdatert + årsvelger

### `/driftsregnskap`
- Stablede søyler: utgifter per sektor per år
- Tabell: detaljert fordeling
- Filter: år / sektor

### `/gjeld`
- Linjegraf: lånegjeld og renter over tid
- Kort: gjeld per innbygger

### `/investeringer`
- Søylediagram: investeringer per år
- Fordeling per sektor

## Data

**Kommunenummer:** 5401 (Tromsø etter 2020), 1902 (før 2020)

**SSB KOSTRA-tabeller:**
- Driftsregnskap per funksjon (sektor)
- Nøkkeltall: netto driftsresultat, lånegjeld, frie inntekter
- Investeringsregnskap

**Tidshorisont:** Siste ~10 år

## Beslutninger

- Tremor valgt for ferdiglagde dashboardkomponenter uten mye manuelt layoutarbeid
- Data caches som JSON for å unngå avhengighet av SSB-API ved sidelast
- Next.js App Router for god Vercel-integrasjon
- Starter med Tromsø alene, men arkitektur tillater enkel utvidelse til andre kommuner
