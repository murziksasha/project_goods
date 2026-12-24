export type PageKey =
  | 'home'
  | 'orders'
  | 'kanban'
  | 'clients'
  | 'employees'
  | 'settings'
  | 'accounting'
  | 'catalog'
  | 'warehouse';

export type OrdersTab =
  | 'orders'
  | 'kanban'
  | 'sales'
  | 'supplierOrders'
  | 'supplierInformation'
  | 'ordersReports';

export type CreateOrderTab = 'repair' | 'sale';

export type AccountingTab =
  | 'cashboxes'
  | 'transactions'
  | 'orders'
  | 'information'
  | 'reports';

export type WarehouseTab =
  | 'stock'
  | 'receipts'
  | 'transfers'
  | 'information'
  | 'settings';

export type CatalogTab =
  | 'products'
  | 'catalogProducts'
  | 'services'
  | 'suppliers';

export type ClientsTab = 'clients' | 'suppliers';

export type SettingsTab =
  | 'company'
  | 'print'
  | 'dashboard'
  | 'backups'
  | 'database';

export type EmployeesTab = 'employees' | 'information';

export const isAccountingTab = (
  value: string | null | undefined,
): value is AccountingTab =>
  value === 'cashboxes' ||
  value === 'transactions' ||
  value === 'orders' ||
  value === 'information' ||
  value === 'reports';

export const isWarehouseTab = (
  value: string | null | undefined,
): value is WarehouseTab =>
  value === 'stock' ||
  value === 'receipts' ||
  value === 'transfers' ||
  value === 'information' ||
  value === 'settings';

export const isCatalogTab = (
  value: string | null | undefined,
): value is CatalogTab =>
  value === 'products' ||
  value === 'catalogProducts' ||
  value === 'services' ||
  value === 'suppliers';

export const isClientsTab = (
  value: string | null | undefined,
): value is ClientsTab => value === 'clients' || value === 'suppliers';

export const isSettingsTab = (
  value: string | null | undefined,
): value is SettingsTab =>
  value === 'company' ||
  value === 'print' ||
  value === 'dashboard' ||
  value === 'backups' ||
  value === 'database';

export const isEmployeesTab = (
  value: string | null | undefined,
): value is EmployeesTab =>
  value === 'employees' || value === 'information';

export const pageKeys: PageKey[] = [
  'home',
  'orders',
  'kanban',
  'clients',
  'employees',
  'settings',
  'accounting',
  'catalog',
  'warehouse',
];

export const ordersTabs: OrdersTab[] = [
  'orders',
  'kanban',
  'sales',
  'supplierOrders',
  'supplierInformation',
  'ordersReports',
];

export const ordersTabStorageKey = 'project-goods.orders-tab';

export type DashboardLocation = {
  page: PageKey;
  ordersTab: OrdersTab;
  createOrder: CreateOrderTab | null;
  saleId: string | null;
  accountingTab: AccountingTab | null;
  warehouseTab: WarehouseTab | null;
  catalogTab: CatalogTab | null;
  clientsTab: ClientsTab | null;
  settingsTab: SettingsTab | null;
  employeesTab: EmployeesTab | null;
  clientCard: string | null;
};

