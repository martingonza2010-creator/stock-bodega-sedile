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
  defaultQuantity?: string;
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

// --- Helpers de estandarización de cantidades por defecto (todas editables por el nutricionista) ---

const buildDessertOrSnackItem = (
  rawName: string,
  category: string
): IngestaFoodTemplate => {
  const lower = rawName.toLowerCase();

  // Frutas naturales, macedonias, compotas y frutas al jugo -> 100 GR
  const isFruitPortion =
    lower.includes('fruta natural') ||
    lower.includes('macedonia') ||
    lower.includes('compota') ||
    lower.includes('piña al jugo') ||
    lower.includes('durazno al jugo');

  if (isFruitPortion) {
    return {
      name: rawName,
      category,
      suggestedUnit: 'GR',
      defaultQuantity: '100 GR',
    };
  }

  // Si la minuta especifica explícitamente 150 cc (ej. Yogurt 0% MG 150 cc)
  if (/150\s*cc/i.test(rawName)) {
    const cleanName = rawName.replace(/\s*150\s*cc/i, '').trim();
    return {
      name: cleanName,
      category,
      suggestedUnit: 'CC',
      defaultQuantity: '150 CC',
    };
  }

  // Postres estándar (flan, maicena, sémola, jalea, bavaroise, natilla, yogurt, avena, etc.) -> 200 CC
  return {
    name: rawName,
    category,
    suggestedUnit: 'CC',
    defaultQuantity: '200 CC',
  };
};

interface MainMealTuple {
  ensalada: string;
  sopa: string;
  fondo: string;
  acomp: string; // vacío cuando el plato principal es plato único (ej. pastel de papas, legumbres, lasaña)
  postre: string;
}

const buildDesayunoOnceItems = (
  porcionLiquida: string,
  edulcorante: string,
  porcionSolida: string,
  agregado: string
): IngestaFoodTemplate[] => [
  {
    name: porcionLiquida,
    category: 'Porción líquida',
    suggestedUnit: 'CC',
    defaultQuantity: '200 CC',
  },
  {
    name: edulcorante,
    category: 'Edulcorantes',
    suggestedUnit: 'UNID',
    defaultQuantity: '2 UNID',
  },
  {
    name: porcionSolida,
    category: 'Porción sólida',
    suggestedUnit: 'GR',
    defaultQuantity: '70 GR',
  },
  {
    name: agregado,
    category: 'Agregado',
    suggestedUnit: 'GR',
    defaultQuantity: '50 GR',
  },
];

const buildMainMealItems = (
  meal: MainMealTuple,
  panLabel: string,
  proteinQty = '50 GR'
): IngestaFoodTemplate[] => {
  const items: IngestaFoodTemplate[] = [
    {
      name: meal.ensalada,
      category: 'Ensalada',
      suggestedUnit: 'GR',
      defaultQuantity: '100 GR',
    },
    {
      name: meal.sopa,
      category: 'Sopa',
      suggestedUnit: 'CC',
      defaultQuantity: '200 CC',
    },
    {
      name: meal.fondo,
      category: 'Plato de fondo',
      suggestedUnit: 'GR',
      defaultQuantity: proteinQty,
    },
  ];

  if (meal.acomp.trim() !== '') {
    items.push({
      name: meal.acomp,
      category: 'Acompañamiento',
      suggestedUnit: 'GR',
      defaultQuantity: '100 GR',
    });
  }

  items.push(buildDessertOrSnackItem(meal.postre, 'Postre'));
  items.push({
    name: panLabel,
    category: 'Pan',
    suggestedUnit: 'GR',
    defaultQuantity: '35 GR',
  });

  return items;
};

// Helper para regímenes con la misma minuta los 15 días (ej. Régimen Líquido)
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

// ============================================================================
// 1. RÉGIMEN COMÚN (Sin colaciones)
// ============================================================================
const COMUN_DESAYUNO_AGREGADOS = [
  'Queso / Jamón de ave',
  'Manjar / Mermelada',
  'Jamón de ave / Quesillo',
  'Mermelada / Dulce de membrillo',
  'Huevo revuelto / Mermelada',
  'Manjar / Queso',
  'Miel / Manjar',
  'Queso / Jamón de ave',
  'Manjar / Miel',
  'Jamón de ave / Quesillo',
  'Mermelada / Dulce de membrillo',
  'Quesillo / Manjar',
  'Dulce de membrillo / Jamón de ave',
  'Miel / Queso',
  'Huevo revuelto / Dulce de membrillo',
];

const COMUN_ONCE_AGREGADOS = [
  'Dulce de membrillo / Quesillo',
  'Jamón de ave / Dulce de membrillo',
  'Manjar / Huevo revuelto',
  'Miel / Queso',
  'Dulce de membrillo / Manjar',
  'Mermelada / Jamón de ave',
  'Dulce de membrillo / Mermelada',
  'Huevo revuelto / Quesillo',
  'Mermelada / Dulce de membrillo',
  'Queso / Miel',
  'Jamón de ave / Manjar',
  'Mermelada / Queso',
  'Queso / Manjar',
  'Quesillo / Jamón de ave',
  'Jamón de ave / Mermelada',
];

