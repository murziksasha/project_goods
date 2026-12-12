import type { Employee } from '../../../../../entities/employee';
import type { Sale } from '../../../../../entities/sale';
import type { SupplierOrder } from '../../../../../entities/supplier-order';
import type { Product, ProductModelUpdatePayload } from '../../../../../entities/product';
import type { CatalogProduct } from '../../../../../entities/catalog-product';
import type { ClientDevice, ClientDeviceFormValues } from '../../../../../entities/client-device';
import type { PrintForm } from '../../../../../entities/settings';
import type {
  OrderLineItem,
  OrderStatus,
  OrderTabDefinition,
  SaleKitChange,
  TimelineEntry,
} from '../workspace/orders-workspace-shared';

export const orderDetailRelatedTabs: OrderTabDefinition[] = [
  { key: 'orders', labelKey: 'orders.tabs.orders' },
  { key: 'sales', labelKey: 'orders.tabs.sales' },
  { key: 'supplierOrders', labelKey: 'orders.tabs.supplierOrders' },
  { key: 'supplierInformation', labelKey: 'orders.tabs.supplierInformation' },
];

export type OrderDetailCardProps = {
  sale: Sale;
  sales: Sale[];
  supplierOrders: SupplierOrder[];
  employees: Employee[];
  currentEmployee?: Employee | null;
  status: OrderStatus;
  statusOptions: Array<{ key: OrderStatus; labelKey: string }>;
  comments: TimelineEntry[];
  lineItems: OrderLineItem[];
  products: Product[];
  /** Saved print forms for stock labels; `null` while settings are loading. */
  printForms: PrintForm[] | null;
  clientDevices: ClientDevice[];
  catalogProducts: CatalogProduct[];
  paidAmount: number;
  isReadOnly: boolean;
  canAddComment: boolean;
  canAcceptPayment: boolean;
  canRefundPayment: boolean;
  canCreateOrders: boolean;
  canManageOrders?: boolean;
  canManageSupplierOrders?: boolean;
  canPaySupplierOrders?: boolean;
  canIssueSupplierOrdersWithoutPayment?: boolean;
  onCreateOrder: () => void;
  createOrderHref: string;
  onClose: () => void;
  onAddComment: (comment: string) => void;
  onAddLineItem: (
    item: Omit<OrderLineItem, 'id'>,
  ) => Promise<boolean> | void;
  onReplaceLineItem: (
    itemId: string,
    itemIndex: number | undefined,
    items: Array<Omit<OrderLineItem, 'id'>>,
  ) => Promise<boolean> | void;
  onRemoveLineItem: (
    itemId: string,
    itemIndex?: number,
  ) => Promise<boolean> | void;
  onUpdateLineItem: (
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
  onReturnLineItem: (item: OrderLineItem) => void;
  onOpenRelatedSale: (sale: Sale) => void;
  onAcceptPayment: () => void;
  onOpenPrint: () => void;
  onRefundPayment: () => void;
  onDiscountChange: (discount: {
    mode: 'percent' | 'amount';
    value: number;
  }) => void;
  onOpenClientCard: () => void;
  onSupplierOrderCreated: () => Promise<void>;
  onCreateClientDevice: (payload: ClientDeviceFormValues) => Promise<boolean>;
  onUpdateClientDevice: (
    deviceId: string,
    payload: ClientDeviceFormValues,
  ) => Promise<boolean>;
  onDeleteClientDevice: (deviceId: string) => Promise<boolean>;
  onUpdateProductModel: (payload: ProductModelUpdatePayload) => Promise<boolean>;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
  onSaveMainInfo: (payload: {
    deviceName: string;
    serialNumber: string;
    masterId: string;
    status: OrderStatus;
  }) => Promise<void>;
  onSaveUserNote: (userNote: string) => Promise<void>;
  /** Persist the repair kit; rejects on failure so the editor stays open. */
  onChangeKit: (kit: string[], change: SaleKitChange) => Promise<void>;
};