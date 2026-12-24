import type React from 'react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { Sale } from '../../../../../entities/sale';
import {
  createServiceCatalogItem,
  getServiceCatalogItems,
  updateServiceCatalogItem,
  reorderServiceCatalog,
} from '../../../../../entities/service-catalog';
import type { ServiceCatalogItem } from '../../../../../entities/service-catalog';
import {
  initialServiceCatalogForm,
  toServiceCatalogForm,
} from '../../../../../entities/service-catalog';
import {
  getProducts,
} from '../../../../../entities/product';
import {
  useProductSuggestionReorder,
  mergeProductsWithLatestSortOrders,
} from '../../../model/product-suggestion-reorder';
import { getOccupiedSerialNumbers } from '../../../../../entities/sale';
import {
  createSupplier,
  getSuppliers,
} from '../../../../../entities/supplier';
import type {
  Supplier,
  SupplierFormValues,
} from '../../../../../entities/supplier';
import type {
  SupplierOrder,
  SupplierOrderFormValues,
} from '../../../../../entities/supplier-order';
import { createSupplierOrder } from '../../../../../entities/supplier-order';
import type {
  Product,
  ProductModelUpdatePayload,
} from '../../../../../entities/product';
import type { CatalogProduct } from '../../../../../entities/catalog-product';
import { getWarehouseSettings } from '../../../../../entities/warehouse-settings';
import type { WarehouseItem } from '../../../../../entities/warehouse-settings';
import {
  formatProductSalePrice,
  getProductSalePriceByTier,
  getRetailSalePrice,
  hasWholesaleSalePrice,
  matchesProductSalePriceTier,
  type ProductSalePriceTier,
} from '../../../../../entities/product';
import {
  formatServiceSalePrice,
  getServiceSalePriceByTier,
  hasServiceWholesaleSalePrice,
  matchesServiceSalePriceTier,
  type ServiceSalePriceTier,
} from '../../../../../entities/service-catalog';
import {
  MONEY_FIELD_COMMIT_MS,
  PRICE_STEPPER_PRECISION,
  PRICE_STEPPER_STEP,
} from '../../../../../shared/lib/price-stepper';
import { NumberStepper } from '../../../../../shared/ui/NumberStepper';
import { ProductSalePriceField } from '../../../../../entities/product';
import { ProductSalePriceTierToggle } from '../../../../../entities/product';
import { ServiceSalePriceTierToggle } from '../../../../../entities/service-catalog';
import { parseDecimal } from '../../../../../shared/lib/decimal';
import { formatCurrency } from '../../../../../shared/lib/format';
import { useDismissibleSuggestions } from '../../../../../shared/lib/useDismissibleSuggestions';
import { useReorderableSuggestions } from '../../../../../shared/lib/useReorderableSuggestions';
import { ReorderableSuggestionItem } from '../../../../../shared/ui/ReorderableSuggestionItem';
import type { PrintForm } from '../../../../../entities/settings';
import {
  SupplierOrderModal,
  type SupplierOrderModalSubmitPayload,
} from '../modals/SupplierOrderModal';
import { ProductModelModal } from '../modals/ProductModelModal';
import { SerialBindModal } from '../modals/SerialBindModal';
import {
  buildOrderDetailProductSuggestions,
  collectOrderDetailCandidateSerials,
  findSelectableStockProductByName,
} from '../../../model/create-order-products';
import {
  buildMissingServicePayload,
  findExactServiceSuggestion,
  resolveOrCreateServiceCatalogItem,
  shouldCreateMissingServiceOnSubmit,
} from '../../../model/missingService';
import {
  queryClient,
  queryKeys,
} from '../../../../../shared/api/queryClient';
import { canRemoveLineItemAfterPayment } from '../../../model/line-item-ops';
import {
  getGroupedLinePriceSummary,
  groupProductLineItems,
} from '../../../model/order-line-item-groups';
import {
  buildSerializedProductLineItem,
  collectOccupiedSerialNumbers,
  filterBindableSerialProducts,
  getProductSerialAvailability,
  getSaleSerialUsage,
  normalizeSerialNumber,
  type ProductSerialAvailability,
  type SerialUsage,
} from '../../../model/order-line-serials';
import {
  getDiscount,
  getWarrantyOptions,
  isProductAvailableForOrder,
  normalizeProductLookupValue,
  stockLockedRepairStatuses,
  withSupplierOrderLinkNote,
  type OrderLineItem,
  type OrderLineItemKind,
  type OrderStatus,
  type RepairStatus,
} from '../workspace/orders-workspace-shared';
import { OrderDetailCatalogServiceEditorModal } from './OrderDetailCatalogServiceEditorModal';

export interface OrderDetailLineItemsPanelProps {
  kind: OrderLineItemKind;
  sales: Sale[];
  currentSaleId: string;
  currentSaleRecordNumber?: string;
  currentClientId: string;
  currentStatus: OrderStatus;
  items: OrderLineItem[];
  allItems: OrderLineItem[];
  products: Product[];
  supplierOrders?: SupplierOrder[];
  /** Saved print forms for stock labels; `null` while settings are loading. */
  printForms: PrintForm[] | null;
  catalogProducts: CatalogProduct[];
  onOpenSupplierOrder?: (
    supplierOrderId: string,
    itemIndex: number,
  ) => void;
  /**
   * Resolves `false` when the item was not saved (e.g. 409 conflict); the
   * add-row then keeps the typed values.
   */
  onAddItem: (item: Omit<OrderLineItem, 'id'>) => Promise<boolean> | void;
  onReplaceItem: (
    itemId: string,
    itemIndex: number | undefined,
    items: Array<Omit<OrderLineItem, 'id'>>,
  ) => Promise<boolean> | void;
  onRemoveItem: (itemId: string, itemIndex?: number) => void;
  onUpdateItem: (
    itemId: string,
    itemIndex: number | undefined,
    patch: Partial<
      Pick<
        OrderLineItem,
        | 'name'
        | 'productId'
        | 'serviceId'
        | 'price'
        | 'quantity'
        | 'warrantyPeriod'
        | 'serialNumbers'
        | 'costMethod'
        | 'recordedMinutes'
        | 'fixedCost'
        | 'hourlyCost'
        | 'directExpenses'
        | 'unitCostOverride'
      >
    >,
  ) => Promise<boolean> | void;
  onReturnItem: (item: OrderLineItem) => void;
  paidAmount: number;
  discount: ReturnType<typeof getDiscount>;
  isReadOnly: boolean;
  onSupplierOrderCreated: () => Promise<void>;
  onUpdateProductModel: (
    payload: ProductModelUpdatePayload,
  ) => Promise<boolean>;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
  canManageOrders?: boolean;
  canManageFinancialCosts?: boolean;
}

type ProductEntrySuggestion =
  | {
      type: 'catalog';
      catalogProduct: CatalogProduct;
      price: number;
      warrantyPeriod: number;
    }
  | { type: 'stock'; product: Product; warehouseName: string };

const COLLAPSE_ICON_EXPANDED = '\u2303';
const COLLAPSE_ICON_COLLAPSED = '\u2304';
const EM_DASH = '\u2014';

export const OrderDetailLineItemsPanel: React.FC<
  OrderDetailLineItemsPanelProps