const COMUN_ALMUERZO: MainMealTuple[] = [
  { ensalada: 'Betarraga lechuga', sopa: 'Consomé alianza', fondo: 'Vacuno mechado', acomp: 'Fideos atomatados', postre: 'Fruta natural' },
  { ensalada: 'Zanahoria porotos verdes', sopa: 'Sopa de fideos', fondo: 'Pechuga de pollo al jugo', acomp: 'Verduras salteadas', postre: 'Natilla de leche' },
  { ensalada: 'Repollo choclo', sopa: 'Sopa de arroz', fondo: 'Merluza apanada', acomp: 'Papas doradas', postre: 'Fruta natural' },
  { ensalada: 'Lechuga zanahoria', sopa: 'Consomé de vacuno', fondo: 'Pechuga de pavo al jugo', acomp: 'Puré de papas', postre: 'Macedonia de fruta natural' },
  { ensalada: 'Tomate repollo', sopa: 'Crema de verduras', fondo: 'Ragout de vacuno', acomp: 'Fideos', postre: 'Piña al jugo' },
  { ensalada: 'Porotos verdes betarraga', sopa: 'Consomé de pollo', fondo: 'Porotos con pilco con chorizo', acomp: '', postre: 'Compota de fruta' },
  { ensalada: 'Zapallo italiano apio', sopa: 'Crema de espárragos', fondo: 'Croquetas de vacuno', acomp: 'Panaché de verduras', postre: 'Flan de leche' },
  { ensalada: 'Choclo repollo', sopa: 'Crema de pollo', fondo: 'Pechuga de pollo asada', acomp: 'Fideos al perejil', postre: 'Leche asada con salsa de caramelo' },
  { ensalada: 'Pepino con perejil tomate', sopa: 'Sopa de pastinas', fondo: 'Asado alemán de vacuno', acomp: 'Bouquetier de verduras', postre: 'Jalea con fruta' },
  { ensalada: 'Betarraga con zanahoria', sopa: 'Crema de champiñones', fondo: 'Porotos con mazamorra con vienesas', acomp: '', postre: 'Compota de fruta' },
  { ensalada: 'Tomate cebolla', sopa: 'Sopa de pastinas', fondo: 'Merluza apanada', acomp: 'Puré florentino', postre: 'Bavaroise' },
  { ensalada: 'Zanahoria choclo', sopa: 'Crema de arvejas con jamón', fondo: 'Pulpa de cerdo asada', acomp: 'Arroz graneado', postre: 'Durazno al jugo' },
  { ensalada: 'Tomate repollo', sopa: 'Sopa de caracolitos', fondo: 'Lentejas parmesanas con longaniza', acomp: '', postre: 'Natilla de leche' },
  { ensalada: 'Betarraga choclo', sopa: 'Consomé de vacuno', fondo: 'Ragout de pollo', acomp: 'Puré mixto', postre: 'Compota de fruta' },
  { ensalada: 'Porotos verdes tomate', sopa: 'Crema de zapallo camote', fondo: 'Pavo arvejado', acomp: 'Arroz perla', postre: 'Leche asada con salsa de caramelo' },
];

