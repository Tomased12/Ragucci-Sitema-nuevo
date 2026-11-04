import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Order, ProductItem } from '../../types';
import { formatDate, getTodayString, formatLocalDate } from '../../utils/formatters';
import { 
  ClipboardList, 
  Search, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  MessageCircle, 
  ExternalLink, 
  CheckCheck,
  Edit3,
  Check,
  StickyNote,
  AlertTriangle,
  PackageCheck,
  XCircle,
  Layers
} from 'lucide-react';

interface GarmentTask {
  id: string; // unique key for task
  orderId: string;
  orderDate: string;
  client: string;
  phone?: string;
  deliveryDate?: string;
  productIndex: number;
  taskType: 'tela' | 'forreria';
  product: ProductItem;
  garmentDesc: string;
  insumoLabel: string;
  color?: string;
  fabricCode?: string;
  provider: string;
  catalogo?: string;
  status: string;
  taskNote?: string;
  orderedDate?: string;
  postponeDate?: string;
  daysSinceOrdered: number;
  isDelayedOver15Days: boolean;
  isPostponedActive: boolean;
  isPostponedExpired: boolean;
  isAlertActive: boolean;
  cost: number;
  order: Order;
}

export const TareasDashboard: React.FC = () => {
  const { orders, saveOrderData, setEditingOrderId, setActiveTab } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'pending_and_delayed' | 'pending_only' | 'delayed_only' | 'postponed_only' | 'in_transit_only' | 'all'>('pending_and_delayed');
  const [filterInsumo, setFilterInsumo] = useState<'all' | 'tela' | 'forreria'>('all');
  const [filterProvider, setFilterProvider] = useState<string>('all');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Local state for inline notes
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const [activeNoteKey, setActiveNoteKey] = useState<string | null>(null);

  // Postpone Popover state
  const [postponeModalTask, setPostponeModalTask] = useState<GarmentTask | null>(null);
  const [customPostponeDate, setCustomPostponeDate] = useState<string>('');

  const todayStr = useMemo(() => getTodayString(), []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Helper to determine if a garment requires fabric
  const isFabricApplicable = (p: ProductItem, orderOrigin?: string): boolean => {
    if (p.costs?.noTelas) return false;
    if (orderOrigin && (orderOrigin.includes('Tienda Nube') || orderOrigin.includes('RTW'))) return false;
    const desc = (p.description || '').toUpperCase();
    const isRTW = desc.includes('RTW') || desc.includes('TERMINADO');
    const isArreglo = desc.includes('ARREGLO');
    if (isRTW || isArreglo) return false;
    return true;
  };

  // Helper to determine if a garment requires forreria
  const isForreriaApplicable = (p: ProductItem, orderOrigin?: string): boolean => {
    if (p.costs?.noForreria) return false;
    if (orderOrigin && (orderOrigin.includes('Tienda Nube') || orderOrigin.includes('RTW'))) return false;
    const desc = (p.description || '').toUpperCase();
    const isRTW = desc.includes('RTW') || desc.includes('TERMINADO');
    const isArreglo = desc.includes('ARREGLO');
    if (isRTW || isArreglo) return false;
    const isApplicableGarment = /SACO|AMBO|SOBRETODO|SMOKING|TRAJE|CHALECO|TAPADO/.test(desc);
    return isApplicableGarment || (Boolean(p.costs?.forreria) && p.costs.forreria > 0);
  };

  // Helper to calculate days since fabric/forreria was ordered
  const getDaysSinceOrdered = (fechaPedida?: string, orderDate?: string): number => {
    const dateToUse = fechaPedida || orderDate;
    if (!dateToUse) return 0;
    try {
      const d = new Date(dateToUse + 'T12:00:00');
      const diffMs = Date.now() - d.getTime();
      return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    } catch {
      return 0;
    }
  };

  // Build all garment tasks (Telas + Forrerías) from active orders
  const allTasks = useMemo(() => {
    const list: GarmentTask[] = [];

    orders.forEach((o) => {
      const isDelivered = o.status === '🟢 Entregado';
      if (isDelivered) return;

      if (o.products && o.products.length > 0) {
        o.products.forEach((p, pIdx) => {
          const orderIdStr = o.firestoreId || o.id?.toString() || '';

          // 1. TELA TASK
          if (isFabricApplicable(p, o.origin)) {
            const pStatus = p.status || o.status || '🔴 Pendiente';
            // If already received in local or further stage, skip from active pending tasks
            const isTelaInLocalOrHigher = pStatus === '🟠 Tela en Local' || pStatus === '🟡 En Taller' || pStatus === '🔵 Prueba' || pStatus === '🟢 Entregado';

            const provider = p.proveedorTela || 'Sin Especificar';
            const fabricCode = p.redaCalc?.itemCode || p.ceruttiCalc?.codigoTela || '';
            const daysSinceOrdered = pStatus === '🟣 Tela Pedida' ? getDaysSinceOrdered(p.fechaTelaPedida, o.date) : 0;
            const isDelayedOver15Days = pStatus === '🟣 Tela Pedida' && daysSinceOrdered >= 15;
            const isPostponedActive = Boolean(p.postergarAvisoHasta && p.postergarAvisoHasta > todayStr);
            const isPostponedExpired = Boolean(p.postergarAvisoHasta && p.postergarAvisoHasta <= todayStr);
            const isAlertActive = isDelayedOver15Days && !isPostponedActive;

            // Only add if not received in local (or if user wants to see history)
            if (!isTelaInLocalOrHigher) {
              list.push({
                id: `${orderIdStr}_p${pIdx}_tela`,
                orderId: orderIdStr,
                orderDate: o.date,
                client: o.client || 'Cliente sin nombre',
                phone: o.phone,
                deliveryDate: o.deliveryDate,
                productIndex: pIdx,
                taskType: 'tela',
                product: p,
                garmentDesc: p.description || 'Prenda a Medida',
                insumoLabel: '🧵 Tela Principal',
                color: p.color,
                fabricCode,
                provider,
                catalogo: p.catalogoTela,
                status: pStatus,
                taskNote: p.taskNote || p.notes || '',
                orderedDate: p.fechaTelaPedida,
                postponeDate: p.postergarAvisoHasta,
                daysSinceOrdered,
                isDelayedOver15Days,
                isPostponedActive,
                isPostponedExpired,
                isAlertActive,
                cost: p.costs?.telas || 0,
                order: o
              });
            }
          }

          // 2. FORRERÍA TASK
          if (isForreriaApplicable(p, o.origin)) {
            const pStatus = p.status || o.status || '🔴 Pendiente';
            const isGarmentInTallerOrHigher = pStatus === '🟡 En Taller' || pStatus === '🔵 Prueba' || pStatus === '🟢 Entregado';
            const fStatus = isGarmentInTallerOrHigher ? '🟠 Forrería en Local' : (p.statusForreria || '🔴 Falta Pedir Forrería');
            const isForreriaInLocal = fStatus === '🟠 Forrería en Local' || fStatus === '🟠 En Local' || fStatus === '🟢 Entregado' || isGarmentInTallerOrHigher;

            const fProvider = 'Capetown';
            const daysSinceForreriaOrdered = fStatus === '🟣 Forrería Pedida' ? getDaysSinceOrdered(p.fechaForreriaPedida, o.date) : 0;
            const isDelayedOver15Days = fStatus === '🟣 Forrería Pedida' && daysSinceForreriaOrdered >= 15;
            const isPostponedActive = Boolean(p.postergarForreriaHasta && p.postergarForreriaHasta > todayStr);
            const isPostponedExpired = Boolean(p.postergarForreriaHasta && p.postergarForreriaHasta <= todayStr);
            const isAlertActive = isDelayedOver15Days && !isPostponedActive;

            // Only add if not received in local and garment not already in workshop
            if (!isForreriaInLocal) {
              list.push({
                id: `${orderIdStr}_p${pIdx}_forreria`,
                orderId: orderIdStr,
                orderDate: o.date,
                client: o.client || 'Cliente sin nombre',
                phone: o.phone,
                deliveryDate: o.deliveryDate,
                productIndex: pIdx,
                taskType: 'forreria',
                product: p,
                garmentDesc: p.description || 'Prenda a Medida',
                insumoLabel: '🪡 Forrería',
                color: p.colorForreria || (p.color ? `Forro p/ ${p.color}` : 'Forrería'),
                fabricCode: p.codigoForreria || '',
                provider: fProvider,
                catalogo: undefined,
                status: fStatus,
                taskNote: p.taskNoteForreria || '',
                orderedDate: p.fechaForreriaPedida,
                postponeDate: p.postergarForreriaHasta,
                daysSinceOrdered: daysSinceForreriaOrdered,
                isDelayedOver15Days,
                isPostponedActive,
                isPostponedExpired,
                isAlertActive,
                cost: p.costs?.forreria || 0,
                order: o
              });
            }
          }
        });
      }
    });

    // Sort: Active alarms and pending items first, then by order date descending
    return list.sort((a, b) => {
      if (a.isAlertActive && !b.isAlertActive) return -1;
      if (!a.isAlertActive && b.isAlertActive) return 1;
      return new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime();
    });
  }, [orders, todayStr]);

  // Sync editingNotes with tasks
  useEffect(() => {
    const notesMap: Record<string, string> = {};
    allTasks.forEach(t => {
      notesMap[t.id] = t.taskNote || '';
    });
    setEditingNotes(prev => ({ ...notesMap, ...prev }));
  }, [allTasks]);

  // Status update handler for individual task (Tela or Forreria)
  const handleUpdateProductStatus = async (task: GarmentTask, newStatus: string) => {
    try {
      const updatedProducts = (task.order.products || []).map((p, idx) => {
        if (idx === task.productIndex) {
          const updatedItem: ProductItem = { ...p };

          if (task.taskType === 'tela') {
            updatedItem.status = newStatus;
            if (newStatus === '🟣 Tela Pedida') {
              updatedItem.fechaTelaPedida = p.fechaTelaPedida || todayStr;
            } else if (newStatus === '🟠 Tela en Local') {
              updatedItem.fechaTelaEnLocal = todayStr;
              updatedItem.postergarAvisoHasta = undefined;
            } else if (newStatus === '🟡 En Taller' || newStatus === '🔵 Prueba' || newStatus === '🟢 Entregado') {
              // Unify forreria with garment once in workshop or delivered
              updatedItem.statusForreria = '🟠 Forrería en Local';
              updatedItem.fechaForreriaEnLocal = updatedItem.fechaForreriaEnLocal || todayStr;
              updatedItem.postergarForreriaHasta = undefined;
            } else if (newStatus === '🔴 Pendiente') {
              updatedItem.fechaTelaPedida = undefined;
              updatedItem.fechaTelaEnLocal = undefined;
              updatedItem.postergarAvisoHasta = undefined;
            }
          } else {
            // Forrería
            updatedItem.statusForreria = newStatus;
            if (newStatus === '🟣 Forrería Pedida') {
              updatedItem.fechaForreriaPedida = p.fechaForreriaPedida || todayStr;
            } else if (newStatus === '🟠 Forrería en Local') {
              updatedItem.fechaForreriaEnLocal = todayStr;
              updatedItem.postergarForreriaHasta = undefined;
            } else if (newStatus === '🔴 Falta Pedir Forrería' || newStatus === '🔴 Pendiente') {
              updatedItem.fechaForreriaPedida = undefined;
              updatedItem.fechaForreriaEnLocal = undefined;
              updatedItem.postergarForreriaHasta = undefined;
            }
          }

          return updatedItem;
        }
        return p;
      });

      // Update general order status if all items are done
      const allEntregado = updatedProducts.length > 0 && updatedProducts.every(p => p.status === '🟢 Entregado');
      const anyPrueba = updatedProducts.some(p => p.status === '🔵 Prueba');
      const anyInTaller = updatedProducts.some(p => p.status === '🟡 En Taller');
      const anyTelaLocal = updatedProducts.some(p => p.status === '🟠 Tela en Local');
      const anyTelaPedida = updatedProducts.some(p => p.status === '🟣 Tela Pedida');

      let generalStatus = task.order.status || '🔴 Pendiente';
      if (allEntregado) generalStatus = '🟢 Entregado';
      else if (anyPrueba) generalStatus = '🔵 Prueba';
      else if (anyInTaller) generalStatus = '🟡 En Taller';
      else if (anyTelaLocal) generalStatus = '🟠 Tela en Local';
      else if (anyTelaPedida) generalStatus = '🟣 Tela Pedida';

      const updatedOrder: Order = {
        ...task.order,
        products: updatedProducts,
        status: generalStatus
      };

      await saveOrderData(updatedOrder, task.order.firestoreId);
      showToast(`✅ ${task.client} - ${task.insumoLabel} (${task.garmentDesc}) marcado como "${newStatus}"`);
    } catch (e) {
      alert("Error al actualizar el estado del insumo.");
    }
  };

  // Postpone alarm handler
  const handlePostponeAlarm = async (task: GarmentTask, daysOrDate: number | string) => {
    let targetDateStr = '';

    if (typeof daysOrDate === 'number') {
      const target = new Date();
      target.setDate(target.getDate() + daysOrDate);
      targetDateStr = formatLocalDate(target);
    } else {
      targetDateStr = daysOrDate;
    }

    try {
      const updatedProducts = (task.order.products || []).map((p, idx) => {
        if (idx === task.productIndex) {
          if (task.taskType === 'tela') {
            return { ...p, postergarAvisoHasta: targetDateStr || undefined };
          } else {
            return { ...p, postergarForreriaHasta: targetDateStr || undefined };
          }
        }
        return p;
      });

      const updatedOrder: Order = {
        ...task.order,
        products: updatedProducts
      };

      await saveOrderData(updatedOrder, task.order.firestoreId);
      setPostponeModalTask(null);

      if (targetDateStr) {
        showToast(`⏰ Alerta postergada hasta el ${formatDate(targetDateStr)} para ${task.client}`);
      } else {
        showToast(`⏰ Postergación cancelada para ${task.client}`);
      }
    } catch (e) {
      alert("Error al postergar el aviso.");
    }
  };

  // Save Task Note handler
  const handleSaveNote = async (task: GarmentTask, noteText: string) => {
    setActiveNoteKey(null);

    // If unchanged, do nothing
    if (noteText === (task.taskNote || '')) return;

    try {
      const updatedProducts = (task.order.products || []).map((p, idx) => {
        if (idx === task.productIndex) {
          if (task.taskType === 'tela') {
            return { ...p, taskNote: noteText };
          } else {
            return { ...p, taskNoteForreria: noteText };
          }
        }
        return p;
      });

      const updatedOrder: Order = {
        ...task.order,
        products: updatedProducts
      };

      await saveOrderData(updatedOrder, task.order.firestoreId);
      showToast(`📝 Nota guardada: ${task.client} (${task.insumoLabel})`);
    } catch (e) {
      alert("Error al guardar la nota.");
    }
  };

  // KPIs
  const pendingTasksList = allTasks.filter(t => t.status.startsWith('🔴') || t.status === '🔴 Pendiente' || t.status === '🔴 Pendiente de Tela' || t.status === '🔴 Falta Pedir Forrería');
  const alertTasksList = allTasks.filter(t => t.isAlertActive);
  const postponedTasksList = allTasks.filter(t => t.isPostponedActive);
  const inTransitTasksList = allTasks.filter(t => (t.status === '🟣 Tela Pedida' || t.status === '🟣 Forrería Pedida') && !t.isDelayedOver15Days);

  const pendingCount = pendingTasksList.length;
  const alertCount = alertTasksList.length;
  const postponedCount = postponedTasksList.length;
  const inTransitCount = inTransitTasksList.length;
  const totalTasksToAttend = pendingCount + alertCount;

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    return allTasks.filter((task) => {
      const isPending = task.status.startsWith('🔴') || task.status === '🔴 Pendiente' || task.status === '🔴 Pendiente de Tela' || task.status === '🔴 Falta Pedir Forrería';
      const isAlert = task.isAlertActive;
      const isPostponed = task.isPostponedActive;
      const isInTransit = (task.status === '🟣 Tela Pedida' || task.status === '🟣 Forrería Pedida') && !task.isDelayedOver15Days;

      // 1. Status Filter
      if (filterStatus === 'pending_and_delayed') {
        if (!isPending && !isAlert) return false;
      } else if (filterStatus === 'pending_only') {
        if (!isPending) return false;
      } else if (filterStatus === 'delayed_only') {
        if (!isAlert) return false;
      } else if (filterStatus === 'postponed_only') {
        if (!isPostponed) return false;
      } else if (filterStatus === 'in_transit_only') {
        if (!isInTransit) return false;
      }

      // 2. Insumo Filter (Tela vs Forrería)
      if (filterInsumo !== 'all') {
        if (task.taskType !== filterInsumo) return false;
      }

      // 3. Provider Filter
      if (filterProvider !== 'all') {
        if (task.provider !== filterProvider) return false;
      }

      // 4. Search Term Filter
      if (searchTerm.trim()) {
        const s = searchTerm.toLowerCase();
        const note = (editingNotes[task.id] || task.taskNote || '').toLowerCase();
        const matchClient = task.client.toLowerCase().includes(s);
        const matchDesc = task.garmentDesc.toLowerCase().includes(s);
        const matchInsumo = task.insumoLabel.toLowerCase().includes(s);
        const matchProv = task.provider.toLowerCase().includes(s);
        const matchCode = (task.fabricCode || '').toLowerCase().includes(s);
        const matchColor = (task.color || '').toLowerCase().includes(s);
        const matchCat = (task.catalogo || '').toLowerCase().includes(s);
        const matchNote = note.includes(s);
        if (!matchClient && !matchDesc && !matchInsumo && !matchProv && !matchCode && !matchColor && !matchCat && !matchNote) {
          return false;
        }
      }

      return true;
    });
  }, [allTasks, filterStatus, filterInsumo, filterProvider, searchTerm, editingNotes]);

  // Unique Providers List for filter
  const uniqueProviders = useMemo(() => {
    const set = new Set<string>();
    allTasks.forEach(t => {
      if (t.provider) set.add(t.provider);
    });
    return Array.from(set).sort();
  }, [allTasks]);

  const calculateDaysAgo = (dateStr: string): string => {
    try {
      const d = new Date(dateStr + 'T12:00:00');
      const diffMs = Date.now() - d.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays === 0) return 'Hoy';
      if (diffDays === 1) return 'Ayer';
      if (diffDays > 1) return `Hace ${diffDays} días`;
      return formatDate(dateStr);
    } catch {
      return formatDate(dateStr);
    }
  };

  return (
    <div className="bg-white p-4 md:p-6 rounded-lg shadow-md border border-ragucci-border space-y-4">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-ragucci-primary text-ragucci-gold border-2 border-ragucci-gold px-4 py-2.5 rounded-xl shadow-2xl font-black text-xs flex items-center gap-2 animate-bounce">
          <CheckCheck className="w-4 h-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Postpone Modal / Popover */}
      {postponeModalTask && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-2 border-ragucci-gold rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-600" />
                <h3 className="font-extrabold text-sm uppercase text-ragucci-primary">
                  Postergar Aviso de Reclamo
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setPostponeModalTask(null)}
                className="text-gray-400 hover:text-gray-700"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-gray-600 space-y-1">
              <p>
                Cliente: <strong className="text-ragucci-primary uppercase">{postponeModalTask.client}</strong>
              </p>
              <p>
                Insumo: <strong className="text-ragucci-primary">{postponeModalTask.insumoLabel}</strong> ({postponeModalTask.garmentDesc})
              </p>
              <p>
                Proveedor: <strong className="text-blue-900">{postponeModalTask.provider}</strong>
              </p>
              <p className="text-amber-800 font-semibold text-[11px] pt-1">
                ¿El proveedor te dio una nueva fecha? Elegí cuántos días postergar para que el sistema vuelva a alertar si aún no llega al local.
              </p>
            </div>

            {/* Quick Preset Buttons */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handlePostponeAlarm(postponeModalTask, 3)}
                className="p-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl text-xs font-black text-amber-900 transition-all cursor-pointer shadow-2xs text-center"
              >
                +3 días
              </button>
              <button
                type="button"
                onClick={() => handlePostponeAlarm(postponeModalTask, 5)}
                className="p-2.5 bg-amber-100 hover:bg-amber-200 border-2 border-amber-500 rounded-xl text-xs font-black text-amber-950 transition-all cursor-pointer shadow-2xs text-center"
              >
                +5 días (Recomendado)
              </button>
              <button
                type="button"
                onClick={() => handlePostponeAlarm(postponeModalTask, 7)}
                className="p-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl text-xs font-black text-amber-900 transition-all cursor-pointer shadow-2xs text-center"
              >
                +7 días (1 sem)
              </button>
              <button
                type="button"
                onClick={() => handlePostponeAlarm(postponeModalTask, 10)}
                className="p-2.5 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-xl text-xs font-black text-gray-800 transition-all cursor-pointer shadow-2xs text-center"
              >
                +10 días
              </button>
              <button
                type="button"
                onClick={() => handlePostponeAlarm(postponeModalTask, 15)}
                className="p-2.5 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-xl text-xs font-black text-gray-800 transition-all cursor-pointer shadow-2xs text-center"
              >
                +15 días
              </button>
              {postponeModalTask.postponeDate && (
                <button
                  type="button"
                  onClick={() => handlePostponeAlarm(postponeModalTask, '')}
                  className="p-2.5 bg-red-50 hover:bg-red-100 border border-red-300 rounded-xl text-xs font-black text-red-800 transition-all cursor-pointer shadow-2xs text-center"
                >
                  Quitar postergación
                </button>
              )}
            </div>

            {/* Custom Date Input */}
            <div className="pt-2 border-t border-gray-200 space-y-2">
              <label className="block text-[11px] font-bold text-gray-700">
                O elegir fecha exacta hasta cuándo postergar:
              </label>
              <div className="flex gap-2">
                <input
                  type="date"
                  min={todayStr}
                  value={customPostponeDate}
                  onChange={(e) => setCustomPostponeDate(e.target.value)}
                  className="flex-1 p-2 border border-gray-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-ragucci-gold"
                />
                <button
                  type="button"
                  disabled={!customPostponeDate}
                  onClick={() => {
                    if (customPostponeDate) {
                      handlePostponeAlarm(postponeModalTask, customPostponeDate);
                    }
                  }}
                  className="px-4 py-2 bg-ragucci-primary hover:bg-ragucci-primary/90 text-ragucci-gold rounded-lg text-xs font-extrabold uppercase disabled:opacity-40 transition-all cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between border-b-2 border-ragucci-gold pb-3 gap-3">
        <div>
          <h2 className="text-lg md:text-xl font-extrabold uppercase text-ragucci-primary tracking-wide flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-ragucci-gold" />
            <span>Lista de Tareas (Telas & Forrerías)</span>
          </h2>
          <p className="text-xs text-gray-500 font-medium">
            Control integral de telas y forrerías pendientes por pedir, alertas de +15 días con postergación y notas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black bg-red-100 text-red-800 border border-red-300 px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-2xs">
            <AlertCircle className="w-4 h-4 text-red-600" />
            <span>{pendingCount} Falta Pedir</span>
          </span>

          {alertCount > 0 && (
            <span className="text-xs font-black bg-amber-100 text-amber-900 border border-amber-400 px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-2xs animate-pulse">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>{alertCount} Ver Estado (+15 días)</span>
            </span>
          )}

          {postponedCount > 0 && (
            <span className="text-xs font-black bg-blue-100 text-blue-900 border border-blue-300 px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-2xs">
              <Clock className="w-3.5 h-3.5 text-blue-700" />
              <span>{postponedCount} Postergadas</span>
            </span>
          )}

          {inTransitCount > 0 && (
            <span className="text-xs font-black bg-purple-100 text-purple-800 border border-purple-300 px-3 py-1.5 rounded-lg shadow-2xs">
              {inTransitCount} En Camino (&lt;15 días)
            </span>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar cliente, prenda, forrería o notas..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-ragucci-gold bg-white"
            />
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold bg-white focus:outline-none focus:border-ragucci-gold text-ragucci-primary cursor-pointer"
            >
              <option value="pending_and_delayed">
                🔥 Pendientes & Reclamos +15 días ({totalTasksToAttend})
              </option>
              <option value="pending_only">🔴 Solo Falta Pedir ({pendingCount})</option>
              <option value="delayed_only">⚠️ Solo Ver Estado (+15 días activos) ({alertCount})</option>
              <option value="postponed_only">⏰ Solo Postergadas ({postponedCount})</option>
              <option value="in_transit_only">🟣 Solo En Camino (&lt;15 días) ({inTransitCount})</option>
              <option value="all">🔍 Todas las Tareas Activas ({allTasks.length})</option>
            </select>
          </div>

          {/* Insumo Type Filter (Tela vs Forrería) */}
          <div>
            <select
              value={filterInsumo}
              onChange={(e) => setFilterInsumo(e.target.value as any)}
              className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold bg-white focus:outline-none focus:border-ragucci-gold text-ragucci-primary cursor-pointer"
            >
              <option value="all">📦 Todos los Insumos (Telas & Forrerías)</option>
              <option value="tela">🧵 Solo Telas Principales</option>
              <option value="forreria">🪡 Solo Forrerías</option>
            </select>
          </div>

          {/* Provider Filter */}
          <div>
            <select
              value={filterProvider}
              onChange={(e) => setFilterProvider(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold bg-white focus:outline-none focus:border-ragucci-gold text-ragucci-primary cursor-pointer"
            >
              <option value="all">🏢 Todos los Proveedores ({uniqueProviders.length})</option>
              {uniqueProviders.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Table */}
      {filteredTasks.length === 0 ? (
        <div className="text-center py-12 bg-gray-50/50 rounded-xl border border-dashed border-gray-300 space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <h3 className="text-sm font-black text-ragucci-primary uppercase">¡Todo al día!</h3>
          <p className="text-xs text-gray-500 font-medium max-w-md mx-auto">
            No se encontraron tareas pendientes con los filtros seleccionados.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-xs">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#1e130c] text-ragucci-gold font-extrabold uppercase text-[10.5px] tracking-wider sticky top-0 z-10">
              <tr>
                <th className="py-3 px-3.5 whitespace-nowrap">Fecha Venta</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Cliente</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Prenda & Insumo</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Proveedor</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Detalle / Color / Código</th>
                <th className="py-3 px-3.5 min-w-[220px]">Notas / Para Hacer o Preguntar</th>
                <th className="py-3 px-3.5 text-center whitespace-nowrap">Estado / Alerta</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">Acción Rápida</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {filteredTasks.map((task) => {
                const isPending = task.status.startsWith('🔴') || task.status === '🔴 Pendiente' || task.status === '🔴 Pendiente de Tela' || task.status === '🔴 Falta Pedir Forrería';
                const isAlert = task.isAlertActive;
                const isPostponed = task.isPostponedActive;
                const isPedidaNormal = (task.status === '🟣 Tela Pedida' || task.status === '🟣 Forrería Pedida') && !task.isDelayedOver15Days;
                const currentNote = editingNotes[task.id] ?? (task.taskNote || '');
                const isEditingThisNote = activeNoteKey === task.id;

                return (
                  <tr 
                    key={task.id} 
                    className={`transition-colors ${
                      isAlert 
                        ? 'bg-amber-50/70 hover:bg-amber-100/60 border-l-4 border-l-amber-500' 
                        : isPostponed
                        ? 'bg-blue-50/40 hover:bg-blue-100/40 border-l-4 border-l-blue-400'
                        : task.taskType === 'forreria'
                        ? 'bg-purple-50/20 hover:bg-purple-50/40'
                        : 'hover:bg-amber-50/30'
                    }`}
                  >
                    {/* FECHA VENTA */}
                    <td className="py-3 px-3.5 whitespace-nowrap font-medium text-gray-600 align-middle">
                      <div className="font-bold text-gray-800">{formatDate(task.orderDate)}</div>
                      <div className="text-[10px] text-gray-400 font-bold">{calculateDaysAgo(task.orderDate)}</div>
                      
                      {(task.status === '🟣 Tela Pedida' || task.status === '🟣 Forrería Pedida') && (
                        <div className="text-[9.5px] font-bold text-gray-500 mt-0.5">
                          Pedida: {formatDate(task.orderedDate || task.orderDate)} ({task.daysSinceOrdered}d)
                        </div>
                      )}

                      {isPostponed && task.postponeDate && (
                        <div className="text-[9.5px] font-black text-blue-800 bg-blue-100 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                          ⏰ Alerta postergada hasta {formatDate(task.postponeDate)}
                        </div>
                      )}
                    </td>

                    {/* CLIENTE */}
                    <td className="py-3 px-3.5 whitespace-nowrap align-middle">
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-ragucci-primary text-xs uppercase tracking-wide">
                          {task.client}
                        </span>
                        {task.phone && (
                          <a
                            href={`https://wa.me/${task.phone.replace(/\D/g, '').startsWith('549') ? task.phone.replace(/\D/g, '') : '549' + task.phone.replace(/\D/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded transition-colors cursor-pointer"
                            title="WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (task.order.firestoreId) {
                              setEditingOrderId(task.order.firestoreId);
                              setActiveTab('carga');
                            }
                          }}
                          className="p-1 text-gray-400 hover:text-ragucci-primary"
                          title="Editar orden"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {task.deliveryDate && (
                        <div className="text-[10px] text-amber-900 font-bold">
                          Entrega: {formatDate(task.deliveryDate)}
                        </div>
                      )}
                    </td>

                    {/* PRENDA & INSUMO */}
                    <td className="py-3 px-3.5 font-bold text-gray-800 align-middle whitespace-nowrap">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-ragucci-primary">{task.garmentDesc}</span>
                          {task.catalogo === 'Cerutti S130' && (
                            <span className="text-[9px] font-black bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.2 rounded">
                              🇮🇹 Cerutti S130
                            </span>
                          )}
                        </div>
                        <div>
                          <span className={`inline-flex items-center gap-1 text-[9.5px] font-black px-2 py-0.5 rounded-md border ${
                            task.taskType === 'forreria'
                              ? 'bg-purple-100 text-purple-900 border-purple-300'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}>
                            {task.insumoLabel}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* PROVEEDOR */}
                    <td className="py-3 px-3.5 font-extrabold text-blue-900 align-middle whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-900 border border-blue-200 px-2 py-1 rounded-md">
                        {task.taskType === 'forreria' ? '🪡' : '🧵'} {task.provider}
                      </span>
                    </td>

                    {/* COLOR / CÓDIGO / DETALLE */}
                    <td className="py-3 px-3.5 text-gray-700 align-middle">
                      <div>
                        {task.color && <span className="font-bold">{task.color} </span>}
                        {task.fabricCode && (
                          <span className="bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded font-mono text-[10.5px] font-bold">
                            Cód: {task.fabricCode}
                          </span>
                        )}
                        {task.product.redaCalc?.metros ? (
                          <span className="text-gray-500 font-bold text-[11px]"> ({task.product.redaCalc.metros} mt - REDA)</span>
                        ) : task.product.ceruttiCalc?.metros ? (
                          <span className="text-gray-500 font-bold text-[11px]"> ({task.product.ceruttiCalc.metros} mt)</span>
                        ) : null}
                        {!task.color && !task.fabricCode && (
                          <span className="text-gray-400 italic">Sin código cargado</span>
                        )}
                      </div>
                    </td>

                    {/* NOTAS / PARA HACER O PREGUNTAR */}
                    <td className="py-3 px-3.5 align-middle">
                      <div className="relative group">
                        {isEditingThisNote ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              autoFocus
                              placeholder="Escribir nota o consulta..."
                              value={currentNote}
                              onChange={(e) => setEditingNotes(prev => ({ ...prev, [task.id]: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleSaveNote(task, currentNote);
                                } else if (e.key === 'Escape') {
                                  setActiveNoteKey(null);
                                }
                              }}
                              onBlur={() => handleSaveNote(task, currentNote)}
                              className="w-full text-xs font-semibold p-1.5 border-2 border-ragucci-gold rounded-md bg-amber-50/50 text-ragucci-primary focus:outline-none shadow-inner"
                            />
                            <button
                              type="button"
                              onMouseDown={() => handleSaveNote(task, currentNote)}
                              className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-700 transition-colors shadow-2xs shrink-0"
                              title="Guardar nota"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div
                            onClick={() => setActiveNoteKey(task.id)}
                            className={`p-1.5 rounded-lg border text-xs cursor-pointer transition-all flex items-start justify-between gap-1.5 ${
                              currentNote
                                ? 'bg-amber-50 border-amber-300 text-amber-950 font-semibold hover:bg-amber-100/70 shadow-2xs'
                                : 'border-dashed border-gray-300 text-gray-400 hover:border-ragucci-gold hover:text-gray-600 hover:bg-gray-50'
                            }`}
                            title="Haz clic para editar la nota"
                          >
                            <div className="flex items-center gap-1.5 overflow-hidden">
                              {currentNote ? (
                                <StickyNote className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                              ) : (
                                <Edit3 className="w-3 h-3 text-gray-400 shrink-0" />
                              )}
                              <span className="truncate">
                                {currentNote || `+ Añadir nota (${task.taskType === 'forreria' ? 'forrería' : 'tela'})...`}
                              </span>
                            </div>
                            <span className="text-[9px] text-gray-400 font-bold group-hover:text-ragucci-primary shrink-0">
                              ✏️
                            </span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* ESTADO / ALERTA */}
                    <td className="py-3 px-3.5 text-center whitespace-nowrap align-middle">
                      {isAlert ? (
                        <div className="inline-flex flex-col items-center">
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider bg-amber-500 text-slate-950 border border-amber-600 shadow-xs animate-pulse">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>⚠️ VER ESTADO DE PEDIDO</span>
                          </span>
                          <span className="text-[9px] font-extrabold text-amber-900 mt-0.5">
                            {task.daysSinceOrdered} días sin llegar (Reclamar)
                          </span>
                        </div>
                      ) : isPostponed ? (
                        <div className="inline-flex flex-col items-center">
                          <span className="inline-flex items-center gap-1 text-[9.5px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider bg-blue-100 text-blue-900 border border-blue-300">
                            <Clock className="w-3 h-3 text-blue-700" />
                            <span>⏰ ALERTA POSTERGADA</span>
                          </span>
                          <span className="text-[9px] font-bold text-blue-800 mt-0.5">
                            Hasta {formatDate(task.postponeDate!)}
                          </span>
                        </div>
                      ) : isPending ? (
                        <span className="inline-block text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider bg-red-600 text-white shadow-xs animate-pulse">
                          {task.taskType === 'forreria' ? '🔴 FALTA PEDIR FORRERÍA' : '🔴 FALTA PEDIR TELA'}
                        </span>
                      ) : isPedidaNormal ? (
                        <span className="inline-block text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider bg-purple-700 text-white shadow-xs">
                          🟣 {task.taskType === 'forreria' ? 'FORRERÍA PEDIDA' : 'TELA PEDIDA'} ({task.daysSinceOrdered}d)
                        </span>
                      ) : (
                        <span className="inline-block text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider bg-emerald-700 text-white">
                          {task.status}
                        </span>
                      )}
                    </td>

                    {/* ACCIÓN RÁPIDA */}
                    <td className="py-3 px-3.5 text-right whitespace-nowrap align-middle">
                      <div className="flex items-center justify-end gap-1.5">
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => handleUpdateProductStatus(task, task.taskType === 'forreria' ? '🟣 Forrería Pedida' : '🟣 Tela Pedida')}
                            className="bg-purple-700 hover:bg-purple-800 text-white text-[10px] font-black py-1.5 px-3 rounded-lg transition-all cursor-pointer shadow-2xs hover:scale-105 flex items-center gap-1"
                          >
                            <span>{task.taskType === 'forreria' ? '🟣 Pedir Forrería' : '🟣 Pedir Tela'}</span>
                          </button>
                        )}

                        {(task.status === '🟣 Tela Pedida' || task.status === '🟣 Forrería Pedida') && (
                          <>
                            {/* Postergar Button */}
                            <button
                              type="button"
                              onClick={() => {
                                setCustomPostponeDate('');
                                setPostponeModalTask(task);
                              }}
                              className="bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[10px] font-extrabold py-1.5 px-2.5 rounded-lg transition-all cursor-pointer shadow-2xs flex items-center gap-1"
                              title="Postergar aviso de reclamo si el proveedor dio una fecha estimada"
                            >
                              <Clock className="w-3 h-3 text-amber-700" />
                              <span>⏰ Postergar</span>
                            </button>

                            {/* En Local Button */}
                            <button
                              type="button"
                              onClick={() => handleUpdateProductStatus(task, task.taskType === 'forreria' ? '🟠 Forrería en Local' : '🟠 Tela en Local')}
                              className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-black py-1.5 px-3 rounded-lg transition-all cursor-pointer shadow-2xs hover:scale-105 flex items-center gap-1"
                              title="Marcar que el insumo llegó al local y quitar de tareas"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>🟠 En Local</span>
                            </button>
                          </>
                        )}

                        {!isPending && (
                          <button
                            type="button"
                            onClick={() => handleUpdateProductStatus(task, task.taskType === 'forreria' ? '🔴 Falta Pedir Forrería' : '🔴 Pendiente')}
                            className="text-[10px] text-gray-400 hover:text-red-700 underline font-bold px-1"
                            title="Volver a pendiente"
                          >
                            Deshacer
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (task.order.firestoreId) {
                              setEditingOrderId(task.order.firestoreId);
                              setActiveTab('carga');
                            }
                          }}
                          className="p-1.5 text-gray-400 hover:text-ragucci-primary hover:bg-gray-100 rounded-md transition-colors"
                          title="Abrir y editar orden"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
