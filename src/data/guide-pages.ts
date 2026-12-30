import type { CategorySlug } from '../types/category.ts';

export interface GuideSummary {
  slug: string;
  title: string;
  summary: string;
  /** Where it helps: that category links to it. */
  category: CategorySlug;
  /** The stylist who checked it. Until someone does, the guide is not published. */
  reviewedBy?: string;
}

/** Name and summary of each guide. The texts are apart, in guides.ts: only its page needs them. */
export const guidePages: GuideSummary[] = [
  {
    slug: 'elegir-tono-de-tinte',
    title: 'Cómo elegir tu tono de tinte',
    summary:
      'Qué significa el número del tinte, cómo saber de qué nivel partes y qué tomar en cuenta si tienes canas o ya te teñiste.',
    category: 'tintes',
  },
  {
    slug: 'volumen-de-peroxido',
    title: 'Qué volumen de peróxido usar',
    summary:
      'Para qué sirven los peróxidos de 10, 20, 30 y 40 volúmenes, cuánto aclara cada uno y cuándo no conviene subir.',
    category: 'tintes',
  },
  {
    slug: 'cuidar-cabello-tenido',
    title: 'Cómo cuidar el cabello teñido',
    summary:
      'Lavado, calor, sol y matizadores: lo que hace que el color dure más y el cabello se sienta mejor.',
    category: 'capilar',
  },
];

export const publishedGuides = () => guidePages.filter((guide) => guide.reviewedBy);
