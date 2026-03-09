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
