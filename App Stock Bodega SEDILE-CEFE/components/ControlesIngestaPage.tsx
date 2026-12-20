import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Baby,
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
  GripVertical,
  Plus,
  RotateCcw,
  Table2,
  Trash2,
  Users,
  Utensils,
} from 'lucide-react';
import { LOGO_DATA_URL } from '../services/logoData';
import { ToastType } from './Toast';
import {
  INGESTA_REGIMES,
  IngestaSection,
  MEAL_SLOT_META,
  MEAL_SLOT_ORDER,
  MealSlotKey,
  SuggestedUnit,
  getDayMenu,
  getRegimeById,
  getRegimesBySection,
} from '../services/ingestaMenus';

interface EditableFoodItem {
  id: string;
  name: string;
  quantity: string;
  category: string;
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

type PreviewFormatMode = 'pauta_sic' | 'tabla';

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const createItemId = (prefix: string, idx: number) =>
  `${prefix}-${idx}-${Math.random().toString(36).slice(2, 7)}`;

const getTodayFormatted = (): string => {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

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
        category: tpl.category || '',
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
  const [activeSection, setActiveSection] = useState<IngestaSection>('adultos');
  const [selectedRegimeId, setSelectedRegimeId] = useState<string>(
    getRegimesBySection('adultos')[0]?.id || INGESTA_REGIMES[0].id
  );
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [uppercaseOutput, setUppercaseOutput] = useState<boolean>(true);
  const [previewMode, setPreviewMode] = useState<PreviewFormatMode>('pauta_sic');

  // Datos opcionales del paciente para encabezado Pauta SIC
  const [sicFecha, setSicFecha] = useState<string>(() => getTodayFormatted());
  const [sicNombre, setSicNombre] = useState<string>('');
  const [sicCama, setSicCama] = useState<string>('');

  const [sections, setSections] = useState<EditableMealSection[]>(() =>
    buildSectionsFromRegimeDay(
      getRegimesBySection('adultos')[0]?.id || INGESTA_REGIMES[0].id,
      1
    )
  );
  const [copiedSic, setCopiedSic] = useState<boolean>(false);
  const [copiedTable, setCopiedTable] = useState<boolean>(false);
  const previewPanelRef = useRef<HTMLDivElement | null>(null);
  const mealListRefs = useRef<Partial<Record<MealSlotKey, HTMLDivElement | null>>>({});
  const dragStateRef = useRef<{ slotKey: MealSlotKey; itemId: string } | null>(null);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);

  const sectionRegimes = useMemo(
    () => getRegimesBySection(activeSection),
    [activeSection]
  );

  const adultosCount = useMemo(
    () => getRegimesBySection('adultos').length,
    []
  );
  const pediatriaCount = useMemo(
    () => getRegimesBySection('pediatria').length,
    []
  );

  // Cuando cambia la sección (Adultos / Pediatría), selecciona el primer régimen disponible de esa sección
  useEffect(() => {
    if (sectionRegimes.length > 0) {
      const stillExists = sectionRegimes.some((r) => r.id === selectedRegimeId);
      if (!stillExists) {
        setSelectedRegimeId(sectionRegimes[0].id);
      }
    }
  }, [activeSection, sectionRegimes, selectedRegimeId]);

  const activeRegime = useMemo(
    () =>
      sectionRegimes.find((r) => r.id === selectedRegimeId) ||
      sectionRegimes[0] ||
      null,
    [sectionRegimes, selectedRegimeId]
  );

  // Recarga la minuta oficial cuando cambia el régimen o el día (1-15)
  useEffect(() => {
    if (activeRegime) {
      setSections(buildSectionsFromRegimeDay(activeRegime.id, selectedDay));
    } else {
      setSections([]);
    }
  }, [activeRegime, selectedDay]);