const COMUN_CENA: MainMealTuple[] = [
  { ensalada: 'Choclo pepino', sopa: 'Consomé de vacuno', fondo: 'Pechuga de pavo asada', acomp: 'Guiso de verduras', postre: 'Compota de fruta' },
  { ensalada: 'Tomate apio', sopa: 'Consomé de ave', fondo: 'Pastel de papas', acomp: '', postre: 'Jalea tropical' },
  { ensalada: 'Acelga betarraga', sopa: 'Crema de tomate', fondo: 'Filetes de pollo al jugo', acomp: 'Arroz a la jardinera', postre: 'Flan de leche' },
  { ensalada: 'Pepino con perejil y zapallo italiano', sopa: 'Sopa de caracolitos', fondo: 'Salsa italiana', acomp: 'Fideos', postre: 'Bavaroise' },
  { ensalada: 'Apio zanahoria', sopa: 'Sopa de arroz', fondo: 'Pechuga de pollo asada', acomp: 'Panaché de verduras', postre: 'Jalea tropical' },
  { ensalada: 'Lechuga pepino', sopa: 'Crema de choclo', fondo: 'Lasaña boloñesa', acomp: '', postre: 'Bavaroise' },
  { ensalada: 'Tomate zanahoria', sopa: 'Sopa de pastinas', fondo: 'Ragout de pollo', acomp: 'Arroz piamontesa', postre: 'Fruta natural' },
  { ensalada: 'Betarraga acelga', sopa: 'Consomé alianza', fondo: 'Vacuno al jugo', acomp: 'Budín de verduras', postre: 'Natilla de leche' },
  { ensalada: 'Repollo pepino', sopa: 'Crema de verduras', fondo: 'Pulpa de cerdo al horno', acomp: 'Puré de papas', postre: 'Bavaroise' },
  { ensalada: 'Tomate apio', sopa: 'Sopa de arroz', fondo: 'Pechuga de pollo arvejada', acomp: 'Arroz blanco', postre: 'Natilla de leche' },
  { ensalada: 'Pepino lechuga', sopa: 'Consomé de pollo', fondo: 'Goulash de vacuno', acomp: 'Fideos', postre: 'Fruta natural' },
  { ensalada: 'Zapallo italiano apio', sopa: 'Crema de espárragos', fondo: 'Pechuga de pavo con salsa de champiñones', acomp: 'Papas doradas', postre: 'Flan de leche' },
  { ensalada: 'Zanahoria con porotos verdes', sopa: 'Sopa de arroz', fondo: 'Bistec de vacuno', acomp: 'Arroz primavera', postre: 'Compota de fruta' },
  { ensalada: 'Zapallo italiano apio', sopa: 'Crema de pollo', fondo: 'Croqueta de vacuno', acomp: 'Panaché de verduras', postre: 'Jalea' },
  { ensalada: 'Acelga pepino', sopa: 'Sopa de caracolitos', fondo: 'Tomaticán de vacuno', acomp: 'Papas doradas', postre: 'Piña al jugo' },
];

// ============================================================================
// BASE ALMUERZO / CENA COMPARTIDA (Liviano, Hiposódico e Hipercalórico)
// ============================================================================
const LIVIANO_ALMUERZO: MainMealTuple[] = [
  { ensalada: 'Betarraga porotos verdes', sopa: 'Consomé alianza', fondo: 'Asado de vacuno', acomp: 'Fideos en salsa', postre: 'Maicena con caramelo' },
  { ensalada: 'Apio espinaca', sopa: 'Sopa de fideos', fondo: 'Pechuga de pollo al jugo', acomp: 'Verduras al vapor', postre: 'Sémola con leche y caramelo' },
  { ensalada: 'Zapallo italiano betarraga', sopa: 'Sopa de arroz', fondo: 'Croqueta de vacuno', acomp: 'Papas asadas', postre: 'Yogurt 0% MG' },
  { ensalada: 'Apio porotos verdes', sopa: 'Consomé de vacuno', fondo: 'Pechuga de pavo al jugo', acomp: 'Puré de papas', postre: 'Compota de fruta' },
  { ensalada: 'Acelga zanahoria', sopa: 'Crema de verduras', fondo: 'Croqueta de atún', acomp: 'Arroz al cilantro', postre: 'Flan de leche' },
  { ensalada: 'Betarraga porotos verdes', sopa: 'Consomé de ave al perejil', fondo: 'Pastel de zapallo italiano', acomp: '', postre: 'Compota de fruta' },
  { ensalada: 'Espinaca porotos verdes', sopa: 'Crema de zapallo camote', fondo: 'Vacuno mechado', acomp: 'Arroz eneldo', postre: 'Flan de leche' },
  { ensalada: 'Apio zanahoria', sopa: 'Sopa de arroz', fondo: 'Pechuga de pollo a la naranja', acomp: 'Fideos al perejil', postre: 'Jalea con merengue' },
  { ensalada: 'Acelga betarraga', sopa: 'Sopa de fideos', fondo: 'Asado alemán de vacuno', acomp: 'Bouquetier de verduras', postre: 'Maicena con leche y caramelo' },
  { ensalada: 'Apio porotos verdes', sopa: 'Consomé de vacuno', fondo: 'Pechuga de pollo con salsa a las finas hierbas', acomp: 'Arroz blanco', postre: 'Compota de fruta' },
  { ensalada: 'Zanahoria zapallo italiano', sopa: 'Sopa de fideos', fondo: 'Croqueta de atún', acomp: 'Puré florentino', postre: 'Avena con leche' },
  { ensalada: 'Apio betarraga', sopa: 'Consomé de ave', fondo: 'Asado de vacuno', acomp: 'Arroz graneado', postre: 'Jalea' },
  { ensalada: 'Porotos verdes espinaca', sopa: 'Sopa de fideos', fondo: 'Pechuga de pollo al limón', acomp: 'Fideos', postre: 'Macedonia al jugo' },
  { ensalada: 'Acelga zapallo italiano', sopa: 'Consomé de vacuno', fondo: 'Strogonoff de vacuno', acomp: 'Puré mixto', postre: 'Flan de leche' },
  { ensalada: 'Espinaca zanahoria', sopa: 'Crema de zapallo camote', fondo: 'Pavo al jugo', acomp: 'Arroz perla', postre: 'Compota de fruta' },
];

