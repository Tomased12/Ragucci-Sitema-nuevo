import { ProductItem, Order } from '../types';
import { formatMoney } from './formatters';

export interface CostStatusItem {
  key: 'telas' | 'forreria' | 'arreglos';
  label: string;
  status: 'ok' | 'no' | 'pending';
  value?: number;
}

export function getProductCostStatuses(p: ProductItem, orderOrigin?: string): CostStatusItem[] {
  const upper = (p.description || '').toUpperCase();
  const isArreglo = upper.includes('ARREGLO');
  const isRTW = upper.includes('RTW') || upper.includes('TERMINADO') || (orderOrigin && (orderOrigin.includes('Tienda Nube') || orderOrigin.includes('RTW')));
  const isMedida = !isArreglo && !isRTW;
  const isForreriaApplicable = isMedida && /SACO|AMBO|SOBRETODO|SMOKING|TRAJE/.test(upper);

  const statuses: CostStatusItem[] = [];

  if (isMedida) {
    // Telas (solo aplica para productos A Medida, no RTW ni Arreglos)
    if (p.costs?.noTelas) {
      statuses.push({ key: 'telas', label: 'Tela', status: 'no' });
    } else if ((p.costs?.telas || 0) > 0) {
      statuses.push({ key: 'telas', label: 'Tela', status: 'ok', value: p.costs.telas });
    } else {
      statuses.push({ key: 'telas', label: 'Tela', status: 'pending' });
    }

    // Forrería (solo aplica para Saco, Ambo, Sobretodo, Smoking y Traje a medida)
    if (isForreriaApplicable) {
      if (p.costs?.noForreria) {
        statuses.push({ key: 'forreria', label: 'Forrería', status: 'no' });
      } else if ((p.costs?.forreria || 0) > 0) {
        statuses.push({ key: 'forreria', label: 'Forrería', status: 'ok', value: p.costs.forreria });
      } else {
        statuses.push({ key: 'forreria', label: 'Forrería', status: 'pending' });
      }
    }
  }

  // Arreglos (if isArreglo or if product has arreglos cost/details)
  if (isArreglo || (p.costs?.arreglos && p.costs.arreglos > 0) || p.costs?.noArreglos) {
    if (p.costs?.noArreglos) {
      statuses.push({ key: 'arreglos', label: 'Arreglos', status: 'no' });
    } else if ((p.costs?.arreglos || 0) > 0) {
      statuses.push({ key: 'arreglos', label: 'Arreglos', status: 'ok', value: p.costs.arreglos });
    } else if (isArreglo) {
      statuses.push({ key: 'arreglos', label: 'Arreglos', status: 'pending' });
    }
  }

  return statuses;
}

export function getOrderPendingCosts(order: Order): CostStatusItem[] {
  if (!order.products || order.products.length === 0) return [];

  const allStatuses: CostStatusItem[] = [];
  order.products.forEach(p => {
    const statuses = getProductCostStatuses(p, order.origin);
    statuses.forEach(s => {
      if (s.status === 'pending') {
        allStatuses.push(s);
      }
    });
  });

  return allStatuses;
}

export function isTiendaNubeOrder(order?: Partial<Order> | null): boolean {
  if (!order) return false;
  if (order.tiendaNubeOrderId) return true;
  const orig = (order.origin || '').toLowerCase();
  if (orig.includes('nube')) return true;
  if (order.rtwItems && order.rtwItems.length > 0) {
    return order.rtwItems.every(r => r.channel === 'tienda_nube');
  }
  return false;
}

export function isLocalRtwOrder(order?: Partial<Order> | null): boolean {
  if (!order) return false;
  if (isTiendaNubeOrder(order)) return false;
  const hasRtw = Boolean((order.rtwItems && order.rtwItems.length > 0) || (order.origin || '').toLowerCase().includes('rtw'));
  return hasRtw;
}
