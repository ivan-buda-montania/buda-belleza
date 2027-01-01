export interface GuideText {
  sections: { heading: string; body: string[] }[];
  /** Where to continue in the store. */
  links: { label: string; to: string }[];
}

const SAFETY = {
  heading: 'Antes de aplicar',
  body: [
    'Prueba el producto en un mechón y en un poco de piel al menos 48 horas antes, aunque ya lo hayas usado. Si alguna vez reaccionaste a un tinte o a un tatuaje de henna negra, consulta a tu médico antes de teñirte.',
    'Si sientes ardor, comezón o hinchazón, enjuaga y busca atención médica. No uses tinte de cabello en cejas ni pestañas.',
  ],
};

/** By slug. A stylist checks each one before it is published: see guide-pages.ts. */
export const guides: Record<string, GuideText> = {
  'elegir-tono-de-tinte': {
    sections: [
      {
        heading: 'Lee el número',
        body: [
          'El primer número es el nivel: qué tan oscuro o claro es el color. El 1 es negro, el 5 es castaño claro, el 7 es rubio medio y el 10 es rubio clarísimo.',
          'Lo que sigue, números o letras, es el matiz: cenizo, dorado, cobrizo, rojizo… Cada marca usa su propia clave, así que un .1 de una marca puede no ser igual al de otra. Compara siempre con la carta de color de la tuya.',
        ],
      },
      {
        heading: 'Ubica de qué nivel partes',
        body: [
          'Mira tu cabello seco y con luz de día, y compáralo con la carta. El resultado depende de tu color de partida: el mismo tinte se ve distinto en un castaño oscuro que en un rubio.',
          'Si es tu primera vez en casa, quédate a no más de tres niveles de tu color natural. Los cambios más grandes piden peróxidos más fuertes, y es mejor dejarlos en manos de un estilista.',
        ],
      },
      {
        heading: 'Si ya te teñiste o tienes canas',
        body: [
          'Un tinte no aclara a otro tinte. Para pasar de un color oscuro a uno más claro hace falta decolorar primero.',
          'Para cubrir canas, lo más común es un tono natural, solo o mezclado con el matiz que te gusta. La proporción viene en tu empaque.',
        ],
      },
      SAFETY,
    ],
    links: [
      { label: 'Ver los tonos por nivel', to: '/tonos' },
      { label: 'Tintes y color', to: '/categoria/tintes' },
    ],
  },
  'volumen-de-peroxido': {
    sections: [
      {
        heading: 'Qué cambia con el volumen',
        body: [
          'El volumen indica la fuerza del peróxido. A mayor volumen, más aclara y más maltrata. No es una medida de calidad: es para trabajos distintos.',
        ],
      },
      {
        heading: 'Para qué sirve cada uno',
        body: [
          '10 volúmenes (3 %): para depositar color en el mismo nivel o más oscuro. Casi no aclara.',
          '20 volúmenes (6 %): para aclarar 1 o 2 niveles y para cubrir canas.',
          '30 volúmenes (9 %): para aclarar hasta 3 niveles.',
          '40 volúmenes (12 %): para aclarar 3 niveles o más. Es para uso profesional y no se recomienda en cabello alaciado con químicos o con permanente.',
        ],
      },
      {
        heading: 'Manda el instructivo',
        body: [
          'Estas cifras son una guía general: cambian con cada marca y con cada línea. Usa el volumen, la mezcla y el tiempo que indica tu tinte o tu decolorante.',
          'Subir el volumen no cubre mejor las canas: suele aclarar más y depositar menos color.',
        ],
      },
      SAFETY,
    ],
    links: [
      { label: 'Peróxidos', to: '/categoria/tintes?tipo=peroxido' },
      { label: 'Decolorantes', to: '/categoria/tintes?tipo=decolorante' },
    ],
  },
  'cuidar-cabello-tenido': {
    sections: [
      {
        heading: 'Los primeros días',
        body: [
          'Espera unos dos días antes del primer lavado y después lava solo cuando haga falta. Cada lavado se lleva un poco de color.',
        ],
      },
      {
        heading: 'Al lavar y al peinar',
        body: [
          'Usa un shampoo para cabello teñido y acondicionador en cada lavado, sobre todo en las puntas. Enjuaga con agua tibia o fresca.',
          'Baja la temperatura de la plancha y la secadora, y aplica antes un protector térmico.',
          'Protege tu cabello del sol con un sombrero o una gorra: también decolora.',
        ],
      },
      {
        heading: 'Cuando el rubio se pone amarillo',
        body: [
          'Un matizador apaga el reflejo que no quieres: el violeta es para el amarillo y el azul, para el naranja. Úsalo solo cuando lo necesites y respeta el tiempo del empaque.',
        ],
      },
    ],
    links: [
      { label: 'Para cabello teñido', to: '/categoria/capilar?cabello=tenido' },
      { label: 'Matizadores', to: '/categoria/capilar?tipo=matizador' },
    ],
  },
};
