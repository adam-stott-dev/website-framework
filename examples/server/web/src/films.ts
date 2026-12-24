/** Stands in for a database, so the example has pages that depend on the request. */
export interface Film {
  slug: string;
  title: string;
  year: number;
}

export const films: Film[] = [
  { slug: 'nosferatu', title: 'Nosferatu', year: 1922 },
  { slug: 'the-cabinet-of-dr-caligari', title: 'The Cabinet of Dr. Caligari', year: 1920 },
  { slug: 'night-of-the-living-dead', title: 'Night of the Living Dead', year: 1968 },
];
