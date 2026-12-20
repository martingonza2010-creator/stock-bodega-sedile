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

export type IngestaSection = 'adultos' | 'pediatria';

export interface IngestaRegime {
  id: string;
  section: IngestaSection;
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

  // Frutas naturales, macedonias, compotas, purés de fruta y frutas al jugo -> 100 GR
  const isFruitPortion =
    lower.includes('fruta natural') ||
    lower.includes('fruta picada') ||
    lower.includes('macedonia') ||
    lower.includes('compota') ||
    lower.includes('puré de fruta') ||
    lower.includes('pure de fruta') ||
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
  agregado: string,
  panQty = '70 GR',
  postre?: IngestaFoodTemplate
): IngestaFoodTemplate[] => {
  const edulcoranteQty = /^\s*1\b/.test(edulcorante) ? '1 UNID' : '2 UNID';
  const items: IngestaFoodTemplate[] = [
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
      defaultQuantity: edulcoranteQty,
    },
    {
      name: porcionSolida,
      category: 'Porción sólida',
      suggestedUnit: 'GR',
      defaultQuantity: panQty,
    },
    {
      name: agregado,
      category: 'Agregado',
      suggestedUnit: 'GR',
      defaultQuantity: '50 GR',
    },
  ];
  if (postre) {
    items.push(postre);
  }
  return items;
};

interface ControlledMealTuple {
  entrada: string; // Ensalada o sopa (se detecta automáticamente 200 CC si es sopa/consomé/crema, 100 GR si es ensalada)
  fondo: string;
  acomp: string;
  acompQty?: string;
  postre: string;
  postreQty?: string;
}

const isSoupOrBroth = (name: string): boolean => {
  const l = name.toLowerCase();
  return l.includes('consomé') || l.includes('consome') || l.includes('sopa') || l.includes('crema');
};

const makeFoodItem = (
  name: string,
  category: string,
  qty?: string
): IngestaFoodTemplate => {
  if (qty) {
    const suggestedUnit: SuggestedUnit = /cc/i.test(qty) ? 'CC' : /gr/i.test(qty) ? 'GR' : '';
    return { name, category, suggestedUnit, defaultQuantity: qty };
  }
  return buildDessertOrSnackItem(name, category);
};

const buildControlledMealItems = (
  meal: ControlledMealTuple,
  proteinQty = '50 GR'
): IngestaFoodTemplate[] => {
  const entradaIsSoup = isSoupOrBroth(meal.entrada);
  const items: IngestaFoodTemplate[] = [
    {
      name: meal.entrada,
      category: entradaIsSoup ? 'Sopa' : 'Ensalada',
      suggestedUnit: entradaIsSoup ? 'CC' : 'GR',
      defaultQuantity: entradaIsSoup ? '200 CC' : '100 GR',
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
      defaultQuantity: meal.acompQty || '100 GR',
    });
  }

  items.push(makeFoodItem(meal.postre, 'Postre', meal.postreQty));
  return items;
};

