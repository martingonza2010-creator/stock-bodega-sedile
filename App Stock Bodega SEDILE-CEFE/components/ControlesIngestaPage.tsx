import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  Plus,
  RotateCcw,
  Trash2,
  Utensils,
} from 'lucide-react';
import { LOGO_DATA_URL } from '../services/logoData';
import { ToastType } from './Toast';
import {
  INGESTA_REGIMES,
  MEAL_SLOT_META,
  MEAL_SLOT_ORDER,
  MealSlotKey,
  SuggestedUnit,
  getDayMenu,
  getRegimeById,
} from '../services/ingestaMenus';

interface EditableFoodItem {
  id: string;
  name: string;
  quantity: string;
  suggestedUnit: SuggestedUnit;
}

interface EditableMealSection {
  key: MealSlotKey;
  label: string;
  time: string;
  enabled: boolean;
  items: EditableFoodItem[];
}

interface ControlesIngestaPageProps {
  onExit: () => void;
  showToast: (message: string, type: ToastType) => void;
}

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const createItemId = (prefix: string, idx: number) =>
  `${prefix}-${idx}-${Math.random().toString(36).slice(2, 7)}`;

const buildSectionsFromRegimeDay = (
  regimeId: string,
  day: number
): EditableMealSection[] => {
  const regime = getRegimeById(regimeId);
  const dayMenu = getDayMenu(regime, day);

  return MEAL_SLOT_ORDER.reduce<EditableMealSection[]>((acc, slotKey) => {
    const templateItems = dayMenu.meals[slotKey];
    if (!templateItems || templateItems.length === 0) {
      return acc;
    }
    const meta = MEAL_SLOT_META[slotKey];
    acc.push({
      key: slotKey,
      label: meta.label,
      time: meta.defaultTime,
      enabled: true,
      items: templateItems.map((tpl, idx) => ({
        id: createItemId(slotKey, idx),
        name: tpl.name,
        quantity: tpl.defaultQuantity || '',
        suggestedUnit: tpl.suggestedUnit || '',
      })),
    });
    return acc;
  }, []);
};