  const activeSections = useMemo(
    () =>
      sections.filter(
        (sec) =>
          sec.enabled &&
          sec.items.some(
            (item) => item.name.trim() !== '' || item.quantity.trim() !== ''
          )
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
    return uppercaseOutput ? clean.toUpperCase() : clean;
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
                  category: '',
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

  // --- Reordenar alimentos manteniendo presionado y arrastrando (mouse y táctil) ---
  const handleReorderItem = (
    slotKey: MealSlotKey,
    draggedId: string,
    targetId: string
  ) => {
    if (draggedId === targetId) return;
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.key !== slotKey) return sec;
        const fromIdx = sec.items.findIndex((i) => i.id === draggedId);
        const toIdx = sec.items.findIndex((i) => i.id === targetId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return sec;
        const updated = [...sec.items];
        const [moved] = updated.splice(fromIdx, 1);
        updated.splice(toIdx, 0, moved);
        return { ...sec, items: updated };
      })
    );
  };

  const handleStartDragItem = (
    e: React.PointerEvent,
    slotKey: MealSlotKey,
    itemId: string
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    dragStateRef.current = { slotKey, itemId };
    setDraggingItemId(itemId);

    const handlePointerMove = (ev: PointerEvent) => {
      const active = dragStateRef.current;
      if (!active) return;
      const listEl = mealListRefs.current[active.slotKey];
      if (!listEl) return;

      const rowEls = Array.from(
        listEl.querySelectorAll<HTMLElement>('[data-drag-item-id]')
      );
      if (rowEls.length <= 1) return;

      let targetEl: HTMLElement | null = null;
      for (const el of rowEls) {
        const rect = el.getBoundingClientRect();
        if (ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
          targetEl = el;
          break;
        }
      }

      if (!targetEl) {
        const firstRect = rowEls[0].getBoundingClientRect();
        const lastRect = rowEls[rowEls.length - 1].getBoundingClientRect();
        if (ev.clientY < firstRect.top) {
          targetEl = rowEls[0];
        } else if (ev.clientY > lastRect.bottom) {
          targetEl = rowEls[rowEls.length - 1];
        }
      }

      const targetId = targetEl?.getAttribute('data-drag-item-id');
      if (targetId && targetId !== active.itemId) {
        handleReorderItem(active.slotKey, active.itemId, targetId);
      }
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
      setDraggingItemId(null);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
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
          category: meta.label,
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
    showToast(
      'Cantidades limpiadas. Los alimentos del menú se mantienen.',
      'success'
    );
  };

  const handleResetDayMenu = () => {
    if (!activeRegime) return;
    setSections(buildSectionsFromRegimeDay(activeRegime.id, selectedDay));
    showToast(
      `Menú del Día ${selectedDay} (${activeRegime.name}) restaurado.`,
      'success'
    );
  };

  // --- FORMATO 1: PAUTA SIC (texto estructurado idéntico al formato clínico) ---
  const buildPautaSicText = (): string => {
    const fechaTxt = sicFecha.trim() || getTodayFormatted();
    const nombreTxt = sicNombre.trim() ? ` ${formatCellText(sicNombre)}` : '';
    const camaTxt = sicCama.trim() ? ` ${formatCellText(sicCama)}` : '';

    const blocks: string[] = [
      'PAUTA SIC',
      `FECHA: ${fechaTxt}\nNOMBRE:${nombreTxt}\nCAMA:${camaTxt}`,
    ];

    activeSections.forEach((sec) => {
      const validItems = sec.items.filter(
        (i) => i.name.trim() !== '' || i.quantity.trim() !== ''
      );
      const itemLines = validItems.map((item) => {
        const nameText = formatCellText(item.name);
        const qtyText = formatCellText(item.quantity);
        const isPostre = item.category.toLowerCase() === 'postre';
        const prefix = isPostre && !/^postre\s*:/i.test(nameText) ? 'POSTRE: ' : '';
        return `${prefix}${nameText}${qtyText ? ` ${qtyText}` : ''}`.trim();
      });

      blocks.push(`${sec.label}\n\n${itemLines.join('\n')}`);
    });

    return blocks.join('\n\n');
  };

  const pautaSicPreviewText = useMemo(
    () => buildPautaSicText(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSections, sicFecha, sicNombre, sicCama, uppercaseOutput]
  );

  // --- FORMATO 2: TABLA HTML PARA MICROSOFT WORD ---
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

  const buildTabTablePlainText = (): string => {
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

  // --- COPIAR EN FORMATO PAUTA SIC ---
  const handleCopyPautaSic = async () => {
    if (activeSections.length === 0) {
      showToast('No hay tiempos de comida activos para copiar.', 'error');
      return;
    }

    const sicText = buildPautaSicText();
    let copied = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(sicText);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = sicText;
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
      setCopiedSic(true);
      setTimeout(() => setCopiedSic(false), 2600);
      showToast(
        '¡Pauta SIC copiada! Pégala con Ctrl + V en Word o ficha clínica.',
        'success'
      );
    } else {
      showToast('No se pudo copiar la Pauta SIC automáticamente.', 'error');
    }
  };

  // --- COPIAR EN FORMATO TABLA (Word) ---
  const handleCopyForWordTable = async () => {
    if (activeSections.length === 0) {
      showToast('No hay tiempos de comida activos para copiar.', 'error');
      return;
    }

    const htmlTable = buildWordTableHtml();
    const plainText = buildTabTablePlainText();
    let copied = false;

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
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 2600);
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
                Minutas Hospitalarias · Formato Pauta SIC y Tabla Word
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
      <main className="flex-1 max-w-7xl 2xl:max-w-[96vw] w-full mx-auto px-4 pt-6 pb-24 lg:pb-8 sm:px-6 lg:px-8 space-y-6">
        {/* --- SELECTOR DE SECCIÓN: SECCIÓN ADULTOS / SECCIÓN PEDIATRÍA --- */}
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
          <button
            type="button"
            onClick={() => setActiveSection('adultos')}
            className={`flex items-center gap-2.5 px-5 py-3 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all cursor-pointer border ${
              activeSection === 'adultos'
                ? 'bg-gradient-to-r from-purple-700 to-indigo-700 text-white border-purple-700 shadow-md'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-purple-50 hover:text-purple-700'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>Sección Adultos</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeSection === 'adultos'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {adultosCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('pediatria')}
            className={`flex items-center gap-2.5 px-5 py-3 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all cursor-pointer border ${
              activeSection === 'pediatria'
                ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white border-teal-600 shadow-md'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-teal-50 hover:text-teal-700'
            }`}
          >
            <Baby className="w-4 h-4 shrink-0" />
            <span>Sección Pediatría</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeSection === 'pediatria'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {pediatriaCount}
            </span>
          </button>
        </div>

        {/* --- ESTADO VACÍO SI LA SECCIÓN AÚN NO TIENE REGÍMENES CARGADOS (ej. Pediatría) --- */}
        {!activeRegime ? (
          <section className="bg-white rounded-3xl shadow-sm border border-slate-200 p-10 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-teal-50 text-teal-600 border border-teal-100 flex items-center justify-center mx-auto">
              <Baby className="w-8 h-8" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h2 className="text-lg font-black text-slate-800">
                Sección Pediatría en preparación
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed">
                Esta sección está lista para recibir las minutas hospitalarias pediátricas. Apenas se carguen, aparecerán aquí automáticamente con los formatos Pauta SIC y Tabla Word.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('adultos')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer border-none shadow-sm"
            >
              <Users className="w-4 h-4" />
              <span>Ir a Sección Adultos ({adultosCount} regímenes)</span>
            </button>
          </section>
        ) : (
          <>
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
                    <span>
                      1. Seleccionar Régimen ({activeSection === 'adultos' ? 'Adultos' : 'Pediatría'})
                    </span>
                  </label>
                  <select
                    id="ingesta-regime-select"
                    value={activeRegime.id}
                    onChange={(e) => setSelectedRegimeId(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/25 focus:border-purple-400 transition-all cursor-pointer"
                  >
                    {sectionRegimes.map((regime) => (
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
                      {activeRegime.hasColacionAM
                        ? '✓ Con Colación AM'
                        : 'Sin Colación AM'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                        activeRegime.hasColacionPM
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {activeRegime.hasColacionPM
                        ? '✓ Con Colación PM'
                        : 'Sin Colación PM'}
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
                        checked={uppercaseOutput}
                        onChange={(e) => setUppercaseOutput(e.target.checked)}
                        className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
                      />
                      <span>Texto en MAYÚSCULAS</span>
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
                        title="Restaura los alimentos y cantidades oficiales del menú seleccionado"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restaurar menú</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* --- ÁREA DE TRABAJO: EDITOR (IZQUIERDA) + SALIDA PAUTA SIC / TABLA (DERECHA FIJA) --- */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* COLUMNA IZQUIERDA: EDITOR DE CANTIDADES Y ALIMENTOS */}
              <div className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-wider text-slate-800">
                      3. Revisar o Editar Gramaje (GR) y Volumen (CC)
                    </h2>
                    <p className="text-xs text-slate-500 font-medium">
                      Cantidades estándar precargadas y 100% editables. Ajusta horarios, alimentos o agrega suplementos (ej. Pediasure, Ensure).
                    </p>
                  </div>
                </div>

                {sections.map((section) => {
                  const isSnack =
                    section.key === 'colacion_am' ||
                    section.key === 'colacion_pm';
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
                              ? 'Ocultar este tiempo de comida'
                              : 'Incluir este tiempo de comida'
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
                        <div
                          ref={(el) => {
                            mealListRefs.current[section.key] = el;
                          }}
                          className="p-4 sm:p-5 space-y-2.5"
                        >
                          {section.items.map((item, idx) => {
                            const isDragging = draggingItemId === item.id;
                            return (
                              <div
                                key={item.id}
                                data-drag-item-id={item.id}
                                onPointerDown={(e) => {
                                  if (
                                    !(e.target as HTMLElement).closest(
                                      'input, button, textarea, select'
                                    )
                                  ) {
                                    handleStartDragItem(e, section.key, item.id);
                                  }
                                }}
                                className={`grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-2xl border transition-all ${
                                  isDragging
                                    ? 'bg-purple-50 border-purple-400 ring-2 ring-purple-400/50 shadow-md scale-[1.01] relative z-10 select-none cursor-grabbing'
                                    : 'bg-slate-50/70 border-slate-100 hover:border-slate-200'
                                }`}
                              >
                                {/* Agarradera para mover + Nombre del alimento */}
                                <div className="sm:col-span-6 flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onPointerDown={(e) =>
                                      handleStartDragItem(e, section.key, item.id)
                                    }
                                    className={`p-1.5 rounded-lg touch-none shrink-0 border-none bg-transparent transition-colors ${
                                      isDragging
                                        ? 'text-purple-700 cursor-grabbing'
                                        : 'text-slate-400 hover:text-purple-600 hover:bg-purple-50 cursor-grab'
                                    }`}
                                    title="Mantén presionado y arrastra para mover arriba o abajo"
                                    aria-label="Reordenar alimento"
                                  >
                                    <GripVertical className="w-4 h-4" />
                                  </button>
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
                                    className="w-full min-w-0 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400"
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
                                    handleApplyUnitSuffix(
                                      section.key,
                                      item.id,
                                      'CC'
                                    )
                                  }
                                  className="px-2 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[10px] font-black transition-colors cursor-pointer shrink-0"
                                  title="Agregar unidad CC"
                                >
                                  CC
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleApplyUnitSuffix(
                                      section.key,
                                      item.id,
                                      'GR'
                                    )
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
                          );
                          })}

                          <button
                            type="button"
                            onClick={() => handleAddItem(section.key)}
                            className="w-full py-2 rounded-xl border border-dashed border-slate-300 hover:border-purple-400 hover:bg-purple-50/40 text-slate-500 hover:text-purple-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer bg-transparent"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              Agregar alimento o suplemento a {section.label}
                            </span>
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
                        <span>
                          Agregar {MEAL_SLOT_META[slotKey].label} extra
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* COLUMNA DERECHA: VISTA PREVIA (PAUTA SIC / TABLA) FIJA AL ALTO DE PANTALLA */}
              <div
                ref={previewPanelRef}
                className="lg:col-span-6 lg:sticky lg:top-4 scroll-mt-4"
              >
                <div className="bg-white rounded-3xl shadow-md border border-slate-200 overflow-hidden flex flex-col lg:max-h-[calc(100vh-2rem)]">
                  {/* Cabecera con ambos botones de copiado siempre visibles */}
                  <div className="bg-gradient-to-r from-slate-800 to-purple-900 px-4 sm:px-5 py-3.5 text-white space-y-2.5 shrink-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-purple-300" />
                          <h2 className="text-sm font-black uppercase tracking-wider">
                            Generar y Copiar Control de Ingesta
                          </h2>
                        </div>
                        <p className="text-[11px] text-purple-100/80 font-medium mt-0.5">
                          {activeRegime.name} · Menú Día {selectedDay}
                        </p>
                      </div>

                      {/* Pestañas de vista previa */}
                      <div className="flex bg-slate-900/50 p-1 rounded-xl border border-white/15">
                        <button
                          type="button"
                          onClick={() => setPreviewMode('pauta_sic')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border-none ${
                            previewMode === 'pauta_sic'
                              ? 'bg-emerald-500 text-white shadow-sm'
                              : 'bg-transparent text-slate-300 hover:text-white'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Pauta SIC</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode('tabla')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border-none ${
                            previewMode === 'tabla'
                              ? 'bg-purple-500 text-white shadow-sm'
                              : 'bg-transparent text-slate-300 hover:text-white'
                          }`}
                        >
                          <Table2 className="w-3.5 h-3.5" />
                          <span>Tabla Word</span>
                        </button>
                      </div>
                    </div>

                    {/* Dos botones principales de copiado */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleCopyPautaSic}
                        className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer border-none ${
                          copiedSic
                            ? 'bg-emerald-500 text-white'
                            : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white hover:scale-[1.01] active:scale-95'
                        }`}
                        title="Copiar en formato Pauta SIC listo para pegar"
                      >
                        {copiedSic ? (
                          <>
                            <Check className="w-4 h-4 shrink-0" />
                            <span>¡Pauta SIC Copiada!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 shrink-0" />
                            <span>Copiar en formato Pauta SIC</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyForWordTable}
                        className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer border ${
                          copiedTable
                            ? 'bg-purple-500 text-white border-purple-400'
                            : 'bg-white/15 hover:bg-white/25 text-white border-white/25 hover:scale-[1.01] active:scale-95'
                        }`}
                        title="Copiar en formato Tabla con bordes para Microsoft Word"
                      >
                        {copiedTable ? (
                          <>
                            <Check className="w-4 h-4 shrink-0" />
                            <span>¡Tabla Copiada!</span>
                          </>
                        ) : (
                          <>
                            <Table2 className="w-4 h-4 shrink-0" />
                            <span>Copiar en formato Tabla</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Cuerpo de la Vista Previa (scrolleable internamente en PC/notebook) */}
                  <div className="p-3.5 sm:p-4 bg-slate-100/70 space-y-3 flex-1 min-h-0 overflow-y-auto">
                    {/* Campos opcionales del encabezado Pauta SIC */}
                    {previewMode === 'pauta_sic' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white p-3 rounded-2xl border border-slate-200">
                        <div>
                          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
                            Fecha (Pauta SIC)
                          </label>
                          <input
                            type="text"
                            value={sicFecha}
                            onChange={(e) => setSicFecha(e.target.value)}
                            placeholder="DD/MM/AAAA"
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
                            Nombre (Opcional)
                          </label>
                          <input
                            type="text"
                            value={sicNombre}
                            onChange={(e) => setSicNombre(e.target.value)}
                            placeholder="Ej: Juan Pérez"
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
                            Cama (Opcional)
                          </label>
                          <input
                            type="text"
                            value={sicCama}
                            onChange={(e) => setSicCama(e.target.value)}
                            placeholder="Ej: 402-A"
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>
                      </div>
                    )}

                    {/* Hoja blanca de vista previa */}
                    <div className="bg-white rounded-xl border border-slate-300 shadow-sm p-4 sm:p-5 overflow-x-auto">
                      {activeSections.length === 0 ? (
                        <div className="py-12 text-center text-slate-400 text-sm font-semibold">
                          Activa al menos un tiempo de comida para generar el control de ingesta.
                        </div>
                      ) : previewMode === 'pauta_sic' ? (
                        <pre
                          className="whitespace-pre-wrap text-[12.5px] leading-snug text-black m-0 select-text"
                          style={{
                            fontFamily: 'Calibri, Arial, sans-serif',
                          }}
                        >
                          {pautaSicPreviewText}
                        </pre>
                      ) : (
                        <table
                          className="w-full border-collapse text-black"
                          style={{
                            fontFamily: 'Calibri, Arial, sans-serif',
                            fontSize: '13px',
                          }}
                        >
                          <thead>
                            <tr>
                              <th className="border border-black px-2.5 py-2 text-center font-bold w-[19%]">
                                SERVICIO
                              </th>
                              <th className="border border-black px-2.5 py-2 text-center font-bold w-[14%]">
                                HORARIO
                              </th>
                              <th className="border border-black px-2.5 py-2 text-center font-bold w-[47%]">
                                ALIMENTOS
                              </th>
                              <th className="border border-black px-2.5 py-2 text-center font-bold w-[20%]">
                                CANTIDAD
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeSections.map((sec) => {
                              const validItems = sec.items.filter(
                                (i) =>
                                  i.name.trim() !== '' ||
                                  i.quantity.trim() !== ''
                              );
                              return (
                                <tr key={sec.key}>
                                  <td className="border border-black px-2.5 py-2 text-center align-middle font-bold">
                                    {sec.label}
                                  </td>
                                  <td className="border border-black px-2.5 py-2 text-center align-middle">
                                    {sec.time.trim()}
                                  </td>
                                  <td className="border border-black px-2.5 py-2 text-center align-middle leading-snug">
                                    {validItems.map((item) => (
                                      <div key={item.id}>
                                        {formatCellText(item.name) || '\u00A0'}
                                      </div>
                                    ))}
                                  </td>
                                  <td className="border border-black px-2.5 py-2 text-center align-middle leading-snug">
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

                    <p className="text-[11px] text-slate-500 font-medium text-center">
                      Usa{' '}
                      <strong className="text-emerald-700">
                        Copiar en formato Pauta SIC
                      </strong>{' '}
                      para texto clínico o{' '}
                      <strong className="text-purple-700">
                        Copiar en formato Tabla
                      </strong>{' '}
                      para pegar como tabla con bordes en Word (
                      <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[10px] font-bold text-slate-700">
                        Ctrl + V
                      </kbd>
                      ).
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* --- BARRA INFERIOR FIJA PARA CELULAR / PANTALLAS CHICAS (<1024px) --- */}
      {activeRegime && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] px-3 py-2.5 pb-safe">
          <div className="max-w-xl mx-auto grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleCopyPautaSic}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-black uppercase tracking-wide border-none cursor-pointer transition-all ${
                copiedSic
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-sm'
              }`}
            >
              {copiedSic ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span>Pauta SIC</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyForWordTable}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-black uppercase tracking-wide border-none cursor-pointer transition-all ${
                copiedTable
                  ? 'bg-purple-700 text-white'
                  : 'bg-gradient-to-r from-purple-600 to-indigo-700 text-white shadow-sm'
              }`}
            >
              {copiedTable ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Copiada</span>
                </>
              ) : (
                <>
                  <Table2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tabla</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                previewPanelRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-black uppercase tracking-wide bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer transition-all"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Vista previa</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