const LIVIANO_CENA: MainMealTuple[] = [
  { ensalada: 'Acelga zapallo italiano', sopa: 'Consomé de vacuno', fondo: 'Pechuga de pavo a la naranja', acomp: 'Flan de zanahoria', postre: 'Compota de fruta' },
  { ensalada: 'Zanahoria porotos verdes', sopa: 'Consomé de ave', fondo: 'Pastel de papas', acomp: '', postre: 'Suspiro limeño' },
  { ensalada: 'Porotos verdes espinaca', sopa: 'Crema de zapallo camote', fondo: 'Filetito de pollo al jugo', acomp: 'Arroz perla', postre: 'Flan de leche' },
  { ensalada: 'Betarraga zapallo italiano', sopa: 'Sopa de fideos', fondo: 'Salsa de carne', acomp: 'Fideos', postre: 'Macedonia de fruta' },
  { ensalada: 'Apio porotos verdes', sopa: 'Sopa de arroz', fondo: 'Pechuga de pollo asada', acomp: 'Panaché de verduras', postre: 'Maicena con leche y caramelo' },
  { ensalada: 'Acelga zanahoria', sopa: 'Consomé alianza', fondo: 'Pavo a la naranja', acomp: 'Tortilla de verduras', postre: 'Leche nevada' },
  { ensalada: 'Betarraga zapallo italiano', sopa: 'Sopa de fideos', fondo: 'Croqueta de atún', acomp: 'Puré mixto', postre: 'Compota de fruta' },
  { ensalada: 'Espinaca porotos verdes', sopa: 'Consomé alianza', fondo: 'Vacuno al jugo', acomp: 'Arroz árabe', postre: 'Flan de leche' },
  { ensalada: 'Zanahoria zapallo italiano', sopa: 'Crema de verduras', fondo: 'Pechuga de pavo en su salsa', acomp: 'Fideos atomatados', postre: 'Macedonia de fruta' },
  { ensalada: 'Acelga betarraga', sopa: 'Sopa de arroz', fondo: 'Vacuno en salsa', acomp: 'Panaché de verduras', postre: 'Jalea' },
  { ensalada: 'Espinaca porotos verdes', sopa: 'Consomé de ave', fondo: 'Primavera de pollo', acomp: 'Fideos', postre: 'Sémola con leche y caramelo' },
  { ensalada: 'Zapallo italiano acelga', sopa: 'Consomé alianza', fondo: 'Pechuga de pavo con salsa a las finas hierbas', acomp: 'Papas al perejil', postre: 'Flan de leche' },
  { ensalada: 'Apio zanahoria', sopa: 'Sopa de arroz', fondo: 'Ragout de vacuno', acomp: 'Guiso de zapallo italiano', postre: 'Compota de fruta' },
  { ensalada: 'Betarraga espinaca', sopa: 'Sopa de fideos', fondo: 'Ragout de pollo', acomp: 'Fideos', postre: 'Maicena con leche y caramelo' },
  { ensalada: 'Zapallo italiano apio', sopa: 'Sopa de fideos', fondo: 'Pechuga de pollo al limón', acomp: 'Guiso de porotos verdes', postre: 'Yogurt 0% MG' },
];

// ============================================================================
// 2. RÉGIMEN LIVIANO (Sin colaciones)
// ============================================================================
const LIVIANO_DESAYUNO_AGREGADOS = [
  'Quesillo / Dulce de membrillo',
  'Manjar / Pasta de clara',
  'Jamón de pavo / Manjar',
  'Mermelada / Pasta de ave',
  'Jamón de pavo / Mermelada',
  'Miel / Quesillo',
  'Quesillo / Dulce de membrillo',
  'Manjar / Jamón de pavo',
  'Pasta de clara / Miel',
  'Mermelada / Quesillo',
  'Dulce de membrillo / Jamón de pavo',
  'Miel / Pasta de ave',
  'Quesillo / Mermelada',
  'Manjar / Pasta de clara',
  'Jamón de pavo / Miel',
];

const LIVIANO_ONCE_AGREGADOS = [
  'Jamón de pavo / Manjar',
  'Mermelada / Jamón de pavo',
  'Dulce de membrillo / Pasta de clara',
  'Miel / Quesillo',
  'Pasta de clara / Manjar',
  'Manjar / Jamón de pavo',
  'Pasta de ave / Miel',
  'Mermelada / Quesillo',
  'Dulce de membrillo / Jamón de pavo',
  'Miel / Pasta de clara',
  'Quesillo / Mermelada',
  'Manjar / Jamón de pavo',
  'Jamón de pavo / Miel',
  'Quesillo / Dulce de membrillo',
  'Manjar / Pasta de ave',
];

