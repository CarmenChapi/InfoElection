export const carouselParties = {
  pp: 'PP',
  psoe: 'PSOE',
  vox: 'VOX',
  'frente-amplio': 'Frente Amplio',
};

export type CarouselParty = keyof typeof carouselParties;
export type CarouselSource = { party: CarouselParty; page: number };

type ComparisonExample = {
  title: string;
  parties: [CarouselParty, CarouselParty];
  measures: Array<{ description: string; sources: [CarouselSource, CarouselSource] }>;
};

export const comparisonExamples: ComparisonExample[] = [
  {
    title: '¿Qué comparten PSOE y Frente Amplio?',
    parties: ['psoe', 'frente-amplio'],
    measures: [
      { description: 'Reforzar el papel de la empresa pública CASA 47', sources: [{ party: 'psoe', page: 28 }, { party: 'frente-amplio', page: 10 }] },
      { description: 'Proteger el derecho al aborto en la Constitución', sources: [{ party: 'psoe', page: 81 }, { party: 'frente-amplio', page: 28 }] },
      { description: 'Mantener el calendario de cierre nuclear', sources: [{ party: 'psoe', page: 66 }, { party: 'frente-amplio', page: 71 }] },
      { description: 'Combatir el fraude en el alquiler de corta duración', sources: [{ party: 'psoe', page: 32 }, { party: 'frente-amplio', page: 12 }] },
    ],
  },
  {
    title: '¿Qué comparten PP y Vox?',
    parties: ['pp', 'vox'],
    measures: [
      { description: 'Derogar la Ley de Vivienda', sources: [{ party: 'pp', page: 42 }, { party: 'vox', page: 23 }] },
      { description: 'Suprimir tres normas por cada nueva regulación', sources: [{ party: 'pp', page: 13 }, { party: 'vox', page: 28 }] },
      { description: 'Recuperar el delito de sedición', sources: [{ party: 'pp', page: 15 }, { party: 'vox', page: 55 }] },
      { description: 'Cambiar la legislación sobre memoria democrática', sources: [{ party: 'pp', page: 37 }, { party: 'vox', page: 30 }] },
    ],
  },
];

export const individualExamples: Array<{
  party: CarouselParty;
  measures: Array<{ description: string; page: number }>;
}> = [
  {
    party: 'pp',
    measures: [
      { description: 'Regular el traspaso de poderes entre gobiernos', page: 25 },
      { description: 'Fijar por ley el mandato del presidente del INE', page: 27 },
      { description: 'Auditoría general del gasto público', page: 12 },
      { description: 'Mejorar los resultados educativos en PISA', page: 51 },
      { description: 'Agravante penal por ocultar el rostro para cometer actos violentos', page: 16 },
    ],
  },
  {
    party: 'psoe',
    measures: [
      { description: 'Ciberseguridad frente a los riesgos de la computación cuántica', page: 18 },
      { description: 'Medidas frente a los «tecnooligarcas»', page: 96 },
      { description: 'Estrategia Nacional para la Nueva Longevidad', page: 59 },
      { description: 'Industrializar la construcción de viviendas', page: 29 },
    ],
  },
  {
    party: 'vox',
    measures: [
      { description: 'Plan de «remigración»', page: 15 },
      { description: 'Gravamen sobre las remesas al extranjero', page: 19 },
      { description: 'Limitar las multas de tráfico por infracciones sin riesgo grave para la seguridad vial', page: 29 },
      { description: 'Tipificar la «inquiocupación» como delito de estafa', page: 24 },
    ],
  },
  {
    party: 'frente-amplio',
    measures: [
      { description: 'Avanzar hacia una República Federal y Plurinacional', page: 8 },
      { description: 'Reducir progresivamente la jornada laboral a 32 horas semanales', page: 63 },
      { description: 'Regular la huelga de alquileres ante abusos sistemáticos o incumplimientos graves', page: 13 },
      { description: 'Crear una banca pública estatal', page: 91 },
      { description: 'Aprobar una Ley Celíaca', page: 31 },
      { description: 'Tres horas diarias de electricidad gratuita en la franja solar', page: 71 },
      { description: 'Integrar el modelo urbanístico de la ciudad de los 15 minutos', page: 17 },
    ],
  },
];
