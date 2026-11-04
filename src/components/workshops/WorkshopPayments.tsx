import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Order, ExpensePaymentDetail, CashMovement, WorkshopPayment } from '../../types';
import { formatDate, formatMoney, getTodayString } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { MoneyInput } from '../common/MoneyInput';
import { ExpensePaymentModal, ExpensePaymentModalItem, ExpensePaymentConfirmData } from '../common/ExpensePaymentModal';
import { 
  Maximize2, 
  Search, 
  CheckCircle2, 
  AlertCircle, 
  ChevronDown, 
  ChevronUp, 
  Scissors, 
  Plus, 
  Trash2, 
  DollarSign, 
  CreditCard, 
  Check, 
  Layers 
} from 'lucide-react';

interface WorkshopSubDetail {
  tipo: string;
  qty: number;
  amount: number;
}

interface WorkshopItem {
  firestoreId?: string;
  key: string;
  subKeys?: string[];
  client: string;
  detail: string;
  productNotes?: string;
  subDetails?: WorkshopSubDetail[];
  date: string;
  amount: number;
  isPaid: boolean;
  note: string;
  order: Order;
  workshopGroup: string;
  paymentDetails?: ExpensePaymentDetail;
}

interface WorkshopGroup {
  totalPending: number;
  totalPaid: number;
  totalAccumulated: number;
  totalLumpSumPaid: number;
  totalPaidItems: number;
  items: WorkshopItem[];
  payments: WorkshopPayment[];
}