// ============================================================================
// 3. RÉGIMEN HIPOSÓDICO (Sin colaciones)
// ============================================================================
const HIPOSODICO_DESAYUNO_AGREGADOS = [
  'Quesillo s/sal',
  'Pasta de clara',
  'Manjar',
  'Pasta de ave',
  'Mermelada',
  'Quesillo s/sal',
  'Dulce de membrillo',
  'Manjar',
  'Pasta de clara',
  'Quesillo s/sal',
  'Dulce de membrillo',
  'Pasta de ave',
  'Quesillo s/sal',
  'Manjar',
  'Miel',
];

const HIPOSODICO_ONCE_AGREGADOS = [
  'Manjar',
  'Mermelada',
  'Pasta de clara',
  'Miel',
  'Pasta de clara',
  'Manjar',
  'Pasta de ave',
  'Quesillo s/sal',
  'Dulce de membrillo',
  'Miel',
  'Quesillo s/sal',
  'Manjar',
  'Miel',
  'Quesillo s/sal',
  'Pasta de ave',
];

// ============================================================================
// 4. RÉGIMEN HIPERPROTEICO (Con Colación AM y Colación PM, 120 gr carne cocida)
// ============================================================================
const HIPERPROTEICO_DESAYUNO_AGREGADOS = [
  'Quesillo',
  'Pasta de clara',
  'Jamón de pavo',
  'Pasta de ave',
  'Jamón de pavo',
  'Quesillo',
  'Quesillo',
  'Manjar',
  'Pasta de clara',
  'Quesillo',
  'Jamón de pavo',
  'Pasta de ave',
  'Quesillo',
  'Pasta de clara',
  'Jamón de pavo',
];

const HIPERPROTEICO_COLACION_AM = [
  'Avena con leche',
  'Yogurt con fruta',
  'Maicena con leche y mermelada',
  'Flan de leche',
  'Sémola con leche y caramelo',
  'Yogurt 0% MG 150 cc',
  'Maicena con leche y mermelada',
  'Sémola con leche y caramelo',
  'Flan de leche',
  'Maicena con leche y caramelo',
  'Flan de leche',
  'Maicena con leche y mermelada',
  'Sémola con leche y caramelo',
  'Maicena con leche y caramelo',
  'Yogurt con fruta',
];

const HIPERPROTEICO_ONCE_AGREGADOS = [
  'Manjar',
  'Jamón de pavo',
  'Pasta de clara',
  'Quesillo',
  'Pasta de clara',
  'Jamón de pavo',
  'Pasta de ave',
  'Quesillo',
  'Jamón de pavo',
  'Pasta de clara',
  'Quesillo',
  'Manjar',
  'Jamón de pavo',
  'Quesillo',
  'Pasta de ave',
];

const HIPERPROTEICO_COLACION_PM = [
  'Flan de leche',
  'Maicena con caramelo',
  'Yogurt 0% MG 150 cc',
  'Maicena con caramelo',
  'Yogurt con fruta',
  'Flan de leche',
  'Yogurt 0% MG con mermelada',
  'Compota de fruta',
  'Yogurt 0% MG 150 cc',
  'Sémola con leche y caramelo',
  'Yogurt 0% MG 150 cc',
  'Flan de leche',
  'Yogurt 0% MG con mermelada',
  'Avena con leche',
  'Sémola con leche y caramelo',
];

const HIPERPROTEICO_ALMUERZO: MainMealTuple[] = [
  { ensalada: 'Betarraga porotos verdes', sopa: 'Consomé alianza', fondo: 'Asado de vacuno', acomp: 'Fideos en salsa', postre: 'Maicena con leche y caramelo' },
  { ensalada: 'Apio espinaca', sopa: 'Sopa de fideos', fondo: 'Pechuga de pollo al jugo', acomp: 'Verduras al vapor', postre: 'Sémola con leche y caramelo' },
  { ensalada: 'Zapallo italiano betarraga', sopa: 'Sopa de arroz', fondo: 'Croqueta de vacuno', acomp: 'Papas asadas', postre: 'Yogurt 0% MG 150 cc' },
  { ensalada: 'Apio porotos verdes', sopa: 'Consomé de vacuno', fondo: 'Pechuga de pavo al jugo', acomp: 'Puré de papas', postre: 'Compota de fruta' },
  { ensalada: 'Acelga zanahoria', sopa: 'Crema de verduras', fondo: 'Croqueta de atún', acomp: 'Arroz al cilantro', postre: 'Flan de leche' },
  { ensalada: 'Betarraga porotos verdes', sopa: 'Consomé de ave al perejil', fondo: 'Croqueta de vacuno', acomp: 'Fideos', postre: 'Compota de fruta' },
  { ensalada: 'Espinaca porotos verdes', sopa: 'Crema de zapallo camote', fondo: 'Vacuno mechado', acomp: 'Arroz eneldo', postre: 'Flan de leche' },
  { ensalada: 'Apio zanahoria', sopa: 'Sopa de arroz', fondo: 'Pechuga de pollo a la naranja', acomp: 'Fideos al perejil', postre: 'Avena con leche' },
  { ensalada: 'Acelga betarraga', sopa: 'Sopa de fideos', fondo: 'Asado alemán de vacuno', acomp: 'Bouquetier de verduras', postre: 'Maicena con leche y caramelo' },
  { ensalada: 'Apio porotos verdes', sopa: 'Consomé de vacuno', fondo: 'Pechuga de pollo con salsa', acomp: 'Arroz blanco', postre: 'Yogurt 0% MG 150 cc' },
  { ensalada: 'Zanahoria zapallo italiano', sopa: 'Sopa de fideos', fondo: 'Croqueta de atún', acomp: 'Puré florentino', postre: 'Avena con leche' },
  { ensalada: 'Apio betarraga', sopa: 'Consomé de ave', fondo: 'Asado de vacuno', acomp: 'Arroz graneado', postre: 'Yogurt 0% MG 150 cc' },
  { ensalada: 'Porotos verdes espinaca', sopa: 'Sopa de fideos', fondo: 'Pechuga de pollo al limón', acomp: 'Fideos', postre: 'Avena con leche' },
  { ensalada: 'Acelga zapallo italiano', sopa: 'Consomé de vacuno', fondo: 'Strogonoff de vacuno', acomp: 'Puré mixto', postre: 'Flan de leche' },
  { ensalada: 'Espinaca zanahoria', sopa: 'Crema de zapallo camote', fondo: 'Pavo al jugo', acomp: 'Arroz perla', postre: 'Compota de fruta' },
];