const buildPapillaMealItems = (
  papillaName: string,
  postreName: string,
  postreQty?: string
): IngestaFoodTemplate[] => [
  {
    name: papillaName,
    category: 'Papilla',
    suggestedUnit: 'CC',
    defaultQuantity: '200 CC',
  },
  makeFoodItem(postreName, 'Postre', postreQty),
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
// 6. RÉGIMEN HIPOGLUCÍDICO (Con Colación AM y Colación PM)
// ============================================================================
const DIABETICO_DESAYUNO_AGREGADOS = [
  'Mermelada diet',
  'Jamón de pavo',
  'Quesillo',
  'Pasta de ave',
  'Jamón de pavo',
  'Quesillo',
  'Mermelada diet',
  'Jamón de pavo',
  'Pasta de clara',
  'Mermelada diet',
  'Jamón de pavo',
  'Pasta de ave',
  'Mermelada diet',
  'Quesillo',
  'Mermelada diet',
];

const DIABETICO_ONCE_AGREGADOS = [
  'Quesillo',
  'Mermelada diet',
  'Pasta de clara',
  'Quesillo',
  'Mermelada diet',
  'Jamón de pavo',
  'Pasta de ave',
  'Mermelada diet',
  'Jamón de pavo',
  'Pasta de clara',
  'Mermelada diet',
  'Jamón de pavo',
  'Quesillo',
  'Jamón de pavo',
  'Quesillo',
];

const HIPOGLUCIDICO_COLACION_AM: [string, string?][] = [
  ['Fruta picada', '70 GR'],
  ['Compota de fruta diet', '70 GR'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Sémola con leche diet', '200 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Maicena con leche diet', '200 CC'],
];

const HIPOGLUCIDICO_COLACION_PM: [string, string?][] = [
  ['Yogurt diet', '125 CC'],
  ['Sémola con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Maicena con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '70 GR'],
  ['Yogurt diet', '125 CC'],
  ['Compota de fruta diet', '70 GR'],
];

const HIPOGLUCIDICO_ALMUERZO: ControlledMealTuple[] = [
  { entrada: 'Consomé alianza', fondo: 'Asado de vacuno', acomp: 'Fideos en salsa', acompQty: '40 GR', postre: 'Yogurt diet', postreQty: '100 GR' },
  { entrada: 'Apio espinaca', fondo: 'Pechuga de pollo al jugo', acomp: 'Verduras al vapor', acompQty: '100 GR', postre: 'Fruta natural', postreQty: '40 GR' },
  { entrada: 'Zapallo italiano betarraga', fondo: 'Croqueta de vacuno', acomp: 'Papas asadas', acompQty: '50 GR', postre: 'Compota de fruta diet', postreQty: '90 GR' },
  { entrada: 'Consomé de vacuno (sin sémola)', fondo: 'Pechuga de pavo al jugo', acomp: 'Puré de papas', acompQty: '120 GR', postre: 'Fruta picada', postreQty: '60 GR' },
  { entrada: 'Crema de verduras', fondo: 'Croqueta de atún', acomp: 'Arroz al cilantro', acompQty: '30 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Betarraga porotos verdes', fondo: 'Pastel de zapallo italiano', acomp: '', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Espinaca porotos verdes', fondo: 'Vacuno mechado', acomp: 'Arroz eneldo', acompQty: '40 GR', postre: 'Fruta natural', postreQty: '60 GR' },
  { entrada: 'Apio zanahoria', fondo: 'Pechuga de pollo al jugo', acomp: 'Fideos al perejil', acompQty: '40 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Acelga betarraga', fondo: 'Asado alemán de vacuno', acomp: 'Bouquetier de verduras', acompQty: '50 GR', postre: 'Compota de fruta diet', postreQty: '30 GR' },
  { entrada: 'Consomé de vacuno (sin sémola)', fondo: 'Pechuga de pollo con salsa a las finas hierbas', acomp: 'Arroz blanco', acompQty: '60 GR', postre: 'Avena con leche diet', postreQty: '200 CC' },
  { entrada: 'Zanahoria zapallo italiano', fondo: 'Croqueta de atún', acomp: 'Puré florentino', acompQty: '150 GR', postre: 'Yogurt diet', postreQty: '72 GR' },
  { entrada: 'Apio betarraga', fondo: 'Asado de vacuno', acomp: 'Arroz graneado', acompQty: '30 GR', postre: 'Jalea diet', postreQty: '120 GR' },
  { entrada: 'Porotos verdes espinaca', fondo: 'Pechuga de pollo al limón', acomp: 'Fideos', acompQty: '30 GR', postre: 'Fruta natural', postreQty: '60 GR' },
  { entrada: 'Acelga zapallo italiano', fondo: 'Strogonoff de vacuno', acomp: 'Puré mixto', acompQty: '150 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Crema de zapallo camote', fondo: 'Pavo al jugo', acomp: 'Arroz perla', acompQty: '30 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
];

const HIPOGLUCIDICO_CENA: ControlledMealTuple[] = [
  { entrada: 'Consomé de vacuno (sin sémola)', fondo: 'Pechuga de pavo a la naranja', acomp: 'Flan de zanahoria', acompQty: '100 GR', postre: 'Jalea diet', postreQty: '120 GR' },
  { entrada: 'Consomé de ave (sin sémola)', fondo: 'Croqueta de vacuno', acomp: 'Fideos', acompQty: '40 GR', postre: 'Jalea diet con fruta', postreQty: '60 GR + 60 GR' },
  { entrada: 'Porotos verdes espinaca', fondo: 'Filetito de pollo al jugo', acomp: 'Arroz perla', acompQty: '40 GR', postre: 'Fruta natural', postreQty: '60 GR' },
  { entrada: 'Betarraga zapallo italiano', fondo: 'Salsa de carne', acomp: 'Fideos', acompQty: '40 GR', postre: 'Fruta picada', postreQty: '60 GR' },
  { entrada: 'Apio porotos verdes', fondo: 'Pechuga de pollo asada', acomp: 'Panaché de verduras', acompQty: '100 GR', postre: 'Jalea diet con fruta', postreQty: '60 GR + 60 GR' },
  { entrada: 'Consomé alianza', fondo: 'Pavo a la naranja', acomp: 'Tortilla de verduras', acompQty: '100 GR', postre: 'Yogurt diet con fruta', postreQty: '72 GR + 70 GR' },
  { entrada: 'Betarraga zapallo italiano', fondo: 'Croqueta de atún', acomp: 'Puré mixto', acompQty: '120 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Consomé alianza', fondo: 'Vacuno al jugo', acomp: 'Arroz graneado', acompQty: '30 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Crema de verduras', fondo: 'Pechuga de pavo en su salsa', acomp: 'Fideos atomatados', acompQty: '30 GR', postre: 'Jalea diet con fruta', postreQty: '60 GR + 60 GR' },
  { entrada: 'Acelga betarraga', fondo: 'Vacuno en salsa', acomp: 'Panaché de verduras (con papa)', acompQty: '50 GR', postre: 'Jalea diet y fruta picada', postreQty: '60 GR + 70 GR' },
  { entrada: 'Consomé de ave (sin sémola)', fondo: 'Primavera de pollo', acomp: 'Fideos', acompQty: '30 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Consomé alianza', fondo: 'Pechuga de pavo con salsa a las finas hierbas', acomp: 'Papas al perejil', acompQty: '50 GR', postre: 'Fruta natural', postreQty: '90 GR' },
  { entrada: 'Sopa de arroz', fondo: 'Ragout de vacuno', acomp: 'Guiso de zapallo italiano', acompQty: '100 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Sopa de fideos', fondo: 'Ragout de pollo', acomp: 'Fideos', acompQty: '40 GR', postre: 'Yogurt diet', postreQty: '72 GR' },
  { entrada: 'Zapallo italiano apio', fondo: 'Pechuga de pollo al limón', acomp: 'Guiso de porotos verdes', acompQty: '100 GR', postre: 'Fruta picada', postreQty: '60 GR' },
];

// ============================================================================
// 7. RÉGIMEN ISOGLUCÍDICO 160 HC (Sin colaciones, Pan integral 50 gr)
// ============================================================================
const ISO160_ALMUERZO: ControlledMealTuple[] = [
  { entrada: 'Consomé alianza', fondo: 'Asado de vacuno', acomp: 'Fideos en salsa', acompQty: '40 GR', postre: 'Yogurt diet + Fruta natural', postreQty: '72 GR + 70 GR' },
  { entrada: 'Apio espinaca', fondo: 'Pechuga de pollo al jugo', acomp: 'Verduras al vapor', acompQty: '100 GR', postre: 'Fruta picada', postreQty: '60 GR' },
  { entrada: 'Zapallo italiano betarraga', fondo: 'Croqueta de vacuno', acomp: 'Papas asadas', acompQty: '120 GR', postre: 'Compota de fruta diet', postreQty: '50 GR' },
  { entrada: 'Consomé de vacuno', fondo: 'Pechuga de pavo al jugo', acomp: 'Puré de papas', acompQty: '100 GR', postre: 'Fruta picada', postreQty: '60 GR' },
  { entrada: 'Crema de verduras', fondo: 'Croqueta de atún', acomp: 'Arroz al cilantro', acompQty: '50 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Betarraga porotos verdes', fondo: 'Pastel de zapallo italiano', acomp: 'Papas asadas', acompQty: '30 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Espinaca porotos verdes', fondo: 'Vacuno mechado', acomp: 'Arroz eneldo', acompQty: '60 GR', postre: 'Fruta picada', postreQty: '60 GR' },
  { entrada: 'Apio zanahoria', fondo: 'Pechuga de pollo a la naranja', acomp: 'Fideos al perejil', acompQty: '60 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Acelga betarraga', fondo: 'Asado alemán de vacuno', acomp: 'Bouquetier de verduras (con papa)', acompQty: '50 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Consomé de vacuno', fondo: 'Pechuga de pollo con salsa a las finas hierbas', acomp: 'Arroz blanco', acompQty: '60 GR', postre: 'Sémola con leche diet', postreQty: '60 GR' },
  { entrada: 'Zanahoria zapallo italiano', fondo: 'Croqueta de atún', acomp: 'Puré florentino', acompQty: '150 GR', postre: 'Yogurt diet + Fruta natural', postreQty: '72 GR + 40 GR' },
  { entrada: 'Apio betarraga', fondo: 'Asado de vacuno', acomp: 'Arroz graneado', acompQty: '60 GR', postre: 'Jalea diet + Fruta picada', postreQty: '120 GR + 30 GR' },
  { entrada: 'Porotos verdes espinaca', fondo: 'Pechuga de pollo al limón', acomp: 'Fideos', acompQty: '60 GR', postre: 'Fruta picada', postreQty: '60 GR' },
  { entrada: 'Acelga zapallo italiano', fondo: 'Strogonoff de vacuno', acomp: 'Puré mixto', acompQty: '150 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Crema de zapallo camote', fondo: 'Pavo al jugo', acomp: 'Arroz perla', acompQty: '60 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
];

const ISO160_CENA: ControlledMealTuple[] = [
  { entrada: 'Consomé de vacuno', fondo: 'Pechuga de pavo a la naranja', acomp: 'Flan de zanahoria', acompQty: '100 GR', postre: 'Compota de fruta diet', postreQty: '70 GR' },
  { entrada: 'Consomé de ave', fondo: 'Pastel de papas', acomp: '', postre: 'Jalea diet con fruta', postreQty: '60 GR + 60 GR' },
  { entrada: 'Porotos verdes espinaca', fondo: 'Filetito de pollo al jugo', acomp: 'Arroz perla', acompQty: '60 GR', postre: 'Fruta natural', postreQty: '90 GR' },
  { entrada: 'Betarraga zapallo italiano', fondo: 'Salsa de carne', acomp: 'Fideos', acompQty: '60 GR', postre: 'Fruta picada', postreQty: '90 GR' },
  { entrada: 'Apio porotos verdes', fondo: 'Pechuga de pollo asada', acomp: 'Panaché de verduras', acompQty: '200 GR', postre: 'Jalea diet con fruta', postreQty: '60 GR + 60 GR' },
  { entrada: 'Consomé alianza', fondo: 'Pavo a la naranja', acomp: 'Tortilla de verduras', acompQty: '100 GR', postre: 'Yogurt diet con fruta', postreQty: '72 GR + 70 GR' },
  { entrada: 'Betarraga zapallo italiano', fondo: 'Croqueta de atún', acomp: 'Puré mixto', acompQty: '100 GR', postre: 'Compota de fruta diet', postreQty: '50 GR' },
  { entrada: 'Consomé alianza', fondo: 'Vacuno al jugo', acomp: 'Arroz graneado', acompQty: '50 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Crema de verduras', fondo: 'Pechuga de pavo en su salsa', acomp: 'Fideos atomatados', acompQty: '60 GR', postre: 'Jalea diet', postreQty: '120 GR' },
  { entrada: 'Acelga betarraga', fondo: 'Vacuno en salsa', acomp: 'Panaché de verduras (con papa)', acompQty: '50 GR', postre: 'Jalea diet y fruta picada', postreQty: '60 GR + 70 GR' },
  { entrada: 'Consomé de ave', fondo: 'Primavera de pollo', acomp: 'Fideos', acompQty: '40 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Consomé alianza', fondo: 'Pechuga de pavo con salsa a las finas hierbas', acomp: 'Papas al perejil', acompQty: '100 GR', postre: 'Fruta natural', postreQty: '90 GR' },
  { entrada: 'Sopa de arroz', fondo: 'Ragout de vacuno', acomp: 'Guiso de zapallo italiano', acompQty: '100 GR', postre: 'Sémola con leche diet', postreQty: '60 GR' },
  { entrada: 'Sopa de fideos', fondo: 'Ragout de pollo', acomp: 'Fideos', acompQty: '60 GR', postre: 'Yogurt diet y jalea diet', postreQty: '72 GR + 120 GR' },
  { entrada: 'Zapallo italiano apio', fondo: 'Pechuga de pollo al limón', acomp: 'Guiso de porotos verdes', acompQty: '100 GR', postre: 'Fruta picada', postreQty: '70 GR' },
];

// ============================================================================
// 8. RÉGIMEN ISOGLUCÍDICO 200 HC (Sin colaciones, con postre en Desayuno/Once)
// ============================================================================
const ISO200_DESAYUNO_POSTRE: [string, string][] = [
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
];

const ISO200_ONCE_POSTRE: [string, string][] = [
  ['Yogurt diet + Fruta', '120 CC + 30 GR'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
  ['Compota de fruta diet', '100 GR'],
  ['Yogurt diet', '125 CC'],
  ['Flan con leche diet', '200 CC'],
];

const ISO200_ALMUERZO: ControlledMealTuple[] = [
  { entrada: 'Consomé alianza', fondo: 'Asado de vacuno', acomp: 'Fideos en salsa', acompQty: '40 GR', postre: 'Yogurt diet + Fruta natural', postreQty: '145 GR + 70 GR' },
  { entrada: 'Apio espinaca', fondo: 'Pechuga de pollo al jugo', acomp: 'Verduras al vapor', acompQty: '100 GR', postre: 'Fruta natural', postreQty: '100 GR' },
  { entrada: 'Zapallo italiano betarraga', fondo: 'Croqueta de vacuno', acomp: 'Papas asadas', acompQty: '120 GR', postre: 'Compota de fruta diet', postreQty: '130 GR' },
  { entrada: 'Consomé de vacuno', fondo: 'Pechuga de pavo al jugo', acomp: 'Puré de papas', acompQty: '100 GR', postre: 'Fruta picada', postreQty: '90 GR' },
  { entrada: 'Crema de verduras', fondo: 'Croqueta de atún', acomp: 'Arroz al cilantro', acompQty: '80 GR', postre: 'Compota de fruta diet', postreQty: '60 GR' },
  { entrada: 'Betarraga porotos verdes', fondo: 'Pastel de zapallo italiano', acomp: 'Papas asadas', acompQty: '100 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Espinaca porotos verdes', fondo: 'Vacuno mechado', acomp: 'Arroz eneldo', acompQty: '80 GR', postre: 'Fruta natural', postreQty: '60 GR' },
  { entrada: 'Apio zanahoria', fondo: 'Pechuga de pollo a la naranja', acomp: 'Fideos al perejil', acompQty: '80 GR', postre: 'Compota de fruta diet', postreQty: '90 GR' },
  { entrada: 'Acelga betarraga', fondo: 'Asado alemán de vacuno', acomp: 'Bouquetier de verduras', acompQty: '150 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Consomé de vacuno', fondo: 'Pechuga de pollo con salsa a las finas hierbas', acomp: 'Arroz blanco', acompQty: '60 GR', postre: 'Avena con leche diet', postreQty: '200 CC' },
  { entrada: 'Zanahoria zapallo italiano', fondo: 'Croqueta de atún', acomp: 'Puré florentino', acompQty: '150 GR', postre: 'Yogurt diet + Fruta natural', postreQty: '145 GR + 70 GR' },
  { entrada: 'Apio betarraga', fondo: 'Asado de vacuno', acomp: 'Arroz graneado', acompQty: '80 GR', postre: 'Jalea diet + Fruta picada', postreQty: '120 GR + 30 GR' },
  { entrada: 'Porotos verdes espinaca', fondo: 'Pechuga de pollo al limón', acomp: 'Fideos', acompQty: '80 GR', postre: 'Fruta natural', postreQty: '100 GR' },
  { entrada: 'Acelga zapallo italiano', fondo: 'Strogonoff de vacuno', acomp: 'Puré mixto', acompQty: '100 GR', postre: 'Compota de fruta diet', postreQty: '90 GR' },
  { entrada: 'Crema de zapallo camote', fondo: 'Pavo al jugo', acomp: 'Arroz perla', acompQty: '100 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
];

const ISO200_CENA: ControlledMealTuple[] = [
  { entrada: 'Consomé de vacuno', fondo: 'Pechuga de pavo a la naranja', acomp: 'Flan de zanahoria', acompQty: '100 GR', postre: 'Avena con leche diet', postreQty: '200 CC' },
  { entrada: 'Consomé de ave', fondo: 'Pastel de papas', acomp: '', postre: 'Jalea diet con fruta', postreQty: '60 GR + 60 GR' },
  { entrada: 'Porotos verdes espinaca', fondo: 'Filetito de pollo al jugo', acomp: 'Arroz perla', acompQty: '80 GR', postre: 'Fruta natural', postreQty: '90 GR' },
  { entrada: 'Betarraga zapallo italiano', fondo: 'Salsa de carne', acomp: 'Fideos', acompQty: '80 GR', postre: 'Fruta picada', postreQty: '90 GR' },
  { entrada: 'Apio porotos verdes', fondo: 'Pechuga de pollo asada', acomp: 'Panaché de verduras', acompQty: '200 GR', postre: 'Fruta picada', postreQty: '130 GR' },
  { entrada: 'Consomé alianza', fondo: 'Pavo a la naranja', acomp: 'Tortilla de verduras', acompQty: '100 GR', postre: 'Yogurt diet con fruta', postreQty: '145 GR + 70 GR' },
  { entrada: 'Betarraga zapallo italiano', fondo: 'Croqueta de atún', acomp: 'Puré mixto', acompQty: '100 GR', postre: 'Compota de fruta diet', postreQty: '90 GR' },
  { entrada: 'Consomé alianza', fondo: 'Vacuno al jugo', acomp: 'Arroz graneado', acompQty: '80 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Crema de verduras', fondo: 'Pechuga de pavo en su salsa', acomp: 'Fideos atomatados', acompQty: '80 GR', postre: 'Jalea diet con fruta', postreQty: '60 GR + 60 GR' },
  { entrada: 'Acelga betarraga', fondo: 'Vacuno en salsa', acomp: 'Panaché de verduras', acompQty: '100 GR', postre: 'Jalea diet con fruta', postreQty: '60 GR + 70 GR' },
  { entrada: 'Consomé de ave', fondo: 'Primavera de pollo', acomp: 'Fideos', acompQty: '80 GR', postre: 'Sémola con leche diet', postreQty: '60 GR' },
  { entrada: 'Consomé alianza', fondo: 'Pechuga de pavo con salsa a las finas hierbas', acomp: 'Papas al perejil', acompQty: '100 GR', postre: 'Avena con leche diet', postreQty: '200 CC' },
  { entrada: 'Sopa de arroz', fondo: 'Ragout de vacuno', acomp: 'Guiso de zapallo italiano', acompQty: '100 GR', postre: 'Sémola con leche diet', postreQty: '200 CC' },
  { entrada: 'Sopa de fideos', fondo: 'Ragout de pollo', acomp: 'Fideos', acompQty: '80 GR', postre: 'Yogurt diet + Jalea diet', postreQty: '72 GR + 120 GR' },
  { entrada: 'Zapallo italiano apio', fondo: 'Pechuga de pollo al limón', acomp: 'Guiso de porotos verdes', acompQty: '100 GR', postre: 'Fruta picada', postreQty: '130 GR' },
];

// ============================================================================
// 9. RÉGIMEN PAPILLA LIVIANO (Sin colaciones, papillas = 200 CC)
// ============================================================================
const PAPILLA_ALMUERZO_PLATOS = [
  'Papilla de vacuno porotos verdes',
  'Papilla de vacuno zapallo camote',
  'Papilla de pavo porotos verdes',
  'Papilla de vacuno acelga',
  'Papilla de pollo zapallo camote',
  'Papilla de vacuno porotos verdes',
  'Papilla de pollo zapallo italiano',
  'Papilla de vacuno zapallo camote',
  'Papilla de pavo acelga',
  'Papilla de vacuno zapallo italiano',
  'Papilla de pollo porotos verdes',
  'Papilla de pavo zapallo camote',
  'Papilla de vacuno acelga',
  'Papilla de pollo porotos verdes',
  'Papilla de pavo zapallo italiano',
];

const PAPILLA_CENA_PLATOS = [
  'Papilla de pavo zapallo italiano',
  'Papilla de pollo porotos verdes',
  'Papilla de pollo zapallo italiano',
  'Papilla de pavo zapallo camote',
  'Papilla de vacuno zapallo italiano',
  'Papilla de pavo acelga',
  'Papilla de vacuno porotos verdes',
  'Papilla de pollo zapallo italiano',
  'Papilla de pollo zapallo camote',
  'Papilla de pavo porotos verdes',
  'Papilla de vacuno zapallo camote',
  'Papilla de pollo acelga',
  'Papilla de pavo zapallo italiano',
  'Papilla de vacuno zapallo camote',
  'Papilla de pollo acelga',
];

const PAPILLA_LIVIANO_ALMUERZO_POSTRE = [
  'Sémola con leche',
  'Puré de frutas',
  'Sémola en agua',
  'Maicena con leche',
  'Sémola con leche',
  'Puré de frutas',
  'Yogurt 0% MG',
  'Avena con leche licuada',
  'Flan en agua',
  'Puré de frutas',
  'Maicena con leche',
  'Jalea con merengue',
  'Yogurt 0% MG',
  'Sémola con leche',
  'Yogurt 0% MG',
];

const PAPILLA_LIVIANO_CENA_POSTRE = [
  'Yogurt 0% MG',
  'Avena con leche licuada',
  'Flan en agua',
  'Puré de frutas',
  'Yogurt 0% MG',
  'Maicena al agua con jalea',
  'Sémola con leche',
  'Puré de frutas',
  'Maicena con leche',
  'Avena con leche licuada',
  'Yogurt 0% MG',
  'Puré de frutas',
  'Maicena al agua con jalea',
  'Puré de frutas',
  'Maicena con leche',
];

// ============================================================================
// 10. RÉGIMEN PAPILLA DIABÉTICO 180 HC (Con Colación AM y Colación PM, papillas = 200 CC)
// ============================================================================
const PAPILLA_DIAB_ALMUERZO_POSTRE: [string, string][] = [
  ['Leche con sémola', '200 CC'],
  ['Puré de fruta diet', '150 GR'],
  ['Leche con sémola', '200 CC'],
  ['Leche con maicena diet', '200 CC'],
  ['Leche con sémola', '200 CC'],
  ['Puré de fruta diet', '150 GR'],
  ['Yogurt diet con puré de fruta', '145 GR + 80 GR'],
  ['Leche con avena licuada (sin escamas)', '200 CC'],
  ['Flan de leche', '120 CC'],
  ['Puré de fruta diet', '150 GR'],
  ['Leche con maicena diet', '200 CC'],
  ['Leche con avena licuada (sin escamas)', '200 CC'],
  ['Yogurt diet con puré de fruta', '145 GR + 80 GR'],
  ['Leche con sémola', '200 CC'],
  ['Yogurt diet con puré de fruta', '145 GR + 80 GR'],
];

const PAPILLA_DIAB_CENA_POSTRE: [string, string][] = [
  ['Yogurt diet con puré de fruta', '145 GR + 80 GR'],
  ['Leche con avena licuada (sin escamas)', '200 CC'],
  ['Flan de leche', '120 CC'],
  ['Puré de fruta diet', '150 GR'],
  ['Yogurt diet con puré de fruta', '145 GR + 80 GR'],
  ['Leche con maicena diet', '200 CC'],
  ['Leche con sémola', '200 CC'],
  ['Puré de fruta diet', '150 GR'],
  ['Leche con maicena diet', '200 CC'],
  ['Leche con avena licuada (sin escamas)', '200 CC'],
  ['Yogurt diet con puré de fruta', '145 GR + 80 GR'],
  ['Puré de fruta diet', '150 GR'],
  ['Leche con maicena diet', '200 CC'],
  ['Puré de fruta diet', '150 GR'],
  ['Leche con maicena diet', '200 CC'],
];

// ============================================================================
// REGÍMENES EXPORTADOS (Sección Adultos y preparado para Sección Pediatría)
// ============================================================================
interface PediatricMainMealTuple {
  ensalada: string;
  fondo: string;
  acomp: string;
  postre: string;
}

const buildPediatricMainMealItems = (
  meal: PediatricMainMealTuple
): IngestaFoodTemplate[] => {
  const items: IngestaFoodTemplate[] = [
    {
      name: meal.ensalada,
      category: 'Ensalada',
      suggestedUnit: 'GR',
      defaultQuantity: '100 GR',
    },
    {
      name: meal.fondo,
      category: 'Plato de fondo',
      suggestedUnit: 'GR',
      defaultQuantity: '50 GR',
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
  return items;
};

// ============================================================================
// SECCIÓN PEDIATRÍA — DATOS DE MINUTAS (15 DÍAS)
// ============================================================================

// Lactante Menor y Lactante Mayor (Papilla / Papilla Chancado = 200 CC)
const LACTANTE_ALMUERZO_PAPILLA = [
  'Sopa puré de vacuno, verduras y arroz',
  'Sopa puré de vacuno, verduras y sémola',
  'Sopa puré de pavo, verduras y fideos',
  'Sopa puré de vacuno, verduras y arroz',
  'Sopa puré de pollo, verduras y sémola',
  'Sopa puré de vacuno, verduras y fideos',
  'Sopa puré de pollo, verduras y arroz',
  'Sopa puré de vacuno, verduras y sémola',
  'Sopa puré de pavo, verduras y fideos',
  'Sopa puré de vacuno, verduras y arroz',
  'Sopa puré de pollo, verduras y sémola',
  'Sopa puré de pavo, verduras y fideos',
  'Sopa puré de vacuno, verduras y arroz',
  'Sopa puré de pollo, verduras y sémola',
  'Sopa puré de pavo, verduras y fideos',
];

const LACTANTE_CENA_PAPILLA = [
  'Sopa puré de pavo, verduras y fideos',
  'Sopa puré de pollo, verduras y arroz',
  'Sopa puré de pollo, verduras y sémola',
  'Sopa puré de pavo, verduras y fideos',
  'Sopa puré de vacuno, verduras y arroz',
  'Sopa puré de pavo, verduras y sémola',
  'Sopa puré de vacuno, verduras y fideos',
  'Sopa puré de pollo, verduras y arroz',
  'Sopa puré de pollo, verduras y sémola',
  'Sopa puré de pavo, verduras y fideos',
  'Sopa puré de vacuno, verduras y arroz',
  'Sopa puré de pollo, verduras y sémola',
  'Sopa puré de pavo, verduras y fideos',
  'Sopa puré de vacuno, verduras y arroz',
  'Sopa puré de pollo, verduras y sémola',
];

const LACTANTE_MAYOR_ALMUERZO_POSTRE = [
  'Macedonia de frutas',
  'Fruta natural picada',
  'Fruta natural picada',
  'Fruta natural rallada',
  'Macedonia de frutas',
  'Fruta natural rallada',
  'Macedonia de frutas',
  'Fruta natural picada',
  'Macedonia de frutas',
  'Fruta natural rallada',
  'Macedonia de frutas',
  'Fruta natural picada',
  'Macedonia de frutas',
  'Fruta natural rallada',
  'Fruta natural picada',
];

const LACTANTE_MAYOR_CENA_POSTRE = [
  'Fruta natural rallada',
  'Puré de frutas',
  'Macedonia de frutas',
  'Fruta natural rallada',
  'Puré de frutas',
  'Macedonia de frutas',
  'Fruta natural rallada',
  'Puré de frutas',
  'Macedonia',
  'Fruta natural picada cocida',
  'Puré de frutas',
  'Macedonia',
  'Fruta natural rallada',
  'Puré de frutas',
  'Fruta natural picada cocida',
];

// Preescolar Liviano y Escolar Liviano
const PED_LIVIANO_DESAYUNO_AGREGADOS = [
  'Quesillo',
  'Pasta de clara',
  'Manjar',
  'Pasta de ave',
  'Mermelada',
  'Quesillo',
  'Dulce de membrillo',
  'Manjar',
  'Miel',
  'Mermelada',
  'Dulce de membrillo',
  'Pasta de ave',
  'Quesillo',
  'Pasta de clara',
  'Miel',
];

const PED_LIVIANO_ONCE_AGREGADOS = [
  'Manjar',
  'Mermelada',
  'Pasta de clara',
  'Miel',
  'Pasta de clara',
  'Manjar',
  'Pasta de ave',
  'Quesillo',
  'Dulce de membrillo',
  'Pasta de clara',
  'Quesillo',
  'Manjar',
  'Miel',
  'Dulce de membrillo',
  'Pasta de ave',
];

const PREESCOLAR_LIVIANO_ALMUERZO: PediatricMainMealTuple[] = [
  { ensalada: 'Betarraga porotos verdes', fondo: 'Asado de vacuno', acomp: 'Fideos en salsa', postre: 'Compota de fruta' },
  { ensalada: 'Zanahoria acelga', fondo: 'Pechuga de pollo al jugo', acomp: 'Verduras al vapor', postre: 'Compota mixta' },
  { ensalada: 'Zapallo italiano betarraga', fondo: 'Croqueta de vacuno', acomp: 'Papas asadas', postre: 'Jalea con fruta' },
  { ensalada: 'Apio porotos verdes', fondo: 'Pechuga de pavo al jugo', acomp: 'Puré de papas', postre: 'Compota de fruta' },
  { ensalada: 'Acelga zanahoria', fondo: 'Varitas de merluza', acomp: 'Arroz al cilantro', postre: 'Jalea con fruta' },
  { ensalada: 'Betarraga porotos verdes', fondo: 'Pastel de zapallo italiano', acomp: '', postre: 'Macedonia cocida' },
  { ensalada: 'Espinaca porotos verdes', fondo: 'Vacuno mechado', acomp: 'Arroz eneldo', postre: 'Jalea con fruta' },
  { ensalada: 'Apio zanahoria', fondo: 'Pechuga de pollo a la naranja', acomp: 'Fideos al perejil', postre: 'Compota de fruta' },
  { ensalada: 'Acelga betarraga', fondo: 'Asado alemán de vacuno', acomp: 'Bouquetier de verduras', postre: 'Jalea con fruta' },
  { ensalada: 'Apio porotos verdes', fondo: 'Pechuga de pollo con salsa a las finas hierbas', acomp: 'Arroz blanco', postre: 'Compota mixta' },
  { ensalada: 'Zanahoria zapallo italiano', fondo: 'Varitas de merluza', acomp: 'Puré de papas', postre: 'Jalea tropical' },
  { ensalada: 'Apio betarraga', fondo: 'Asado de vacuno', acomp: 'Arroz graneado', postre: 'Compota de fruta' },
  { ensalada: 'Porotos verdes espinaca', fondo: 'Pechuga de pollo al limón', acomp: 'Fideos', postre: 'Jalea con fruta' },
  { ensalada: 'Acelga zapallo italiano', fondo: 'Strogonoff de vacuno', acomp: 'Puré de papas', postre: 'Macedonia de fruta' },
  { ensalada: 'Espinaca zanahoria', fondo: 'Pavo al jugo', acomp: 'Arroz perla', postre: 'Fruta natural' },
];

const ESCOLAR_LIVIANO_ALMUERZO: PediatricMainMealTuple[] =
  PREESCOLAR_LIVIANO_ALMUERZO.map((meal, idx) => {
    if (idx === 4) {
      return { ...meal, fondo: 'Varitas de pescado', postre: 'Durazno al jugo' };
    }
    if (idx === 10) {
      return { ...meal, fondo: 'Varitas de pescado' };
    }
    return meal;
  });

const PED_LIVIANO_CENA: PediatricMainMealTuple[] = [
  { ensalada: 'Acelga zapallo italiano', fondo: 'Pechuga de pavo a la naranja', acomp: 'Flan de zanahoria', postre: 'Jalea con fruta' },
  { ensalada: 'Apio porotos verdes', fondo: 'Pastel de papas', acomp: '', postre: 'Durazno al jugo' },
  { ensalada: 'Porotos verdes espinaca', fondo: 'Filetito de pollo al jugo', acomp: 'Arroz perla', postre: 'Macedonia cocida' },
  { ensalada: 'Betarraga zapallo italiano', fondo: 'Salsa de carne', acomp: 'Fideos', postre: 'Compota mixta' },
  { ensalada: 'Apio porotos verdes', fondo: 'Pechuga de pollo asada', acomp: 'Panaché de verduras', postre: 'Jalea tropical' },
  { ensalada: 'Acelga zanahoria', fondo: 'Pavo a la naranja', acomp: 'Tortilla de verduras', postre: 'Compota de fruta' },
  { ensalada: 'Betarraga zapallo italiano', fondo: 'Varitas de pescado', acomp: 'Puré de papas', postre: 'Macedonia cocida' },
  { ensalada: 'Espinaca porotos verdes', fondo: 'Vacuno al jugo', acomp: 'Arroz árabe', postre: 'Compota mixta' },
  { ensalada: 'Zanahoria zapallo italiano', fondo: 'Pechuga de pavo en su salsa', acomp: 'Fideos atomatados', postre: 'Macedonia cocida' },
  { ensalada: 'Acelga betarraga', fondo: 'Vacuno en salsa', acomp: 'Panaché de verduras', postre: 'Compota de fruta' },
  { ensalada: 'Espinaca porotos verdes', fondo: 'Primavera de pollo', acomp: 'Fideos', postre: 'Durazno al jugo' },
  { ensalada: 'Zapallo italiano acelga', fondo: 'Pechuga de pavo con salsa a las finas hierbas', acomp: 'Papas al perejil', postre: 'Macedonia cocida' },
  { ensalada: 'Apio zanahoria', fondo: 'Ragout de vacuno', acomp: 'Guiso de zapallo italiano', postre: 'Jalea' },
  { ensalada: 'Betarraga espinaca', fondo: 'Ragout de pollo', acomp: 'Fideos', postre: 'Durazno al jugo' },
  { ensalada: 'Zapallo italiano apio', fondo: 'Pechuga de pollo al limón', acomp: 'Guiso de porotos verdes', postre: 'Jalea con fruta' },
];

// Preescolar Común y Escolar Común
const PED_COMUN_DESAYUNO_AGREGADOS = [
  'Jamón de ave',
  'Manjar',
  'Quesillo',
  'Mermelada',
  'Huevo revuelto',
  'Queso',
  'Manjar',
  'Jamón de ave',
  'Miel',
  'Quesillo',
  'Mermelada',
  'Manjar',
  'Jamón de ave',
  'Queso',
  'Huevo revuelto',
];

const PED_COMUN_ONCE_AGREGADOS = [
  'Quesillo',
  'Jamón de ave',
  'Huevo revuelto',
  'Miel',
  'Manjar',
  'Mermelada',
  'Dulce de membrillo',
  'Huevo revuelto',
  'Mermelada',
  'Queso',
  'Jamón de ave',
  'Mermelada',
  'Queso',
  'Jamón de ave',
  'Mermelada',
];

const PED_COMUN_ALMUERZO: PediatricMainMealTuple[] = [
  { ensalada: 'Betarraga lechuga', fondo: 'Vacuno mechado', acomp: 'Fideos atomatados', postre: 'Fruta natural' },
  { ensalada: 'Zanahoria porotos verdes', fondo: 'Pechuga de pollo al jugo', acomp: 'Verduras salteadas', postre: 'Compota mixta' },
  { ensalada: 'Repollo choclo', fondo: 'Varitas de merluza', acomp: 'Fideos', postre: 'Fruta natural' },
  { ensalada: 'Lechuga zanahoria', fondo: 'Pechuga de pavo al jugo', acomp: 'Puré de papas', postre: 'Macedonia de fruta natural' },
  { ensalada: 'Tomate repollo', fondo: 'Ragout de vacuno', acomp: 'Arroz graneado', postre: 'Fruta natural' },
  { ensalada: 'Porotos verdes betarraga', fondo: 'Porotos con pilco', acomp: '', postre: 'Compota de fruta' },
  { ensalada: 'Zapallo italiano apio', fondo: 'Croquetas de vacuno', acomp: 'Panaché de verduras', postre: 'Jalea con fruta' },
  { ensalada: 'Choclo repollo', fondo: 'Pechuga de pollo asada', acomp: 'Fideos al perejil', postre: 'Fruta natural' },
  { ensalada: 'Pepino con perejil tomate', fondo: 'Asado alemán de vacuno', acomp: 'Bouquetier de verduras', postre: 'Jalea con fruta' },
  { ensalada: 'Betarraga con zanahoria', fondo: 'Porotos con mazamorra', acomp: '', postre: 'Fruta natural' },
  { ensalada: 'Tomate cebolla', fondo: 'Varitas de merluza', acomp: 'Puré de papas', postre: 'Macedonia de fruta natural' },
  { ensalada: 'Zanahoria choclo', fondo: 'Pulpa de cerdo asada', acomp: 'Arroz graneado', postre: 'Compota de fruta' },
  { ensalada: 'Tomate repollo', fondo: 'Lentejas parmesanas', acomp: '', postre: 'Fruta natural' },
  { ensalada: 'Betarraga choclo', fondo: 'Ragout de pollo', acomp: 'Puré de papas', postre: 'Compota de fruta' },
  { ensalada: 'Porotos verdes tomate', fondo: 'Pavo arvejado', acomp: 'Arroz perla', postre: 'Macedonia de fruta natural' },
];

const PED_COMUN_CENA: PediatricMainMealTuple[] = [
  { ensalada: 'Choclo pepino', fondo: 'Pechuga de pavo asada', acomp: 'Guiso de verduras', postre: 'Compota de fruta cocida' },
  { ensalada: 'Tomate apio', fondo: 'Pastel de papas', acomp: '', postre: 'Jalea tropical' },
  { ensalada: 'Acelga betarraga', fondo: 'Filetes de pollo al jugo', acomp: 'Arroz a la jardinera', postre: 'Macedonia fruta' },
  { ensalada: 'Pepino con perejil y zapallo italiano', fondo: 'Salsa italiana', acomp: 'Fideos', postre: 'Compota mixta' },
  { ensalada: 'Apio zanahoria', fondo: 'Pechuga de pollo asada', acomp: 'Panaché de verduras', postre: 'Jalea tropical' },
  { ensalada: 'Lechuga pepino', fondo: 'Lasaña boloñesa', acomp: '', postre: 'Macedonia de fruta natural' },
  { ensalada: 'Tomate zanahoria', fondo: 'Ragout de pollo', acomp: 'Arroz piamontesa', postre: 'Fruta natural' },
  { ensalada: 'Betarraga acelga', fondo: 'Vacuno al jugo', acomp: 'Budín de verduras', postre: 'Compota mixta' },
  { ensalada: 'Repollo pepino', fondo: 'Pulpa de cerdo al horno', acomp: 'Puré de papas', postre: 'Macedonia de fruta natural' },
  { ensalada: 'Tomate apio', fondo: 'Pechuga de pollo arvejada', acomp: 'Arroz blanco', postre: 'Compota mixta' },
  { ensalada: 'Pepino lechuga', fondo: 'Goulash de vacuno', acomp: 'Fideos', postre: 'Fruta natural' },
  { ensalada: 'Zapallo italiano apio', fondo: 'Pechuga de pavo al horno', acomp: 'Papas doradas', postre: 'Macedonia de fruta natural' },
  { ensalada: 'Zanahoria con porotos verdes', fondo: 'Bistec de vacuno', acomp: 'Arroz primavera', postre: 'Compota de fruta' },
  { ensalada: 'Zapallo italiano apio', fondo: 'Croqueta de vacuno', acomp: 'Fideos', postre: 'Jalea con fruta' },
  { ensalada: 'Acelga pepino', fondo: 'Tomaticán de vacuno', acomp: 'Papas doradas', postre: 'Jalea con fruta' },
];

export const INGESTA_REGIMES: IngestaRegime[] = [
  {
    id: 'regimen-comun',
    section: 'adultos',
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
    section: 'adultos',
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
    section: 'adultos',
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
    section: 'adultos',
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
    section: 'adultos',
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
    id: 'regimen-hipoglucidico',
    section: 'adultos',
    name: 'Régimen Hipoglucídico',
    shortDescription:
      'Minuta hipoglucídica con pan integral 35 gr, porciones controladas de HC, Colación AM y Colación PM.',
    hasColacionAM: true,
    hasColacionPM: true,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 sachet endulzante',
          'Pan integral',
          DIABETICO_DESAYUNO_AGREGADOS[i],
          '35 GR'
        ),
        colacion_am: [
          makeFoodItem(
            HIPOGLUCIDICO_COLACION_AM[i][0],
            'Colación AM',
            HIPOGLUCIDICO_COLACION_AM[i][1]
          ),
        ],
        almuerzo: buildControlledMealItems(HIPOGLUCIDICO_ALMUERZO[i], '50 GR'),
        once: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 sachet endulzante',
          'Pan integral',
          DIABETICO_ONCE_AGREGADOS[i],
          '35 GR'
        ),
        cena: buildControlledMealItems(HIPOGLUCIDICO_CENA[i], '50 GR'),
        colacion_pm: [
          makeFoodItem(
            HIPOGLUCIDICO_COLACION_PM[i][0],
            'Colación PM',
            HIPOGLUCIDICO_COLACION_PM[i][1]
          ),
        ],
      },
    })),
  },
  {
    id: 'regimen-isoglucidico-160',
    section: 'adultos',
    name: 'Régimen Isoglucídico 160 HC',
    shortDescription:
      'Minuta isoglucídica de 160 g de HC en 4 tiempos con pan integral 50 gr, sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 sachet endulzante',
          'Pan integral',
          DIABETICO_DESAYUNO_AGREGADOS[i],
          '50 GR'
        ),
        almuerzo: buildControlledMealItems(ISO160_ALMUERZO[i], '50 GR'),
        once: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 sachet endulzante',
          'Pan integral',
          DIABETICO_ONCE_AGREGADOS[i],
          '50 GR'
        ),
        cena: buildControlledMealItems(ISO160_CENA[i], '50 GR'),
      },
    })),
  },
  {
    id: 'regimen-isoglucidico-200',
    section: 'adultos',
    name: 'Régimen Isoglucídico 200 HC',
    shortDescription:
      'Minuta isoglucídica de 200 g de HC en 4 tiempos (con postre en Desayuno y Once), sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 sachet endulzante',
          'Pan integral',
          DIABETICO_DESAYUNO_AGREGADOS[i],
          '35 GR',
          makeFoodItem(
            ISO200_DESAYUNO_POSTRE[i][0],
            'Postre',
            ISO200_DESAYUNO_POSTRE[i][1]
          )
        ),
        almuerzo: buildControlledMealItems(ISO200_ALMUERZO[i], '50 GR'),
        once: buildDesayunoOnceItems(
          'Té con leche polvo 0%',
          '2 sachet endulzante',
          'Pan integral',
          DIABETICO_ONCE_AGREGADOS[i],
          '35 GR',
          makeFoodItem(
            ISO200_ONCE_POSTRE[i][0],
            'Postre',
            ISO200_ONCE_POSTRE[i][1]
          )
        ),
        cena: buildControlledMealItems(ISO200_CENA[i], '50 GR'),
      },
    })),
  },
  {
    id: 'regimen-papilla-liviano',
    section: 'adultos',
    name: 'Régimen Papilla Liviano',
    shortDescription:
      'Minuta en consistencia papilla (200 cc) de 4 tiempos con leche 0% MG + maicena 8% y puré de fruta, sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: [
          {
            name: 'Leche 0% MG con maicena 8%',
            category: 'Porción líquida',
            suggestedUnit: 'CC',
            defaultQuantity: '200 CC',
          },
          {
            name: '2 azúcar sachet',
            category: 'Edulcorantes',
            suggestedUnit: 'UNID',
            defaultQuantity: '2 UNID',
          },
          {
            name: 'Puré de fruta',
            category: 'Postre',
            suggestedUnit: 'GR',
            defaultQuantity: '100 GR',
          },
        ],
        almuerzo: buildPapillaMealItems(
          PAPILLA_ALMUERZO_PLATOS[i],
          PAPILLA_LIVIANO_ALMUERZO_POSTRE[i]
        ),
        once: [
          {
            name: 'Leche 0% MG con maicena 8%',
            category: 'Porción líquida',
            suggestedUnit: 'CC',
            defaultQuantity: '200 CC',
          },
          {
            name: '2 azúcar sachet',
            category: 'Edulcorantes',
            suggestedUnit: 'UNID',
            defaultQuantity: '2 UNID',
          },
          {
            name: 'Puré de fruta',
            category: 'Postre',
            suggestedUnit: 'GR',
            defaultQuantity: '100 GR',
          },
        ],
        cena: buildPapillaMealItems(
          PAPILLA_CENA_PLATOS[i],
          PAPILLA_LIVIANO_CENA_POSTRE[i]
        ),
      },
    })),
  },
  {
    id: 'regimen-papilla-diabetico-180',
    section: 'adultos',
    name: 'Régimen Papilla Diabético 180 HC',
    shortDescription:
      'Minuta papilla diabética 180 HC (papillas 200 cc, sucralosa y postres diet) con Colación AM y Colación PM.',
    hasColacionAM: true,
    hasColacionPM: true,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: [
          {
            name: 'Leche 0% MG con maicena 8%',
            category: 'Porción líquida',
            suggestedUnit: 'CC',
            defaultQuantity: '200 CC',
          },
          {
            name: '2 sachet sucralosa',
            category: 'Edulcorantes',
            suggestedUnit: 'UNID',
            defaultQuantity: '2 UNID',
          },
          {
            name: 'Puré de fruta diet',
            category: 'Postre',
            suggestedUnit: 'GR',
            defaultQuantity: '100 GR',
          },
        ],
        colacion_am: [
          {
            name: 'Puré de fruta diet',
            category: 'Colación AM',
            suggestedUnit: 'GR',
            defaultQuantity: '70 GR',
          },
        ],
        almuerzo: buildPapillaMealItems(
          PAPILLA_ALMUERZO_PLATOS[i],
          PAPILLA_DIAB_ALMUERZO_POSTRE[i][0],
          PAPILLA_DIAB_ALMUERZO_POSTRE[i][1]
        ),
        once: [
          {
            name: 'Leche 0% MG con maicena 8%',
            category: 'Porción líquida',
            suggestedUnit: 'CC',
            defaultQuantity: '200 CC',
          },
          {
            name: '2 sachet sucralosa',
            category: 'Edulcorantes',
            suggestedUnit: 'UNID',
            defaultQuantity: '2 UNID',
          },
          {
            name: 'Puré de fruta diet',
            category: 'Postre',
            suggestedUnit: 'GR',
            defaultQuantity: '100 GR',
          },
        ],
        cena: buildPapillaMealItems(
          PAPILLA_CENA_PLATOS[i],
          PAPILLA_DIAB_CENA_POSTRE[i][0],
          PAPILLA_DIAB_CENA_POSTRE[i][1]
        ),
        colacion_pm: [
          {
            name: 'Yogurt diet (0% MG)',
            category: 'Colación PM',
            suggestedUnit: 'GR',
            defaultQuantity: '125 GR',
          },
        ],
      },
    })),
  },
  {
    id: 'regimen-liquido',
    section: 'adultos',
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

  // ==========================================================================
  // SECCIÓN PEDIATRÍA (6 Regímenes)
  // ==========================================================================
  {
    id: 'ped-lactante-menor',
    section: 'pediatria',
    name: 'Régimen Lactante Menor',
    shortDescription:
      'Papilla (sopa puré 200 cc) + puré de frutas en Almuerzo y Cena, más Colación AM de puré de frutas.',
    hasColacionAM: true,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        colacion_am: [
          {
            name: 'Puré de frutas',
            category: 'Colación AM',
            suggestedUnit: 'GR',
            defaultQuantity: '100 GR',
          },
        ],
        almuerzo: buildPapillaMealItems(
          LACTANTE_ALMUERZO_PAPILLA[i],
          'Puré de frutas',
          '100 GR'
        ),
        cena: buildPapillaMealItems(
          LACTANTE_CENA_PAPILLA[i],
          'Puré de frutas',
          '100 GR'
        ),
      },
    })),
  },
  {
    id: 'ped-lactante-mayor',
    section: 'pediatria',
    name: 'Régimen Lactante Mayor',
    shortDescription:
      'Papilla chancada (200 cc) + fruta natural/macedonia/puré en Almuerzo y Cena, más Colación AM de puré de frutas.',
    hasColacionAM: true,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        colacion_am: [
          {
            name: 'Puré de frutas',
            category: 'Colación AM',
            suggestedUnit: 'GR',
            defaultQuantity: '100 GR',
          },
        ],
        almuerzo: buildPapillaMealItems(
          `${LACTANTE_ALMUERZO_PAPILLA[i]} (chancado)`,
          LACTANTE_MAYOR_ALMUERZO_POSTRE[i],
          '100 GR'
        ),
        cena: buildPapillaMealItems(
          `${LACTANTE_CENA_PAPILLA[i]} (chancado)`,
          LACTANTE_MAYOR_CENA_POSTRE[i],
          '100 GR'
        ),
      },
    })),
  },
  {
    id: 'ped-preescolar-liviano',
    section: 'pediatria',
    name: 'Régimen Preescolar Liviano',
    shortDescription:
      'Minuta pediátrica liviana de 4 tiempos con leche 0% MG, 1 sachet azúcar y pan blanco 30 gr, sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Leche en polvo 0% MG',
          '1 azúcar sachet',
          'Pan blanco',
          PED_LIVIANO_DESAYUNO_AGREGADOS[i],
          '30 GR'
        ),
        almuerzo: buildPediatricMainMealItems(PREESCOLAR_LIVIANO_ALMUERZO[i]),
        once: buildDesayunoOnceItems(
          'Leche en polvo 0% MG',
          '1 azúcar sachet',
          'Pan blanco',
          PED_LIVIANO_ONCE_AGREGADOS[i],
          '30 GR'
        ),
        cena: buildPediatricMainMealItems(PED_LIVIANO_CENA[i]),
      },
    })),
  },
  {
    id: 'ped-escolar-liviano',
    section: 'pediatria',
    name: 'Régimen Escolar Liviano',
    shortDescription:
      'Minuta escolar liviana de 4 tiempos con leche 0% MG, 2 sachet azúcar y pan blanco 70 gr, sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Leche en polvo 0% MG',
          '2 azúcar sachet',
          'Pan blanco',
          PED_LIVIANO_DESAYUNO_AGREGADOS[i],
          '70 GR'
        ),
        almuerzo: buildPediatricMainMealItems(ESCOLAR_LIVIANO_ALMUERZO[i]),
        once: buildDesayunoOnceItems(
          'Leche en polvo 0% MG',
          '2 azúcar sachet',
          'Pan blanco',
          PED_LIVIANO_ONCE_AGREGADOS[i],
          '70 GR'
        ),
        cena: buildPediatricMainMealItems(PED_LIVIANO_CENA[i]),
      },
    })),
  },
  {
    id: 'ped-preescolar-comun',
    section: 'pediatria',
    name: 'Régimen Preescolar Común',
    shortDescription:
      'Minuta preescolar común de 4 tiempos con leche 12% MG, 1 sachet azúcar y pan blanco 30 gr, sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Leche en polvo 12% MG',
          '1 azúcar sachet',
          'Pan blanco',
          PED_COMUN_DESAYUNO_AGREGADOS[i],
          '30 GR'
        ),
        almuerzo: buildPediatricMainMealItems(PED_COMUN_ALMUERZO[i]),
        once: buildDesayunoOnceItems(
          'Leche en polvo 12% MG',
          '1 azúcar sachet',
          'Pan blanco',
          PED_COMUN_ONCE_AGREGADOS[i],
          '30 GR'
        ),
        cena: buildPediatricMainMealItems(PED_COMUN_CENA[i]),
      },
    })),
  },
  {
    id: 'ped-escolar-comun',
    section: 'pediatria',
    name: 'Régimen Escolar Común',
    shortDescription:
      'Minuta escolar común de 4 tiempos con leche 12% MG, 2 sachet azúcar y pan blanco 50 gr, sin colaciones.',
    hasColacionAM: false,
    hasColacionPM: false,
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      meals: {
        desayuno: buildDesayunoOnceItems(
          'Leche en polvo 12% MG',
          '2 azúcar sachet',
          'Pan blanco',
          PED_COMUN_DESAYUNO_AGREGADOS[i],
          '50 GR'
        ),
        almuerzo: buildPediatricMainMealItems(PED_COMUN_ALMUERZO[i]),
        once: buildDesayunoOnceItems(
          'Leche en polvo 12% MG',
          '2 azúcar sachet',
          'Pan blanco',
          PED_COMUN_ONCE_AGREGADOS[i],
          '50 GR'
        ),
        cena: buildPediatricMainMealItems(PED_COMUN_CENA[i]),
      },
    })),
  },
];

export const getRegimesBySection = (section: IngestaSection): IngestaRegime[] =>
  INGESTA_REGIMES.filter((r) => r.section === section);

export const getRegimeById = (regimeId: string): IngestaRegime =>
  INGESTA_REGIMES.find((r) => r.id === regimeId) || INGESTA_REGIMES[0];

export const getDayMenu = (regime: IngestaRegime, day: number): IngestaDayMenu =>
  regime.days.find((d) => d.day === day) || regime.days[0];