export const WorkshopPayments: React.FC = () => {
  const { 
    orders, 
    config, 
    workshopPayments = [],
    saveWorkshopPaymentData,
    removeWorkshopPaymentData,
    saveOrderData, 
    saveCashMovementData, 
    removeCashMovementData 
  } = useApp();

  const [filterMonth, setFilterMonth] = useState('all');
  const [filterYear, setFilterYear] = useState(new Date().getFullYear().toString());
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<'all' | 'pending' | 'paid'>('all');
  
  const [selectedWorkshopModal, setSelectedWorkshopModal] = useState<string | null>(null);
  const [workshopModalTab, setWorkshopModalTab] = useState<'trabajos' | 'pagos'>('trabajos');
  const [modalSearchTerm, setModalSearchTerm] = useState('');
  const [localNotes, setLocalNotes] = useState<Record<string, string>>({});
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  // Payment Modal State for individual item
  const [paymentModalItem, setPaymentModalItem] = useState<ExpensePaymentModalItem | null>(null);
  const [activeWorkshopItemForPayment, setActiveWorkshopItemForPayment] = useState<WorkshopItem | null>(null);

  // Item Action Selection Modal (Mark as rendered vs Pay with cash movement)
  const [actionModalItem, setActionModalItem] = useState<WorkshopItem | null>(null);

  // Lump Sum Payment Modal State
  const [showLumpSumModal, setShowLumpSumModal] = useState(false);
  const [lumpSumWorkshopGroup, setLumpSumWorkshopGroup] = useState<string>('SANTIAGO (Sastre)');
  const [lumpSumAmount, setLumpSumAmount] = useState<number>(0);
  const [lumpSumDate, setLumpSumDate] = useState<string>(() => getTodayString());
  const [lumpSumAccount, setLumpSumAccount] = useState<'banco' | 'efectivo' | 'dolar'>('banco');
  const [lumpSumNote, setLumpSumNote] = useState<string>('');
  const [lumpSumDescontarDeCaja, setLumpSumDescontarDeCaja] = useState<boolean>(true);
  const [isSubmittingLumpSum, setIsSubmittingLumpSum] = useState<boolean>(false);

  const toggleExpand = (key: string) => {
    setExpandedKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredOrders = orders.filter((o) => {
    const d = new Date(o.date + 'T12:00:00');
    const matchYear = d.getFullYear().toString() === filterYear;
    const matchMonth = filterMonth === 'all' || (d.getMonth() + 1).toString() === filterMonth;
    return matchYear && matchMonth;
  });

  const filteredWorkshopPayments = workshopPayments.filter((p) => {
    if (!p.date) return true;
    const d = new Date(p.date + 'T12:00:00');
    const matchYear = d.getFullYear().toString() === filterYear;
    const matchMonth = filterMonth === 'all' || (d.getMonth() + 1).toString() === filterMonth;
    return matchYear && matchMonth;
  });

  const dataTalleres: Record<string, WorkshopGroup> = {
    'SANTIAGO (Sastre)': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidItems: 0, items: [], payments: [] },
    'DIEGO (Camisero)': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidItems: 0, items: [], payments: [] },
    'GUILLERMO (Camisero)': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidItems: 0, items: [], payments: [] },
    'MARÍA (Modista Arreglos)': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidItems: 0, items: [], payments: [] },
    'JESÚS (Modista Arreglos)': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidItems: 0, items: [], payments: [] },
    'ARTURO (Modista Arreglos)': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidItems: 0, items: [], payments: [] },
    'RAÚL (Modista Arreglos)': { totalPending: 0, totalPaid: 0, totalAccumulated: 0, totalLumpSumPaid: 0, totalPaidItems: 0, items: [], payments: [] }
  };

  // 1. Distribute products to workshop groups
  filteredOrders.forEach((o) => {
    const clientName = o.client || 'Cliente sin nombre';
    const paidMap = o.paidTalleresMap || {};
    const notesMap = o.tallerNotesMap || {};
    const paymentDetailsMap = o.tallerPaymentDetailsMap || {};
    const orderDate = o.date;

    if (o.products && o.products.length > 0) {
      o.products.forEach((p, pIdx) => {
        const pStatus = p.status || o.status || '🔴 Pendiente';
        const isNotInWorkshop = pStatus.includes('Pendiente') || pStatus.includes('Pedida') || pStatus.includes('Local');
        if (isNotInWorkshop) return;

        const desc = p.description || '';
        const c = p.costs || {};
        const pNotes = p.notes || '';

        // 1. Sastre Santiago
        if (c.sastre && c.sastre > 0) {
          const itemKey = `${o.firestoreId}_p${pIdx}_sastre`;
          const isPaid = !!paidMap[itemKey];
          const itemNote = notesMap[itemKey] || '';
          const groupName = 'SANTIAGO (Sastre)';
          const group = dataTalleres[groupName];

          group.totalAccumulated += c.sastre;

          group.items.push({
            firestoreId: o.firestoreId,
            key: itemKey,
            client: clientName,
            detail: desc,
            productNotes: pNotes,
            date: orderDate,
            amount: c.sastre,
            isPaid,
            note: itemNote,
            order: o,
            workshopGroup: groupName,
            paymentDetails: paymentDetailsMap[itemKey]
          });
        }

        // 2. Camiseros Diego / Guillermo
        if (c.camisero && c.camisero > 0) {
          let targetCamisero = 'DIEGO (Camisero)';
          if (
            p.camiseroSelected === 'guillermo' ||
            desc.toUpperCase().includes('GUILLERMO') ||
            pNotes.toLowerCase().includes('guillermo')
          ) {
            targetCamisero = 'GUILLERMO (Camisero)';
          }
          const itemKey = `${o.firestoreId}_p${pIdx}_camisero`;
          const isPaid = !!paidMap[itemKey];
          const itemNote = notesMap[itemKey] || '';
          const group = dataTalleres[targetCamisero];

          group.totalAccumulated += c.camisero;

          group.items.push({
            firestoreId: o.firestoreId,
            key: itemKey,
            client: clientName,
            detail: desc,
            productNotes: pNotes,
            date: orderDate,
            amount: c.camisero,
            isPaid,
            note: itemNote,
            order: o,
            workshopGroup: targetCamisero,
            paymentDetails: paymentDetailsMap[itemKey]
          });
        }

        // 3. Modistas por Arreglos (Agrupados por Cliente y Producto)
        if (c.arreglos && c.arreglos > 0 && p.arreglosDetalle && p.arreglosDetalle.length > 0) {
          const modistaKey = p.modista ? p.modista.toUpperCase() : 'MARIA';
          let targetModistaKey = 'MARÍA (Modista Arreglos)';
          if (modistaKey === 'JESUS') targetModistaKey = 'JESÚS (Modista Arreglos)';
          if (modistaKey === 'ARTURO') targetModistaKey = 'ARTURO (Modista Arreglos)';
          if (modistaKey === 'RAUL' || modistaKey === 'RAÚL') targetModistaKey = 'RAÚL (Modista Arreglos)';

          const preciosModista = config.arreglosPrecios?.[modistaKey] || config.arreglosPrecios?.['MARIA'] || {};

          let totalSub = 0;
          const subDetails: WorkshopSubDetail[] = [];
          const subKeys: string[] = [];

          p.arreglosDetalle.forEach((ad, adIdx) => {
            let sub = 0;
            if (ad.isCustom) {
              sub = (ad.price || 0) * (ad.qty || 1);
            } else {
              const pUnit = preciosModista[ad.tipo] || 0;
              sub = pUnit * (ad.qty || 1);
            }
            if (sub > 0) {
              totalSub += sub;
              subDetails.push({
                tipo: ad.tipo,
                qty: ad.qty || 1,
                amount: sub
              });
              subKeys.push(`${o.firestoreId}_p${pIdx}_arr${adIdx}`);
            }
          });

          if (totalSub > 0) {
            const itemKey = `${o.firestoreId}_p${pIdx}_arreglos`;
            const isPaid = !!paidMap[itemKey] || (subKeys.length > 0 && subKeys.every(sk => !!paidMap[sk]));
            const itemNote = notesMap[itemKey] || (subKeys.length > 0 ? notesMap[subKeys[0]] : '') || '';
            const group = dataTalleres[targetModistaKey];

            group.totalAccumulated += totalSub;

            const detailSummary = desc
              ? `${desc} (${subDetails.length} arreglo${subDetails.length > 1 ? 's' : ''})`
              : `Arreglos (${subDetails.length})`;

            group.items.push({
              firestoreId: o.firestoreId,
              key: itemKey,
              subKeys,
              client: clientName,
              detail: detailSummary,
              productNotes: pNotes,
              subDetails,
              date: orderDate,
              amount: totalSub,
              isPaid,
              note: itemNote,
              order: o,
              workshopGroup: targetModistaKey,
              paymentDetails: paymentDetailsMap[itemKey] || (subKeys.length > 0 ? paymentDetailsMap[subKeys[0]] : undefined)
            });
          }
        }
      });
    }
  });

  // 2. Distribute lump sum payments to workshop groups
  filteredWorkshopPayments.forEach((payment) => {
    const groupName = payment.workshopGroup;
    if (dataTalleres[groupName]) {
      dataTalleres[groupName].payments.push(payment);
      dataTalleres[groupName].totalLumpSumPaid += (payment.amount || 0);
    }
  });

  // 3. Calculate Final Paid and Pending totals for each workshop person
  Object.keys(dataTalleres).forEach((persona) => {
    const group = dataTalleres[persona];
    group.payments.sort((a, b) => new Date(b.date + 'T12:00:00').getTime() - new Date(a.date + 'T12:00:00').getTime());
    group.items.sort((a, b) => new Date(b.date + 'T12:00:00').getTime() - new Date(a.date + 'T12:00:00').getTime());

    // Calculate total paid from all marked items as well as direct caja payments
    let totalPaidAllItems = 0;
    let totalDirectPaidFromCaja = 0;
    group.items.forEach((it) => {
      if (it.isPaid) {
        totalPaidAllItems += it.amount;
        const isRenderedOnAccount = it.paymentDetails?.descontarDeCaja === false && it.paymentDetails?.note?.includes('Rendido a cuenta');
        if (!isRenderedOnAccount) {
          totalDirectPaidFromCaja += it.amount;
        }
      }
    });

    group.totalPaidItems = totalPaidAllItems;
    // Total Pagado = Máximo entre (Trabajos marcados como pagados) y (Pagos a cuenta registrados + Pagos individuales de caja)
    group.totalPaid = Math.max(totalPaidAllItems, group.totalLumpSumPaid + totalDirectPaidFromCaja);
    // Saldo Pendiente = Total Acumulado - Total Pagado
    group.totalPending = Math.max(0, group.totalAccumulated - group.totalPaid);
  });

  // Global summary metrics
  let globalPending = 0;
  let globalPaid = 0;
  let globalTotal = 0;

  Object.values(dataTalleres).forEach((g) => {
    globalPending += g.totalPending;
    globalPaid += g.totalPaid;
    globalTotal += g.totalAccumulated;
  });

  // Handlers for Lump Sum Payment
  const openLumpSumModal = (workshopName: string) => {
    setLumpSumWorkshopGroup(workshopName);
    setLumpSumAmount(0);
    setLumpSumDate(getTodayString());
    setLumpSumAccount('banco');
    setLumpSumNote('');
    setLumpSumDescontarDeCaja(true);
    setShowLumpSumModal(true);
  };

  const handleSaveLumpSumPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lumpSumAmount || lumpSumAmount <= 0) {
      alert('Por favor ingresa un monto válido mayor a 0.');
      return;
    }

    try {
      setIsSubmittingLumpSum(true);
      let movementId: string | undefined = undefined;

      // 1. Create Cash Movement if requested
      if (lumpSumDescontarDeCaja) {
        movementId = Date.now().toString();
        const newMov: CashMovement = {
          id: movementId,
          date: lumpSumDate,
          createdAt: Date.now(),
          type: 'egreso',
          amount: lumpSumAmount,
          account: lumpSumAccount,
          category: `✂️ Taller: ${lumpSumWorkshopGroup}`,
          description: `Pago a cuenta Taller (${lumpSumWorkshopGroup})${lumpSumNote ? `: ${lumpSumNote}` : ''}`,
          clientOrRef: lumpSumWorkshopGroup
        };
        await saveCashMovementData(newMov);
      }

      // 2. Create WorkshopPayment
      const newPayment: WorkshopPayment = {
        id: Date.now().toString(),
        workshopGroup: lumpSumWorkshopGroup,
        date: lumpSumDate,
        amount: lumpSumAmount,
        account: lumpSumAccount,
        notes: lumpSumNote.trim(),
        descontarDeCaja: lumpSumDescontarDeCaja,
        movementId,
        createdAt: Date.now()
      };

      await saveWorkshopPaymentData(newPayment);
      setShowLumpSumModal(false);
      setIsSubmittingLumpSum(false);
    } catch (err) {
      console.error('Error al guardar pago a taller:', err);
      alert('Error al guardar el pago al taller.');
      setIsSubmittingLumpSum(false);
    }
  };

  const handleDeleteLumpSumPayment = async (payment: WorkshopPayment) => {
    if (!confirm(`¿Deseas anular el pago de $${formatMoney(payment.amount)} a ${payment.workshopGroup}? Si se descontó de caja, se reintegrará automáticamente.`)) {
      return;
    }

    try {
      if (payment.movementId) {
        await removeCashMovementData(payment.movementId);
      }
      const paymentId = payment.firestoreId || payment.id;
      await removeWorkshopPaymentData(paymentId);
    } catch (e) {
      console.error('Error al eliminar pago a taller:', e);
      alert('Error al eliminar el pago.');
    }
  };

  // Handlers for Item status
  const handleItemClick = (item: WorkshopItem) => {
    if (!item.isPaid) {
      setActionModalItem(item);
    } else {
      handleToggleItemToPending(item);
    }
  };

  const handleMarkItemAsRendered = async (item: WorkshopItem) => {
    const updatedMap = { ...(item.order.paidTalleresMap || {}), [item.key]: true };
    if (item.subKeys && item.subKeys.length > 0) {
      item.subKeys.forEach(sk => {
        updatedMap[sk] = true;
      });
    }

    const updatedDetailsMap = {
      ...(item.order.tallerPaymentDetailsMap || {}),
      [item.key]: {
        date: getTodayString(),
        account: 'banco' as const,
        amount: item.amount,
        note: 'Rendido a cuenta / Pago por monto',
        descontarDeCaja: false
      }
    };
    if (item.subKeys) {
      item.subKeys.forEach(sk => {
        updatedDetailsMap[sk] = {
          date: getTodayString(),
          account: 'banco' as const,
          amount: item.amount,
          note: 'Rendido a cuenta / Pago por monto',
          descontarDeCaja: false
        };
      });
    }

    const updatedOrder: Order = {
      ...item.order,
      paidTalleresMap: updatedMap,
      tallerPaymentDetailsMap: updatedDetailsMap
    };

    try {
      await saveOrderData(updatedOrder, item.firestoreId);
      setActionModalItem(null);
    } catch (e) {
      alert('Error al actualizar el estado del trabajo.');
    }
  };

  const handleStartItemExpensePayment = (item: WorkshopItem) => {
    setActionModalItem(null);
    setPaymentModalItem({
      title: `Pago a ${item.workshopGroup}`,
      client: item.client,
      detail: item.detail,
      providerOrWorkshop: item.workshopGroup,
      amount: item.amount,
      categoryType: 'taller'
    });
    setActiveWorkshopItemForPayment(item);
  };

  const handleToggleItemToPending = async (item: WorkshopItem) => {
    if (confirm(`¿Deseas anular el pago de $${formatMoney(item.amount)} a ${item.workshopGroup} para ${item.client}?`)) {
      const details = item.order.tallerPaymentDetailsMap?.[item.key];
      if (details?.movementId) {
        try {
          await removeCashMovementData(details.movementId);
        } catch (e) {
          console.warn("No se pudo borrar el movimiento de caja:", e);
        }
      }

      const updatedMap = { ...(item.order.paidTalleresMap || {}), [item.key]: false };
      if (item.subKeys && item.subKeys.length > 0) {
        item.subKeys.forEach(sk => {
          updatedMap[sk] = false;
        });
      }

      const updatedDetailsMap = { ...(item.order.tallerPaymentDetailsMap || {}) };
      delete updatedDetailsMap[item.key];
      if (item.subKeys) {
        item.subKeys.forEach(sk => {
          delete updatedDetailsMap[sk];
        });
      }

      const updatedOrder: Order = {
        ...item.order,
        paidTalleresMap: updatedMap,
        tallerPaymentDetailsMap: updatedDetailsMap
      };

      try {
        await saveOrderData(updatedOrder, item.firestoreId);
      } catch (e) {
        alert("Error al revertir el estado del trabajo.");
      }
    }
  };

  const handleConfirmWorkshopPayment = async (data: ExpensePaymentConfirmData) => {
    if (!activeWorkshopItemForPayment) return;
    const it = activeWorkshopItemForPayment;
    let movementId: string | undefined = undefined;

    try {
      if (data.descontarDeCaja) {
        movementId = Date.now().toString();
        const newMov: CashMovement = {
          id: movementId,
          date: data.date,
          createdAt: Date.now(),
          type: 'egreso',
          amount: it.amount,
          account: data.account,
          category: `✂️ Taller: ${it.workshopGroup}`,
          description: `Pago Taller (${it.workshopGroup}): ${it.client} - ${it.detail}${data.note ? ` [${data.note}]` : ''}`,
          clientOrRef: it.client
        };
        await saveCashMovementData(newMov);
      }

      const updatedMap = { ...(it.order.paidTalleresMap || {}), [it.key]: true };
      if (it.subKeys && it.subKeys.length > 0) {
        it.subKeys.forEach(sk => {
          updatedMap[sk] = true;
        });
      }

      const updatedDetailsMap = {
        ...(it.order.tallerPaymentDetailsMap || {}),
        [it.key]: {
          date: data.date,
          account: data.account,
          movementId,
          amount: it.amount,
          note: data.note,
          descontarDeCaja: data.descontarDeCaja
        }
      };
      if (it.subKeys) {
        it.subKeys.forEach(sk => {
          updatedDetailsMap[sk] = {
            date: data.date,
            account: data.account,
            movementId,
            amount: it.amount,
            note: data.note,
            descontarDeCaja: data.descontarDeCaja
          };
        });
      }

      let updatedNotes = { ...(it.order.tallerNotesMap || {}) };
      if (data.note) {
        updatedNotes[it.key] = data.note;
        if (it.subKeys) {
          it.subKeys.forEach(sk => {
            updatedNotes[sk] = data.note;
          });
        }
      }

      const updatedOrder: Order = {
        ...it.order,
        paidTalleresMap: updatedMap,
        tallerPaymentDetailsMap: updatedDetailsMap,
        tallerNotesMap: updatedNotes
      };

      await saveOrderData(updatedOrder, it.firestoreId);
      setActiveWorkshopItemForPayment(null);
      setPaymentModalItem(null);
    } catch (e) {
      alert("Error al guardar el pago del taller.");
    }
  };

  const handleSaveNote = async (item: WorkshopItem, newNote: string) => {
    const updatedNotes = { ...(item.order.tallerNotesMap || {}), [item.key]: newNote };
    if (item.subKeys && item.subKeys.length > 0) {
      item.subKeys.forEach(sk => {
        updatedNotes[sk] = newNote;
      });
    }
    const updatedOrder = { ...item.order, tallerNotesMap: updatedNotes };
    try {
      await saveOrderData(updatedOrder, item.firestoreId);
    } catch (e) {
      console.error("Error al guardar la nota de taller:", e);
    }
  };

  // Helper to render an item row
  const renderItemRow = (it: WorkshopItem) => {
    const currentNoteValue = localNotes[it.key] !== undefined ? localNotes[it.key] : it.note;
    const isExpanded = !!expandedKeys[it.key];
    const hasSubDetails = it.subDetails && it.subDetails.length > 0;

    return (
      <div
        key={it.key}
        className={`p-3 border rounded-xl transition-all ${
          it.isPaid 
            ? 'bg-gray-50/80 border-gray-200' 
            : 'bg-white border-gray-200 hover:border-ragucci-gold-light hover:shadow-xs'
        }`}
      >
        <div className="flex flex-wrap sm:flex-nowrap justify-between items-center text-xs gap-2">
          <div className="flex items-center gap-2.5 flex-1 min-w-[240px]">
            <button
              type="button"
              onClick={() => handleItemClick(it)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all shadow-xs flex items-center gap-1 cursor-pointer shrink-0 ${
                it.isPaid
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white'
              }`}
            >
              {it.isPaid ? (
                <>
                  <CheckCircle2 className="w-3 h-3" />
                  <span>🟢 PAGADO</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-3 h-3" />
                  <span>🔴 PENDIENTE</span>
                </>
              )}
            </button>
            
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-1.5 py-0.5 rounded border border-amber-300 shrink-0">
                🗓️ {formatDate(it.date)}
              </span>

              <span className={it.isPaid ? 'line-through text-gray-400 font-medium' : 'text-gray-900 font-bold'}>
                <strong>{it.client}</strong> — <em>{it.detail}</em>
              </span>

              {it.isPaid && it.paymentDetails && (
                <span className="bg-emerald-100 text-emerald-950 text-[10px] font-black px-2 py-0.5 rounded border border-emerald-300 inline-flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                  <span>{formatDate(it.paymentDetails.date)}</span>
                  <span className="opacity-80 font-bold">
                    ({it.paymentDetails.descontarDeCaja === false ? 'A cuenta · ' : ''}
                    {it.paymentDetails.account === 'efectivo' ? '💵 Efectivo' : it.paymentDetails.account === 'banco' ? '🏦 Banco' : '💵 USD'})
                  </span>
                </span>
              )}

              {hasSubDetails && (
                <button
                  type="button"
                  onClick={() => toggleExpand(it.key)}
                  className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-extrabold text-[10px] px-2 py-0.5 rounded transition-all flex items-center gap-1 cursor-pointer"
                >
                  {isExpanded ? (
                    <>
                      <span>Ocultar detalle</span>
                      <ChevronUp className="w-3 h-3" />
                    </>
                  ) : (
                    <>
                      <span>Ver {it.subDetails!.length} arreglos</span>
                      <ChevronDown className="w-3 h-3" />
                    </>
                  )}
                </button>
              )}

              {it.productNotes && (
                <span className="text-[10px] text-gray-500 italic bg-gray-100 px-1.5 py-0.5 rounded">
                  {it.productNotes}
                </span>
              )}
            </div>
          </div>

          <span className={`font-extrabold text-sm shrink-0 ${it.isPaid ? 'text-gray-400 line-through' : 'text-emerald-600'}`}>
            ${formatMoney(it.amount)}
          </span>
        </div>

        {/* Collapsible Sub-Details for Arreglos */}
        {isExpanded && hasSubDetails && (
          <div className="mt-2.5 ml-6 bg-amber-50/80 p-3 rounded-lg border border-amber-200 text-xs space-y-1.5 shadow-2xs">
            <div className="flex justify-between items-center border-b border-amber-200 pb-1 mb-1.5">
              <span className="font-extrabold text-ragucci-primary text-[11px] uppercase tracking-wide">
                ✂️ Detalle de Arreglos de {it.client} ({it.subDetails!.length}):
              </span>
              <span className="text-[10px] font-extrabold text-amber-900">Total Arreglos: ${formatMoney(it.amount)}</span>
            </div>

            {it.subDetails!.map((sd, sdIdx) => (
              <div key={sdIdx} className="flex justify-between items-center text-gray-800 text-xs font-medium py-0.5">
                <span>• <strong>{sd.tipo}</strong> (Cantidad: x{sd.qty})</span>
                <span className="font-extrabold text-emerald-700">${formatMoney(sd.amount)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Custom Workshop Note / Detail Input */}
        <div className="mt-2 flex items-center gap-2 pl-6">
          <span className="text-[10px] text-ragucci-primary-light font-extrabold uppercase shrink-0">
            ✏️ Nota / Detalle:
          </span>
          <input
            type="text"
            placeholder="Agregar observación o detalle de pago (ej: Pagado 15/08 transf, entrega parcial, etc.)"
            value={currentNoteValue}
            onChange={(e) => setLocalNotes({ ...localNotes, [it.key]: e.target.value })}
            onBlur={(e) => handleSaveNote(it, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-full text-xs p-1.5 border border-gray-200 rounded text-gray-800 bg-gray-50 focus:bg-white focus:outline-none focus:border-ragucci-gold font-medium"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-md border border-ragucci-border space-y-6">
      {/* Header Title & Global Balances */}
      <div className="flex flex-wrap items-center justify-between border-b-2 border-ragucci-gold pb-3 gap-3">
        <div>
          <h2 className="text-lg md:text-xl font-extrabold uppercase text-ragucci-primary tracking-wide flex items-center gap-2">
            <Scissors className="w-5 h-5 text-ragucci-gold" />
            <span>Control de Pagos a Talleres y Personal</span>
          </h2>
          <p className="text-xs text-gray-500 font-medium">
            Gestión de cuenta corriente por montos entregados, saldo pendiente y boletas de sastres, camiseros y modistas.
          </p>
        </div>

        {/* Global Summary Badge */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="bg-red-50 border border-red-200 px-3.5 py-1.5 rounded-xl text-right shadow-2xs">
            <span className="text-[10px] font-black uppercase text-red-700 block">Total Pendiente Talleres</span>
            <span className="text-base font-black text-red-700">${formatMoney(globalPending)}</span>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-xl text-right shadow-2xs">
            <span className="text-[10px] font-black uppercase text-emerald-700 block">Total Pagado / Entregado</span>
            <span className="text-base font-black text-emerald-700">${formatMoney(globalPaid)}</span>
          </div>

          <div className="bg-gray-100 border border-gray-200 px-3.5 py-1.5 rounded-xl text-right shadow-2xs hidden sm:block">
            <span className="text-[10px] font-black uppercase text-gray-600 block">Total Trabajos Período</span>
            <span className="text-base font-black text-ragucci-primary">${formatMoney(globalTotal)}</span>
          </div>
        </div>
      </div>

      {/* Period & Payment Status Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-200 text-xs">
        <div>
          <label className="block text-[11px] font-bold text-ragucci-primary-light mb-1">
            Filtrar Período (Mes)
          </label>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="w-full p-2 border border-gray-300 rounded font-semibold bg-white focus:outline-none focus:border-ragucci-gold"
          >
            <option value="all">Todos los meses (Histórico)</option>
            <option value="1">Enero</option><option value="2">Febrero</option><option value="3">Marzo</option>
            <option value="4">Abril</option><option value="5">Mayo</option><option value="6">Junio</option>
            <option value="7">Julio</option><option value="8">Agosto</option><option value="9">Septiembre</option>
            <option value="10">Octubre</option><option value="11">Noviembre</option><option value="12">Diciembre</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-ragucci-primary-light mb-1">
            Filtrar Período (Año)
          </label>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="w-full p-2 border border-gray-300 rounded font-semibold bg-white focus:outline-none focus:border-ragucci-gold"
          >
            <option value="2025">2025</option>
            <option value="2026">2026</option>
            <option value="2027">2027</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-ragucci-primary-light mb-1">
            Filtrar por Estado de Pago
          </label>
          <select
            value={filterPaymentStatus}
            onChange={(e) => setFilterPaymentStatus(e.target.value as any)}
            className="w-full p-2 border border-gray-300 rounded font-bold bg-white focus:outline-none focus:border-ragucci-gold text-ragucci-primary cursor-pointer"
          >
            <option value="all">🔍 Todos los trabajos (Pendientes y Pagados)</option>
            <option value="pending">⏳ Solo Pendientes de Pago</option>
            <option value="paid">✅ Solo Pagados / Liquidados</option>
          </select>
        </div>
      </div>

      {/* Talleres List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.keys(dataTalleres).map((persona) => {
          const info = dataTalleres[persona];
          const hasItems = info.items.length > 0 || info.payments.length > 0;
          const displayItems = info.items.filter(it => {
            if (filterPaymentStatus === 'pending') return !it.isPaid;
            if (filterPaymentStatus === 'paid') return it.isPaid;
            return true;
          });

          return (
            <div
              key={persona}
              className={`border-2 rounded-xl p-4 transition-all shadow-xs flex flex-col justify-between ${
                hasItems
                  ? info.totalPending > 0
                    ? 'border-amber-300 bg-white hover:shadow-md'
                    : 'border-emerald-300 bg-emerald-50/20'
                  : 'border-gray-200 bg-gray-50/50 opacity-60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between border-b border-gray-200 pb-2 mb-3">
                  <h3 className="font-extrabold text-sm uppercase text-ragucci-primary tracking-wide flex items-center gap-1.5">
                    <span>✂️ {persona}</span>
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {info.payments.length > 0 && (
                      <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full" title={`${info.payments.length} pago(s) por monto registrados`}>
                        💳 {info.payments.length} pago(s)
                      </span>
                    )}
                    <span className="text-[10px] font-extrabold bg-ragucci-primary text-ragucci-gold px-2 py-0.5 rounded-full">
                      {info.items.length} trabajo(s)
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs mb-4">
                  <div className="flex justify-between items-center bg-red-50 p-2.5 rounded-lg border border-red-100 font-extrabold">
                    <span className="text-red-900 text-[11px] uppercase">Saldo Pendiente:</span>
                    <span className="text-red-700 text-sm font-black">${formatMoney(info.totalPending)}</span>
                  </div>

                  <div className="flex justify-between items-center bg-emerald-50 p-2 rounded-lg border border-emerald-100 font-extrabold">
                    <span className="text-emerald-900 text-[11px] uppercase">
                      {info.totalLumpSumPaid > 0 ? 'Total Pagos / Entregas:' : 'Saldado / Pagado:'}
                    </span>
                    <span className="text-emerald-700 text-xs font-black">${formatMoney(info.totalPaid)}</span>
                  </div>

                  <div className="flex justify-between items-center px-2 py-1 text-[11px] text-gray-500 font-medium">
                    <span>Total Trabajos / Acumulado:</span>
                    <span className="font-bold text-ragucci-primary">${formatMoney(info.totalAccumulated)}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 mt-2">
                <button
                  type="button"
                  onClick={() => openLumpSumModal(persona)}
                  className="w-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black py-2 px-3 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-200" />
                  <span>➕ Registrar Pago por Monto</span>
                </button>

                {hasItems ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWorkshopModal(persona);
                      setWorkshopModalTab('trabajos');
                      setModalSearchTerm('');
                    }}
                    className="w-full bg-ragucci-primary hover:bg-ragucci-primary-light text-ragucci-gold text-xs font-black py-2 px-3 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Ver Detalle y Trabajos ({displayItems.length})</span>
                  </button>
                ) : (
                  <div className="text-[11px] text-center text-gray-400 italic py-1">
                    Sin trabajos asignados en este período
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL: DETALLE Y GESTION POR TALLER / PERSONA */}
      {selectedWorkshopModal && dataTalleres[selectedWorkshopModal] && (
        <Modal
          isOpen={!!selectedWorkshopModal}
          onClose={() => {
            setSelectedWorkshopModal(null);
            setModalSearchTerm('');
          }}
          title={`✂️ Cuenta Corriente: ${selectedWorkshopModal}`}
          maxWidth="max-w-5xl"
        >
          {(() => {
            const currentGroup = dataTalleres[selectedWorkshopModal];
            
            const modalFilteredItems = currentGroup.items.filter(it => {
              const matchSearch = !modalSearchTerm.trim() || 
                it.client.toLowerCase().includes(modalSearchTerm.toLowerCase()) || 
                it.detail.toLowerCase().includes(modalSearchTerm.toLowerCase()) ||
                (it.note && it.note.toLowerCase().includes(modalSearchTerm.toLowerCase()));

              const matchStatus = 
                filterPaymentStatus === 'all' ||
                (filterPaymentStatus === 'pending' && !it.isPaid) ||
                (filterPaymentStatus === 'paid' && it.isPaid);

              return matchSearch && matchStatus;
            });

            return (
              <div className="space-y-4 text-xs">
                {/* Summary Banner in Modal */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-ragucci-primary text-white p-3.5 rounded-xl border border-ragucci-gold">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-ragucci-gold-light block">Saldo Pendiente</span>
                    <strong className="text-xl font-black text-red-400">${formatMoney(currentGroup.totalPending)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-ragucci-gold-light block">Total Pagado / Entregado</span>
                    <strong className="text-xl font-black text-emerald-400">${formatMoney(currentGroup.totalPaid)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-ragucci-gold-light block">Total Trabajos del Período</span>
                    <strong className="text-xl font-black text-ragucci-gold">${formatMoney(currentGroup.totalAccumulated)}</strong>
                  </div>
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => openLumpSumModal(selectedWorkshopModal)}
                      className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs py-2.5 px-3 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>➕ Cargar Pago</span>
                    </button>
                  </div>
                </div>

                {/* Sub-Tabs: Trabajos vs Historial de Pagos */}
                <div className="flex border-b border-gray-200 gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkshopModalTab('trabajos')}
                    className={`pb-2 px-3 font-extrabold text-xs uppercase flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                      workshopModalTab === 'trabajos'
                        ? 'border-ragucci-primary text-ragucci-primary font-black'
                        : 'border-transparent text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <span>📋 Trabajos por Cliente ({currentGroup.items.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkshopModalTab('pagos')}
                    className={`pb-2 px-3 font-extrabold text-xs uppercase flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                      workshopModalTab === 'pagos'
                        ? 'border-ragucci-primary text-ragucci-primary font-black'
                        : 'border-transparent text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>💳 Historial de Pagos al Taller ({currentGroup.payments.length})</span>
                  </button>
                </div>

                {workshopModalTab === 'trabajos' && (
                  <div className="space-y-3">
                    {/* Filter and Search Bar in Modal */}
                    <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-gray-50 p-2.5 rounded-lg border border-gray-200">
                      <div className="relative w-full sm:w-72">
                        <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                        <input
                          type="text"
                          placeholder="Buscar por cliente o producto..."
                          value={modalSearchTerm}
                          onChange={(e) => setModalSearchTerm(e.target.value)}
                          className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:border-ragucci-gold font-medium"
                        />
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <span className="text-xs font-bold text-gray-600">Estado:</span>
                        <select
                          value={filterPaymentStatus}
                          onChange={(e) => setFilterPaymentStatus(e.target.value as any)}
                          className="p-1.5 border border-amber-300 bg-white text-gray-800 rounded text-xs font-bold focus:outline-none focus:border-ragucci-gold cursor-pointer"
                        >
                          <option value="all">🔍 Todos ({currentGroup.items.length})</option>
                          <option value="pending">⏳ Pendientes ({currentGroup.items.filter(i => !i.isPaid).length})</option>
                          <option value="paid">✅ Pagados ({currentGroup.items.filter(i => i.isPaid).length})</option>
                        </select>
                      </div>
                    </div>

                    {/* Full List Container in Modal */}
                    <div className="max-h-[55vh] overflow-y-auto space-y-3 pr-1">
                      {modalFilteredItems.length === 0 ? (
                        <div className="py-8 text-center text-gray-500 font-medium italic">
                          No se encontraron boletas con los filtros aplicados.
                        </div>
                      ) : (
                        modalFilteredItems.map(it => renderItemRow(it))
                      )}
                    </div>
                  </div>
                )}

                {workshopModalTab === 'pagos' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-gray-200">
                      <div>
                        <h4 className="font-extrabold text-sm text-ragucci-primary uppercase">
                          Historial de Pagos / Entregas a {selectedWorkshopModal}
                        </h4>
                        <p className="text-[11px] text-gray-500">
                          Registro de transferencias y entregas parciales/globales abonadas a cuenta del taller.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openLumpSumModal(selectedWorkshopModal)}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs py-2 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>➕ Nuevo Pago</span>
                      </button>
                    </div>

                    {currentGroup.payments.length === 0 ? (
                      <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                        <CreditCard className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                        <p className="text-gray-600 font-bold">No hay pagos por monto registrados para {selectedWorkshopModal} en este período.</p>
                        <p className="text-gray-400 text-[11px] mb-3">Puedes cargar un pago parcial o global para actualizar el saldo pendiente.</p>
                        <button
                          type="button"
                          onClick={() => openLumpSumModal(selectedWorkshopModal)}
                          className="bg-ragucci-primary text-ragucci-gold font-black text-xs px-4 py-2 rounded-lg hover:bg-ragucci-primary-light cursor-pointer shadow-xs"
                        >
                          ➕ Cargar Primer Pago a Cuenta
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-gray-200 max-h-[55vh]">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-ragucci-primary text-ragucci-gold font-extrabold uppercase text-[10px] tracking-wider sticky top-0 z-10">
                            <tr>
                              <th className="py-2.5 px-3">Fecha</th>
                              <th className="py-2.5 px-3 text-right">Monto Pagado ($)</th>
                              <th className="py-2.5 px-3">Medio de Pago</th>
                              <th className="py-2.5 px-3">Caja</th>
                              <th className="py-2.5 px-3">Detalle / Notas</th>
                              <th className="py-2.5 px-3 text-center">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {currentGroup.payments.map((p) => (
                              <tr key={p.firestoreId || p.id} className="hover:bg-emerald-50/40 transition-colors">
                                <td className="py-2.5 px-3 font-semibold text-gray-700 whitespace-nowrap">
                                  {formatDate(p.date)}
                                </td>
                                <td className="py-2.5 px-3 font-black text-right text-emerald-700 text-sm whitespace-nowrap">
                                  ${formatMoney(p.amount)}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap font-bold text-gray-700">
                                  {p.account === 'banco' ? '🏦 Banco / Transf.' : p.account === 'efectivo' ? '💵 Efectivo' : '💵 Dólar USD'}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  {p.descontarDeCaja ? (
                                    <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full">
                                      Descontado de Caja
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                                      No descontado
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-gray-700 font-medium">
                                  {p.notes || <span className="text-gray-400 italic">Sin observaciones</span>}
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLumpSumPayment(p)}
                                    className="text-red-600 hover:text-red-800 hover:bg-red-50 p-1.5 rounded-md transition-colors cursor-pointer"
                                    title="Anular / Eliminar Pago"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3 flex justify-between items-center border-t border-gray-200">
                  <span className="text-[11px] text-gray-500 font-medium">
                    {currentGroup.items.length} trabajo(s) encargados · {currentGroup.payments.length} pago(s) registrados
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedWorkshopModal(null)}
                    className="bg-ragucci-primary text-ragucci-gold font-black text-xs uppercase px-5 py-2 rounded-lg cursor-pointer hover:bg-ragucci-primary-light"
                  >
                    Cerrar Detalle
                  </button>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {/* MODAL: REGISTRAR PAGO A CUENTA / POR MONTO AL TALLER */}
      {showLumpSumModal && (
        <Modal
          isOpen={showLumpSumModal}
          onClose={() => setShowLumpSumModal(false)}
          title={`💳 Registrar Pago / Entrega a: ${lumpSumWorkshopGroup}`}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSaveLumpSumPayment} className="space-y-4 text-xs font-sans">
            <div className="bg-ragucci-primary text-ragucci-gold p-3 rounded-xl border border-ragucci-gold/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-ragucci-gold-light uppercase font-bold block">Taller / Personal Seleccionado</span>
                <strong className="text-sm font-black text-white">{lumpSumWorkshopGroup}</strong>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-ragucci-gold-light uppercase font-bold block">Saldo Pendiente Actual</span>
                <strong className="text-sm font-black text-red-300">
                  ${formatMoney(dataTalleres[lumpSumWorkshopGroup]?.totalPending || 0)}
                </strong>
              </div>
            </div>

            {/* Monto del Pago */}
            <div>
              <label className="block text-[11px] font-extrabold text-ragucci-primary uppercase mb-1">
                Monto a Pagar ($) *
              </label>
              <MoneyInput
                value={lumpSumAmount}
                onValueChange={(val) => setLumpSumAmount(val)}
                className="w-full text-base font-black text-emerald-800 bg-white border-2 border-emerald-500 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                placeholder="0"
                autoFocus
              />
              <span className="text-[10px] text-gray-500 mt-1 block">
                Ingresa el monto transferido o entregado a cuenta del taller.
              </span>
            </div>

            {/* Fecha y Medio de Pago */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold text-ragucci-primary uppercase mb-1">
                  Fecha de Pago *
                </label>
                <input
                  type="date"
                  value={lumpSumDate}
                  onChange={(e) => setLumpSumDate(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg font-semibold bg-white focus:outline-none focus:border-ragucci-gold"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-ragucci-primary uppercase mb-1">
                  Medio de Pago / Cuenta *
                </label>
                <select
                  value={lumpSumAccount}
                  onChange={(e) => setLumpSumAccount(e.target.value as any)}
                  className="w-full p-2 border border-gray-300 rounded-lg font-bold bg-white focus:outline-none focus:border-ragucci-gold text-ragucci-primary"
                >
                  <option value="banco">🏦 Banco (Transferencia)</option>
                  <option value="efectivo">💵 Efectivo (Caja Local)</option>
                  <option value="dolar">💵 Dólares USD</option>
                </select>
              </div>
            </div>

            {/* Detalle / Nota / Nro Comprobante */}
            <div>
              <label className="block text-[11px] font-extrabold text-ragucci-primary uppercase mb-1">
                Comprobante / Detalle del Pago (Opcional)
              </label>
              <input
                type="text"
                value={lumpSumNote}
                onChange={(e) => setLumpSumNote(e.target.value)}
                placeholder="Ej: Transferencia semanal / Pago parcial confección"
                className="w-full p-2 border border-gray-300 rounded-lg font-semibold text-xs focus:outline-none focus:border-ragucci-gold"
              />
            </div>

            {/* Checkbox Descontar de Caja */}
            <div className="bg-amber-50 p-3 rounded-lg border border-amber-200">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-800 text-xs">
                <input
                  type="checkbox"
                  checked={lumpSumDescontarDeCaja}
                  onChange={(e) => setLumpSumDescontarDeCaja(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                />
                <span>Descontar automáticamente de la Caja del negocio (Egreso)</span>
              </label>
              <p className="text-[10px] text-gray-500 mt-1 ml-6">
                Registra un movimiento de egreso bajo la categoría "✂️ Taller: {lumpSumWorkshopGroup}".
              </p>
            </div>

            {/* Footer Buttons */}
            <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setShowLumpSumModal(false)}
                className="bg-gray-200 hover:bg-gray-300 text-gray-700 font-extrabold text-xs uppercase px-4 py-2 rounded-lg cursor-pointer transition-colors"
                disabled={isSubmittingLumpSum}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs uppercase px-5 py-2 rounded-lg cursor-pointer shadow-md transition-all flex items-center gap-1.5"
                disabled={isSubmittingLumpSum}
              >
                <Check className="w-4 h-4" />
                <span>{isSubmittingLumpSum ? 'Guardando...' : 'Confirmar Pago'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: ACCION PARA TRABAJO INDIVIDUAL (MARCAR RENDIDO VS PAGAR CON CAJA) */}
      {actionModalItem && (
        <Modal
          isOpen={!!actionModalItem}
          onClose={() => setActionModalItem(null)}
          title={`Control de Trabajo: ${actionModalItem.client}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-xs font-sans">
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
              <div className="text-[11px] text-gray-500 font-bold uppercase">Prenda / Trabajo</div>
              <div className="text-sm font-black text-ragucci-primary">{actionModalItem.detail}</div>
              <div className="text-xs text-gray-600 font-semibold mt-0.5">
                Taller: <strong className="text-ragucci-primary">{actionModalItem.workshopGroup}</strong> · Importe: <strong className="text-emerald-700">${formatMoney(actionModalItem.amount)}</strong>
              </div>
            </div>

            <p className="text-gray-600 font-medium text-xs">
              ¿Cómo deseas registrar este trabajo del taller?
            </p>

            <div className="space-y-2.5">
              {/* Opción 1: Marcar como Rendido / A cuenta (Sin descontar de caja) */}
              <button
                type="button"
                onClick={() => handleMarkItemAsRendered(actionModalItem)}
                className="w-full text-left p-3 rounded-xl border-2 border-emerald-400 bg-emerald-50/50 hover:bg-emerald-100/60 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-900 text-xs flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>🟢 Marcar como Rendido / Liquidado</span>
                  </span>
                  <span className="text-[10px] bg-emerald-200 text-emerald-900 font-extrabold px-2 py-0.5 rounded">
                    Recomendado
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 font-medium mt-1">
                  Marca el trabajo como pagado operativamente <strong>sin generar un nuevo movimiento de caja</strong> (ideal si ya hiciste pagos por monto o entregas a cuenta al taller).
                </p>
              </button>

              {/* Opción 2: Pagar Trabajo con Egreso de Caja */}
              <button
                type="button"
                onClick={() => handleStartItemExpensePayment(actionModalItem)}
                className="w-full text-left p-3 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 transition-all cursor-pointer group"
              >
                <div className="font-extrabold text-ragucci-primary text-xs flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-ragucci-gold" />
                  <span>💵 Pagar Trabajo con Egreso de Caja</span>
                </div>
                <p className="text-[11px] text-gray-500 font-medium mt-1">
                  Abre el modal para seleccionar medio de pago (Banco/Efectivo/USD) y <strong>descontar los ${formatMoney(actionModalItem.amount)} de la caja</strong>.
                </p>
              </button>
            </div>

            <div className="pt-2 flex justify-end border-t border-gray-200">
              <button
                type="button"
                onClick={() => setActionModalItem(null)}
                className="text-gray-500 hover:text-gray-700 font-bold text-xs px-3 py-1 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Expense Payment Confirmation Modal */}
      <ExpensePaymentModal
        isOpen={!!paymentModalItem}
        onClose={() => {
          setPaymentModalItem(null);
          setActiveWorkshopItemForPayment(null);
        }}
        item={paymentModalItem}
        onConfirm={handleConfirmWorkshopPayment}
      />
    </div>
  );
};