const HIPERPROTEICO_CENA: MainMealTuple[] = [
  { ensalada: 'Acelga zapallo italiano', sopa: 'Consomé de vacuno', fondo: 'Pechuga de pavo a la naranja', acomp: 'Flan de zanahoria', postre: 'Compota de fruta de la estación' },
  { ensalada: 'Zanahoria porotos verdes', sopa: 'Consomé de ave', fondo: 'Croqueta de vacuno', acomp: 'Tortilla de verduras', postre: 'Yogurt 0% MG 150 cc' },
  { ensalada: 'Porotos verdes espinaca', sopa: 'Crema de zapallo camote', fondo: 'Filetito de pollo al jugo', acomp: 'Arroz perla', postre: 'Flan de leche' },
  { ensalada: 'Betarraga zapallo italiano', sopa: 'Sopa de fideos', fondo: 'Salsa de carne', acomp: 'Fideos', postre: 'Yogurt 0% MG 150 cc' },
  { ensalada: 'Apio porotos verdes', sopa: 'Sopa de arroz', fondo: 'Pechuga de pollo asada', acomp: 'Panaché de verduras', postre: 'Maicena con leche y caramelo' },
  { ensalada: 'Acelga zanahoria', sopa: 'Consomé alianza', fondo: 'Pavo a la naranja', acomp: 'Tortilla de verduras', postre: 'Leche nevada' },
  { ensalada: 'Betarraga zapallo italiano', sopa: 'Sopa de fideos', fondo: 'Croqueta de atún', acomp: 'Puré mixto', postre: 'Suspiro limeño' },
  { ensalada: 'Espinaca porotos verdes', sopa: 'Consomé alianza', fondo: 'Vacuno al jugo', acomp: 'Arroz árabe', postre: 'Flan de leche' },
  { ensalada: 'Zanahoria zapallo italiano', sopa: 'Crema de verduras', fondo: 'Pechuga de pavo en su salsa', acomp: 'Fideos atomatados', postre: 'Avena con leche' },
  { ensalada: 'Acelga betarraga', sopa: 'Sopa de arroz', fondo: 'Vacuno en salsa', acomp: 'Panaché de verduras', postre: 'Flan de leche' },
  { ensalada: 'Espinaca porotos verdes', sopa: 'Consomé de ave', fondo: 'Primavera de pollo', acomp: 'Fideos', postre: 'Sémola con leche y caramelo' },
  { ensalada: 'Zapallo italiano acelga', sopa: 'Consomé alianza', fondo: 'Pechuga de pavo con salsa a las finas hierbas', acomp: 'Papas al perejil', postre: 'Compota de fruta de la estación' },
  { ensalada: 'Apio zanahoria', sopa: 'Sopa de arroz', fondo: 'Ragout de vacuno', acomp: 'Guiso de zapallo italiano', postre: 'Sémola con leche y caramelo' },
  { ensalada: 'Betarraga espinaca', sopa: 'Sopa de fideos', fondo: 'Ragout de pollo', acomp: 'Fideos', postre: 'Maicena con leche y caramelo' },
  { ensalada: 'Zapallo italiano apio', sopa: 'Sopa de fideos', fondo: 'Pechuga de pollo al limón', acomp: 'Guiso de porotos verdes', postre: 'Yogurt 0% MG 150 cc' },
];

