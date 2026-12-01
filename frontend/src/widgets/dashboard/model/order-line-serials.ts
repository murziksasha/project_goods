import type { Product } from '../../../entities/product';
import type { Sale } from '../../../entities/sale';

export type ProductSerialAvailability = {
  labelKey: string;
  selectable: boolean;
};

export type SerialUsage = {
  current: Set<string>;
  other: Set<string>;
};

export const normalizeSerialNumber = (value: string | undefined | null) =>
  String(value ?? '').trim().toUpperCase();

export const collectOccupiedSerialNumbers = (
  serialNumbers: Iterable<string | undefined | null>,
): string[] => {
  const occupied = new Set<string>();

  for (const serial of serialNumbers) {
    const normalized = normalizeSerialNumber(serial);
    if (normalized) {
      occupied.add(normalized);
    }
  }

  return [...occupied];
};

export const buildInMemorySerialUsageSale = (
  serialNumbers: string[],
): Pick<Sale, 'id' | 'product' | 'lineItems'> => ({
  id: '',
  product: { id: '', article: '', name: '', serialNumber: '' },
  lineItems: collectOccupiedSerialNumbers(serialNumbers).map((serial, index) => ({
    id: `memory-${index}`,
    kind: 'product' as const,
    name: '',
    price: 0,
    quantity: 1,
    warrantyPeriod: 0,
    serialNumbers: [serial],
  })),
});

export const getSaleSerialUsage = (
  sales: Array<Pick<Sale, 'id' | 'product' | 'lineItems'>>,
  currentSaleId: string,
): SerialUsage => {
  const current = new Set<string>();
  const other = new Set<string>();

  sales.forEach((sale) => {
    const target = sale.id === currentSaleId ? current : other;
    const saleLevelSerial = normalizeSerialNumber(sale.product?.serialNumber);
    if (saleLevelSerial) target.add(saleLevelSerial);

    (sale.lineItems ?? []).forEach((lineItem) => {
      if (lineItem.kind !== 'product') return;
      (lineItem.serialNumbers ?? [])
        .map(normalizeSerialNumber)
        .filter(Boolean)
        .forEach((serial) => target.add(serial));
    });
  });

  return { current, other };
};

export const filterBindableSerialProducts = (
  products: Product[],
  occupiedSerials: Set<string>,
  keepSerials: Set<string> = new Set(),
): Product[] =>
  products.filter((product) => {
    const serial = normalizeSerialNumber(product.serialNumber);
    if (!serial) return false;
    if (keepSerials.has(serial)) return true;
    return !occupiedSerials.has(serial);
  });

export const getProductSerialAvailability = (
  product: Product,
  serialUsage: SerialUsage,
): ProductSerialAvailability => {
  const serial = normalizeSerialNumber(product.serialNumber);

  if (!product.isActive) {
    return { labelKey: 'orders.serialAvailability.inactive', selectable: false };
  }
  if (serial && serialUsage.current.has(serial)) {
    return {
      labelKey: 'orders.serialAvailability.alreadyInThisOrder',
      selectable: false,
    };
  }
  if (serial && serialUsage.other.has(serial)) {
    return {
      labelKey: 'orders.serialAvailability.linkedToAnotherOrder',
      selectable: false,
    };
  }
  if (!product.isInStock || product.freeQuantity <= 0) {
    return { labelKey: 'orders.serialAvailability.noFreeStock', selectable: false };
  }

  return { labelKey: 'orders.serialAvailability.free', selectable: true };
};

export const buildSerializedProductLineItem = ({
  product,
  price,
  warrantyPeriod,
  catalogProductId,
}: {
  product: Product;
  price: number;
  warrantyPeriod: number;
  catalogProductId?: string;
}) => ({
  kind: 'product' as const,
  productId: product.id,
  ...(catalogProductId ? { catalogProductId } : {}),
  name: product.name,
  price,
  quantity: 1,
  warrantyPeriod,
  serialNumbers: [normalizeSerialNumber(product.serialNumber)],
});