> = ({
  kind,
  sales,
  currentSaleId,
  currentSaleRecordNumber,
  currentClientId,
  currentStatus,
  items,
  allItems,
  products,
  supplierOrders,
  printForms,
  catalogProducts,
  onOpenSupplierOrder,
  onAddItem,
  onReplaceItem,
  onRemoveItem,
  onUpdateItem,
  onReturnItem,
  paidAmount,
  discount,
  isReadOnly,
  onSupplierOrderCreated,
  onUpdateProductModel,
  onError,
  onSuccess,
  canManageOrders = true,
  canManageFinancialCosts = false,
}) => {
  const { t } = useTranslation();
  const warrantyOptions = getWarrantyOptions();
  const isProductKind = kind === 'product';

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [priceTier, setPriceTier] =
    useState<ProductSalePriceTier | null>(null);
  const [priceTierByItemId, setPriceTierByItemId] = useState<
    Record<string, ProductSalePriceTier | null>
  >({});
  const [servicePriceTier, setServicePriceTier] =
    useState<ServiceSalePriceTier | null>(null);
  const [servicePriceTierByItemId, setServicePriceTierByItemId] =
    useState<Record<string, ServiceSalePriceTier | null>>({});
  const [entryService, setEntryService] =
    useState<ServiceCatalogItem | null>(null);
  const [catalogServicesById, setCatalogServicesById] = useState<
    Record<string, ServiceCatalogItem>
  >({});
  const requestedCatalogServiceIdsRef = useRef(new Set<string>());
  const [activePriceContext, setActivePriceContext] = useState<
    'entry' | string
  >('entry');
  const [quantity, setQuantity] = useState('1');
  const [warrantyPeriod, setWarrantyPeriod] = useState(
    kind === 'service' ? '1' : '0',
  );
  const [serviceSuggestions, setServiceSuggestions] = useState<
    ServiceCatalogItem[]
  >([]);
  const [productSuggestions, setProductSuggestions] = useState<
    ProductEntrySuggestion[]
  >([]);
  const productReorderCoordinator = useProductSuggestionReorder();
  const [productStockGate, setProductStockGate] = useState({
    occupiedSerialNumbers: [] as string[],
    occupancyUnavailable: false,
  });
  const [selectedServiceId, setSelectedServiceId] = useState<
    string | undefined
  >();
  const [selectedProductId, setSelectedProductId] = useState<
    string | undefined
  >();
  const productsById = useMemo(
    () =>
      Object.fromEntries(
        products.map((product) => [product.id, product]),
      ),
    [products],
  );
  const selectedStockProduct = useMemo(
    () =>
      selectedProductId
        ? (productsById[selectedProductId] ?? null)
        : null,
    [productsById, selectedProductId],
  );
  const [selectedCatalogProductId, setSelectedCatalogProductId] =
    useState<string | undefined>();
  const [isServiceLookupLoading, setIsServiceLookupLoading] =
    useState(false);
  const [isProductLookupLoading, setIsProductLookupLoading] =
    useState(false);
  const {
    rootRef: lineItemSuggestionsRootRef,
    panelRef: lineItemSuggestionsPanelRef,
    isVisible: isLineItemSuggestionsVisible,
  } = useDismissibleSuggestions({
    query: name,
    isActive:
      !isReadOnly &&
      (kind === 'product'
        ? productSuggestions.length > 0 || isProductLookupLoading
        : serviceSuggestions.length > 0 || isServiceLookupLoading),
  });
  const [selectedService, setSelectedService] =
    useState<ServiceCatalogItem | null>(null);
  const [serviceForm, setServiceForm] = useState(
    initialServiceCatalogForm,
  );
  const [editingItemId, setEditingItemId] = useState<string | null>(
    null,
  );
  const [isCatalogSaving, setIsCatalogSaving] = useState(false);
  const [isCreateServiceOpen, setIsCreateServiceOpen] =
    useState(false);
  const [createServiceForm, setCreateServiceForm] = useState(
    initialServiceCatalogForm,
  );
  const [isCreateServiceSaving, setIsCreateServiceSaving] =
    useState(false);
  const [
    pendingMissingServiceItemId,
    setPendingMissingServiceItemId,
  ] = useState<string | null>(null);
  const [serialsEditingItem, setSerialsEditingItem] =
    useState<OrderLineItem | null>(null);
  const [serialBindWarehouses, setSerialBindWarehouses] = useState<
    WarehouseItem[]
  >([]);
  const [productLookupWarehouses, setProductLookupWarehouses] =
    useState<WarehouseItem[]>([]);
  const nameRef = useRef(name);
  // Blocks a second Enter/click while the add is still being saved.
  const isSubmittingItemRef = useRef(false);
  const productsRef = useRef(products);
  const catalogProductsRef = useRef(catalogProducts);
  const salesRef = useRef(sales);
  const currentSaleIdRef = useRef(currentSaleId);
  const productLookupWarehousesRef = useRef(productLookupWarehouses);
  const productStockGateRef = useRef(productStockGate);
  useEffect(() => {
    nameRef.current = name;
    productsRef.current = products;
    catalogProductsRef.current = catalogProducts;
    salesRef.current = sales;
    currentSaleIdRef.current = currentSaleId;
    productLookupWarehousesRef.current = productLookupWarehouses;
    productStockGateRef.current = productStockGate;
  });
  const [priceDrafts, setPriceDrafts] = useState<
    Record<string, string>
  >({});
  const priceDraftsRef = useRef(priceDrafts);
  const itemsRef = useRef(items);
  const onUpdateItemRef = useRef(onUpdateItem);
  useEffect(() => {
    priceDraftsRef.current = priceDrafts;
    itemsRef.current = items;
    onUpdateItemRef.current = onUpdateItem;
  }, [priceDrafts, items, onUpdateItem]);
  const priceCommitTimersRef = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});
  const [isSupplierOrderModalOpen, setIsSupplierOrderModalOpen] =
    useState(false);
  const [supplierOrderProductName, setSupplierOrderProductName] =
    useState('');
  const [
    supplierOrderInitialQuantity,
    setSupplierOrderInitialQuantity,
  ] = useState(1);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isSuppliersLoading, setIsSuppliersLoading] = useState(false);
  const [availableSerialProducts, setAvailableSerialProducts] =
    useState<Product[]>([]);
  const [
    occupiedSerialsOnOtherSales,
    setOccupiedSerialsOnOtherSales,
  ] = useState<Set<string>>(() => new Set());
  const [isSerialLookupLoading, setIsSerialLookupLoading] =
    useState(false);
  const [productModelContext, setProductModelContext] = useState<{
    name: string;
    printProduct: Product | null;
  } | null>(null);
  const [productModelWarehouses, setProductModelWarehouses] =
    useState<WarehouseItem[]>([]);
  const serviceLookupQuery = kind === 'service' ? name.trim() : '';
  const hasExactServiceSuggestion = serviceSuggestions.some(
    (service) =>
      service.name.trim().toLowerCase() ===
      serviceLookupQuery.toLowerCase(),
  );
  const canCreateMissingService =
    kind === 'service' &&
    serviceLookupQuery.length >= 2 &&
    !isServiceLookupLoading &&
    serviceSuggestions.length === 0 &&
    !hasExactServiceSuggestion;
  const serialUsage = useMemo((): SerialUsage => {
    if (!isProductKind)
      return { current: new Set(), other: new Set() };
    return getSaleSerialUsage(sales, currentSaleId);
  }, [isProductKind, currentSaleId, sales]);
  const productsBySerial = useMemo(() => {
    if (!isProductKind) return new Map<string, Product>();
    const map = new Map<string, Product>();
    products.forEach((product) => {
      const serial = normalizeSerialNumber(product.serialNumber);
      if (serial && !map.has(serial)) {
        map.set(serial, product);
      }
    });
    return map;
  }, [isProductKind, products]);
  const lineItemGroups = useMemo(() => {
    if (!isProductKind) {
      return items.map((item) => ({
        key: item.id || item.name,
        name: item.name,
        items: [item],
        totalQuantity: item.quantity,
      }));
    }
    return groupProductLineItems(items);
  }, [isProductKind, items]);
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<
    Set<string>
  >(() => new Set());
  const previousItemIdsRef = useRef<string[]>([]);
  const previousSaleIdRef = useRef(currentSaleId);
  useEffect(() => {
    if (previousSaleIdRef.current !== currentSaleId) {
      previousSaleIdRef.current = currentSaleId;
      previousItemIdsRef.current = items.map((item) => item.id);
      setExpandedGroupKeys(new Set());
      return;
    }

    if (!isProductKind) {
      previousItemIdsRef.current = items.map((item) => item.id);
      return;
    }

    const previousIds = new Set(previousItemIdsRef.current);
    setExpandedGroupKeys((current) => {
      let changed = false;
      const next = new Set(current);
      lineItemGroups.forEach((group) => {
        if (group.items.length < 2) {
          if (next.delete(group.key)) changed = true;
          return;
        }
        const hasNewItem = group.items.some(
          (item) => item.id && !previousIds.has(item.id),
        );
        if (
          hasNewItem &&
          previousIds.size > 0 &&
          !next.has(group.key)
        ) {
          next.add(group.key);
          changed = true;
        }
      });
      return changed ? next : current;
    });
    previousItemIdsRef.current = items.map((item) => item.id);
  }, [currentSaleId, isProductKind, items, lineItemGroups]);
  const lastVisibleItemId = useMemo(() => {
    for (
      let index = lineItemGroups.length - 1;
      index >= 0;
      index -= 1
    ) {
      const group = lineItemGroups[index];
      const isGrouped = isProductKind && group.items.length >= 2;
      const isExpanded =
        !isGrouped || expandedGroupKeys.has(group.key);
      if (!isExpanded) continue;
      return group.items[group.items.length - 1]?.id ?? null;
    }
    return null;
  }, [expandedGroupKeys, isProductKind, lineItemGroups]);
  const toggleProductGroup = (groupKey: string) => {
    setExpandedGroupKeys((current) => {
      const next = new Set(current);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };
  useEffect(() => {
    setPriceDrafts((current) => {
      const itemIds = new Set(items.map((item) => item.id));
      const nextEntries = Object.entries(current).filter(([itemId]) =>
        itemIds.has(itemId),
      );

      if (nextEntries.length === Object.keys(current).length)
        return current;

      return Object.fromEntries(nextEntries);
    });
  }, [items]);
  const occupiedSerials = useMemo(() => {
    if (!isProductKind) return new Set<string>();

    const occupied = new Set<string>(occupiedSerialsOnOtherSales);

    sales.forEach((candidateSale) => {
      const saleLevelSerial = normalizeSerialNumber(
        candidateSale.product?.serialNumber,
      );
      if (saleLevelSerial) {
        occupied.add(saleLevelSerial);
      }
    });

    items.forEach((lineItem) => {
      if (lineItem.kind !== 'product') return;
      if (
        serialsEditingItem &&
        lineItem.id === serialsEditingItem.id
      ) {
        return;
      }

      (lineItem.serialNumbers ?? [])
        .map(normalizeSerialNumber)
        .filter(Boolean)
        .forEach((serial) => occupied.add(serial));
    });

    return occupied;
  }, [
    isProductKind,
    items,
    occupiedSerialsOnOtherSales,
    sales,
    serialsEditingItem,
  ]);
  const getProductSuggestionState = useCallback(
    (product: Product): ProductSerialAvailability => {
      if (!isProductKind)
        return {
          labelKey: 'orders.serialAvailability.free',
          selectable: true,
        };
      return getProductSerialAvailability(product, serialUsage);
    },
    [isProductKind, serialUsage],
  );
  const canRemoveItemAfterPayment = (item: OrderLineItem) =>
    canRemoveLineItemAfterPayment(
      allItems,
      item.id,
      undefined,
      paidAmount,
      discount,
    );
  const canRemoveServiceItem = (item: OrderLineItem) =>
    !isReadOnly && canRemoveItemAfterPayment(item);
  const isIssuedSale = currentStatus === 'issued';
  const canDirectRemoveProductItem = (item: OrderLineItem) =>
    item.kind === 'product' &&
    !isReadOnly &&
    canRemoveItemAfterPayment(item) &&
    (item.serialNumbers ?? []).length === 0;
  const isRepairFinalStockStatus = stockLockedRepairStatuses.has(
    currentStatus as RepairStatus,
  );
  const canReturnIssuedProductItem = (item: OrderLineItem) =>
    item.kind === 'product' &&
    (isIssuedSale || isRepairFinalStockStatus) &&
    (item.serialNumbers ?? []).length > 0;
  const getProductActionBlockedReason = (item: OrderLineItem) => {
    if (canDirectRemoveProductItem(item)) return '';
    if (canReturnIssuedProductItem(item)) return '';
    if (isIssuedSale && (item.serialNumbers ?? []).length === 0) {
      return t('orders.messages.errors.bindSerialBeforeReturnDetail');
    }
    if (isReadOnly) {
      return t('orders.messages.errors.useReturnFlow');
    }
    if (!canRemoveItemAfterPayment(item)) {
      return t('orders.messages.errors.refundBeforeRemoveItem');
    }
    if ((item.serialNumbers ?? []).length > 0) {
      return t('orders.messages.errors.unbindSerialsFirst');
    }
    return t('orders.messages.errors.actionUnavailable');
  };

  const openSupplierOrderModalForSerialItem = async () => {
    if (!serialsEditingItem) return;
    const productName = serialsEditingItem.name.trim();
    const quantity = Math.max(
      1,
      Math.floor(serialsEditingItem.quantity),
    );
    // Close serial bind first so nested scroll locks cannot leave table overflow stuck.
    setSerialsEditingItem(null);
    setIsSuppliersLoading(true);
    try {
      const supplierData = await getSuppliers('');
      setSuppliers(supplierData);
      setSupplierOrderProductName(productName);
      setSupplierOrderInitialQuantity(quantity);
      setIsSupplierOrderModalOpen(true);
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedLoadSuppliers'),
      );
    } finally {
      setIsSuppliersLoading(false);
    }
  };

  const handleSerialBindSave = async (uniqueSerials: string[]) => {
    if (!serialsEditingItem) return;

    if (isReadOnly) {
      onError(t('orders.messages.errors.editingBlocked'));
      return;
    }

    if (uniqueSerials.length > serialsEditingItem.quantity) {
      onError(t('orders.messages.errors.serialCountExceedsQty'));
      return;
    }

    const conflictingSerials = uniqueSerials.filter((serial) =>
      occupiedSerials.has(serial),
    );
    if (conflictingSerials.length > 0) {
      onError(
        t('orders.messages.errors.serialAlreadyLinked', {
          serials: conflictingSerials.join(', '),
        }),
      );
      return;
    }

    const serialProducts = uniqueSerials.map((serial) => {
      const matchedProduct = products.find(
        (candidate) =>
          normalizeSerialNumber(candidate.serialNumber) === serial,
      );
      return { serial, product: matchedProduct };
    });
    const missingSerials = serialProducts
      .filter(({ product }) => !product)
      .map(({ serial }) => serial);
    if (missingSerials.length > 0) {
      onError(
        t('orders.messages.errors.serialNotInStock', {
          serials: missingSerials.join(', '),
        }),
      );
      return;
    }

    const unavailableSerials = serialProducts
      .filter(({ product }) => {
        if (!product) return false;
        if (
          product.id === (serialsEditingItem.productId ?? '').trim()
        ) {
          return false;
        }
        return !isProductAvailableForOrder(product);
      })
      .map(({ serial }) => serial);
    if (unavailableSerials.length > 0) {
      onError(
        t('orders.messages.errors.serialNoFreeStock', {
          serials: unavailableSerials.join(', '),
        }),
      );
      return;
    }

    const editingItemId = serialsEditingItem.id;

    if (uniqueSerials.length === 0) {
      const saveResult = onUpdateItem(editingItemId, undefined, {
        productId: undefined,
        serialNumbers: [],
      });
      setSerialsEditingItem(null);
      if ((await saveResult) !== false) {
        onSuccess(t('orders.messages.success.serialsUpdated'));
      }
      return;
    }

    const shouldSplitSerializedLine =
      serialsEditingItem.quantity > 1 || uniqueSerials.length > 1;
    if (shouldSplitSerializedLine) {
      const nextSplitItems: Array<Omit<OrderLineItem, 'id'>> =
        serialProducts.map(({ serial, product }) =>
          product
            ? buildSerializedProductLineItem({
                product,
                price: serialsEditingItem.price,
                warrantyPeriod: serialsEditingItem.warrantyPeriod,
                catalogProductId: serialsEditingItem.catalogProductId,
              })
            : {
                kind: 'product' as const,
                productId: undefined,
                ...(serialsEditingItem.catalogProductId
                  ? {
                      catalogProductId:
                        serialsEditingItem.catalogProductId,
                    }
                  : {}),
                name: serialsEditingItem.name,
                price: serialsEditingItem.price,
                quantity: 1,
                warrantyPeriod: serialsEditingItem.warrantyPeriod,
                serialNumbers: [serial],
              },
        );
      const remainingQuantity =
        serialsEditingItem.quantity - uniqueSerials.length;
      if (remainingQuantity > 0) {
        nextSplitItems.push({
          kind: 'product',
          productId: undefined,
          ...(serialsEditingItem.catalogProductId
            ? {
                catalogProductId: serialsEditingItem.catalogProductId,
              }
            : {}),
          name: serialsEditingItem.name,
          price: serialsEditingItem.price,
          quantity: remainingQuantity,
          warrantyPeriod: serialsEditingItem.warrantyPeriod,
          serialNumbers: [],
        });
      }

      const saveResult = onReplaceItem(
        editingItemId,
        undefined,
        nextSplitItems,
      );
      setSerialsEditingItem(null);
      if ((await saveResult) !== false) {
        onSuccess(t('orders.messages.success.serialsUpdated'));
      }
      return;
    }

    const saveResult = onUpdateItem(editingItemId, undefined, {
      productId:
        serialProducts[0]?.product?.id ?? serialsEditingItem.productId,
      name:
        serialProducts[0]?.product?.name ?? serialsEditingItem.name,
      quantity: 1,
      serialNumbers: uniqueSerials,
    });
    setSerialsEditingItem(null);
    if ((await saveResult) !== false) {
      onSuccess(t('orders.messages.success.serialsUpdated'));
    }
  };

  const handleCreateSupplier = async (
    payload: SupplierFormValues,
  ) => {
    try {
      const created = await createSupplier(payload);
      setSuppliers((current) => [created, ...current]);
      return true;
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedCreateSupplier'),
      );
      return false;
    }
  };

  const handleSubmitSupplierOrder = async (
    payload: SupplierOrderModalSubmitPayload,
  ) => {
    const orderBaseId = `SO-${Date.now()}`;
    const createPayload: SupplierOrderFormValues = {
      supplierId: payload.supplierId,
      deliveryDate: payload.deliveryDate,
      supplyType: payload.supplyType,
      number: payload.number.trim() || orderBaseId,
      note: withSupplierOrderLinkNote(
        payload.note,
        currentSaleRecordNumber ?? currentSaleId,
        currentClientId,
      ),
      createdBy: t('common.administrator'),
      orderBaseId,
      status: 'request',
      paymentStatus: 'pending',
      items: payload.items,
    };
    await createSupplierOrder(createPayload);
    await onSupplierOrderCreated();
    onSuccess(t('orders.messages.success.supplierOrderCreated'));
  };

  useEffect(() => {
    if (!isProductKind) {
      setProductLookupWarehouses([]);
      return;
    }

    let isActive = true;
    void getWarehouseSettings()
      .then((settings) => {
        if (isActive) setProductLookupWarehouses(settings.warehouses);
      })
      .catch(() => {
        if (isActive) setProductLookupWarehouses([]);
      });

    return () => {
      isActive = false;
    };
  }, [isProductKind]);

  useEffect(() => {
    if (!serialsEditingItem) {
      setSerialBindWarehouses([]);
      return;
    }

    let isActive = true;
    void getWarehouseSettings()
      .then((settings) => {
        if (isActive) setSerialBindWarehouses(settings.warehouses);
      })
      .catch(() => {
        if (isActive) setSerialBindWarehouses([]);
      });

    return () => {
      isActive = false;
    };
  }, [serialsEditingItem]);

  useEffect(() => {
    if (!isProductKind || !serialsEditingItem) {
      setAvailableSerialProducts([]);
      setOccupiedSerialsOnOtherSales(new Set());
      setIsSerialLookupLoading(false);
      return;
    }

    let isActive = true;
    const normalizeNameForMatch = (value: string) =>
      normalizeProductLookupValue(value)
        .replace(/\([^)]*\)/g, '')
        .replace(/[^a-z0-9\u0400-\u04ff\s-]/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const keepSerials = new Set(
      (serialsEditingItem.serialNumbers ?? [])
        .map(normalizeSerialNumber)
        .filter(Boolean),
    );
    const occupiedOnOtherLines = new Set<string>();
    items.forEach((lineItem) => {
      if (lineItem.kind !== 'product') return;
      if (lineItem.id === serialsEditingItem.id) return;
      (lineItem.serialNumbers ?? [])
        .map(normalizeSerialNumber)
        .filter(Boolean)
        .forEach((serial) => occupiedOnOtherLines.add(serial));
    });
    const loadAvailableSerials = async () => {
      setIsSerialLookupLoading(true);
      try {
        const lineProductId =
          serialsEditingItem.quantity === 1 &&
          (serialsEditingItem.serialNumbers ?? []).length > 0
            ? (serialsEditingItem.productId?.trim() ?? '')
            : '';
        const normalizedLineName = normalizeNameForMatch(
          serialsEditingItem.name,
        );
        const products = lineProductId
          ? await getProducts('')
          : await getProducts(serialsEditingItem.name);
        if (!isActive) return;

        const filtered = products.filter((product) => {
          if (!product.isActive) return false;
          if (!product.serialNumber?.trim()) return false;
          if (product.freeQuantity <= 0) return false;
          if (lineProductId) {
            return product.id === lineProductId;
          }
          return (
            normalizeNameForMatch(product.name) === normalizedLineName
          );
        });

        const candidateSerials = filtered
          .map((product) =>
            normalizeSerialNumber(product.serialNumber),
          )
          .filter(Boolean);
        let occupiedFromOtherSales: string[] = [];
        let occupancyFailed = false;
        try {
          const occupancy = await getOccupiedSerialNumbers({
            excludeSaleId: currentSaleId,
            serials: candidateSerials,
          });
          occupiedFromOtherSales = occupancy.occupied;
        } catch {
          occupancyFailed = true;
          occupiedFromOtherSales = [];
        }
        if (!isActive) return;

        const occupiedOnOtherSales = new Set(
          occupiedFromOtherSales
            .map(normalizeSerialNumber)
            .filter(Boolean),
        );
        if (occupancyFailed) {
          sales.forEach((candidateSale) => {
            (candidateSale.lineItems ?? []).forEach((lineItem) => {
              if (lineItem.kind !== 'product') return;
              if (
                candidateSale.id === currentSaleId &&
                lineItem.id === serialsEditingItem.id
              ) {
                return;
              }
              (lineItem.serialNumbers ?? [])
                .map(normalizeSerialNumber)
                .filter(Boolean)
                .forEach((serial) =>
                  occupiedOnOtherSales.add(serial),
                );
            });
          });
        }
        setOccupiedSerialsOnOtherSales(occupiedOnOtherSales);

        const occupied = new Set<string>([
          ...occupiedOnOtherSales,
          ...occupiedOnOtherLines,
        ]);
        sales.forEach((candidateSale) => {
          const saleLevelSerial = normalizeSerialNumber(
            candidateSale.product?.serialNumber,
          );
          if (saleLevelSerial) occupied.add(saleLevelSerial);
        });

        const sorted = filterBindableSerialProducts(
          filtered,
          occupied,
          keepSerials,
        ).sort((first, second) => {
          const firstTime = new Date(
            first.purchaseDate ?? first.createdAt,
          ).getTime();
          const secondTime = new Date(
            second.purchaseDate ?? second.createdAt,
          ).getTime();
          return firstTime - secondTime;
        });
        setAvailableSerialProducts(sorted);
      } catch {
        if (isActive) setAvailableSerialProducts([]);
      } finally {
        if (isActive) setIsSerialLookupLoading(false);
      }
    };

    void loadAvailableSerials();

    return () => {
      isActive = false;
    };
  }, [
    currentSaleId,
    isProductKind,
    items,
    sales,
    serialsEditingItem,
  ]);

  useEffect(() => {
    setWarrantyPeriod(kind === 'service' ? '1' : '0');
  }, [kind]);

  const resolveCatalogStockDefaults = useCallback(
    (
      catalogName: string,
      occupiedSerialNumbers: string[],
      occupancyUnavailable: boolean,
    ) => {
      const matchingStockProduct = findSelectableStockProductByName({
        products,
        catalogName,
        sales,
        currentSaleId,
        occupiedSerialNumbers,
        occupancyUnavailable,
      });
      return {
        price: matchingStockProduct
          ? getRetailSalePrice(matchingStockProduct)
          : 0,
        warrantyPeriod: matchingStockProduct?.warrantyPeriod ?? 0,
      };
    },
    [currentSaleId, products, sales],
  );

  const rebuildProductSuggestions = useCallback(
    (
      currentQuery: string,
      stockProducts: Product[],
      catProducts: CatalogProduct[],
    ) => {
      const suggestions = buildOrderDetailProductSuggestions({
        products: stockProducts,
        catalogProducts: catProducts,
        sales: salesRef.current,
        query: currentQuery,
        warehouses: productLookupWarehousesRef.current,
        limit: 8,
        currentSaleId: currentSaleIdRef.current,
        occupiedSerialNumbers:
          productStockGateRef.current.occupiedSerialNumbers,
        occupancyUnavailable:
          productStockGateRef.current.occupancyUnavailable,
      });

      const mappedSuggestions: ProductEntrySuggestion[] = [];
      suggestions.forEach((suggestion) => {
        if (suggestion.source === 'stock') {
          const product = stockProducts.find(
            (candidate) => candidate.id === suggestion.productId,
          );
          if (product) {
            mappedSuggestions.push({
              type: 'stock',
              product,
              warehouseName: suggestion.warehouseName ?? '-',
            });
          }
          return;
        }

        const catalogProduct = catProducts.find(
          (product) => product.id === suggestion.catalogProductId,
        );
        if (catalogProduct) {
          const matchingStockProduct = findSelectableStockProductByName({
            products: stockProducts,
            catalogName: catalogProduct.name,
            sales: salesRef.current,
            currentSaleId: currentSaleIdRef.current,
            occupiedSerialNumbers:
              productStockGateRef.current.occupiedSerialNumbers,
            occupancyUnavailable:
              productStockGateRef.current.occupancyUnavailable,
          });
          mappedSuggestions.push({
            type: 'catalog',
            catalogProduct,
            price: matchingStockProduct
              ? getRetailSalePrice(matchingStockProduct)
              : 0,
            warrantyPeriod: matchingStockProduct?.warrantyPeriod ?? 0,
          });
        }
      });

      setProductSuggestions(mappedSuggestions);
    },
    [],
  );
  useEffect(() => {
    if (
      kind !== 'product' ||
      name.trim().length < 2 ||
      Boolean(selectedProductId) ||
      Boolean(selectedCatalogProductId)
    ) {
      setProductSuggestions([]);
      setProductStockGate({
        occupiedSerialNumbers: [],
        occupancyUnavailable: false,
      });
      setIsProductLookupLoading(false);
      return;
    }

    if (productReorderCoordinator.hasUnsavedDrop(name)) {
      return;
    }

    let isActive = true;
    const timeoutId = window.setTimeout(() => {
      void (async () => {
        if (productReorderCoordinator.hasUnsavedDrop(name)) {
          return;
        }
        setIsProductLookupLoading(true);
        try {
          const candidateSerials = collectOrderDetailCandidateSerials({
            products,
            catalogProducts,
            query: name,
          });
          const localSerials = items.flatMap((lineItem) =>
            lineItem.kind === 'product'
              ? (lineItem.serialNumbers ?? [])
              : [],
          );
          let occupiedFromApi: string[] = [];
          let occupancyUnavailable = false;
          if (candidateSerials.length > 0) {
            try {
              const occupancy = await getOccupiedSerialNumbers({
                serials: candidateSerials,
              });
              occupiedFromApi = occupancy.occupied;
            } catch {
              occupancyUnavailable = true;
            }
          }
          if (!isActive) return;
          if (productReorderCoordinator.hasUnsavedDrop(name)) {
            return;
          }
          const occupiedSerialNumbers = collectOccupiedSerialNumbers([
            ...localSerials,
            ...occupiedFromApi,
          ]);
          setProductStockGate({
            occupiedSerialNumbers,
            occupancyUnavailable,
          });
          const suggestions = buildOrderDetailProductSuggestions({
            products,
            catalogProducts,
            sales,
            query: name,
            warehouses: productLookupWarehouses,
            limit: 8,
            currentSaleId,
            occupiedSerialNumbers,
            occupancyUnavailable,
          });
          const mappedSuggestions: ProductEntrySuggestion[] = [];
          suggestions.forEach((suggestion) => {
            if (suggestion.source === 'stock') {
              const stockProduct = products.find(
                (product) => product.id === suggestion.productId,
              );
              if (stockProduct) {
                mappedSuggestions.push({
                  type: 'stock',
                  product: stockProduct,
                  warehouseName: suggestion.warehouseName ?? '-',
                });
              }
              return;
            }

            const catalogProduct = catalogProducts.find(
              (product) => product.id === suggestion.catalogProductId,
            );
            if (catalogProduct) {
              mappedSuggestions.push({
                type: 'catalog',
                catalogProduct,
                ...resolveCatalogStockDefaults(
                  catalogProduct.name,
                  occupiedSerialNumbers,
                  occupancyUnavailable,
                ),
              });
            }
          });
          setProductSuggestions(mappedSuggestions);
        } finally {
          if (isActive) setIsProductLookupLoading(false);
        }
      })();
    }, 250);

    return () => {
      isActive = false;
      window.clearTimeout(timeoutId);
    };
  }, [
    catalogProducts,
    currentSaleId,
    items,
    resolveCatalogStockDefaults,
    kind,
    name,
    productLookupWarehouses,
    productReorderCoordinator,
    products,
    sales,
    selectedCatalogProductId,
    selectedProductId,
  ]);

  useEffect(() => {
    if (
      kind !== 'service' ||
      serviceLookupQuery.length < 2 ||
      Boolean(selectedServiceId)
    ) {
      setServiceSuggestions([]);
      return;
    }

    let isActive = true;
    const timeoutId = window.setTimeout(async () => {
      setIsServiceLookupLoading(true);
      try {
        const services = await getServiceCatalogItems(
          serviceLookupQuery,
        );
        const activeServices = services.filter(
          (service) => service.isActive !== false,
        );
        if (isActive)
          setServiceSuggestions(activeServices.slice(0, 6));
      } catch {
        if (isActive) setServiceSuggestions([]);
      } finally {
        if (isActive) setIsServiceLookupLoading(false);
      }
    }, 350);

    return () => {
      isActive = false;
      window.clearTimeout(timeoutId);
    };
  }, [kind, selectedServiceId, serviceLookupQuery]);

  const rememberCatalogService = (service: ServiceCatalogItem) => {
    requestedCatalogServiceIdsRef.current.add(service.id);
    setCatalogServicesById((current) =>
      current[service.id] === service
        ? current
        : { ...current, [service.id]: service },
    );
  };

  const applyServiceSuggestion = (service: ServiceCatalogItem) => {
    setName(service.name);
    setPrice(formatServiceSalePrice(service.price));
    setServicePriceTier('retail');
    setQuantity('1');
    setWarrantyPeriod('1');
    setSelectedServiceId(service.id);
    setEntryService(service);
    rememberCatalogService(service);
    setServiceSuggestions([]);
  };

  useEffect(() => {
    if (kind !== 'service') return;

    const missingItems = items.filter((item) => {
      const serviceId = item.serviceId;
      if (!serviceId) return false;
      if (requestedCatalogServiceIdsRef.current.has(serviceId))
        return false;
      return true;
    });
    if (missingItems.length === 0) return;

    let isActive = true;
    missingItems.forEach((item) => {
      if (item.serviceId) {
        requestedCatalogServiceIdsRef.current.add(item.serviceId);
      }
    });

    void (async () => {
      const nextEntries: Record<string, ServiceCatalogItem> = {};
      for (const item of missingItems) {
        try {
          const services = await getServiceCatalogItems(item.name);
          if (!isActive) return;
          const match =
            (item.serviceId
              ? services.find(
                  (candidate) => candidate.id === item.serviceId,
                )
              : undefined) ??
            findExactServiceSuggestion(services, item.name) ??
            null;
          if (match) {
            nextEntries[match.id] = match;
            if (item.serviceId && item.serviceId !== match.id) {
              nextEntries[item.serviceId] = match;
            }
          }
        } catch {
          if (item.serviceId) {
            requestedCatalogServiceIdsRef.current.delete(
              item.serviceId,
            );
          }
        }
      }
      if (!isActive || Object.keys(nextEntries).length === 0) return;
      setCatalogServicesById((current) => ({
        ...current,
        ...nextEntries,
      }));
    })();

    return () => {
      isActive = false;
    };
  }, [kind, items]);

  const applyProductSuggestion = async (
    suggestion: ProductEntrySuggestion,
  ) => {
    if (isReadOnly || isSubmittingItemRef.current) return;
    if (suggestion.type === 'catalog') {
      const matchingStock = findSelectableStockProductByName({
        products,
        catalogName: suggestion.catalogProduct.name,
        sales,
        currentSaleId,
        occupiedSerialNumbers: productStockGate.occupiedSerialNumbers,
        occupancyUnavailable: productStockGate.occupancyUnavailable,
      });

      if (matchingStock) {
        const suggestedPrice = getRetailSalePrice(matchingStock);

        setName(matchingStock.name);
        setPrice(String(suggestedPrice));
        setPriceTier('retail');
        setQuantity('1');
        setWarrantyPeriod(String(matchingStock.warrantyPeriod ?? 0));
        setSelectedProductId(matchingStock.id);
        setSelectedCatalogProductId(undefined);
        setProductSuggestions([]);
        return;
      }

      setName(suggestion.catalogProduct.name);
      setPrice(String(suggestion.price));
      setPriceTier(null);
      setWarrantyPeriod(String(suggestion.warrantyPeriod));
      setSelectedCatalogProductId(suggestion.catalogProduct.id);
      setSelectedProductId(undefined);
      setProductSuggestions([]);
      return;
    }

    const { product } = suggestion;
    const state = getProductSuggestionState(product);
    if (!state.selectable) {
      onError(
        t('orders.messages.errors.productNotSelectable', {
          reason: t(state.labelKey),
        }),
      );
      return;
    }
    const suggestedPrice = getRetailSalePrice(product);
    const serial = normalizeSerialNumber(product.serialNumber);

    if (serial) {
      // Quick add of a serialized unit: same rule as submitItem — clear the
      // row only after the save succeeded; keep it on failure (e.g. 409).
      isSubmittingItemRef.current = true;
      let added: boolean | void;
      try {
        added = await onAddItem({
          ...buildSerializedProductLineItem({
            product,
            price: suggestedPrice,
            warrantyPeriod: 0,
          }),
        });
      } finally {
        isSubmittingItemRef.current = false;
      }
      if (added === false) return;
      setName('');
      setPrice('');
      setQuantity('1');
      setWarrantyPeriod('0');
      setSelectedProductId(undefined);
      setSelectedCatalogProductId(undefined);
      setProductSuggestions([]);
      onSuccess(
        t('orders.messages.success.productWithSerialAdded', {
          name: product.name,
          serial,
        }),
      );
      return;
    }

    setName(product.name);
    setPrice(String(suggestedPrice));
    setPriceTier('retail');
    setQuantity('1');
    setWarrantyPeriod('0');
    setSelectedProductId(product.id);
    setSelectedCatalogProductId(undefined);
    setProductSuggestions([]);
  };

  const productReorder =
    useReorderableSuggestions<ProductEntrySuggestion>({
      items: productSuggestions,
      onSelect: applyProductSuggestion,
      onReorder: async (newSuggestions) => {
        setProductSuggestions(newSuggestions);
        const dropQuery = name;
        await productReorderCoordinator.executeReorder({
          newSuggestions,
          query: dropQuery,
          getName: (s) =>
            s.type === 'catalog'
              ? s.catalogProduct.name
              : s.product.name,
          rebuildSuccess: (savedMap) => {
            if (nameRef.current === dropQuery) {
              const patchedCatalog = mergeProductsWithLatestSortOrders(
                catalogProductsRef.current,
                savedMap,
              );
              const patchedStock = mergeProductsWithLatestSortOrders(
                productsRef.current,
                savedMap,
              );
              rebuildProductSuggestions(
                dropQuery,
                patchedStock,
                patchedCatalog,
              );
            }
          },
          snapBackFailure: () => {
            if (nameRef.current === dropQuery) {
              rebuildProductSuggestions(
                dropQuery,
                productsRef.current,
                catalogProductsRef.current,
              );
            }
          },
          onError: (error) => {
            onError(
              error instanceof Error
                ? error.message
                : t('orders.messages.errors.failedReorder'),
            );
          },
        });      },
      canReorder: canManageOrders && !isReadOnly,
      isVisible: isLineItemSuggestionsVisible && isProductKind,
    });

  const serviceReorder =
    useReorderableSuggestions<ServiceCatalogItem>({
      items: serviceSuggestions,
      onSelect: applyServiceSuggestion,
      onReorder: async (newServices) => {
        setServiceSuggestions(newServices);
        const reorderItems = newServices.map((service, index) => ({
          id: service.id,
          sortOrder: index,
        }));
        try {
          await reorderServiceCatalog(reorderItems);
        } catch (error) {
          onError(
            error instanceof Error
              ? error.message
              : t('orders.messages.errors.failedReorder'),
          );
        }
      },
      canReorder: canManageOrders && !isReadOnly,
      isVisible: isLineItemSuggestionsVisible && !isProductKind,
    });

  const openCreateServiceModal = () => {
    setCreateServiceForm({
      ...initialServiceCatalogForm,
      name: serviceLookupQuery,
      price,
    });
    setIsCreateServiceOpen(true);
  };

  const saveCreatedService = async () => {
    setIsCreateServiceSaving(true);
    try {
      const createdService = await resolveOrCreateServiceCatalogItem({
        name: createServiceForm.name,
        lookup: getServiceCatalogItems,
        create: () => createServiceCatalogItem(createServiceForm),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.services,
      });
      if (pendingMissingServiceItemId) {
        onUpdateItem(pendingMissingServiceItemId, undefined, {
          name: createdService.name,
          serviceId: createdService.id,
          price: createdService.price,
        });
        setPendingMissingServiceItemId(null);
        setIsCreateServiceOpen(false);
        onSuccess(t('orders.messages.success.serviceSaved'));
        return;
      }
      setName(createdService.name);
      setPrice(String(createdService.price));
      setQuantity('1');
      setWarrantyPeriod('1');
      setSelectedServiceId(createdService.id);
      setServiceSuggestions([createdService]);
      setIsCreateServiceOpen(false);
      onSuccess(t('orders.messages.success.serviceSaved'));
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedSaveService'),
      );
    } finally {
      setIsCreateServiceSaving(false);
    }
  };

  const openProductModelModal = async (
    name: string,
    printProduct: Product | null,
  ) => {
    const settings = await getWarehouseSettings();
    setProductModelWarehouses(settings.warehouses);
    setProductModelContext({ name, printProduct });
  };

  const openLineItemModal = async (item: OrderLineItem) => {
    setEditingItemId(item.id);
    try {
      if (item.kind === 'product') {
        await openProductModelModal(item.name, null);
        return;
      }

      const services = await getServiceCatalogItems(item.name);
      const service =
        (item.serviceId
          ? services.find(
              (candidate) => candidate.id === item.serviceId,
            )
          : undefined) ??
        findExactServiceSuggestion(services, item.name) ??
        null;
      if (!service) {
        setPendingMissingServiceItemId(item.id);
        setCreateServiceForm({
          ...initialServiceCatalogForm,
          name: item.name,
          price: String(item.price),
        });
        setIsCreateServiceOpen(true);
        return;
      }
      setSelectedService(service);
      setServiceForm(toServiceCatalogForm(service));
      rememberCatalogService(service);
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedLoadCatalogItem'),
      );
    }
  };

  const saveSelectedService = async () => {
    if (!selectedService || !editingItemId) return;

    setIsCatalogSaving(true);
    try {
      const updatedService = await updateServiceCatalogItem(
        selectedService.id,
        serviceForm,
      );
      await queryClient.invalidateQueries({
        queryKey: queryKeys.services,
      });
      setSelectedService(updatedService);
      setServiceForm(toServiceCatalogForm(updatedService));
      rememberCatalogService(updatedService);
      onUpdateItem(editingItemId, undefined, {
        name: updatedService.name,
        serviceId: updatedService.id,
      });
      onSuccess(t('orders.messages.success.serviceUpdated'));
      setSelectedService(null);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : t('orders.messages.errors.failedUpdateService');
      onError(
        /already exists/i.test(message)
          ? t('dashboard.actions.errors.duplicateService')
          : message,
      );
    } finally {
      setIsCatalogSaving(false);
    }
  };

  const submitItem = async () => {
    if (isReadOnly || isSubmittingItemRef.current) return;
    const normalizedName = name.trim();
    const normalizedPrice = parseDecimal(price);
    const normalizedQuantity = Number(quantity);

    if (
      !normalizedName ||
      !Number.isFinite(normalizedPrice) ||
      normalizedPrice < 0 ||
      !Number.isFinite(normalizedQuantity) ||
      normalizedQuantity <= 0
    ) {
      return;
    }

    let nextServiceId =
      kind === 'service'
        ? (selectedServiceId ??
          findExactServiceSuggestion(
            serviceSuggestions,
            normalizedName,
          )?.id)
        : undefined;

    if (
      shouldCreateMissingServiceOnSubmit({
        kind,
        normalizedName,
        selectedServiceId: nextServiceId,
        suggestionNames: serviceSuggestions.map(
          (service) => service.name,
        ),
      })
    ) {
      try {
        const createdService =
          await resolveOrCreateServiceCatalogItem({
            name: normalizedName,
            lookup: getServiceCatalogItems,
            create: () =>
              createServiceCatalogItem(
                buildMissingServicePayload(
                  normalizedName,
                  normalizedPrice,
                ),
              ),
          });
        await queryClient.invalidateQueries({
          queryKey: queryKeys.services,
        });
        nextServiceId = createdService.id;
        setServiceSuggestions([createdService]);
        onSuccess(t('orders.messages.success.serviceSaved'));
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : t('orders.messages.errors.failedSaveService'),
        );
        return;
      }
    }
    const suggestedStockProduct = productSuggestions.find(
      (
        candidate,
      ): candidate is Extract<
        ProductEntrySuggestion,
        { type: 'stock' }
      > =>
        candidate.type === 'stock' &&
        candidate.product.name === normalizedName,
    );
    const selectedProduct =
      kind === 'product'
        ? products.find(
            (product) =>
              product.id ===
              (selectedProductId ??
                suggestedStockProduct?.product.id),
          )
        : null;
    const suggestedCatalogProduct = productSuggestions.find(
      (
        candidate,
      ): candidate is Extract<
        ProductEntrySuggestion,
        { type: 'catalog' }
      > =>
        candidate.type === 'catalog' &&
        candidate.catalogProduct.name === normalizedName,
    );
    const selectedCatalogProduct =
      kind === 'product'
        ? catalogProducts.find(
            (catalogProduct) =>
              catalogProduct.id ===
              (selectedCatalogProductId ??
                suggestedCatalogProduct?.catalogProduct.id),
          )
        : null;
    const selectedProductSerial = normalizeSerialNumber(
      selectedProduct?.serialNumber,
    );
    const resolvedProductId =
      kind === 'product' && selectedProduct
        ? selectedProductSerial && normalizedQuantity > 1
          ? undefined
          : selectedProduct.id
        : undefined;

    const matchedCatalogService =
      kind === 'service'
        ? (entryService ??
          serviceSuggestions.find((service) => service.id === nextServiceId) ??
          null)
        : null;

    isSubmittingItemRef.current = true;
    let added: boolean | void;
    try {
      added = await onAddItem({
        kind,
        productId: resolvedProductId,
        catalogProductId:
          kind === 'product' ? selectedCatalogProduct?.id : undefined,
        serviceId: kind === 'service' ? nextServiceId : undefined,
        name: normalizedName,
        price: normalizedPrice,
        quantity: normalizedQuantity,
        warrantyPeriod: Number(warrantyPeriod),
        serialNumbers: undefined,
        ...(matchedCatalogService
          ? {
              costMethod: matchedCatalogService.costMethod ?? 'fixed',
              recordedMinutes:
                matchedCatalogService.defaultDurationMinutes ?? null,
            }
          : {}),
      });
    } finally {
      isSubmittingItemRef.current = false;
    }
    if (added === false) return;
    setName('');
    setPrice('');
    setPriceTier(null);
    setServicePriceTier(null);
    setQuantity('1');
    setWarrantyPeriod(kind === 'service' ? '1' : '0');
    setSelectedServiceId(undefined);
    setEntryService(null);
    setSelectedProductId(undefined);
    setSelectedCatalogProductId(undefined);
    setServiceSuggestions([]);
    setProductSuggestions([]);
  };
  const commitLineItemPrice = useCallback(
    (itemId: string, value: string) => {
      const item = itemsRef.current.find(
        (lineItem) => lineItem.id === itemId,
      );
      if (!item || value === '') return;
      const parsedPrice = parseDecimal(value);
      if (!Number.isFinite(parsedPrice)) return;
      const nextPrice = Math.round(parsedPrice * 100) / 100;
      if (nextPrice === item.price) return;
      onUpdateItemRef.current(itemId, undefined, {
        price: nextPrice,
      });
    },
    [],
  );

  const flushLineItemPrice = useCallback(
    (itemId: string, value: string) => {
      const timer = priceCommitTimersRef.current[itemId];
      if (timer) {
        clearTimeout(timer);
        delete priceCommitTimersRef.current[itemId];
      }
      commitLineItemPrice(itemId, value);
    },
    [commitLineItemPrice],
  );

  const handleLineItemPriceChange = useCallback(
    (item: OrderLineItem, value: string, commitNow = false) => {
      setPriceDrafts((current) => ({
        ...current,
        [item.id]: value,
      }));
      if (commitNow) {
        flushLineItemPrice(item.id, value);
        return;
      }
      const timer = priceCommitTimersRef.current[item.id];
      if (timer) clearTimeout(timer);
      priceCommitTimersRef.current[item.id] = setTimeout(() => {
        delete priceCommitTimersRef.current[item.id];
        commitLineItemPrice(item.id, value);
      }, MONEY_FIELD_COMMIT_MS);
    },
    [commitLineItemPrice, flushLineItemPrice],
  );

  useEffect(
    () => () => {
      Object.entries(priceCommitTimersRef.current).forEach(
        ([itemId, timer]) => {
          clearTimeout(timer);
          const value = priceDraftsRef.current[itemId];
          if (value !== undefined) commitLineItemPrice(itemId, value);
        },
      );
      priceCommitTimersRef.current = {};
    },
    [commitLineItemPrice],
  );

  const resolveSalePriceTier = useCallback(
    (
      product: Product | null,
      value: string,
      tier: ProductSalePriceTier | null,
    ): ProductSalePriceTier | null => {
      if (!product || !hasWholesaleSalePrice(product)) return null;
      if (tier && matchesProductSalePriceTier(product, value, tier))
        return tier;
      if (matchesProductSalePriceTier(product, value, 'wholesale')) {
        return 'wholesale';
      }
      if (matchesProductSalePriceTier(product, value, 'retail')) {
        return 'retail';
      }
      return null;
    },
    [],
  );
  const resolveServiceSalePriceTier = useCallback(
    (
      service: ServiceCatalogItem | null,
      value: string,
      tier: ServiceSalePriceTier | null,
    ): ServiceSalePriceTier | null => {
      if (!service || !hasServiceWholesaleSalePrice(service))
        return null;
      if (tier && matchesServiceSalePriceTier(service, value, tier))
        return tier;
      if (matchesServiceSalePriceTier(service, value, 'wholesale1')) {
        return 'wholesale1';
      }
      if (matchesServiceSalePriceTier(service, value, 'wholesale2')) {
        return 'wholesale2';
      }
      if (matchesServiceSalePriceTier(service, value, 'retail')) {
        return 'retail';
      }
      return null;
    },
    [],
  );
  const resolvedEntryService = useMemo(() => {
    if (entryService) return entryService;
    if (selectedServiceId && catalogServicesById[selectedServiceId]) {
      return catalogServicesById[selectedServiceId];
    }
    return (
      findExactServiceSuggestion(serviceSuggestions, name.trim()) ??
      null
    );
  }, [
    catalogServicesById,
    entryService,
    name,
    selectedServiceId,
    serviceSuggestions,
  ]);
  const activePriceHeaderTarget = useMemo(() => {
    if (activePriceContext === 'entry') {
      if (isProductKind) {
        if (!selectedStockProduct) return null;
        return {
          kind: 'product' as const,
          product: selectedStockProduct,
          value: price,
          priceTier,
          itemId: null as string | null,
        };
      }
      if (!resolvedEntryService) return null;
      return {
        kind: 'service' as const,
        service: resolvedEntryService,
        value: price,
        priceTier: servicePriceTier,
        itemId: null as string | null,
      };
    }

    const item = items.find(
      (lineItem) => lineItem.id === activePriceContext,
    );
    if (!item) return null;

    if (item.kind === 'product') {
      const product = item.productId
        ? (productsById[item.productId] ?? null)
        : null;
      if (!product) return null;
      return {
        kind: 'product' as const,
        product,
        value: priceDrafts[item.id] ?? String(item.price),
        priceTier: priceTierByItemId[item.id] ?? null,
        itemId: item.id,
      };
    }

    const service = item.serviceId
      ? (catalogServicesById[item.serviceId] ?? null)
      : null;
    if (!service) return null;
    return {
      kind: 'service' as const,
      service,
      value: priceDrafts[item.id] ?? String(item.price),
      priceTier: servicePriceTierByItemId[item.id] ?? null,
      itemId: item.id,
    };
  }, [
    activePriceContext,
    catalogServicesById,
    isProductKind,
    items,
    price,
    priceDrafts,
    priceTier,
    priceTierByItemId,
    productsById,
    resolvedEntryService,
    selectedStockProduct,
    servicePriceTier,
    servicePriceTierByItemId,
  ]);
  const showPriceHeaderTierToggle = Boolean(
    activePriceHeaderTarget &&
    (activePriceHeaderTarget.kind === 'product'
      ? hasWholesaleSalePrice(activePriceHeaderTarget.product)
      : hasServiceWholesaleSalePrice(
          activePriceHeaderTarget.service,
        )),
  );
  const priceHeaderActiveTier = useMemo(() => {
    if (activePriceHeaderTarget?.kind !== 'product') return null;
    return resolveSalePriceTier(
      activePriceHeaderTarget.product,
      activePriceHeaderTarget.value,
      activePriceHeaderTarget.priceTier,
    );
  }, [activePriceHeaderTarget, resolveSalePriceTier]);
  const servicePriceHeaderActiveTier = useMemo(() => {
    if (activePriceHeaderTarget?.kind !== 'service') return null;
    return resolveServiceSalePriceTier(
      activePriceHeaderTarget.service,
      activePriceHeaderTarget.value,
      activePriceHeaderTarget.priceTier,
    );
  }, [activePriceHeaderTarget, resolveServiceSalePriceTier]);
  const handlePriceHeaderTierChange = (
    tier: ProductSalePriceTier,
  ) => {
    if (activePriceHeaderTarget?.kind !== 'product') return;

    const nextPrice = formatProductSalePrice(
      getProductSalePriceByTier(
        activePriceHeaderTarget.product,
        tier,
      ),
    );

    if (activePriceHeaderTarget.itemId === null) {
      setPriceTier(tier);
      setPrice(nextPrice);
      return;
    }

    const itemId = activePriceHeaderTarget.itemId;
    setPriceTierByItemId((current) => ({
      ...current,
      [itemId]: tier,
    }));
    const item = items.find((lineItem) => lineItem.id === itemId);
    if (!item) return;
    handleLineItemPriceChange(item, nextPrice, true);
  };
  const handleServicePriceHeaderTierChange = (
    tier: ServiceSalePriceTier,
  ) => {
    if (activePriceHeaderTarget?.kind !== 'service') return;

    const nextPrice = formatServiceSalePrice(
      getServiceSalePriceByTier(
        activePriceHeaderTarget.service,
        tier,
      ),
    );

    if (activePriceHeaderTarget.itemId === null) {
      setServicePriceTier(tier);
      setPrice(nextPrice);
      return;
    }

    const itemId = activePriceHeaderTarget.itemId;
    setServicePriceTierByItemId((current) => ({
      ...current,
      [itemId]: tier,
    }));
    const item = items.find((lineItem) => lineItem.id === itemId);
    if (!item) return;
    handleLineItemPriceChange(item, nextPrice, true);
  };
  const showSerialColumn = isProductKind;
  const tableClassName = showSerialColumn
    ? 'order-detail-table order-detail-table-wide order-detail-table-wide-product'
    : 'order-detail-table order-detail-table-wide order-detail-table-wide-service';

  return (
    <div className='order-line-items'>
      <div className={tableClassName}>
        <div className='order-detail-table-header'>
          {t('orders.detail.lineItems.name')}
        </div>
        {showSerialColumn ? (
          <div className='order-detail-table-header'>
            {t('orders.detail.lineItems.serialNumber')}
          </div>
        ) : null}
        <div className='order-detail-table-header order-detail-table-price-header'>
          <span className='order-detail-table-price-header-label'>
            {t('orders.detail.lineItems.price')}
          </span>
          {showPriceHeaderTierToggle && activePriceHeaderTarget ? (
            activePriceHeaderTarget.kind === 'product' ? (
              <ProductSalePriceTierToggle
                activeTier={priceHeaderActiveTier}
                onTierChange={handlePriceHeaderTierChange}
                disabled={isReadOnly}
              />
            ) : (
              <ServiceSalePriceTierToggle
                service={activePriceHeaderTarget.service}
                activeTier={servicePriceHeaderActiveTier}
                onTierChange={handleServicePriceHeaderTierChange}
                disabled={isReadOnly}
              />
            )
          ) : null}
        </div>
        <div className='order-detail-table-header'>
          {t('orders.detail.lineItems.qty')}
        </div>
        <div className='order-detail-table-header'>
          {t('orders.detail.lineItems.warranty')}
        </div>
        <div className='order-detail-table-header'>
          {t('orders.detail.lineItems.action')}
        </div>
        {items.length === 0 ? (
          <div className='order-line-items-empty'>
            {isProductKind
              ? t('orders.detail.lineItems.noProductsAdded')
              : t('orders.detail.lineItems.noServicesAdded')}
          </div>
        ) : (
          lineItemGroups.flatMap((group) => {
            const isGrouped =
              isProductKind && group.items.length >= 2;
            const isExpanded =
              !isGrouped || expandedGroupKeys.has(group.key);
            const groupPriceSummary = isGrouped
              ? getGroupedLinePriceSummary(group.items)
              : null;
            const groupTotal = groupPriceSummary?.totalAmount ?? 0;
            const collapsedGroupPrice =
              groupPriceSummary == null
                ? ''
                : groupPriceSummary.unitPrice !== null
                  ? formatCurrency(groupPriceSummary.unitPrice)
                  : EM_DASH;
            const header = isGrouped ? (
              <button
                key={`group-${group.key}`}
                type='button'
                className={
                  isExpanded
                    ? 'order-line-item-group-header'
                    : 'order-line-item-group-header order-line-item-group-header-collapsed'
                }
                onClick={() => toggleProductGroup(group.key)}
                aria-expanded={isExpanded}
                aria-label={t('orders.detail.lineItems.toggleGroup', {
                  name: group.name,
                  quantity: group.totalQuantity,
                })}
              >
                <span className='order-line-item-group-header-label'>
                  <span className='order-line-item-group-name'>
                    {group.name}
                  </span>
                  {!isExpanded ? (
                    <span className='order-line-item-group-count'>
                      {t('orders.detail.lineItems.groupedCount', {
                        quantity: group.totalQuantity,
                      })}
                    </span>
                  ) : null}
                </span>
                {!isExpanded ? (
                  <>
                    <span
                      className='order-line-item-group-serial'
                      aria-hidden='true'
                    />
                    <span className='order-line-item-group-price'>
                      {collapsedGroupPrice}
                    </span>
                    <span className='order-line-item-group-qty'>
                      {group.totalQuantity}
                    </span>
                    <span
                      className='order-line-item-group-warranty'
                      aria-hidden='true'
                    />
                    <span className='order-line-item-group-action'>
                      <span className='order-line-item-group-total'>
                        {formatCurrency(groupTotal)}
                      </span>
                      <span
                        className='order-detail-collapse-icon'
                        aria-hidden='true'
                      >
                        {COLLAPSE_ICON_COLLAPSED}
                      </span>
                    </span>
                  </>
                ) : (
                  <span className='order-detail-collapse-meta'>
                    <span className='order-detail-section-summary'>
                      <span>
                        {t('orders.detail.lineItems.groupedCount', {
                          quantity: group.totalQuantity,
                        })}
                      </span>
                      <span>{formatCurrency(groupTotal)}</span>
                    </span>
                    <span
                      className='order-detail-collapse-icon'
                      aria-hidden='true'
                    >
                      {COLLAPSE_ICON_EXPANDED}
                    </span>
                  </span>
                )}
              </button>
            ) : null;
            const rows = isExpanded
              ? group.items.map((item, itemIndex) => {
                  const isLastRow = item.id === lastVisibleItemId;
                  const lastRowClass = isLastRow
                    ? 'order-detail-table-last-row'
                    : '';
                  return (
                    <div
                      key={`${item.id || 'line-item'}-${group.key}-${itemIndex}`}
                      className='order-detail-table-row'
                    >
                      <div
                        key={`${item.id}-name`}
                        className={lastRowClass || undefined}
                        data-label={t('orders.detail.lineItems.name')}
                      >
                        <button
                          type='button'
                          className='order-line-item-name-button'
                          onClick={() => void openLineItemModal(item)}
                          disabled={isReadOnly}
                        >
                          {item.name}
                        </button>
                        {!isProductKind &&
                        (item.costMethod === 'time_rate' ||
                          (item.recordedMinutes !== null &&
                            item.recordedMinutes !== undefined)) ? (
                          <label
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              marginTop: 4,
                              fontSize: '0.76rem',
                              color: 'var(--color-muted)',
                            }}
                          >
                            <span>Minutes:</span>
                            <input
                              type='number'
                              min={0}
                              step={1}
                              style={{ width: 68, padding: '2px 6px' }}
                              value={
                                item.recordedMinutes !== undefined &&
                                item.recordedMinutes !== null
                                  ? String(item.recordedMinutes)
                                  : ''
                              }
                              disabled={
                                isReadOnly ||
                                (Boolean(item.costSnapshot?.capturedAt) &&
                                  !canManageFinancialCosts)
                              }
                              onChange={(event) => {
                                const raw = event.target.value.trim();
                                onUpdateItem(item.id, undefined, {
                                  recordedMinutes:
                                    raw === '' ? null : Math.max(0, Number(raw) || 0),
                                });
                              }}
                            />
                          </label>
                        ) : null}
                      </div>
                      {showSerialColumn ? (
                        <div
                          key={`${item.id}-serial`}
                          className={`order-line-item-serial-cell${lastRowClass ? ` ${lastRowClass}` : ''}`}
                          data-label={t(
                            'orders.detail.lineItems.serialNumber',
                          )}
                        >
                          {item.kind === 'product' &&
                          (item.serialNumbers ?? []).length > 0 ? (
                            <p className='muted-copy order-line-item-serials'>
                              {(item.serialNumbers ?? []).map(
                                (serial) => {
                                  const normalizedSerial =
                                    normalizeSerialNumber(serial);
                                  const serialProduct =
                                    productsBySerial.get(
                                      normalizedSerial,
                                    );
                                  if (!serialProduct) {
                                    return (
                                      <span key={serial}>
                                        {serial}
                                      </span>
                                    );
                                  }

                                  return (
                                    <button
                                      key={serial}
                                      type='button'
                                      className='order-line-item-serial-button'
                                      onClick={() =>
                                        void openProductModelModal(
                                          serialProduct.name,
                                          serialProduct,
                                        )
                                      }
                                    >
                                      {serial}
                                    </button>
                                  );
                                },
                              )}
                            </p>
                          ) : (
                            <span className='muted-copy'>-</span>
                          )}
                        </div>
                      ) : null}
                      <div
                        key={`${item.id}-price`}
                        className={`order-line-item-price-cell${lastRowClass ? ` ${lastRowClass}` : ''}`}
                        data-label={t(
                          'orders.detail.lineItems.price',
                        )}
                      >
                        <NumberStepper
                          className='line-item-inline-input'
                          min={0}
                          step={PRICE_STEPPER_STEP}
                          precision={PRICE_STEPPER_PRECISION}
                          value={
                            priceDrafts[item.id] ?? String(item.price)
                          }
                          onChange={(value) =>
                            handleLineItemPriceChange(item, value)
                          }
                          onFocus={() =>
                            setActivePriceContext(item.id)
                          }
                          onBlur={(event) =>
                            flushLineItemPrice(
                              item.id,
                              event.currentTarget.value,
                            )
                          }
                          disabled={isReadOnly}
                          ariaLabel={t(
                            'orders.detail.lineItems.price',
                          )}
                        />
                      </div>
                      <div
                        key={`${item.id}-qty`}
                        className={`order-line-item-qty-cell${lastRowClass ? ` ${lastRowClass}` : ''}`}
                        data-label={t('orders.detail.lineItems.qty')}
                      >
                        <NumberStepper
                          className='line-item-inline-input'
                          min={1}
                          value={String(item.quantity)}
                          onChange={(value) => {
                            if (
                              item.kind === 'product' &&
                              (item.serialNumbers ?? []).length > 0
                            ) {
                              onError(
                                t(
                                  'orders.messages.errors.oneSerialPerLine',
                                ),
                              );
                              return;
                            }
                            onUpdateItem(item.id, undefined, {
                              quantity: Math.max(
                                1,
                                Number(value) || 1,
                              ),
                            });
                          }}
                          disabled={
                            isReadOnly ||
                            (item.kind === 'product' &&
                              (item.serialNumbers ?? []).length > 0)
                          }
                        />
                      </div>
                      <div
                        key={`${item.id}-warranty`}
                        className={lastRowClass || undefined}
                        data-label={t(
                          'orders.detail.lineItems.warranty',
                        )}
                      >
                        <select
                          className='line-item-inline-input'
                          value={item.warrantyPeriod}
                          onChange={(event) =>
                            onUpdateItem(item.id, undefined, {
                              warrantyPeriod: Number(
                                event.target.value,
                              ),
                            })
                          }
                          disabled={isReadOnly}
                        >
                          {warrantyOptions.map((option) => (
                            <option
                              key={option.value}
                              value={option.value}
                            >
                              {t(option.labelKey)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div
                        key={`${item.id}-action`}
                        className={`order-line-item-action-cell${lastRowClass ? ` ${lastRowClass}` : ''}`}
                        data-label={t(
                          'orders.detail.lineItems.action',
                        )}
                      >
                        {(() => {
                          const isProduct = item.kind === 'product';
                          const canDirectRemove =
                            canDirectRemoveProductItem(item);
                          const canReturnIssued =
                            canReturnIssuedProductItem(item);
                          const canRemoveService =
                            canRemoveServiceItem(item);
                          const canOpenSerials = !isReadOnly;
                          const actionDisabled = isProduct
                            ? !canDirectRemove && !canReturnIssued
                            : !canRemoveService;
                          const actionLabel = isProduct
                            ? canReturnIssued
                              ? t('orders.detail.lineItems.return')
                              : t('orders.detail.lineItems.remove')
                            : t('orders.detail.lineItems.remove');
                          const actionBlockedReason =
                            isProduct && actionDisabled
                              ? getProductActionBlockedReason(item)
                              : !isProduct && actionDisabled
                                ? isReadOnly
                                  ? t(
                                      'orders.messages.errors.editingBlocked',
                                    )
                                  : t(
                                      'orders.messages.errors.refundBeforeRemoveItem',
                                    )
                                : '';
                          return (
                            <>
                              {item.kind === 'product' ? (
                                <button
                                  type='button'
                                  className='line-item-serials-button'
                                  onClick={() => {
                                    setSerialsEditingItem(item);
                                  }}
                                  disabled={!canOpenSerials}
                                  title={
                                    canOpenSerials
                                      ? undefined
                                      : t(
                                          'orders.messages.errors.editingBlocked',
                                        )
                                  }
                                >
                                  <span>
                                    {t(
                                      'orders.detail.lineItems.serials',
                                    )}
                                  </span>
                                  <span className='line-item-serials-count'>
                                    {`${(item.serialNumbers ?? []).length}/${item.quantity}`}
                                  </span>
                                </button>
                              ) : null}
                              <button
                                type='button'
                                className='line-item-remove-button'
                                onClick={() =>
                                  isProduct
                                    ? canDirectRemove
                                      ? onRemoveItem(
                                          item.id,
                                          undefined,
                                        )
                                      : onReturnItem(item)
                                    : onRemoveItem(item.id, undefined)
                                }
                                disabled={actionDisabled}
                                title={
                                  actionBlockedReason || undefined
                                }
                              >
                                {actionLabel}
                              </button>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })
              : [];
            return header ? [header, ...rows] : rows;
          })
        )}
        {isReadOnly ? null : (
          <div className='order-detail-table-entry-row'>
            <div
              className='order-line-item-name-entry order-detail-table-entry-cell'
              data-label={t('orders.detail.lineItems.name')}
              ref={lineItemSuggestionsRootRef}
            >
              <input
                className='line-item-inline-input'
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setSelectedServiceId(undefined);
                  setEntryService(null);
                  setSelectedProductId(undefined);
                  setSelectedCatalogProductId(undefined);
                  setPriceTier(null);
                  setServicePriceTier(null);
                }}
                placeholder={
                  isProductKind
                    ? t(
                        'orders.detail.lineItems.addProductPlaceholder',
                      )
                    : t(
                        'orders.detail.lineItems.addServicePlaceholder',
                      )
                }
                onKeyDown={(event) => {
                  if (isProductKind) {
                    productReorder.handleKeyDown(event);
                  } else {
                    serviceReorder.handleKeyDown(event);
                  }
                }}
                disabled={isReadOnly}
              />
            </div>
            {isProductKind ? (
              <div
                className='order-line-item-serial-entry-spacer order-detail-table-entry-cell'
                data-label={t('orders.detail.lineItems.serialNumber')}
                aria-hidden='true'
              />
            ) : null}
            <div
              className='order-line-item-price-cell order-line-item-price-entry-field order-detail-table-entry-cell'
              data-label={t('orders.detail.lineItems.price')}
            >
              {isProductKind ? (
                <ProductSalePriceField
                  tierTogglePlacement='none'
                  stepperClassName='line-item-inline-input'
                  value={price}
                  onChange={setPrice}
                  product={selectedStockProduct}
                  priceTier={priceTier}
                  onPriceTierChange={setPriceTier}
                  placeholder={t('orders.detail.lineItems.price')}
                  disabled={isReadOnly}
                  ariaLabel={t('orders.detail.lineItems.price')}
                  onFocus={() => setActivePriceContext('entry')}
                />
              ) : (
                <NumberStepper
                  className='line-item-inline-input'
                  min={0}
                  step={PRICE_STEPPER_STEP}
                  precision={PRICE_STEPPER_PRECISION}
                  value={price}
                  onChange={setPrice}
                  placeholder={t('orders.detail.lineItems.price')}
                  disabled={isReadOnly}
                  ariaLabel={t('orders.detail.lineItems.price')}
                  onFocus={() => setActivePriceContext('entry')}
                />
              )}
            </div>
            <div
              className='order-line-item-entry-field order-line-item-qty-entry-field order-detail-table-entry-cell'
              data-label={t('orders.detail.lineItems.qty')}
            >
              <NumberStepper
                className='line-item-inline-input order-line-item-qty-entry-stepper'
                min={1}
                value={quantity}
                onChange={setQuantity}
                placeholder={t('orders.detail.lineItems.qty')}
                disabled={isReadOnly}
                ariaLabel={t('orders.detail.lineItems.qty')}
              />
            </div>
            <div
              className='order-line-item-entry-field order-detail-table-entry-cell'
              data-label={t('orders.detail.lineItems.warranty')}
            >
              <select
                className='line-item-inline-input'
                value={warrantyPeriod}
                onChange={(event) =>
                  setWarrantyPeriod(event.target.value)
                }
                disabled={isReadOnly}
              >
                {warrantyOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.labelKey)}
                  </option>
                ))}
              </select>
            </div>
            <div
              className='order-line-item-entry-field order-line-item-entry-action order-detail-table-entry-cell'
              data-label={t('orders.detail.lineItems.action')}
            >
              <button
                type='button'
                className='primary-button line-item-inline-button'
                onClick={() => void submitItem()}
                disabled={isReadOnly}
              >
                {isProductKind
                  ? t('orders.detail.lineItems.addProduct')
                  : t('orders.detail.lineItems.addService')}
              </button>
            </div>
          </div>
        )}
      </div>
      <div className='order-line-items-form'>
        {kind === 'product' && isLineItemSuggestionsVisible ? (
          <div
            ref={lineItemSuggestionsPanelRef}
            className='create-suggestions line-item-suggestions'
          >
            {isProductLookupLoading ? (
              <p>{t('orders.detail.lineItems.searchingProducts')}</p>
            ) : null}
            {productSuggestions.map((suggestion, index) => {
              const isStockSuggestion = suggestion.type === 'stock';
              const product = isStockSuggestion
                ? suggestion.product
                : null;
              const state = product
                ? getProductSuggestionState(product)
                : {
                    selectable: true,
                    labelKey: 'orders.detail.lineItems.productList',
                  };
              const suggestionKey =
                suggestion.type === 'catalog'
                  ? `catalog-${suggestion.catalogProduct.id}`
                  : `stock-${suggestion.product.id}`;
              const suggestionName =
                suggestion.type === 'catalog'
                  ? suggestion.catalogProduct.name
                  : suggestion.product.name;
              const stockPrice = formatCurrency(
                suggestion.type === 'stock'
                  ? getRetailSalePrice(suggestion.product)
                  : suggestion.price,
              );
              return (
                <ReorderableSuggestionItem
                  key={suggestionKey}
                  id={suggestionKey}
                  isActive={productReorder.activeIndex === index}
                  disabled={isReadOnly || !state.selectable}
                  canReorder={canManageOrders && !isReadOnly}
                  isFirst={index === 0}
                  isLast={index === productSuggestions.length - 1}
                  onSelect={() => void applyProductSuggestion(suggestion)}
                  onMoveUp={() =>
                    productReorder.moveItem(index, 'up')
                  }
                  onMoveDown={() =>
                    productReorder.moveItem(index, 'down')
                  }
                  onDragStart={(e) =>
                    productReorder.handleDragStart(e, index)
                  }
                  onDragOver={(e) =>
                    productReorder.handleDragOver(e, index)
                  }
                  onDrop={(e) => productReorder.handleDrop(e, index)}
                  onDragEnd={productReorder.handleDragEnd}
                  isDragging={productReorder.draggedIndex === index}
                  isDragOver={productReorder.dragOverIndex === index}
                  ariaLabel={suggestionName}
                  title={
                    state.selectable ? undefined : t(state.labelKey)
                  }
                >
                  <strong>{suggestionName}</strong>
                  <span>
                    {suggestion.type === 'catalog' ? (
                      <>
                        {stockPrice} /{' '}
                        {t('orders.detail.lineItems.productList')}
                      </>
                    ) : (
                      <>
                        <strong>{suggestion.warehouseName}</strong>
                        {' / '}
                        {stockPrice} / {suggestion.product.article} /{' '}
                        {suggestion.product.serialNumber || '-'} /{' '}
                        {t(state.labelKey)}
                      </>
                    )}
                  </span>
                </ReorderableSuggestionItem>
              );
            })}
          </div>
        ) : null}
        {kind === 'service' && isLineItemSuggestionsVisible ? (
          <div
            ref={lineItemSuggestionsPanelRef}
            className='create-suggestions line-item-suggestions'
          >
            {isServiceLookupLoading ? (
              <p>{t('orders.detail.lineItems.searchingServices')}</p>
            ) : null}
            {serviceSuggestions.map((service, index) => (
              <ReorderableSuggestionItem
                key={service.id}
                id={service.id}
                isActive={serviceReorder.activeIndex === index}
                disabled={isReadOnly}
                canReorder={canManageOrders && !isReadOnly}
                isFirst={index === 0}
                isLast={index === serviceSuggestions.length - 1}
                onSelect={() => applyServiceSuggestion(service)}
                onMoveUp={() => serviceReorder.moveItem(index, 'up')}
                onMoveDown={() =>
                  serviceReorder.moveItem(index, 'down')
                }
                onDragStart={(e) =>
                  serviceReorder.handleDragStart(e, index)
                }
                onDragOver={(e) =>
                  serviceReorder.handleDragOver(e, index)
                }
                onDrop={(e) => serviceReorder.handleDrop(e, index)}
                onDragEnd={serviceReorder.handleDragEnd}
                isDragging={serviceReorder.draggedIndex === index}
                isDragOver={serviceReorder.dragOverIndex === index}
                ariaLabel={service.name}
              >
                <strong>{service.name}</strong>
                <span>{`${formatCurrency(service.price)}${service.note ? ` / ${service.note}` : ''}`}</span>
              </ReorderableSuggestionItem>
            ))}
          </div>
        ) : null}
        {canCreateMissingService ? (
          <button
            type='button'
            className='secondary-button line-item-create-service-button'
            onClick={openCreateServiceModal}
            disabled={isReadOnly}
          >
            {t('orders.detail.lineItems.addServiceButton')}
          </button>
        ) : null}
      </div>
      {isCreateServiceOpen ? (
        <OrderDetailCatalogServiceEditorModal
          title={t('orders.detail.lineItems.createService')}
          form={createServiceForm}
          isSaving={isCreateServiceSaving}
          isEditing
          onChange={(field, value) =>
            setCreateServiceForm((current) => ({
              ...current,
              [field]: value,
            }))
          }
          onSubmit={() => void saveCreatedService()}
          onClose={() => {
            setPendingMissingServiceItemId(null);
            setIsCreateServiceOpen(false);
          }}
        />
      ) : null}
      {productModelContext ? (
        <ProductModelModal
          name={productModelContext.name}
          products={products}
          sales={sales}
          supplierOrders={supplierOrders}
          currentSaleId={currentSaleId}
          warehouses={productModelWarehouses}
          printForms={printForms}
          printProduct={productModelContext.printProduct}
          isSaving={isCatalogSaving}
          onOpenSupplierOrder={onOpenSupplierOrder}
          onClose={() => setProductModelContext(null)}
          onSave={async (payload) => {
            setIsCatalogSaving(true);
            try {
              return await onUpdateProductModel(payload);
            } finally {
              setIsCatalogSaving(false);
            }
          }}
        />
      ) : null}
      {selectedService ? (
        <OrderDetailCatalogServiceEditorModal
          title={selectedService.name}
          service={selectedService}
          form={serviceForm}
          isSaving={isCatalogSaving}
          isEditing
          onChange={(field, value) =>
            setServiceForm((current) => ({
              ...current,
              [field]: value,
            }))
          }
          onSubmit={() => void saveSelectedService()}
          onClose={() => setSelectedService(null)}
        />
      ) : null}
      {isProductKind && serialsEditingItem ? (
        <SerialBindModal
          lineItem={{
            id: serialsEditingItem.id,
            name: serialsEditingItem.name,
            quantity: serialsEditingItem.quantity,
            price: serialsEditingItem.price,
            warrantyPeriod: serialsEditingItem.warrantyPeriod,
            productId: serialsEditingItem.productId,
            serialNumbers: serialsEditingItem.serialNumbers,
          }}
          warehouses={serialBindWarehouses}
          availableProducts={availableSerialProducts}
          supplierOrders={supplierOrders}
          isLoading={isSerialLookupLoading}
          isSuppliersLoading={isSuppliersLoading}
          onClose={() => setSerialsEditingItem(null)}
          onOrder={() => void openSupplierOrderModalForSerialItem()}
          onSave={(selectedSerials) =>
            void handleSerialBindSave(selectedSerials)
          }
          onError={onError}
          onOpenSupplierOrder={onOpenSupplierOrder}
        />
      ) : null}
      {isProductKind ? (
        <SupplierOrderModal
          isOpen={isSupplierOrderModalOpen}
          printForms={printForms}
          suppliers={suppliers}
          initialProductName={supplierOrderProductName}
          initialQuantity={supplierOrderInitialQuantity}
          onClose={() => setIsSupplierOrderModalOpen(false)}
          onCreateSupplier={handleCreateSupplier}
          onSubmit={handleSubmitSupplierOrder}
          onSuccess={onSuccess}
          onError={onError}
        />
      ) : null}
    </div>
  );
};