// ============================================================================
// 5. RÉGIMEN HIPERCALÓRICO (Con Colación AM y Colación PM)
// ============================================================================
const HIPERCALORICO_DESAYUNO_AGREGADOS = [
  'Dulce de membrillo',
  'Pasta de clara',
  'Jamón de pavo',
  'Pasta de ave',
  'Mermelada',
  'Miel',
  'Dulce de membrillo',
  'Manjar',
  'Pasta de clara',
  'Mermelada',
  'Jamón de pavo',
  'Pasta de ave',
  'Quesillo',
  'Pasta de clara',
  'Miel',
];

const HIPERCALORICO_COLACION_AM = [
  'Avena con leche y mermelada',
  'Yogurt con fruta',
  'Maicena con leche y mermelada',
  'Flan de leche',
  'Sémola con leche y caramelo',
  'Yogurt 0% MG con mermelada',
  'Maicena con leche y mermelada',
  'Sémola con leche y caramelo',
  'Flan de leche con caramelo',
  'Maicena con leche y caramelo',
  'Flan de leche con caramelo',
  'Maicena con leche y mermelada',
  'Sémola con leche y caramelo',
  'Maicena con leche y caramelo',
  'Yogurt con fruta',
];

const HIPERCALORICO_ONCE_AGREGADOS = [
  'Jamón de pavo',
  'Mermelada',
  'Pasta de clara',
  'Quesillo',
  'Pasta de clara',
  'Jamón de pavo',
  'Pasta de ave',
  'Mermelada',
  'Dulce de membrillo',
  'Pasta de clara',
  'Mermelada',
  'Manjar',
  'Miel',
  'Dulce de membrillo',
  'Pasta de ave',
];

const HIPERCALORICO_COLACION_PM = [
  'Flan de leche con caramelo',
  'Compota de fruta',
  'Yogurt 0% MG con mermelada',
  'Maicena con leche y mermelada',
  'Yogurt con fruta',
  'Flan de leche con caramelo',
  'Yogurt 0% MG con mermelada',
  'Compota de fruta',
  'Yogurt 0% MG con mermelada',
  'Sémola con leche y caramelo',
  'Yogurt 0% MG con mermelada',
  'Flan de leche con caramelo',
  'Yogurt 0% MG con mermelada',
  'Avena con leche y mermelada',
  'Sémola con leche y caramelo',
];

