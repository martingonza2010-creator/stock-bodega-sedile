// Catálogo modular de minutas hospitalarias para Controles de Ingesta (15 días por régimen)
// Orden estricto de tiempos de comida:
// DESAYUNO -> COLACIÓN AM (si aplica) -> ALMUERZO -> ONCE -> CENA -> COLACIÓN PM (si aplica)

export type MealSlotKey =
  | 'desayuno'
  | 'colacion_am'
  | 'almuerzo'
  | 'once'
  | 'cena'
  | 'colacion_pm';

export type SuggestedUnit = 'CC' | 'GR' | 'UNID' | '';

export interface MealSlotMeta {
  key: MealSlotKey;
  label: string;
  defaultTime: string;
  isSnack?: boolean;
}

export const MEAL_SLOT_ORDER: MealSlotKey[] = [
  'desayuno',
  'colacion_am',
  'almuerzo',
  'once',
  'cena',
  'colacion_pm',
];

export const MEAL_SLOT_META: Record<MealSlotKey, MealSlotMeta> = {
  desayuno: {
    key: 'desayuno',
    label: 'DESAYUNO',
    defaultTime: '8:00',
  },
  colacion_am: {
    key: 'colacion_am',
    label: 'COLACIÓN AM',
    defaultTime: '10:00',
    isSnack: true,
  },
  almuerzo: {
    key: 'almuerzo',
    label: 'ALMUERZO',
    defaultTime: '13:00',
  },
  once: {
    key: 'once',
    label: 'ONCE',
    defaultTime: '16:00',
  },
  cena: {
    key: 'cena',
    label: 'CENA',
    defaultTime: '18:30',
  },
  colacion_pm: {
    key: 'colacion_pm',
    label: 'COLACIÓN PM',
    defaultTime: '21:00',
    isSnack: true,
  },
};

export interface IngestaFoodTemplate {
  name: string;
  category?: string;
  suggestedUnit?: SuggestedUnit;
}

export interface IngestaDayMenu {
  day: number; // 1 a 15
  meals: Partial<Record<MealSlotKey, IngestaFoodTemplate[]>>;
}

export interface IngestaRegime {
  id: string;
  name: string;
  shortDescription: string;
  hasColacionAM: boolean;
  hasColacionPM: boolean;
  days: IngestaDayMenu[];
}

// Helper para regímenes que repiten la misma minuta los 15 días (ej. Régimen Líquido)
const createUniform15Days = (
  meals: Partial<Record<MealSlotKey, IngestaFoodTemplate[]>>
): IngestaDayMenu[] =>
  Array.from({ length: 15 }, (_, index) => ({
    day: index + 1,
    meals: Object.fromEntries(
      Object.entries(meals).map(([slot, items]) => [
        slot,
        items ? items.map((item) => ({ ...item })) : [],
      ])
    ) as Partial<Record<MealSlotKey, IngestaFoodTemplate[]>>,
  }));

export const INGESTA_REGIMES: IngestaRegime[] = [
  {
    id: 'regimen-liquido',
    name: 'Régimen Líquido',
    shortDescription: 'Infusiones, edulcorante, consomés filtrados y jalea normal (incluye Colación AM y PM)',
    hasColacionAM: true,
    hasColacionPM: true,
    days: createUniform15Days({
      desayuno: [
        { name: 'Té puro o agua de hierbas', category: 'Porción líquida', suggestedUnit: 'CC' },
        { name: '2 azúcar sachet o endulzante', category: 'Edulcorantes', suggestedUnit: 'UNID' },
        { name: 'Jalea normal', category: 'Postre', suggestedUnit: 'GR' },
      ],
      colacion_am: [
        { name: 'Jalea normal', category: 'Colación AM', suggestedUnit: 'GR' },
      ],
      almuerzo: [
        { name: 'Consomé de vacuno filtrado', category: 'Plato de fondo', suggestedUnit: 'CC' },
        { name: 'Jalea normal', category: 'Postre', suggestedUnit: 'GR' },
      ],
      once: [
        { name: 'Té puro o agua de hierbas', category: 'Porción líquida', suggestedUnit: 'CC' },
        { name: '2 azúcar sachet o endulzante', category: 'Edulcorantes', suggestedUnit: 'UNID' },
        { name: 'Jalea normal', category: 'Postre', suggestedUnit: 'GR' },
      ],
      cena: [
        { name: 'Consomé de ave filtrado', category: 'Plato de fondo', suggestedUnit: 'CC' },
        { name: 'Jalea normal', category: 'Postre', suggestedUnit: 'GR' },
      ],
      colacion_pm: [
        { name: 'Jalea normal', category: 'Colación PM', suggestedUnit: 'GR' },
      ],
    }),
  },
];

export const getRegimeById = (regimeId: string): IngestaRegime =>
  INGESTA_REGIMES.find((r) => r.id === regimeId) || INGESTA_REGIMES[0];

export const getDayMenu = (regime: IngestaRegime, day: number): IngestaDayMenu =>
  regime.days.find((d) => d.day === day) || regime.days[0];