export const isPlainLeftClick = (event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

export const getOrdersTabForCreateOrder = (
  tab: CreateOrderTab,
): OrdersTab => (tab === 'sale' ? 'sales' : 'orders');

export const getCreateOrderForOrdersTab = (
  tab: OrdersTab,
): CreateOrderTab => (tab === 'sales' ? 'sale' : 'repair');

export const isRepairOrdersTab = (tab: OrdersTab) =>
  tab === 'orders' || tab === 'kanban';

export const resolveOrdersTab = (
  params: URLSearchParams,
  createOrder: CreateOrderTab | null,
): OrdersTab => {
  if (createOrder) {
    return getOrdersTabForCreateOrder(createOrder);
  }

  const ordersTabParam = params.get('ordersTab');
  return ordersTabs.includes(ordersTabParam as OrdersTab)
    ? (ordersTabParam as OrdersTab)
    : 'orders';
};

const resolveSectionTab = <T extends string>(
  isTargetPage: boolean,
  params: URLSearchParams,
  paramName: string,
  guard: (value: string | null | undefined) => value is T,
  fallback: T,
): T | null => {
  if (!isTargetPage || !params.has(paramName)) {
    return null;
  }
  const value = params.get(paramName);
  return guard(value) ? value : fallback;
};

export const parseDashboardLocation = (
  search: string,
): DashboardLocation => {
  const params = new URLSearchParams(
    search.startsWith('?') ? search.slice(1) : search,
  );
  const pageParam = params.get('page');
  const rawPage = pageKeys.includes(pageParam as PageKey)
    ? (pageParam as PageKey)
    : 'home';

  const createOrderParam = params.get('createOrder');
  const createOrder =
    createOrderParam === 'repair' || createOrderParam === 'sale'
      ? createOrderParam
      : null;
  const isKanbanAlias = rawPage === 'kanban';
  const page: PageKey = isKanbanAlias ? 'orders' : rawPage;
  const ordersTab = isKanbanAlias
    ? 'kanban'
    : resolveOrdersTab(params, createOrder);
  const saleId = params.get('saleId')?.trim() || null;
  const accountingTab = resolveSectionTab(
    page === 'accounting',
    params,
    'accountingTab',
    isAccountingTab,
    'cashboxes',
  );
  const warehouseTab = resolveSectionTab(
    page === 'warehouse',
    params,
    'warehouseTab',
    isWarehouseTab,
    'stock',
  );
  const catalogTab = resolveSectionTab(
    page === 'catalog',
    params,
    'catalogTab',
    isCatalogTab,
    'products',
  );
  const clientsTab = resolveSectionTab(
    page === 'clients',
    params,
    'clientsTab',
    isClientsTab,
    'clients',
  );
  const settingsTab = resolveSectionTab(
    page === 'settings',
    params,
    'settingsTab',
    isSettingsTab,
    'company',
  );
  const employeesTab = resolveSectionTab(
    page === 'employees',
    params,
    'employeesTab',
    isEmployeesTab,
    'employees',
  );
  const clientCard =
    page === 'orders' ? params.get('clientCard')?.trim() || null : null;

  return {
    page,
    ordersTab,
    createOrder,
    saleId,
    accountingTab,
    warehouseTab,
    catalogTab,
    clientsTab,
    settingsTab,
    employeesTab,
    clientCard,
  };
};

export const parseDashboardLocationFromWindow = () =>
  parseDashboardLocation(window.location.search);

export const buildDashboardHref = (
  location: Partial<DashboardLocation> & Pick<DashboardLocation, 'page'>,
  baseHref: string = window.location.href,
  options?: { clearAccountingSettings?: boolean },
): string => {
  const url = new URL(baseHref);
  const isKanbanAlias = location.page === 'kanban';
  const page: PageKey = isKanbanAlias ? 'orders' : location.page;
  const ordersTab = isKanbanAlias
    ? 'kanban'
    : (location.ordersTab ?? 'orders');
  const createOrder = location.createOrder ?? null;
  const saleId = location.saleId ?? null;
  const accountingTab = location.accountingTab ?? null;
  const warehouseTab = location.warehouseTab ?? null;
  const catalogTab = location.catalogTab ?? null;
  const clientsTab = location.clientsTab ?? null;
  const settingsTab = location.settingsTab ?? null;
  const employeesTab = location.employeesTab ?? null;
  const clientCard = location.clientCard ?? null;

  if (page === 'home') {
    url.searchParams.delete('page');
  } else {
    url.searchParams.set('page', page);
  }

  if (page === 'orders') {
    url.searchParams.set('ordersTab', ordersTab);
  } else {
    url.searchParams.delete('ordersTab');
  }

  if (page !== 'accounting') {
    url.searchParams.delete('accountingTab');
    url.searchParams.delete('accountingSettings');
  } else {
    if (accountingTab) {
      url.searchParams.set('accountingTab', accountingTab);
    } else {
      url.searchParams.delete('accountingTab');
    }
    if (options?.clearAccountingSettings) {
      url.searchParams.delete('accountingSettings');
    }
  }

  if (page === 'warehouse' && warehouseTab) {
    url.searchParams.set('warehouseTab', warehouseTab);
  } else {
    url.searchParams.delete('warehouseTab');
  }

  if (page === 'catalog' && catalogTab) {
    url.searchParams.set('catalogTab', catalogTab);
  } else {
    url.searchParams.delete('catalogTab');
  }

  if (page === 'clients' && clientsTab) {
    url.searchParams.set('clientsTab', clientsTab);
  } else {
    url.searchParams.delete('clientsTab');
  }

  if (page === 'settings' && settingsTab) {
    url.searchParams.set('settingsTab', settingsTab);
  } else {
    url.searchParams.delete('settingsTab');
  }

  if (page === 'employees' && employeesTab) {
    url.searchParams.set('employeesTab', employeesTab);
  } else {
    url.searchParams.delete('employeesTab');
  }

  if (page === 'orders' && createOrder) {
    url.searchParams.set('createOrder', createOrder);
  } else {
    url.searchParams.delete('createOrder');
  }

  if (page === 'orders' && saleId && !createOrder) {
    url.searchParams.set('saleId', saleId);
  } else {
    url.searchParams.delete('saleId');
  }

  if (page === 'orders' && clientCard) {
    url.searchParams.set('clientCard', clientCard);
  } else {
    url.searchParams.delete('clientCard');
  }

  return `${url.pathname}${url.search}${url.hash}`;
};

export const getDashboardHref = (
  page: PageKey,
  options: {
    ordersTab?: OrdersTab;
    createOrder?: CreateOrderTab;
    saleId?: string;
    accountingTab?: AccountingTab;
    warehouseTab?: WarehouseTab;
    catalogTab?: CatalogTab;
    clientsTab?: ClientsTab;
    settingsTab?: SettingsTab;
    employeesTab?: EmployeesTab;
  } = {},
) =>
  buildDashboardHref(
    {
      page,
      ordersTab: options.ordersTab,
      createOrder: options.createOrder ?? null,
      saleId: options.saleId ?? null,
      accountingTab: options.accountingTab ?? null,
      warehouseTab: options.warehouseTab ?? null,
      catalogTab: options.catalogTab ?? null,
      clientsTab: options.clientsTab ?? null,
      settingsTab: options.settingsTab ?? null,
      employeesTab: options.employeesTab ?? null,
      clientCard: null,
    },
    window.location.href,
    { clearAccountingSettings: true },
  );

export const getCurrentDashboardHref = () =>
  `${window.location.pathname}${window.location.search}${window.location.hash}`;

export const navigateDashboard = (
  location: Partial<DashboardLocation> & Pick<DashboardLocation, 'page'>,
  options: { replace?: boolean; clearAccountingSettings?: boolean } = {},
) => {
  const href = buildDashboardHref(location, window.location.href, {
    clearAccountingSettings: options.clearAccountingSettings,
  });
  const currentHref = getCurrentDashboardHref();

  if (href === currentHref) {
    return;
  }

  if (options.replace) {
    window.history.replaceState(null, '', href);
  } else {
    window.history.pushState(null, '', href);
  }
};

export const getOrderLink = (saleId: string, kind: 'repair' | 'sale') =>
  buildDashboardHref(
    {
      page: 'orders',
      ordersTab: kind === 'sale' ? 'sales' : 'orders',
      createOrder: null,
      saleId,
      accountingTab: null,
      warehouseTab: null,
      catalogTab: null,
      clientsTab: null,
      settingsTab: null,
      employeesTab: null,
      clientCard: null,
    },
    window.location.href,
    { clearAccountingSettings: true },
  );

export const clientCardOverlayHistoryState = {
  clientCardOverlay: true,
} as const;

export const isClientCardOverlayHistoryState = (state: unknown): boolean =>
  Boolean(
    state &&
      typeof state === 'object' &&
      'clientCardOverlay' in state &&
      (state as { clientCardOverlay?: unknown }).clientCardOverlay === true,
  );

export const getPageFromUrlOrNull = (): PageKey | null => {
  const page = new URLSearchParams(window.location.search).get('page');

  if (!pageKeys.includes(page as PageKey)) return null;
  return page === 'kanban' ? 'orders' : (page as PageKey);
};

export const getPageFromUrl = (): PageKey =>
  getPageFromUrlOrNull() ?? 'home';

export const getOrdersTabFromUrl = (): OrdersTab | null => {
  const params = new URLSearchParams(window.location.search);
  if (params.get('page') === 'kanban') return 'kanban';
  const tab = params.get('ordersTab');

  return ordersTabs.includes(tab as OrdersTab)
    ? (tab as OrdersTab)
    : null;
};

export const getWarehouseTabFromUrl = (): WarehouseTab | null =>
  parseDashboardLocationFromWindow().warehouseTab;

export const getCatalogTabFromUrl = (): CatalogTab | null =>
  parseDashboardLocationFromWindow().catalogTab;

export const getClientsTabFromUrl = (): ClientsTab | null =>
  parseDashboardLocationFromWindow().clientsTab;

export const getSettingsTabFromUrl = (): SettingsTab | null =>
  parseDashboardLocationFromWindow().settingsTab;

export const getEmployeesTabFromUrl = (): EmployeesTab | null =>
  parseDashboardLocationFromWindow().employeesTab;

export const getCreateOrderFromUrl = (): CreateOrderTab | null => {
  const tab = new URLSearchParams(window.location.search).get('createOrder');

  return tab === 'repair' || tab === 'sale' ? tab : null;
};

export const getStoredOrdersTab = (): OrdersTab => {
  const tab = window.localStorage.getItem(ordersTabStorageKey);

  return ordersTabs.includes(tab as OrdersTab)
    ? (tab as OrdersTab)
    : 'orders';
};