// ============================================================================
// REGÍMENES EXPORTADOS
// ============================================================================
export const INGESTA_REGIMES: IngestaRegime[] = [
  {
    id: 'regimen-comun',
    name: 'Régimen Común',
    shortDescription:
      'Minuta estándar de 4 tiempos (Desayuno, Almuerzo, Once y Cena) sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Té con o sin leche en polvo 12% MG o agua de hierbas',
          '2 azúcar sachet o endulzante',
          'Pan blanco o integral',
          COMUN_DESAYUNO_AGREGADOS[i]
        ),
        almuerzo: buildMainMealItems(COMUN_ALMUERZO[i], 'Pan blanco', '50 GR'),
        once: buildDesayunoOnceItems(
          'Té con o sin leche en polvo 12% MG o agua de hierbas',
          '2 azúcar sachet o endulzante',
          'Pan blanco o integral',
          COMUN_ONCE_AGREGADOS[i]
        ),
        cena: buildMainMealItems(COMUN_CENA[i], 'Pan blanco', '50 GR'),
      },
    })),
  },
  {
    id: 'regimen-liviano',
    name: 'Régimen Liviano',
    shortDescription:
      'Minuta liviana de 4 tiempos con leche 0% MG y preparaciones de fácil digestión, sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Té con o sin leche en polvo 0% MG o agua de hierbas',
          '2 azúcar sachet o endulzante',
          'Pan blanco o integral o 6 galletas soda',
          LIVIANO_DESAYUNO_AGREGADOS[i]
        ),
        almuerzo: buildMainMealItems(LIVIANO_ALMUERZO[i], 'Pan blanco', '50 GR'),
        once: buildDesayunoOnceItems(
          'Té con o sin leche en polvo 0% MG o agua de hierbas',
          '2 azúcar sachet o endulzante',
          'Pan blanco o integral o 6 galletas soda',
          LIVIANO_ONCE_AGREGADOS[i]
        ),
        cena: buildMainMealItems(LIVIANO_CENA[i], 'Pan blanco', '50 GR'),
      },
    })),
  },
  {
    id: 'regimen-hiposodico',
    name: 'Régimen Hiposódico',
    shortDescription:
      'Minuta hiposódica de 4 tiempos con pan blanco sin sal y agregados bajos en sodio, sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Té con o sin leche en polvo 0% MG o agua de hierbas',
          '2 azúcar sachet o endulzante',
          'Pan blanco sin sal',
          HIPOSODICO_DESAYUNO_AGREGADOS[i]
        ),
        almuerzo: buildMainMealItems(
          LIVIANO_ALMUERZO[i],
          'Pan blanco sin sal',
          '50 GR'
        ),
        once: buildDesayunoOnceItems(
          'Té con o sin leche en polvo 0% MG o agua de hierbas',
          '2 azúcar sachet o endulzante',
          'Pan blanco sin sal',
          HIPOSODICO_ONCE_AGREGADOS[i]
        ),
        cena: buildMainMealItems(
          LIVIANO_CENA[i],
          'Pan blanco sin sal',
          '50 GR'
        ),
      },
    })),
  },
  {
    id: 'regimen-hiperproteico',
    name: 'Régimen Hiperproteico',
    shortDescription:
      'Minuta alta en proteínas (plato de fondo 120 gr carne cocida) con Colación AM y Colación PM.',
    hasColacionAM: true,
    hasColacionPM: true,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 azúcar sachet o endulzante',
          'Pan blanco',
          HIPERPROTEICO_DESAYUNO_AGREGADOS[i]
        ),
        colacion_am: [
          buildDessertOrSnackItem(HIPERPROTEICO_COLACION_AM[i], 'Colación AM'),
        ],
        almuerzo: buildMainMealItems(
          HIPERPROTEICO_ALMUERZO[i],
          'Pan blanco',
          '120 GR'
        ),
        once: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 azúcar sachet o endulzante',
          'Pan blanco',
          HIPERPROTEICO_ONCE_AGREGADOS[i]
        ),
        cena: buildMainMealItems(
          HIPERPROTEICO_CENA[i],
          'Pan blanco',
          '120 GR'
        ),
        colacion_pm: [
          buildDessertOrSnackItem(HIPERPROTEICO_COLACION_PM[i], 'Colación PM'),
        ],
      },
    })),
  },
  {
    id: 'regimen-hipercalorico',
    name: 'Régimen Hipercalórico',
    shortDescription:
      'Minuta de alta densidad energética (2 sachet azúcar, pan blanco especial, Colación AM y Colación PM).',
    hasColacionAM: true,
    hasColacionPM: true,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 sachet azúcar',
          'Pan blanco especial',
          HIPERCALORICO_DESAYUNO_AGREGADOS[i]
        ),
        colacion_am: [
          buildDessertOrSnackItem(HIPERCALORICO_COLACION_AM[i], 'Colación AM'),
        ],
        almuerzo: buildMainMealItems(LIVIANO_ALMUERZO[i], 'Pan blanco', '50 GR'),
        once: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 sachet azúcar',
          'Pan blanco especial',
          HIPERCALORICO_ONCE_AGREGADOS[i]
        ),
        cena: buildMainMealItems(LIVIANO_CENA[i], 'Pan blanco', '50 GR'),
        colacion_pm: [
          buildDessertOrSnackItem(HIPERCALORICO_COLACION_PM[i], 'Colación PM'),
        ],
      },
    })),
  },
  {
    id: 'regimen-liquido',
    name: 'Régimen Líquido',
    shortDescription:
      'Infusiones, edulcorante, consomés filtrados y jalea normal (incluye Colación AM y Colación PM).',
    hasColacionAM: true,
    hasColacionPM: true,
    days: createUniform15Days({
      desayuno: [
        {
          name: 'Té puro o agua de hierbas',
          category: 'Porción líquida',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
        {
          name: '2 azúcar sachet o endulzante',
          category: 'Edulcorantes',
          suggestedUnit: 'UNID',
          defaultQuantity: '2 UNID',
        },
        {
          name: 'Jalea normal',
          category: 'Postre',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
      ],
      colacion_am: [
        {
          name: 'Jalea normal',
          category: 'Colación AM',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
      ],
      almuerzo: [
        {
          name: 'Consomé de vacuno filtrado',
          category: 'Plato de fondo',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
        {
          name: 'Jalea normal',
          category: 'Postre',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
      ],
      once: [
        {
          name: 'Té puro o agua de hierbas',
          category: 'Porción líquida',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
        {
          name: '2 azúcar sachet o endulzante',
          category: 'Edulcorantes',
          suggestedUnit: 'UNID',
          defaultQuantity: '2 UNID',
        },
        {
          name: 'Jalea normal',
          category: 'Postre',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
      ],
      cena: [
        {
          name: 'Consomé de ave filtrado',
          category: 'Plato de fondo',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
        {
          name: 'Jalea normal',
          category: 'Postre',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
      ],
      colacion_pm: [
        {
          name: 'Jalea normal',
          category: 'Colación PM',
          suggestedUnit: 'CC',
          defaultQuantity: '200 CC',
        },
      ],
    }),
  },
];

export const getRegimeById = (regimeId: string): IngestaRegime =>
  INGESTA_REGIMES.find((r) => r.id === regimeId) || INGESTA_REGIMES[0];

export const getDayMenu = (regime: IngestaRegime, day: number): IngestaDayMenu =>
  regime.days.find((d) => d.day === day) || regime.days[0];