export const ControlesIngestaPage: React.FC<ControlesIngestaPageProps> = ({
  onExit,
  showToast,
}) => {
  const [selectedRegimeId, setSelectedRegimeId] = useState<string>(
    INGESTA_REGIMES[0].id
  );
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [uppercaseWord, setUppercaseWord] = useState<boolean>(true);
  const [sections, setSections] = useState<EditableMealSection[]>(() =>
    buildSectionsFromRegimeDay(INGESTA_REGIMES[0].id, 1)
  );
  const [copiedWord, setCopiedWord] = useState<boolean>(false);
  const [copiedPlain, setCopiedPlain] = useState<boolean>(false);

  const activeRegime = useMemo(
    () => getRegimeById(selectedRegimeId),
    [selectedRegimeId]
  );

  // Recarga la minuta oficial cuando cambia el régimen o el día (1-15)
  useEffect(() => {
    setSections(buildSectionsFromRegimeDay(selectedRegimeId, selectedDay));
  }, [selectedRegimeId, selectedDay]);

  const activeSections = useMemo(
    () =>
      sections.filter(
        (sec) =>
          sec.enabled &&
          sec.items.some((item) => item.name.trim() !== '' || item.quantity.trim() !== '')
      ),
    [sections]
  );

  const missingSnackSlots = useMemo(() => {
    const existing = new Set(sections.map((s) => s.key));
    return (['colacion_am', 'colacion_pm'] as MealSlotKey[]).filter(
      (k) => !existing.has(k)
    );
  }, [sections]);

  const formatCellText = (value: string): string => {
    const clean = value.trim();
    return uppercaseWord ? clean.toUpperCase() : clean;
  };

  // --- Handlers de edición ---
  const handleUpdateTime = (slotKey: MealSlotKey, newTime: string) => {
    setSections((prev) =>
      prev.map((sec) => (sec.key === slotKey ? { ...sec, time: newTime } : sec))
    );
  };

  const handleToggleSection = (slotKey: MealSlotKey) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.key === slotKey ? { ...sec, enabled: !sec.enabled } : sec
      )
    );
  };

  const handleUpdateItem = (
    slotKey: MealSlotKey,
    itemId: string,
    field: 'name' | 'quantity',
    value: string
  ) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.key === slotKey
          ? {
              ...sec,
              items: sec.items.map((item) =>
                item.id === itemId ? { ...item, [field]: value } : item
              ),
            }
          : sec
      )
    );
  };

  const handleApplyUnitSuffix = (
    slotKey: MealSlotKey,
    itemId: string,
    unit: 'CC' | 'GR'
  ) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.key === slotKey
          ? {
              ...sec,
              items: sec.items.map((item) => {
                if (item.id !== itemId) return item;
                const base = item.quantity
                  .trim()
                  .replace(/\s*(cc|gr|g|ml|unid|u)\.?$/i, '')
                  .trim();
                return {
                  ...item,
                  quantity: base ? `${base} ${unit}` : unit,
                };
              }),
            }
          : sec
      )
    );
  };

  const handleAddItem = (slotKey: MealSlotKey) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.key === slotKey
          ? {
              ...sec,
              enabled: true,
              items: [
                ...sec.items,
                {
                  id: createItemId(slotKey, sec.items.length),
                  name: '',
                  quantity: '',
                  suggestedUnit: 'CC',
                },
              ],
            }
          : sec
      )
    );
  };

  const handleRemoveItem = (slotKey: MealSlotKey, itemId: string) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.key === slotKey
          ? {
              ...sec,
              items: sec.items.filter((item) => item.id !== itemId),
            }
          : sec
      )
    );
  };

  const handleAddOptionalSnack = (slotKey: MealSlotKey) => {
    const meta = MEAL_SLOT_META[slotKey];
    const newSection: EditableMealSection = {
      key: slotKey,
      label: meta.label,
      time: meta.defaultTime,
      enabled: true,
      items: [
        {
          id: createItemId(slotKey, 0),
          name: '',
          quantity: '',
          suggestedUnit: 'GR',
        },
      ],
    };

    setSections((prev) => {
      const merged = [...prev, newSection];
      return merged.sort(
        (a, b) => MEAL_SLOT_ORDER.indexOf(a.key) - MEAL_SLOT_ORDER.indexOf(b.key)
      );
    });
  };

  const handleClearQuantities = () => {
    setSections((prev) =>
      prev.map((sec) => ({
        ...sec,
        items: sec.items.map((item) => ({ ...item, quantity: '' })),
      }))
    );
    showToast('Cantidades limpiadas. Los alimentos del menú se mantienen.', 'success');
  };

  const handleResetDayMenu = () => {
    setSections(buildSectionsFromRegimeDay(selectedRegimeId, selectedDay));
    showToast(
      `Menú del Día ${selectedDay} (${activeRegime.name}) restaurado.`,
      'success'
    );
  };

  // --- Generación exacta de Tabla HTML para Microsoft Word y Texto Plano ---
  const buildWordTableHtml = (): string => {
    const headerCellStyle =
      'border:1px solid #000000;padding:8px 10px;text-align:center;vertical-align:middle;font-weight:700;font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#000000;';
    const serviceCellStyle =
      'border:1px solid #000000;padding:8px 10px;text-align:center;vertical-align:middle;font-weight:700;font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#000000;';
    const bodyCellStyle =
      'border:1px solid #000000;padding:8px 10px;text-align:center;vertical-align:middle;font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#000000;line-height:1.35;';

    const rowsHtml = activeSections
      .map((sec) => {
        const validItems = sec.items.filter(
          (i) => i.name.trim() !== '' || i.quantity.trim() !== ''
        );
        const alimentosHtml = validItems
          .map((i) => {
            const text = formatCellText(i.name);
            return text ? escapeHtml(text) : '&nbsp;';
          })
          .join('<br/>');

        const cantidadesHtml = validItems
          .map((i) => {
            const qty = formatCellText(i.quantity);
            return qty ? escapeHtml(qty) : '&nbsp;';
          })
          .join('<br/>');

        return `<tr>
          <td style="${serviceCellStyle}">${escapeHtml(sec.label)}</td>
          <td style="${bodyCellStyle}">${escapeHtml(sec.time.trim() || '')}</td>
          <td style="${bodyCellStyle}"><p style="margin:0;text-align:center;line-height:1.35;">${alimentosHtml}</p></td>
          <td style="${bodyCellStyle}"><p style="margin:0;text-align:center;line-height:1.35;">${cantidadesHtml}</p></td>
        </tr>`;
      })
      .join('');

    return `<table style="border-collapse:collapse;width:100%;border:1px solid #000000;font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#000000;background:#ffffff;">
      <thead>
        <tr>
          <th style="${headerCellStyle}width:18%;">SERVICIO</th>
          <th style="${headerCellStyle}width:13%;">HORARIO</th>
          <th style="${headerCellStyle}width:49%;">ALIMENTOS</th>
          <th style="${headerCellStyle}width:20%;">CANTIDAD</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>`;
  };

  const buildPlainText = (): string => {
    const lines: string[] = ['SERVICIO\tHORARIO\tALIMENTOS\tCANTIDAD'];
    activeSections.forEach((sec) => {
      const validItems = sec.items.filter(
        (i) => i.name.trim() !== '' || i.quantity.trim() !== ''
      );
      validItems.forEach((item, idx) => {
        const srv = idx === 0 ? sec.label : '';
        const hr = idx === 0 ? sec.time.trim() : '';
        const food = formatCellText(item.name);
        const qty = formatCellText(item.quantity);
        lines.push(`${srv}\t${hr}\t${food}\t${qty}`);
      });
    });
    return lines.join('\n');
  };

  // Copia compatible con Microsoft Word (moderna + fallback para PCs hospitalarios)
  const handleCopyForWord = async () => {
    if (activeSections.length === 0) {
      showToast('No hay tiempos de comida activos para copiar.', 'error');
      return;
    }

    const htmlTable = buildWordTableHtml();
    const plainText = buildPlainText();
    let copied = false;

    // Intento 1: Clipboard API moderna (text/html + text/plain)
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      try {
        const htmlBlob = new Blob([htmlTable], { type: 'text/html' });
        const textBlob = new Blob([plainText], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob,
          }),
        ]);
        copied = true;
      } catch (err) {
        console.warn('ClipboardItem falló, usando fallback execCommand:', err);
      }
    }

    // Intento 2: Fallback universal compatible con navegadores hospitalarios antiguos (mantiene formato de tabla en Word)
    if (!copied) {
      try {
        const container = document.createElement('div');
        container.innerHTML = htmlTable;
        container.style.position = 'fixed';
        container.style.left = '-9999px';
        container.style.top = '0';
        container.style.background = '#ffffff';
        container.setAttribute('contenteditable', 'true');
        document.body.appendChild(container);

        const range = document.createRange();
        range.selectNodeContents(container);
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }

        copied = document.execCommand('copy');
        if (selection) {
          selection.removeAllRanges();
        }
        document.body.removeChild(container);
      } catch (fallbackErr) {
        console.error('Error en copia fallback de tabla:', fallbackErr);
      }
    }

    if (copied) {
      setCopiedWord(true);
      setTimeout(() => setCopiedWord(false), 2600);
      showToast(
        '¡Tabla copiada! Pégala directamente en Word con Ctrl + V.',
        'success'
      );
    } else {
      showToast(
        'No se pudo copiar automáticamente. Selecciona la tabla y presiona Ctrl + C.',
        'error'
      );
    }
  };

  const handleCopyPlainText = async () => {
    if (activeSections.length === 0) {
      showToast('No hay tiempos de comida activos para copiar.', 'error');
      return;
    }

    const plainText = buildPlainText();
    let copied = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(plainText);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = plainText;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedPlain(true);
      setTimeout(() => setCopiedPlain(false), 2200);
      showToast('Texto plano tabulado copiado al portapapeles.', 'success');
    } else {
      showToast('No se pudo copiar el texto plano.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col antialiased">
      {/* --- HEADER PRINCIPAL (Estilo corporativo SEDILE-CEFE) --- */}
      <header className="bg-gradient-to-r from-purple-800 via-purple-700 to-slate-800 text-white shadow-md relative overflow-hidden">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#c084fc_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

        <div className="max-w-7xl 2xl:max-w-[96vw] mx-auto px-4 py-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 relative z-10">
          {/* Izquierda: Identidad del módulo */}
          <div className="flex items-center gap-4 w-full md:w-auto justify-center md:justify-start">
            <div className="bg-white p-1 rounded-full shadow-lg border-2 border-purple-300/60 flex items-center justify-center w-14 h-14 overflow-hidden shrink-0">
              <img
                src={LOGO_DATA_URL}
                className="w-12 h-12 object-contain rounded-full"
                alt="Unidad de Nutrición SEDILE-CEFE"
              />
            </div>
            <div className="text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2">
                <ClipboardList className="w-5 h-5 text-purple-200 shrink-0" />
                <h1 className="text-lg sm:text-2xl font-black tracking-tight text-white">
                  CONTROLES DE INGESTA
                </h1>
              </div>
              <p className="text-xs text-purple-100/80 font-semibold tracking-wide uppercase mt-0.5">
                Minutas Hospitalarias · Generador de Tabla para Word
              </p>
            </div>
          </div>

          {/* Derecha: Botón prominente para salir a Stock Principal */}
          <div className="flex items-center gap-3 w-full md:w-auto justify-center md:justify-end">
            <button
              type="button"
              onClick={onExit}
              className="flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-purple-50 text-purple-800 text-xs sm:text-sm font-black uppercase tracking-wider rounded-2xl shadow-md border border-purple-200 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
              title="Volver al menú principal de Stock SEDILE"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Salir a Stock Principal</span>
            </button>
          </div>
        </div>
      </header>

      {/* --- CONTENIDO PRINCIPAL --- */}
      <main className="flex-1 max-w-7xl 2xl:max-w-[96vw] w-full mx-auto px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {/* --- PANEL DE SELECCIÓN: RÉGIMEN Y DÍA (1 AL 15) --- */}
        <section className="bg-white rounded-3xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Selector de Régimen */}
            <div className="lg:col-span-5 space-y-2">
              <label
                htmlFor="ingesta-regime-select"
                className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-purple-700"
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>1. Seleccionar Régimen Hospitalario</span>
              </label>
              <select
                id="ingesta-regime-select"
                value={selectedRegimeId}
                onChange={(e) => setSelectedRegimeId(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/25 focus:border-purple-400 transition-all cursor-pointer"
              >
                {INGESTA_REGIMES.map((regime) => (
                  <option key={regime.id} value={regime.id}>
                    {regime.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                {activeRegime.shortDescription}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide bg-purple-50 text-purple-700 border border-purple-100">
                  15 Menús diarios
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                    activeRegime.hasColacionAM
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                >
                  {activeRegime.hasColacionAM ? '✓ Con Colación AM' : 'Sin Colación AM'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                    activeRegime.hasColacionPM
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                >
                  {activeRegime.hasColacionPM ? '✓ Con Colación PM' : 'Sin Colación PM'}
                </span>
              </div>
            </div>

            {/* Selector de Menú / Día (1 al 15) */}
            <div className="lg:col-span-7 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-purple-700">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>2. Elegir Menú del Día (1 al 15)</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDay((d) => (d > 1 ? d - 1 : 15))}
                    className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer border-none"
                    title="Día anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 py-1 rounded-xl bg-purple-50 text-purple-800 border border-purple-200 text-xs font-black">
                    Menú Día {selectedDay}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedDay((d) => (d < 15 ? d + 1 : 1))}
                    className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer border-none"
                    title="Día siguiente"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {Array.from({ length: 15 }, (_, idx) => {
                  const dayNum = idx + 1;
                  const isActive = selectedDay === dayNum;
                  return (
                    <button
                      key={dayNum}
                      type="button"
                      onClick={() => setSelectedDay(dayNum)}
                      className={`py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                        isActive
                          ? 'bg-gradient-to-br from-purple-600 to-indigo-700 text-white border-purple-600 shadow-sm scale-[1.03]'
                          : 'bg-slate-50 hover:bg-purple-50 text-slate-600 hover:text-purple-700 border-slate-200'
                      }`}
                      title={`Cargar minuta del Día ${dayNum}`}
                    >
                      <span className="hidden sm:inline">Día </span>
                      {dayNum}
                    </button>
                  );
                })}
              </div>

              {/* Acciones rápidas */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={uppercaseWord}
                    onChange={(e) => setUppercaseWord(e.target.checked)}
                    className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
                  />
                  <span>Mostrar en MAYÚSCULAS en la tabla Word</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearQuantities}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer border-none"
                    title="Borra solo las cantidades ingresadas"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Limpiar cantidades</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDayMenu}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold transition-colors cursor-pointer border border-purple-200/70"
                    title="Restaura los alimentos oficiales del menú seleccionado"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurar menú</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* --- ÁREA DE TRABAJO: EDITOR (IZQUIERDA) + TABLA WORD (DERECHA) --- */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* COLUMNA IZQUIERDA: EDITOR DE CANTIDADES Y ALIMENTOS */}
          <div className="xl:col-span-6 space-y-4">
            <div className="flex items-center justify-between px-1">
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-800">
                  3. Revisar o Editar Gramaje (GR) y Volumen (CC)
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Cantidades estándar precargadas y 100% editables. Puedes ajustar horarios, alimentos o agregar suplementos (ej. Pediasure, Ensure).
                </p>
              </div>
            </div>

            {sections.map((section) => {
              const isSnack =
                section.key === 'colacion_am' || section.key === 'colacion_pm';
              return (
                <div
                  key={section.key}
                  className={`bg-white rounded-3xl border transition-all overflow-hidden ${
                    section.enabled
                      ? 'border-slate-200 shadow-sm'
                      : 'border-slate-200/70 opacity-60 bg-slate-50'
                  }`}
                >
                  {/* Cabecera del tiempo de comida */}
                  <div
                    className={`px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b ${
                      isSnack
                        ? 'bg-indigo-50/60 border-indigo-100'
                        : 'bg-purple-50/50 border-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-3 py-1 rounded-xl text-[11px] font-black uppercase tracking-wider ${
                          isSnack
                            ? 'bg-indigo-600 text-white'
                            : 'bg-purple-700 text-white'
                        }`}
                      >
                        {section.label}
                      </span>

                      <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-slate-200">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <input
                          type="text"
                          value={section.time}
                          onChange={(e) =>
                            handleUpdateTime(section.key, e.target.value)
                          }
                          placeholder="8:00"
                          className="w-14 text-xs font-bold text-slate-700 text-center focus:outline-none bg-transparent"
                          aria-label={`Horario ${section.label}`}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleSection(section.key)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer border ${
                        section.enabled
                          ? 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          : 'bg-slate-200 text-slate-700 border-slate-300 hover:bg-slate-300'
                      }`}
                      title={
                        section.enabled
                          ? 'Ocultar este tiempo de comida en la tabla'
                          : 'Incluir este tiempo de comida en la tabla'
                      }
                    >
                      {section.enabled ? (
                        <>
                          <Eye className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Visible</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                          <span>Oculto</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Lista de alimentos del tiempo de comida */}
                  {section.enabled && (
                    <div className="p-4 sm:p-5 space-y-2.5">
                      {section.items.map((item, idx) => (
                        <div
                          key={item.id}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50/70 p-2 rounded-2xl border border-slate-100"
                        >
                          {/* Nombre del alimento */}
                          <div className="sm:col-span-6">
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) =>
                                handleUpdateItem(
                                  section.key,
                                  item.id,
                                  'name',
                                  e.target.value
                                )
                              }
                              placeholder={`Alimento ${idx + 1} (ej. Pediasure, Sopa...)`}
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400"
                            />
                          </div>

                          {/* Cantidad + botones rápidos CC / GR */}
                          <div className="sm:col-span-5 flex items-center gap-1.5">
                            <input
                              type="text"
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateItem(
                                  section.key,
                                  item.id,
                                  'quantity',
                                  e.target.value
                                )
                              }
                              placeholder={
                                item.suggestedUnit === 'CC'
                                  ? 'Ej: 200 CC'
                                  : item.suggestedUnit === 'GR'
                                  ? 'Ej: 100 GR'
                                  : item.suggestedUnit === 'UNID'
                                  ? 'Ej: 2 UNID'
                                  : 'Ej: 100 GR / CC'
                              }
                              className="w-full min-w-0 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 text-center focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleApplyUnitSuffix(section.key, item.id, 'CC')
                              }
                              className="px-2 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[10px] font-black transition-colors cursor-pointer shrink-0"
                              title="Agregar unidad CC"
                            >
                              CC
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleApplyUnitSuffix(section.key, item.id, 'GR')
                              }
                              className="px-2 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-black transition-colors cursor-pointer shrink-0"
                              title="Agregar unidad GR"
                            >
                              GR
                            </button>
                          </div>

                          {/* Eliminar fila */}
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveItem(section.key, item.id)
                              }
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer border-none bg-transparent"
                              title="Quitar este alimento"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => handleAddItem(section.key)}
                        className="w-full py-2 rounded-xl border border-dashed border-slate-300 hover:border-purple-400 hover:bg-purple-50/40 text-slate-500 hover:text-purple-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer bg-transparent"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar alimento o suplemento a {section.label}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Opción discreta para agregar colaciones si el régimen no las trae por defecto */}
            {missingSnackSlots.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {missingSnackSlots.map((slotKey) => (
                  <button
                    key={slotKey}
                    type="button"
                    onClick={() => handleAddOptionalSnack(slotKey)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white hover:bg-indigo-50 text-indigo-700 border border-dashed border-indigo-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar {MEAL_SLOT_META[slotKey].label} extra</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* COLUMNA DERECHA: VISTA PREVIA EXACTA PARA WORD + BOTÓN COPIAR */}
          <div className="xl:col-span-6 xl:sticky xl:top-6 space-y-4">
            <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
              {/* Barra de acciones de copiado */}
              <div className="bg-gradient-to-r from-slate-800 to-purple-900 px-5 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-purple-300" />
                    <h2 className="text-sm font-black uppercase tracking-wider">
                      Vista Previa · Formato Word
                    </h2>
                  </div>
                  <p className="text-[11px] text-purple-100/80 font-medium mt-0.5">
                    {activeRegime.name} · Menú Día {selectedDay}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPlainText}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-bold transition-all cursor-pointer"
                    title="Copiar en formato texto tabulado"
                  >
                    {copiedPlain ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Texto</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyForWord}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer border-none ${
                      copiedWord
                        ? 'bg-emerald-500 text-white'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white hover:scale-[1.02] active:scale-95'
                    }`}
                    title="Copia la tabla con bordes y alineación exacta lista para pegar en Microsoft Word"
                  >
                    {copiedWord ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>¡Tabla Copiada!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar Tabla para Word</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Hoja blanca simulando documento de Word */}
              <div className="p-4 sm:p-6 bg-slate-100/70">
                <div className="bg-white rounded-xl border border-slate-300 shadow-sm p-4 sm:p-6 overflow-x-auto">
                  {activeSections.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-sm font-semibold">
                      Activa al menos un tiempo de comida para generar la tabla.
                    </div>
                  ) : (
                    <table
                      className="w-full border-collapse text-black"
                      style={{
                        fontFamily: 'Calibri, Arial, sans-serif',
                        fontSize: '14px',
                      }}
                    >
                      <thead>
                        <tr>
                          <th className="border border-black px-3 py-2.5 text-center font-bold w-[19%]">
                            SERVICIO
                          </th>
                          <th className="border border-black px-3 py-2.5 text-center font-bold w-[14%]">
                            HORARIO
                          </th>
                          <th className="border border-black px-3 py-2.5 text-center font-bold w-[47%]">
                            ALIMENTOS
                          </th>
                          <th className="border border-black px-3 py-2.5 text-center font-bold w-[20%]">
                            CANTIDAD
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeSections.map((sec) => {
                          const validItems = sec.items.filter(
                            (i) =>
                              i.name.trim() !== '' || i.quantity.trim() !== ''
                          );
                          return (
                            <tr key={sec.key}>
                              <td className="border border-black px-3 py-3 text-center align-middle font-bold">
                                {sec.label}
                              </td>
                              <td className="border border-black px-3 py-3 text-center align-middle">
                                {sec.time.trim()}
                              </td>
                              <td className="border border-black px-3 py-3 text-center align-middle leading-snug">
                                {validItems.map((item) => (
                                  <div key={item.id}>
                                    {formatCellText(item.name) || '\u00A0'}
                                  </div>
                                ))}
                              </td>
                              <td className="border border-black px-3 py-3 text-center align-middle leading-snug">
                                {validItems.map((item) => (
                                  <div key={item.id}>
                                    {item.quantity.trim() ? (
                                      formatCellText(item.quantity)
                                    ) : (
                                      <span className="text-slate-300 select-none">
                                        —
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 font-medium text-center mt-3">
                  Haz clic en <strong className="text-slate-700">Copiar Tabla para Word</strong> y luego presiona{' '}
                  <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[10px] font-bold text-slate-700">
                    Ctrl + V
                  </kbd>{' '}
                  en Microsoft Word. Las líneas sin cantidad se pegan en blanco para mantener la alineación.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
