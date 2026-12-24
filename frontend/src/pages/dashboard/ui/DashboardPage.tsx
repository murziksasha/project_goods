import type React from 'react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  acceptInvitation,
  getCurrentEmployee,
  getInvitationDetails,
  login,
  logout,
  updateCurrentEmployeePreferences,
  authTokenStorageKey,
  employeeSnapshotStorageKey,
} from '../../../entities/auth';
import {
  clearLocalAuthSession,
  persistAuthToken,
  subscribeAuthSession,
} from '../../../entities/auth';
import type {
  Employee,
  OrdersTabPreference,
} from '../../../entities/employee';
import {
  hasAnyEmployeePermission,
  hasEmployeePermission,
} from '../../../entities/employee';
import {
  getApiErrorMessage,
  setApiAuthToken,
} from '../../../shared/api/http';
import {
  isAuthExpiredError,
  isNetworkRequestError,
} from '../../../shared/lib/request';
import {
  getBuildLabel,
  getBuildSha,
} from '../../../shared/lib/buildInfo';
import { useDashboardPage } from '../model/useDashboardPage';
import { AnalyticsHeroSection } from '../../../widgets/dashboard/ui/analytics/AnalyticsHeroSection';
import { Notifications } from '../../../widgets/dashboard/ui/shared/Notifications';
import { applyPrintFormLocalOverrides } from '../../../widgets/dashboard/model/print-form-local-overrides';
import { isProductSale, isRepairOrder } from '../../../entities/sale';
import type { Sale } from '../../../entities/sale';
import { defaultClientStats } from '../../../entities/client';
import { GlobalHorizontalScrollbar } from '../../../shared/ui/GlobalHorizontalScrollbar';
import { ScrollToTopButton } from '../../../shared/ui/ScrollToTopButton';
import { AccessDeniedPanel } from '../../../shared/ui/AccessDeniedPanel';
import { Button } from '../../../shared/ui/Button';
import { InlineError } from '../../../shared/ui/InlineError';
import { LoadingState } from '../../../shared/ui/LoadingState';
import { useTranslation } from 'react-i18next';
import { hardReloadApp } from '../../../shared/lib/hardReload';
import { startLiveEvents } from '../../../shared/api/liveEvents';
import {
  DashboardSidebar,
  type DashboardSidebarItem,
} from '../../../widgets/dashboard-sidebar';
import { DashboardTopbar } from '../../../widgets/dashboard-topbar';
import {
  CommandPalette,
  type CommandPaletteAction,
} from '../../../widgets/dashboard/ui/command-palette/CommandPalette';
import { DashboardMobileNav } from '../../../widgets/dashboard-mobile-nav';
import type { AccountingTab } from '../../../widgets/dashboard/model/accounting';
import {
  buildDashboardHref,
  clientCardOverlayHistoryState,
  getCurrentDashboardHref,
  getDashboardHref,
  isClientCardOverlayHistoryState,
  navigateDashboard,
  parseDashboardLocationFromWindow,
  type CatalogTab,
  type ClientsTab,
  type DashboardLocation,
  type EmployeesTab,
  type SettingsTab,
  type WarehouseTab,
} from '../model/dashboard-navigation';
import {
  getClientStatsMap,
  relaxStoredClientFiltersForClient,
} from '../../../widgets/dashboard/model/clients-workspace';
import {
  canHideOrdersTab,
  resolveDisplayedOrdersTabs,
  resolvePermittedOrdersTabs,
} from '../model/orders-tab-visibility';
import {
  getCreateOrderForOrdersTab,
  getCreateOrderFromUrl,
  getOrdersTabFromUrl,
  getPageFromUrlOrNull,
  getStoredOrdersTab,
  type OrdersTab,
  type PageKey,
} from '../model/types';
import { readCachedServiceName } from '../../../entities/settings';

const OrdersWorkspace = lazy(() =>
  import('../../../widgets/dashboard/ui/orders/workspace/OrdersWorkspace').then(
    (module) => ({ default: module.OrdersWorkspace }),
  ),
);
const CreateOrderCard = lazy(() =>
  import('../../../widgets/dashboard/ui/orders/create-order/CreateOrderCard').then(
    (module) => ({ default: module.CreateOrderCard }),
  ),
);
const EmployeesPanel = lazy(() =>
  import('../../../widgets/dashboard/ui/settings/EmployeesPanel').then(
    (module) => ({ default: module.EmployeesPanel }),
  ),
);
const SettingsPanel = lazy(() =>
  import('../../../widgets/dashboard/ui/settings/SettingsPanel').then(
    (module) => ({
      default: module.SettingsPanel,
    }),
  ),
);
const AccountingPanel = lazy(() =>
  import('../../../widgets/dashboard/ui/accounting/AccountingPanel').then(
    (module) => ({ default: module.AccountingPanel }),
  ),
);
const ProductCatalogPanel = lazy(() =>
  import('../../../widgets/dashboard/ui/product-catalog/ProductCatalogPanel').then(
    (module) => ({ default: module.ProductCatalogPanel }),
  ),
);
const WarehousePanel = lazy(() =>
  import('../../../widgets/dashboard/ui/warehouse/WarehousePanel').then(
    (module) => ({ default: module.WarehousePanel }),
  ),
);
const ClientsSuppliersWorkspace = lazy(() =>
  import('../../../widgets/dashboard/ui/clients/ClientsSuppliersWorkspace').then(
    (module) => ({ default: module.ClientsSuppliersWorkspace }),
  ),
);
const ClientCardOverlay = lazy(() =>
  import('../../../widgets/dashboard/ui/clients/ClientCardOverlay').then(
    (module) => ({ default: module.ClientCardOverlay }),
  ),
);
const SupplierOrdersWorkspace = lazy(() =>
  import('../../../widgets/dashboard/ui/supplier-orders/SupplierOrdersWorkspace').then(
    (module) => ({ default: module.SupplierOrdersWorkspace }),
  ),
);
const OrdersInformationWorkspace = lazy(() =>
  import('../../../widgets/dashboard/ui/orders/OrdersInformationWorkspace').then(
    (module) => ({ default: module.OrdersInformationWorkspace }),
  ),
);
const OrdersReportsWorkspace = lazy(() =>
  import('../../../widgets/dashboard/ui/orders/OrdersReportsWorkspace').then(
    (module) => ({ default: module.OrdersReportsWorkspace }),
  ),
);

const pageKeys: PageKey[] = [
  'home',
  'orders',
  'clients',
  'employees',
  'settings',
  'accounting',
  'catalog',
  'warehouse',
];
const ordersTabStorageKey = 'project-goods.orders-tab';
const activePageStorageKey = 'project-goods.dashboard-page';
const sidebarCollapsedStorageKey = 'project-goods.sidebar-collapsed';

const readEmployeeSnapshot = (): Employee | null => {
  const rawValue = window.localStorage.getItem(
    employeeSnapshotStorageKey,
  );
  if (!rawValue) {
    return null;
  }

  try {
    return JSON.parse(rawValue) as Employee;
  } catch {
    window.localStorage.removeItem(employeeSnapshotStorageKey);
    return null;
  }
};

const saveEmployeeSnapshot = (employee: Employee) => {
  window.localStorage.setItem(
    employeeSnapshotStorageKey,
    JSON.stringify(employee),
  );
};

const getStoredActivePage = (): PageKey => {
  const rawPage = window.localStorage.getItem(activePageStorageKey);
  if (rawPage === 'kanban') return 'orders';
  return pageKeys.includes(rawPage as PageKey)
    ? (rawPage as PageKey)
    : 'home';
};

const getInvitationTokenFromUrl = () =>
  new URLSearchParams(window.location.search)
    .get('inviteToken')
    ?.trim() ?? '';

const getSaleIdFromUrl = () =>
  new URLSearchParams(window.location.search).get('saleId')?.trim() ??
  '';

const getStoredSidebarCollapsed = (): boolean => {
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 720px)').matches
  ) {
    return false;
  }

  const rawValue = window.localStorage.getItem(
    sidebarCollapsedStorageKey,
  );

  return rawValue === 'true';
};

const createEmptyInviteState = () => ({
  isLoading: false,
  name: '',
  email: '',
  role: '',
});

const createLoadingInviteState = () => ({
  ...createEmptyInviteState(),
  isLoading: true,
});

const setOrdersTabPreference = (tab: OrdersTab) => {
  window.localStorage.setItem(ordersTabStorageKey, tab);
};

const sidebarItems: DashboardSidebarItem[] = [
  { key: 'home', labelKey: 'nav.home' },
  { key: 'orders', labelKey: 'nav.orders' },
  { key: 'accounting', labelKey: 'nav.accounting' },
  { key: 'warehouse', labelKey: 'nav.warehouse' },
  { key: 'catalog', labelKey: 'nav.catalog' },
  { key: 'clients', labelKey: 'nav.clients' },
  { key: 'employees', labelKey: 'nav.employees' },
  { key: 'settings', labelKey: 'nav.settings' },
];

const isPlainLeftClick = (
  event: ReactMouseEvent<HTMLAnchorElement>,
) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

const isTemporaryAdmin = (employee: Employee | null) =>
  employee?.role === 'owner' && employee.username === 'admin';

export const DashboardPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const buildLocale = i18n.language?.startsWith('uk')
    ? 'uk-UA'
    : 'en-US';
  const buildLabel = useMemo(
    () => getBuildLabel(buildLocale),
    [buildLocale],
  );
  const buildSha = useMemo(() => getBuildSha(), []);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [authError, setAuthError] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(() =>
    Boolean(window.localStorage.getItem(authTokenStorageKey)),
  );
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [currentEmployee, setCurrentEmployee] =
    useState<Employee | null>(null);
  const [loginForm, setLoginForm] = useState({
    username: '',
    password: '',
  });
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] =
    useState(false);
  const [inviteToken, setInviteToken] = useState(
    getInvitationTokenFromUrl,
  );
  const [inviteState, setInviteState] = useState<{
    isLoading: boolean;
    name: string;
    email: string;
    role: string;
  }>(() =>
    getInvitationTokenFromUrl()
      ? createLoadingInviteState()
      : createEmptyInviteState(),
  );
  const [activePage, setActivePage] = useState<PageKey>(
    () => getPageFromUrlOrNull() ?? getStoredActivePage(),
  );
  const { state, actions } = useDashboardPage(
    Boolean(currentEmployee),
    currentEmployee,
    activePage,
  );
  // Stock labels print only with the saved forms (plus local overrides):
  // `null` until settings are loaded, so printing is blocked instead of
  // silently using the built-in templates.
  const labelPrintForms = useMemo(
    () =>
      state.settings
        ? applyPrintFormLocalOverrides(
            state.settings.printForms,
            currentEmployee?.id,
          )
        : null,
    [currentEmployee?.id, state.settings],
  );
  const [cachedServiceName] = useState(
    () => readCachedServiceName() ?? '',
  );
  const effectivePrintForms = useMemo(
    () =>
      applyPrintFormLocalOverrides(
        state.settings?.printForms ?? state.settingsForm.printForms,
        currentEmployee?.id,
      ),
    [
      currentEmployee?.id,
      state.settings?.printForms,
      state.settingsForm.printForms,
    ],
  );
  const [isCreateOrderOpen, setIsCreateOrderOpen] = useState(() =>
    Boolean(getCreateOrderFromUrl()),
  );
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [activeOrdersTab, setActiveOrdersTab] = useState<OrdersTab>(
    () => getOrdersTabFromUrl() ?? getStoredOrdersTab(),
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(
    getStoredSidebarCollapsed,
  );
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isNarrowLayout, setIsNarrowLayout] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 1024px)').matches,
  );
  const [externalSelectedSaleId, setExternalSelectedSaleId] =
    useState<string | null>(() => getSaleIdFromUrl() || null);
  const [urlSelectedSaleId, setUrlSelectedSaleId] = useState<
    string | null
  >(() => getSaleIdFromUrl() || null);
  const [clientCardId, setClientCardId] = useState<string | null>(
    () => parseDashboardLocationFromWindow().clientCard,
  );
  const [revealClientId, setRevealClientId] = useState<string | null>(
    null,
  );
  const clientCardErrorHandledRef = useRef<string | null>(null);
  const [pendingPaymentSale, setPendingPaymentSale] =
    useState<Sale | null>(null);
  const [syncedAccountingTab, setSyncedAccountingTab] =
    useState<AccountingTab | null>(
      () => parseDashboardLocationFromWindow().accountingTab,
    );
  const [syncedWarehouseTab, setSyncedWarehouseTab] =
    useState<WarehouseTab | null>(
      () => parseDashboardLocationFromWindow().warehouseTab,
    );
  const [syncedCatalogTab, setSyncedCatalogTab] =
    useState<CatalogTab | null>(
      () => parseDashboardLocationFromWindow().catalogTab,
    );
  const [syncedClientsTab, setSyncedClientsTab] =
    useState<ClientsTab | null>(
      () => parseDashboardLocationFromWindow().clientsTab,
    );
  const [syncedSettingsTab, setSyncedSettingsTab] =
    useState<SettingsTab | null>(
      () => parseDashboardLocationFromWindow().settingsTab,
    );
  const [syncedEmployeesTab, setSyncedEmployeesTab] =
    useState<EmployeesTab | null>(
      () => parseDashboardLocationFromWindow().employeesTab,
    );
  const productSales = state.sales.filter(isProductSale);
  const repairOrders = state.sales.filter(isRepairOrder);
  const canCreateOrders =
    currentEmployee?.isActive === true &&
    hasEmployeePermission(currentEmployee, 'orders.manage');
  const canViewRepairSalesOrders = hasAnyEmployeePermission(
    currentEmployee,
    [
      'orders.view',
      'orders.manage',
      'repairs.execute',
      'sales.manage',
    ],
  );
  const canViewKanban = hasEmployeePermission(
    currentEmployee,
    'kanban.use',
  );
  const canViewSupplierOrders = hasAnyEmployeePermission(
    currentEmployee,
    ['supplierOrders.view', 'supplierOrders.manage'],
  );
  const canManageSupplierOrders = hasEmployeePermission(
    currentEmployee,
    'supplierOrders.manage',
  );
  const canViewOrders =
    canViewRepairSalesOrders ||
    canViewSupplierOrders ||
    canViewKanban;
  const availableOrdersTabs = resolvePermittedOrdersTabs({
    canViewRepairSalesOrders,
    canViewSupplierOrders,
    canViewKanban,
  });
  const hiddenOrdersTabs =
    currentEmployee?.uiPreferences?.hiddenOrdersTabs ?? [];
  const displayedOrdersTabs = resolveDisplayedOrdersTabs(
    availableOrdersTabs,
    hiddenOrdersTabs,
  );
  const fallbackOrdersTab = displayedOrdersTabs[0] ?? 'orders';
  const effectiveOrdersTab = displayedOrdersTabs.includes(
    activeOrdersTab,
  )
    ? activeOrdersTab
    : fallbackOrdersTab;
  const canManageClients = hasEmployeePermission(
    currentEmployee,
    'clients.manage',
  );
  const canManageInventory = hasEmployeePermission(
    currentEmployee,
    'inventory.manage',
  );
  const canManageEmployees = hasEmployeePermission(
    currentEmployee,
    'employees.manage',
  );
  const canViewAccounting = hasEmployeePermission(
    currentEmployee,
    'finance.view',
  );
  const canEditSettings = currentEmployee?.role === 'owner';
  const canEditPrintForms =
    canEditSettings ||
    hasEmployeePermission(currentEmployee, 'printForms.manage');
  const canManageBackups = hasEmployeePermission(
    currentEmployee,
    'system.backups.manage',
  );
  const canManageSettings =
    canEditSettings || canManageBackups || canEditPrintForms;
  const canEraseAllData = isTemporaryAdmin(currentEmployee);
  const canAccessPage = useCallback(
    (page: PageKey | 'other') => {
      if (page === 'other') return false;
      if (page === 'home') return true;
      if (page === 'orders') return canViewOrders;
      if (page === 'kanban') return false;
      if (page === 'clients') return canManageClients;
      if (page === 'warehouse' || page === 'catalog')
        return canManageInventory;
      if (page === 'employees') return canManageEmployees;
      if (page === 'settings') return canManageSettings;
      if (page === 'accounting') return canViewAccounting;

      return false;
    },
    [
      canManageClients,
      canManageEmployees,
      canManageInventory,
      canManageSettings,
      canViewAccounting,
      canViewOrders,
    ],
  );
  const accountingPopstateSyncRef = useRef<
    ((tab: AccountingTab | null) => void) | null
  >(null);
  const hasNormalizedInitialUrlRef = useRef(false);
  const registerAccountingPopstateSync = useCallback(
    (sync: ((tab: AccountingTab | null) => void) | null) => {
      accountingPopstateSyncRef.current = sync;
    },
    [],
  );
  const buildLocationFromState =
    useCallback((): DashboardLocation => {
      const parsed = parseDashboardLocationFromWindow();

      return {
        page: activePage,
        ordersTab: effectiveOrdersTab,
        createOrder:
          activePage === 'orders' && isCreateOrderOpen
            ? getCreateOrderForOrdersTab(effectiveOrdersTab)
            : null,
        saleId:
          activePage === 'orders' && !isCreateOrderOpen
            ? urlSelectedSaleId
            : null,
        accountingTab:
          activePage === 'accounting' ? parsed.accountingTab : null,
        warehouseTab:
          activePage === 'warehouse' ? parsed.warehouseTab : null,
        catalogTab:
          activePage === 'catalog' ? parsed.catalogTab : null,
        clientsTab:
          activePage === 'clients' ? parsed.clientsTab : null,
        settingsTab:
          activePage === 'settings' ? parsed.settingsTab : null,
        employeesTab:
          activePage === 'employees' ? parsed.employeesTab : null,
        clientCard: activePage === 'orders' ? clientCardId : null,
      };
    }, [
      activePage,
      clientCardId,
      effectiveOrdersTab,
      isCreateOrderOpen,
      urlSelectedSaleId,
    ]);
  const applyLocationToState = useCallback(
    (location: DashboardLocation) => {
      setActivePage(location.page);
      setActiveOrdersTab(location.ordersTab);
      setIsCreateOrderOpen(Boolean(location.createOrder));
      setUrlSelectedSaleId(location.saleId);
      setExternalSelectedSaleId(location.saleId);
      setClientCardId(
        location.page === 'orders' ? location.clientCard : null,
      );
      if (location.page !== 'orders') {
        setIsCreateOrderOpen(false);
      }

      const nextInviteToken = getInvitationTokenFromUrl();
      setInviteToken(nextInviteToken);
      setInviteState(
        nextInviteToken
          ? createLoadingInviteState()
          : createEmptyInviteState(),
      );
      setSyncedAccountingTab(location.accountingTab);
      accountingPopstateSyncRef.current?.(location.accountingTab);
      setSyncedWarehouseTab(location.warehouseTab);
      setSyncedCatalogTab(location.catalogTab);
      setSyncedClientsTab(location.clientsTab);
      setSyncedSettingsTab(location.settingsTab);
      setSyncedEmployeesTab(location.employeesTab);
    },
    [],
  );
  const navigateTo = useCallback(
    (
      next: Partial<DashboardLocation>,
      options?: { replace?: boolean; clearAccountingSettings?: boolean },
    ) => {
      const parsed = parseDashboardLocationFromWindow();
      const location: DashboardLocation = {
        ...buildLocationFromState(),
        accountingTab:
          next.page === 'accounting' || activePage === 'accounting'
            ? (next.accountingTab ?? parsed.accountingTab)
            : null,
        warehouseTab:
          next.page === 'warehouse' || activePage === 'warehouse'
            ? (next.warehouseTab ?? parsed.warehouseTab)
            : null,
        catalogTab:
          next.page === 'catalog' || activePage === 'catalog'
            ? (next.catalogTab ?? parsed.catalogTab)
            : null,
        clientsTab:
          next.page === 'clients' || activePage === 'clients'
            ? (next.clientsTab ?? parsed.clientsTab)
            : null,
        settingsTab:
          next.page === 'settings' || activePage === 'settings'
            ? (next.settingsTab ?? parsed.settingsTab)
            : null,
        employeesTab:
          next.page === 'employees' || activePage === 'employees'
            ? (next.employeesTab ?? parsed.employeesTab)
            : null,
        ...next,
      };

      if (location.page !== 'accounting') {
        location.accountingTab = null;
      }
      if (location.page !== 'warehouse') {
        location.warehouseTab = null;
      }
      if (location.page !== 'catalog') {
        location.catalogTab = null;
      }
      if (location.page !== 'clients') {
        location.clientsTab = null;
      }
      if (location.page !== 'settings') {
        location.settingsTab = null;
      }
      if (location.page !== 'employees') {
        location.employeesTab = null;
      }
      if (location.page !== 'orders') {
        location.clientCard = null;
      }

      applyLocationToState(location);
      navigateDashboard(location, options);
    },
    [activePage, applyLocationToState, buildLocationFromState],
  );
  const changeOrdersTab = useCallback(
    (tab: OrdersTab, options?: { replace?: boolean }) => {
      if (!availableOrdersTabs.includes(tab)) {
        actions.showError(t('errors.permissionTab'));
        return;
      }
      setOrdersTabPreference(tab);
      navigateTo(
        {
          page: 'orders',
          ordersTab: tab,
          createOrder: null,
          saleId: null,
        },
        options,
      );
    },
    [actions, availableOrdersTabs, navigateTo, t],
  );
  const toggleOrdersTabVisibility = useCallback(
    async (tab: OrdersTab) => {
      if (!currentEmployee) {
        return;
      }

      const currentHidden =
        currentEmployee.uiPreferences?.hiddenOrdersTabs ?? [];
      const isCurrentlyVisible = displayedOrdersTabs.includes(tab);
      if (
        isCurrentlyVisible &&
        !canHideOrdersTab(availableOrdersTabs, currentHidden, tab)
      ) {
        return;
      }

      const nextHidden: OrdersTabPreference[] = isCurrentlyVisible
        ? Array.from(new Set([...currentHidden, tab]))
        : currentHidden.filter((item) => item !== tab);
      const nextDisplayed = resolveDisplayedOrdersTabs(
        availableOrdersTabs,
        nextHidden,
      );
      const previousEmployee = currentEmployee;
      const nextEmployee: Employee = {
        ...currentEmployee,
        uiPreferences: { hiddenOrdersTabs: nextHidden },
      };

      setCurrentEmployee(nextEmployee);
      saveEmployeeSnapshot(nextEmployee);

      const currentWorkspaceTab = effectiveOrdersTab;
      if (isCurrentlyVisible && tab === currentWorkspaceTab) {
        changeOrdersTab(nextDisplayed[0] ?? 'orders', {
          replace: true,
        });
      }

      try {
        const saved = await updateCurrentEmployeePreferences({
          hiddenOrdersTabs: nextHidden,
        });
        setCurrentEmployee(saved);
        saveEmployeeSnapshot(saved);
      } catch (error) {
        setCurrentEmployee(previousEmployee);
        saveEmployeeSnapshot(previousEmployee);
        actions.showError(getApiErrorMessage(error));
      }
    },
    [
      actions,
      availableOrdersTabs,
      changeOrdersTab,
      currentEmployee,
      displayedOrdersTabs,
      effectiveOrdersTab,
    ],
  );
  const shouldShowInvitation =
    Boolean(inviteToken) && !currentEmployee;
  const visibleInviteState = shouldShowInvitation
    ? inviteState
    : { isLoading: false, name: '', email: '', role: '' };
  const isOffline = !isOnline;

  useEffect(() => {
    const setOnline = () => setIsOnline(true);
    const setOffline = () => setIsOnline(false);

    window.addEventListener('online', setOnline);
    window.addEventListener('offline', setOffline);

    return () => {
      window.removeEventListener('online', setOnline);
      window.removeEventListener('offline', setOffline);
    };
  }, []);

  useEffect(() => {
    return subscribeAuthSession((event) => {
      if (event.type === 'cleared') {
        setCurrentEmployee(null);
        setAuthError(
          (current) => current || t('errors.sessionExpired'),
        );
        setIsAuthLoading(false);
      }
    });
  }, [t]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== authTokenStorageKey) return;

      if (!event.newValue) {
        clearLocalAuthSession();
        setCurrentEmployee(null);
        setAuthError('');
        setIsAuthLoading(false);
        return;
      }

      persistAuthToken(event.newValue);
      setIsAuthLoading(true);
      void (async () => {
        try {
          const employee = await getCurrentEmployee();
          setCurrentEmployee(employee);
          saveEmployeeSnapshot(employee);
          setAuthError('');
        } catch (error) {
          if (isAuthExpiredError(error)) {
            clearLocalAuthSession();
            setCurrentEmployee(null);
            setAuthError(t('errors.sessionExpired'));
            return;
          }
          if (isNetworkRequestError(error)) {
            const snapshot = readEmployeeSnapshot();
            setCurrentEmployee(snapshot);
            setAuthError(snapshot ? '' : t('errors.noInternetShort'));
            return;
          }
          clearLocalAuthSession();
          setCurrentEmployee(null);
        } finally {
          setIsAuthLoading(false);
        }
      })();
    };

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [t]);

  useEffect(() => {
    let isActive = true;
    const token = window.localStorage.getItem(authTokenStorageKey);

    if (!token) {
      setApiAuthToken(null);
      setIsAuthLoading(false);
      return;
    }

    setApiAuthToken(token);
    void (async () => {
      try {
        const employee = await getCurrentEmployee();
        if (!isActive) return;
        setCurrentEmployee(employee);
        saveEmployeeSnapshot(employee);
        setAuthError('');
      } catch (error) {
        if (!isActive) return;

        if (isAuthExpiredError(error)) {
          clearLocalAuthSession();
          setCurrentEmployee(null);
          setAuthError(t('errors.sessionExpired'));
          return;
        }

        if (isNetworkRequestError(error)) {
          const snapshot = readEmployeeSnapshot();
          if (snapshot) {
            setCurrentEmployee(snapshot);
            setAuthError('');
          } else {
            setCurrentEmployee(null);
            setAuthError(t('errors.noInternetShort'));
          }
          return;
        }

        clearLocalAuthSession();
        setCurrentEmployee(null);
        setAuthError(t('errors.sessionExpired'));
      } finally {
        if (isActive) {
          setIsAuthLoading(false);
        }
      }
    })();

    return () => {
      isActive = false;
    };
  }, [t]);

  useEffect(() => {
    window.localStorage.setItem(ordersTabStorageKey, activeOrdersTab);
  }, [activeOrdersTab]);

  useEffect(() => {
    window.localStorage.setItem(activePageStorageKey, activePage);
  }, [activePage]);

  useEffect(() => {
    if (!currentEmployee) return undefined;
    return startLiveEvents();
  }, [currentEmployee]);

  useEffect(() => {
    window.localStorage.setItem(
      sidebarCollapsedStorageKey,
      String(isSidebarCollapsed),
    );
  }, [isSidebarCollapsed]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;

    const mediaQuery = window.matchMedia('(max-width: 1024px)');
    const syncNarrowLayout = () => {
      const matches = mediaQuery.matches;
      setIsNarrowLayout(matches);
      if (!matches) {
        setIsMobileNavOpen(false);
      }
    };

    syncNarrowLayout();
    mediaQuery.addEventListener('change', syncNarrowLayout);
    return () =>
      mediaQuery.removeEventListener('change', syncNarrowLayout);
  }, []);

  useEffect(() => {
    if (!isMobileNavOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileNavOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isMobileNavOpen]);

  useEffect(() => {
    if (!currentEmployee) return;

    const handleGlobalShortcut = (event: KeyboardEvent) => {
      const isPaletteShortcut =
        (event.ctrlKey || event.metaKey) && event.code === 'KeyK';
      if (!isPaletteShortcut) return;

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          'input, textarea, select, [contenteditable="true"], .rapid-sale-modal, .command-palette',
        ) &&
        !isCommandPaletteOpen
      ) {
        // Allow Ctrl+K even from inputs — command palette is intentional.
      }

      event.preventDefault();
      setIsCommandPaletteOpen((current) => !current);
    };

    window.addEventListener('keydown', handleGlobalShortcut);
    return () =>
      window.removeEventListener('keydown', handleGlobalShortcut);
  }, [currentEmployee, isCommandPaletteOpen]);

  useEffect(() => {
    if (!currentEmployee || hasNormalizedInitialUrlRef.current) {
      return;
    }

    hasNormalizedInitialUrlRef.current = true;
    const parsed = parseDashboardLocationFromWindow();
    const page = getPageFromUrlOrNull() ?? getStoredActivePage();
    const initialLocation: DashboardLocation = {
      page,
      ordersTab: parsed.ordersTab ?? getStoredOrdersTab(),
      createOrder: parsed.createOrder,
      saleId: parsed.saleId,
      accountingTab:
        page === 'accounting' ? parsed.accountingTab : null,
      warehouseTab:
        page === 'warehouse' ? parsed.warehouseTab : null,
      catalogTab:
        page === 'catalog' ? parsed.catalogTab : null,
      clientsTab:
        page === 'clients' ? parsed.clientsTab : null,
      settingsTab:
        page === 'settings' ? parsed.settingsTab : null,
      employeesTab:
        page === 'employees' ? parsed.employeesTab : null,
      clientCard: page === 'orders' ? parsed.clientCard : null,
    };

    applyLocationToState(initialLocation);
    navigateDashboard(initialLocation, { replace: true });
  }, [applyLocationToState, currentEmployee]);

  useEffect(() => {
    const syncFromHistory = () => {
      applyLocationToState(parseDashboardLocationFromWindow());
    };

    window.addEventListener('popstate', syncFromHistory);

    return () =>
      window.removeEventListener('popstate', syncFromHistory);
  }, [applyLocationToState]);

  useEffect(() => {
    if (!inviteToken || currentEmployee) {
      return;
    }

    let isActive = true;

    void (async () => {
      try {
        const details = await getInvitationDetails(inviteToken);
        if (!isActive) return;
        setInviteState({
          isLoading: false,
          name: details.name,
          email: details.email,
          role: details.role,
        });
      } catch (error) {
        if (!isActive) return;
        setAuthError(
          error instanceof Error
            ? error.message
            : t('errors.invitationLoadFailed'),
        );
        setInviteState(createEmptyInviteState());
      }
    })();

    return () => {
      isActive = false;
    };
  }, [currentEmployee, inviteToken, t]);

  useEffect(() => {
    if (isAuthLoading || currentEmployee) {
      return;
    }

    navigateTo(
      {
        page: 'home',
        ordersTab: activeOrdersTab,
        createOrder: null,
        saleId: null,
        accountingTab: null,
      },
      { replace: true },
    );
  }, [activeOrdersTab, currentEmployee, isAuthLoading, navigateTo]);

  useEffect(() => {
    if (
      !canViewOrders ||
      displayedOrdersTabs.includes(activeOrdersTab)
    ) {
      return;
    }

    changeOrdersTab(fallbackOrdersTab, { replace: true });
  }, [
    activeOrdersTab,
    canViewOrders,
    changeOrdersTab,
    displayedOrdersTabs,
    fallbackOrdersTab,
  ]);

  const openOrdersPage = () => {
    if (!canViewOrders) {
      actions.showError(t('errors.permissionOrders'));
      return;
    }

    const ordersTab = displayedOrdersTabs.includes(activeOrdersTab)
      ? activeOrdersTab
      : fallbackOrdersTab;

    navigateTo({
      page: 'orders',
      ordersTab,
      createOrder: null,
      saleId: null,
      accountingTab: null,
    });
  };

  const openCreateOrder = (tab: OrdersTab) => {
    if (!canCreateOrders) {
      actions.showError(t('errors.permissionCreateOrder'));
      return;
    }

    navigateTo({
      page: 'orders',
      ordersTab: tab,
      createOrder: getCreateOrderForOrdersTab(tab),
      saleId: null,
      accountingTab: null,
    });
  };

  const handleCommandPaletteAction = (
    action: CommandPaletteAction,
  ) => {
    if (action.type === 'page') {
      openPage(action.page);
      return;
    }

    if (action.type === 'createRepair') {
      openCreateOrder('orders');
      return;
    }

    if (action.type === 'createSale') {
      openCreateOrder('sales');
      return;
    }

    if (action.type === 'openSale') {
      navigateTo({
        page: 'orders',
        ordersTab: action.kind === 'sale' ? 'sales' : 'orders',
        createOrder: null,
        saleId: action.saleId,
        accountingTab: null,
      });
      setExternalSelectedSaleId(action.saleId);
    }
  };

  const openPage = (page: PageKey) => {
    if (!canAccessPage(page)) {
      actions.showError(t('errors.permissionPage'));
      return;
    }

    navigateTo({
      page,
      createOrder: null,
      saleId: null,
      accountingTab: null,
      warehouseTab: null,
      catalogTab: null,
      clientsTab: null,
      settingsTab: null,
      employeesTab: null,
    });
  };

  const handleSidebarNavClick = (
    event: ReactMouseEvent<HTMLAnchorElement>,
    item: DashboardSidebarItem,
  ) => {
    if (!isPlainLeftClick(event)) return;
    event.preventDefault();

    if (item.key === 'home') {
      openPage('home');
    }

    if (item.key === 'orders') {
      openOrdersPage();
    }

    if (item.key === 'employees') {
      openPage('employees');
    }

    if (item.key === 'clients') {
      openPage('clients');
    }

    if (item.key === 'settings') {
      openPage('settings');
    }

    if (item.key === 'accounting') {
      openPage('accounting');
    }

    if (item.key === 'catalog') {
      openPage('catalog');
    }

    if (item.key === 'warehouse') {
      openPage('warehouse');
    }

    if (isNarrowLayout) {
      setIsMobileNavOpen(false);
    }
  };

  const handleToggleSidebar = () => {
    if (isNarrowLayout) {
      setIsMobileNavOpen((previousValue) => !previousValue);
      return;
    }

    setIsSidebarCollapsed((previousValue) => !previousValue);
  };

  const openSaleFromClientCard = (sale: {
    id: string;
    kind: 'repair' | 'sale';
  }) => {
    navigateTo({
      page: 'orders',
      ordersTab: sale.kind === 'sale' ? 'sales' : 'orders',
      createOrder: null,
      saleId: sale.id,
      accountingTab: null,
    });
    setExternalSelectedSaleId(sale.id);
  };

  const openCreatedOrder = (sale: {
    id: string;
    kind: 'repair' | 'sale';
  }) => {
    navigateTo({
      page: 'orders',
      ordersTab: sale.kind === 'sale' ? 'sales' : 'orders',
      createOrder: null,
      saleId: sale.id,
      accountingTab: null,
    });
    setExternalSelectedSaleId(sale.id);
  };

  const handleRapidSaleCreated = (sale: Sale) => {
    navigateTo({
      page: 'orders',
      ordersTab: 'sales',
      createOrder: null,
      saleId: null,
      accountingTab: null,
    });
    setIsCreateOrderOpen(false);
    setExternalSelectedSaleId(null);
    setPendingPaymentSale(sale);
  };

  const handleSelectedSaleIdChange = useCallback(
    (saleId: string | null) => {
      navigateTo({
        page: 'orders',
        ordersTab: effectiveOrdersTab,
        createOrder: null,
        saleId,
        accountingTab: null,
      });
    },
    [effectiveOrdersTab, navigateTo],
  );

  const handlePendingPaymentSaleHandled = useCallback(() => {
    setPendingPaymentSale(null);
  }, []);

  const handleNavigateAccountingTab = useCallback(
    (tab: AccountingTab) => {
      navigateTo(
        {
          page: 'accounting',
          accountingTab: tab,
          createOrder: null,
          saleId: null,
        },
        { clearAccountingSettings: true },
      );
    },
    [navigateTo],
  );

  const handleNavigateWarehouseTab = useCallback(
    (
      tab: WarehouseTab,
      options?: { replace?: boolean; previousTab?: WarehouseTab },
    ) => {
      const parsed = parseDashboardLocationFromWindow();
      if (
        !options?.replace &&
        options?.previousTab &&
        options.previousTab !== tab &&
        parsed.page === 'warehouse' &&
        parsed.warehouseTab === null
      ) {
        navigateDashboard(
          {
            ...buildLocationFromState(),
            page: 'warehouse',
            warehouseTab: options.previousTab,
          },
          { replace: true },
        );
      }
      navigateTo(
        {
          page: 'warehouse',
          warehouseTab: tab,
          createOrder: null,
          saleId: null,
        },
        { replace: options?.replace },
      );
    },
    [buildLocationFromState, navigateTo],
  );

  const handleNavigateCatalogTab = useCallback(
    (
      tab: CatalogTab,
      options?: { replace?: boolean; previousTab?: CatalogTab },
    ) => {
      const parsed = parseDashboardLocationFromWindow();
      if (
        !options?.replace &&
        options?.previousTab &&
        options.previousTab !== tab &&
        parsed.page === 'catalog' &&
        parsed.catalogTab === null
      ) {
        navigateDashboard(
          {
            ...buildLocationFromState(),
            page: 'catalog',
            catalogTab: options.previousTab,
          },
          { replace: true },
        );
      }
      navigateTo(
        {
          page: 'catalog',
          catalogTab: tab,
          createOrder: null,
          saleId: null,
        },
        { replace: options?.replace },
      );
    },
    [buildLocationFromState, navigateTo],
  );

  const handleNavigateClientsTab = useCallback(
    (
      tab: ClientsTab,
      options?: { replace?: boolean; previousTab?: ClientsTab },
    ) => {
      const parsed = parseDashboardLocationFromWindow();
      if (
        !options?.replace &&
        options?.previousTab &&
        options.previousTab !== tab &&
        parsed.page === 'clients' &&
        parsed.clientsTab === null
      ) {
        navigateDashboard(
          {
            ...buildLocationFromState(),
            page: 'clients',
            clientsTab: options.previousTab,
          },
          { replace: true },
        );
      }
      navigateTo(
        {
          page: 'clients',
          clientsTab: tab,
          createOrder: null,
          saleId: null,
        },
        { replace: options?.replace },
      );
    },
    [buildLocationFromState, navigateTo],
  );

  const handleNavigateSettingsTab = useCallback(
    (
      tab: SettingsTab,
      options?: { replace?: boolean; previousTab?: SettingsTab },
    ) => {
      const parsed = parseDashboardLocationFromWindow();
      if (
        !options?.replace &&
        options?.previousTab &&
        options.previousTab !== tab &&
        parsed.page === 'settings' &&
        parsed.settingsTab === null
      ) {
        navigateDashboard(
          {
            ...buildLocationFromState(),
            page: 'settings',
            settingsTab: options.previousTab,
          },
          { replace: true },
        );
      }
      navigateTo(
        {
          page: 'settings',
          settingsTab: tab,
          createOrder: null,
          saleId: null,
        },
        { replace: options?.replace },
      );
    },
    [buildLocationFromState, navigateTo],
  );

  const handleNavigateEmployeesTab = useCallback(
    (
      tab: EmployeesTab,
      options?: { replace?: boolean; previousTab?: EmployeesTab },
    ) => {
      const parsed = parseDashboardLocationFromWindow();
      if (
        !options?.replace &&
        options?.previousTab &&
        options.previousTab !== tab &&
        parsed.page === 'employees' &&
        parsed.employeesTab === null
      ) {
        navigateDashboard(
          {
            ...buildLocationFromState(),
            page: 'employees',
            employeesTab: options.previousTab,
          },
          { replace: true },
        );
      }
      navigateTo(
        {
          page: 'employees',
          employeesTab: tab,
          createOrder: null,
          saleId: null,
        },
        { replace: options?.replace },
      );
    },
    [buildLocationFromState, navigateTo],
  );

  const openClientCardFromOrders = (clientId: string) => {
    if (!canManageClients) {
      actions.showError(t('errors.permissionClients'));
      return;
    }
    const location: DashboardLocation = {
      ...buildLocationFromState(),
      page: 'orders',
      clientCard: clientId,
    };
    applyLocationToState(location);
    const href = buildDashboardHref(location);
    if (href !== getCurrentDashboardHref()) {
      window.history.pushState(clientCardOverlayHistoryState, '', href);
    }
  };

  const closeOrderClientCard = useCallback(() => {
    if (isClientCardOverlayHistoryState(window.history.state)) {
      window.history.back();
      return;
    }
    navigateTo(
      {
        page: 'orders',
        clientCard: null,
      },
      { replace: true },
    );
  }, [navigateTo]);

  const openClientListFromOrderCard = (clientId: string) => {
    const client = state.allClients.find((item) => item.id === clientId);
    if (client) {
      relaxStoredClientFiltersForClient(
        client,
        getClientStatsMap(state.sales).get(client.id) ??
          defaultClientStats,
      );
    }
    actions.setSelectedClientId(clientId);
    setRevealClientId(clientId);
    navigateTo(
      {
        page: 'clients',
        clientCard: null,
        createOrder: null,
        saleId: null,
        accountingTab: null,
      },
      { replace: true },
    );
  };

  useEffect(() => {
    if (!currentEmployee || !clientCardId) return;
    if (canManageClients && state.isClientsLoading) return;

    const clientIsKnown = state.allClients.some(
      (client) => client.id === clientCardId,
    );
    if (canManageClients && clientIsKnown) {
      clientCardErrorHandledRef.current = null;
      return;
    }
    if (clientCardErrorHandledRef.current === clientCardId) return;
    clientCardErrorHandledRef.current = clientCardId;
    actions.showError(
      canManageClients
        ? t('errors.clientNotFound')
        : t('errors.permissionClients'),
    );
    closeOrderClientCard();
  }, [
    actions,
    canManageClients,
    clientCardId,
    closeOrderClientCard,
    currentEmployee,
    state.allClients,
    state.isClientsLoading,
    t,
  ]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError('');

    try {
      const session = await login(loginForm);
      persistAuthToken(session.token);
      setCurrentEmployee(session.employee);
      saveEmployeeSnapshot(session.employee);
      navigateTo(
        {
          page: 'home',
          ordersTab: 'orders',
          createOrder: null,
          saleId: null,
          accountingTab: null,
        },
        { replace: true },
      );
      actions.showError('');
      actions.showSuccessMessage('');
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : t('errors.loginFailed'),
      );
      setCurrentEmployee(null);
      setApiAuthToken(null);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleInvitationRegistration = async () => {
    if (!inviteToken) {
      return;
    }

    setIsRegistering(true);
    setAuthError('');

    try {
      const session = await acceptInvitation(inviteToken, loginForm);
      persistAuthToken(session.token);
      setCurrentEmployee(session.employee);
      saveEmployeeSnapshot(session.employee);
      setLoginForm({ username: '', password: '' });
      setInviteToken('');
      setInviteState(createEmptyInviteState());
      const url = new URL(window.location.href);
      url.searchParams.delete('inviteToken');
      window.history.replaceState(null, '', url);
      navigateTo(
        {
          page: 'home',
          ordersTab: 'orders',
          createOrder: null,
          saleId: null,
          accountingTab: null,
        },
        { replace: true },
      );
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : t('errors.registerFailed'),
      );
    } finally {
      setIsRegistering(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // ignore logout transport errors and clear local session anyway
    } finally {
      clearLocalAuthSession();
      setCurrentEmployee(null);
      setAuthError('');
      navigateTo(
        {
          page: 'home',
          ordersTab: 'orders',
          createOrder: null,
          saleId: null,
          accountingTab: null,
        },
        { replace: true },
      );
    }
  };

  if (isAuthLoading) {
    return (
      <main className='auth-screen'>
        <section className='panel auth-panel'>
          <LoadingState label={t('common.loading')}>
            {t('common.loading')}
          </LoadingState>
        </section>
      </main>
    );
  }

  if (!currentEmployee) {
    const submitAuth = () => {
      void (inviteToken
        ? handleInvitationRegistration()
        : handleLogin());
    };

    return (
      <main className='auth-screen'>
        <section className='panel auth-panel'>
          <div className='panel-header auth-panel-brand'>
            <div>
              <p className='section-label'>
                {t('common.serviceCRM')}
              </p>
              <h2>
                {inviteToken
                  ? t('auth.registerTitle')
                  : t('auth.loginTitle')}
              </h2>
            </div>
          </div>

          {shouldShowInvitation ? (
            visibleInviteState.isLoading ? (
              <LoadingState label={t('common.loadingInvitation')}>
                {t('common.loadingInvitation')}
              </LoadingState>
            ) : (
              <div className='form-grid'>
                <label className='field field-wide'>
                  <span>{t('common.name')}</span>
                  <input value={visibleInviteState.name} disabled />
                </label>
                <label className='field field-wide'>
                  <span>{t('common.email')}</span>
                  <input value={visibleInviteState.email} disabled />
                </label>
                <label className='field field-wide'>
                  <span>{t('common.role')}</span>
                  <input value={visibleInviteState.role} disabled />
                </label>
              </div>
            )
          ) : null}

          <div className='form-grid'>
            <label className='field field-wide'>
              <span>
                {inviteToken
                  ? t('auth.createLogin')
                  : t('common.login')}
              </span>
              <input
                autoFocus
                autoComplete='username'
                value={loginForm.username}
                onChange={(event) =>
                  setLoginForm((current) => ({
                    ...current,
                    username: event.target.value,
                  }))
                }
                placeholder={t('common.username')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    submitAuth();
                  }
                }}
              />
            </label>
            <label className='field field-wide auth-password-field'>
              <span>{t('common.password')}</span>
              <input
                type={isPasswordVisible ? 'text' : 'password'}
                autoComplete={
                  inviteToken ? 'new-password' : 'current-password'
                }
                value={loginForm.password}
                onChange={(event) =>
                  setLoginForm((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
                placeholder={t('common.password')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    submitAuth();
                  }
                }}
              />
              <button
                type='button'
                className='auth-password-toggle'
                aria-label={
                  isPasswordVisible
                    ? t('auth.hidePassword')
                    : t('auth.showPassword')
                }
                onClick={() =>
                  setIsPasswordVisible((current) => !current)
                }
              >
                {isPasswordVisible
                  ? t('auth.hidePasswordShort')
                  : t('auth.showPasswordShort')}
              </button>
            </label>
          </div>

          {authError ? <InlineError>{authError}</InlineError> : null}

          <Button
            className='auth-submit'
            type='button'
            onClick={submitAuth}
            disabled={
              (inviteToken ? isRegistering : isLoggingIn) ||
              !loginForm.username.trim() ||
              !loginForm.password.trim()
            }
            aria-busy={inviteToken ? isRegistering : isLoggingIn}
          >
            {inviteToken
              ? isRegistering
                ? t('common.completingRegistration')
                : t('common.completeRegistration')
              : isLoggingIn
                ? t('common.signingIn')
                : t('common.signIn')}
          </Button>
        </section>
      </main>
    );
  }

  const shellClassName = [
    'dashboard-shell',
    !isNarrowLayout && isSidebarCollapsed
      ? 'dashboard-shell-collapsed'
      : '',
    isNarrowLayout && isMobileNavOpen
      ? 'dashboard-shell-mobile-nav-open'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <main className={shellClassName}>
      <DashboardSidebar
        sidebarItems={sidebarItems}
        activePage={activePage}
        isCollapsed={!isNarrowLayout && isSidebarCollapsed}
        buildLabel={buildLabel}
        buildSha={buildSha}
        currentEmployee={currentEmployee}
        canAccessPage={canAccessPage}
        onNavClick={handleSidebarNavClick}
      />
      {isNarrowLayout && isMobileNavOpen ? (
        <button
          type='button'
          className='mobile-nav-backdrop'
          aria-label={t('common.close')}
          onClick={() => setIsMobileNavOpen(false)}
        />
      ) : null}

      <section className='dashboard-main'>
        <DashboardTopbar
          serviceName={
            state.settings?.serviceName ||
            cachedServiceName ||
            t('common.serviceCRM')
          }
          isSidebarCollapsed={isSidebarCollapsed}
          isMobileNavOpen={isMobileNavOpen}
          isNarrowLayout={isNarrowLayout}
          lastSyncAt={state.lastSyncAt}
          buildLocale={buildLocale}
          currentEmployee={currentEmployee}
          primaryActions={
            activePage === 'orders' &&
            canViewOrders &&
            canCreateOrders &&
            !isCreateOrderOpen ? (
              <div className='topbar-primary-actions-create'>
                <button
                  type='button'
                  className='primary-button topbar-create-button topbar-create-desktop'
                  onClick={() => openCreateOrder('orders')}
                >
                  {t('orders.toolbar.createRepair')}
                </button>
                <button
                  type='button'
                  className='secondary-button topbar-create-button topbar-create-desktop'
                  onClick={() => openCreateOrder('sales')}
                >
                  {t('orders.toolbar.createSale')}
                </button>
                <div className='topbar-create-phone'>
                  <button
                    type='button'
                    className='primary-button topbar-create-button'
                    aria-expanded={isCreateMenuOpen}
                    aria-haspopup='menu'
                    onClick={() =>
                      setIsCreateMenuOpen((open) => !open)
                    }
                  >
                    {t('common.create')}
                  </button>
                  {isCreateMenuOpen ? (
                    <div
                      className='topbar-create-menu-panel'
                      role='menu'
                    >
                      <button
                        type='button'
                        className='ghost-button'
                        role='menuitem'
                        onClick={() => {
                          setIsCreateMenuOpen(false);
                          openCreateOrder('orders');
                        }}
                      >
                        {t('orders.toolbar.createRepair')}
                      </button>
                      <button
                        type='button'
                        className='ghost-button'
                        role='menuitem'
                        onClick={() => {
                          setIsCreateMenuOpen(false);
                          openCreateOrder('sales');
                        }}
                      >
                        {t('orders.toolbar.createSale')}
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null
          }
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onToggleSidebar={handleToggleSidebar}
          onReloadData={() => void hardReloadApp()}
          onLogout={() => void handleLogout()}
        />

        <div className='page-shell'>
          {isOffline ? (
            <div className='offline-banner' role='status'>
              {t('common.notifications.offlineViewOnly')}
            </div>
          ) : null}
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            canAccessPage={canAccessPage}
            canCreateOrders={canCreateOrders}
            canViewOrders={canViewOrders}
            sales={state.sales}
            onClose={() => setIsCommandPaletteOpen(false)}
            onAction={handleCommandPaletteAction}
          />
          <Notifications
            error={authError || state.error}
            successMessage={state.successMessage}
            isOffline={isOffline}
          />

          <Suspense
            fallback={
              <LoadingState>{t('common.loading')}</LoadingState>
            }
          >
            {!canAccessPage(activePage) ? (
              <AccessDeniedPanel
                page={activePage}
                allowedPages={pageKeys.filter((page) =>
                  canAccessPage(page),
                )}
                onNavigate={openPage}
              />
            ) : activePage === 'orders' && canViewOrders ? (
              activePage === 'orders' &&
              isCreateOrderOpen &&
              effectiveOrdersTab !== 'supplierOrders' &&
              effectiveOrdersTab !== 'supplierInformation' &&
              effectiveOrdersTab !== 'ordersReports' ? (
                <CreateOrderCard
                  isSaving={state.isSaleSaving}
                  employees={state.allEmployees}
                  currentEmployee={currentEmployee}
                  onClose={openOrdersPage}
                  initialTab={
                    effectiveOrdersTab === 'sales' ? 'sale' : 'repair'
                  }
                  catalogProducts={state.catalogProducts}
                  products={state.allProducts}
                  sales={state.sales}
                  clients={state.allClients}
                  onSave={actions.saveOrderRequest}
                  onCreated={openCreatedOrder}
                  onRapidSale={actions.saveRapidSale}
                  onRapidSaleCreated={handleRapidSaleCreated}
                  onError={actions.showError}
                  onOpenClientCard={openClientCardFromOrders}
                />
              ) : activePage === 'orders' &&
                effectiveOrdersTab === 'ordersReports' ? (
                <OrdersReportsWorkspace
                  activeTab={effectiveOrdersTab}
                  visibleTabs={displayedOrdersTabs}
                  permittedTabs={availableOrdersTabs}
                  onActiveTabChange={changeOrdersTab}
                  onToggleTabVisibility={toggleOrdersTabVisibility}
                  employees={state.allEmployees}
                  canViewRepairs={hasAnyEmployeePermission(currentEmployee, [
                    'orders.view',
                    'orders.manage',
                    'repairs.execute',
                    'kanban.use',
                  ])}
                  canViewSales={hasAnyEmployeePermission(currentEmployee, [
                    'orders.view',
                    'sales.manage',
                  ])}
                  canViewProcurement={canViewSupplierOrders}
                  canViewFinance={canViewAccounting}
                  onOpenSaleCard={openSaleFromClientCard}
                  onOpenSupplierOrderTab={() =>
                    changeOrdersTab('supplierOrders')
                  }
                />
              ) : activePage === 'orders' &&
                effectiveOrdersTab === 'supplierInformation' ? (
                <OrdersInformationWorkspace
                  activeTab={effectiveOrdersTab}
                  visibleTabs={displayedOrdersTabs}
                  permittedTabs={availableOrdersTabs}
                  onActiveTabChange={changeOrdersTab}
                  onToggleTabVisibility={toggleOrdersTabVisibility}
                  employees={state.allEmployees}
                  currentEmployeeId={currentEmployee?.id}
                  canViewRepairs={hasAnyEmployeePermission(currentEmployee, [
                    'orders.view',
                    'orders.manage',
                    'repairs.execute',
                    'kanban.use',
                  ])}
                  canViewSales={hasAnyEmployeePermission(currentEmployee, [
                    'orders.view',
                    'sales.manage',
                  ])}
                  canViewProcurement={canViewSupplierOrders}
                  onOpenSaleCard={openSaleFromClientCard}
                  onOpenSupplierOrderTab={() =>
                    changeOrdersTab('supplierOrders')
                  }
                />
              ) : activePage === 'orders' &&
                effectiveOrdersTab === 'supplierOrders' ? (
                <SupplierOrdersWorkspace
                  printForms={labelPrintForms}
                  activeTab={effectiveOrdersTab}
                  onActiveTabChange={changeOrdersTab}
                  onToggleTabVisibility={toggleOrdersTabVisibility}
                  visibleTabs={displayedOrdersTabs}
                  permittedTabs={availableOrdersTabs}
                  suppliers={state.suppliers}
                  catalogProducts={state.catalogProducts}
                  currentEmployeeName={currentEmployee.name}
                  currentEmployeeId={currentEmployee.id}
                  canViewSupplierOrders={canViewSupplierOrders}
                  canManageSupplierOrders={canManageSupplierOrders}
                  onCreateSupplier={actions.createSupplierCard}
                  onUpdateSupplier={actions.updateSupplierCard}
                  onUpdateCatalogProduct={
                    actions.updateCatalogProductCard
                  }
                  onSuccess={actions.showSuccessMessage}
                  onError={actions.showError}
                />
              ) : (
                <OrdersWorkspace
                  sales={state.sales}
                  products={state.allProducts}
                  employees={state.allEmployees}
                  isLoading={state.isSalesLoading}
                  activeTab={effectiveOrdersTab}
                  visibleTabs={displayedOrdersTabs}
                  permittedTabs={availableOrdersTabs}
                  searchValue={state.productSearchQuery}
                  onActiveTabChange={changeOrdersTab}
                  onToggleTabVisibility={toggleOrdersTabVisibility}
                  onSearchChange={actions.setProductSearchQuery}
                  onCreateOrder={openCreateOrder}
                  createOrderHref={getDashboardHref('orders', {
                    ordersTab: effectiveOrdersTab,
                    createOrder: getCreateOrderForOrdersTab(
                      effectiveOrdersTab,
                    ),
                  })}
                  getCreateOrderHref={(tab) =>
                    getDashboardHref('orders', {
                      ordersTab: tab,
                      createOrder: getCreateOrderForOrdersTab(tab),
                    })
                  }
                  currentEmployee={currentEmployee}
                  canCreateOrders={canCreateOrders}
                  onSaleUpdate={actions.replaceSaleInState}
                  onError={actions.showError}
                  onSuccess={actions.showSuccessMessage}
                  externalSelectedSaleId={externalSelectedSaleId}
                  onExternalSaleOpenHandled={() =>
                    setExternalSelectedSaleId(null)
                  }
                  onSelectedSaleIdChange={handleSelectedSaleIdChange}
                  onOpenClientCard={openClientCardFromOrders}
                  clientDevices={state.clientDevices}
                  catalogProducts={state.catalogProducts}
                  printForms={effectivePrintForms}
                  labelPrintForms={labelPrintForms}
                  printCompanySettings={{
                    serviceName:
                      state.settings?.serviceName ??
                      state.settingsForm.serviceName,
                    company:
                      state.settings?.company ??
                      state.settingsForm.company,
                    companyAddress:
                      state.settings?.companyAddress ??
                      state.settingsForm.companyAddress,
                    companyId:
                      state.settings?.companyId ??
                      state.settingsForm.companyId,
                    companyIban:
                      state.settings?.companyIban ??
                      state.settingsForm.companyIban,
                    companyEmail:
                      state.settings?.companyEmail ??
                      state.settingsForm.companyEmail,
                    companySite:
                      state.settings?.companySite ??
                      state.settingsForm.companySite,
                  }}
                  onCreateClientDevice={
                    actions.createClientDeviceCard
                  }
                  onUpdateClientDevice={
                    actions.updateClientDeviceCard
                  }
                  onDeleteClientDevice={
                    actions.deleteClientDeviceCard
                  }
                  onUpdateProductModel={
                    actions.updateProductModelCard
                  }
                  pendingPaymentSale={pendingPaymentSale}
                  onPendingPaymentSaleHandled={
                    handlePendingPaymentSaleHandled
                  }
                />
              )
            ) : activePage === 'employees' && canManageEmployees ? (
              <EmployeesPanel
                employees={state.allEmployees}
                sales={state.sales}
                form={state.employeeForm}
                isLoading={state.isEmployeesLoading}
                isSalesLoading={state.isSalesLoading}
                isSaving={state.isEmployeeSaving}
                isEditing={Boolean(state.editingEmployeeId)}
                canManageEmployees={canManageEmployees}
                canManageOwnerAccounts={
                  currentEmployee.role === 'owner'
                }
                currentEmployeeId={currentEmployee.id}
                onChange={actions.onEmployeeChange}
                onSubmit={actions.saveEmployee}
                onCancelEdit={actions.resetEmployeeEditor}
                onEdit={actions.editEmployee}
                onDelete={actions.deleteEmployee}
                syncedEmployeesTab={syncedEmployeesTab}
                onNavigateEmployeesTab={handleNavigateEmployeesTab}
              />
            ) : activePage === 'clients' && canManageClients ? (
              <ClientsSuppliersWorkspace
                currentEmployee={currentEmployee}
                clients={state.allClients}
                suppliers={state.suppliers}
                sales={state.sales}
                selectedClientId={state.selectedClientId}
                history={state.clientHistory}
                isClientsLoading={state.isClientsLoading}
                isHistoryLoading={state.isClientHistoryLoading}
                isSaving={state.isClientSaving}
                isClientImporting={state.isClientImporting}
                isClientExporting={state.isClientExporting}
                isSupplierImporting={state.isSupplierImporting}
                isSupplierExporting={state.isSupplierExporting}
                onSelectClient={actions.setSelectedClientId}
                onDeleteClient={actions.deleteClient}
                onCreateClient={actions.createClientCard}
                onImportClients={actions.importClientsFromFile}
                onExportClients={actions.exportClients}
                onImportSuppliers={actions.importSuppliersFromFile}
                onExportSuppliers={actions.exportSuppliers}
                onMergeClients={actions.mergeClients}
                onMergeSuppliers={actions.mergeSuppliers}
                onUpdateClient={actions.updateClientCard}
                onCreateSupplier={actions.createSupplierCard}
                onUpdateSupplier={actions.updateSupplierCard}
                revealClientId={revealClientId}
                onRevealClientHandled={() => setRevealClientId(null)}
                clientDevices={state.clientDevices}
                onUpdateClientDevice={actions.updateClientDeviceCard}
                onDeleteClientDevice={actions.deleteClientDeviceCard}
                syncedClientsTab={syncedClientsTab}
                onNavigateClientsTab={handleNavigateClientsTab}
              />
            ) : activePage === 'settings' && canManageSettings ? (
              <SettingsPanel
                form={state.settingsForm}
                isSaving={state.isSettingsSaving}
                isSettingsReady={state.isSettingsReady}
                canEditSettings={canEditSettings}
                canEditPrintForms={canEditPrintForms}
                canManageBackups={canManageBackups}
                onChange={actions.onSettingsChange}
                onSubmit={actions.saveSettings}
                syncedSettingsTab={syncedSettingsTab}
                onNavigateSettingsTab={handleNavigateSettingsTab}
              />
            ) : activePage === 'accounting' && canViewAccounting ? (
              <AccountingPanel
                printForms={labelPrintForms}
                currentEmployee={currentEmployee}
                onError={actions.showError}
                onSuccess={actions.showSuccessMessage}
                sales={state.sales}
                onNavigateAccountingTab={handleNavigateAccountingTab}
                registerAccountingPopstateSync={
                  registerAccountingPopstateSync
                }
                syncedAccountingTab={syncedAccountingTab}
              />
            ) : activePage === 'catalog' && canManageInventory ? (
              <ProductCatalogPanel
                currentEmployee={currentEmployee}
                products={state.products}
                clientDevices={state.clientDevices}
                catalogProducts={state.catalogProducts}
                isLoading={state.isProductsLoading}
                isCatalogProductsLoading={
                  state.isCatalogProductsLoading
                }
                searchQuery={state.deferredProductSearchQuery}
                currentSearchValue={state.productSearchQuery}
                productForm={state.productForm}
                isProductSaving={state.isProductSaving}
                isProductEditing={Boolean(state.editingProductId)}
                onSearchChange={actions.setProductSearchQuery}
                onProductChange={actions.onProductChange}
                onProductSubmit={actions.saveProduct}
                onProductCancelEdit={actions.resetProductEditor}
                onArchiveProduct={actions.archiveProduct}
                onActivateProduct={actions.activateProduct}
                services={state.services}
                serviceForm={state.serviceForm}
                isServicesLoading={state.isServicesLoading}
                isServiceSaving={state.isServiceSaving}
                isServiceEditing={Boolean(state.editingServiceId)}
                serviceSearchQuery={state.deferredServiceSearchQuery}
                currentServiceSearchValue={state.serviceSearchQuery}
                onServiceSearchChange={actions.setServiceSearchQuery}
                onServiceChange={actions.onServiceChange}
                onServiceSubmit={actions.saveService}
                onServiceCancelEdit={actions.resetServiceEditor}
                onServiceEdit={actions.editService}
                onServiceArchive={actions.archiveService}
                onServiceActivate={actions.activateService}
                suppliers={state.suppliers}
                onCreateSupplier={actions.createSupplierCard}
                onUpdateSupplier={actions.updateSupplierCard}
                onCreateClientDevice={actions.createClientDeviceCard}
                onUpdateClientDevice={actions.updateClientDeviceCard}
                onDeleteClientDevice={actions.deleteClientDeviceCard}
                onUpdateCatalogProduct={
                  actions.updateCatalogProductCard
                }
                onCreateCatalogProduct={
                  actions.createCatalogProductCard
                }
                onDeleteCatalogProduct={
                  actions.deleteCatalogProductCard
                }
                onMergeClientDevice={actions.mergeClientDeviceCard}
                onMergeCatalogProduct={
                  actions.mergeCatalogProductCard
                }
                onMergeService={actions.mergeServiceCard}
                onMergeSupplier={actions.mergeSupplierCard}
                syncedCatalogTab={syncedCatalogTab}
                onNavigateCatalogTab={handleNavigateCatalogTab}
              />
            ) : activePage === 'warehouse' && canManageInventory ? (
              <WarehousePanel
                printForms={labelPrintForms}
                products={state.allProducts}
                sales={state.sales}
                catalogProducts={state.catalogProducts}
                employees={state.allEmployees}
                canViewSupplierOrders={canViewSupplierOrders}
                canManageSupplierOrders={canManageSupplierOrders}
                suppliers={state.suppliers}
                isLoading={state.isProductsLoading}
                productForm={state.productForm}
                isProductSaving={state.isProductSaving}
                isProductEditing={Boolean(state.editingProductId)}
                onProductChange={actions.onProductChange}
                onProductSubmit={actions.saveProduct}
                onProductCancelEdit={actions.resetProductEditor}
                onProductEdit={actions.editProduct}
                onProductDelete={actions.deleteProduct}
                onProductsDelete={actions.deleteProducts}
                onProductTransfer={actions.transferProduct}
                onProductsTransfer={actions.transferProducts}
                onCreateSupplier={actions.createSupplierCard}
                onUpdateSupplier={actions.updateSupplierCard}
                onUpdateCatalogProduct={
                  actions.updateCatalogProductCard
                }
                onUpdateProductModel={actions.updateProductModelCard}
                currentEmployeeId={currentEmployee.id}
                currentEmployeeName={currentEmployee.name}
                onError={actions.showError}
                onSuccess={actions.showSuccessMessage}
                onOpenSaleCard={openSaleFromClientCard}
                syncedWarehouseTab={syncedWarehouseTab}
                onNavigateWarehouseTab={handleNavigateWarehouseTab}
              />
            ) : (
              <AnalyticsHeroSection
                sales={productSales}
                orders={repairOrders}
                products={state.allProducts}
                isSalesLoading={state.isSalesLoading}
                isSeeding={state.isSeeding}
                canEraseAllData={canEraseAllData}
                statsPeriod={state.statsPeriod}
                analyticsDateRange={state.analyticsDateRange}
                draftAnalyticsDateRange={
                  state.draftAnalyticsDateRange
                }
                isAnalyticsDateFilterOpen={
                  state.isAnalyticsDateFilterOpen
                }
                dashboardPreferences={
                  state.settingsForm.dashboardPreferences
                }
                onStatsPeriodChange={actions.setStatsPeriod}
                onDraftAnalyticsDateRangeChange={
                  actions.setDraftAnalyticsDateRange
                }
                onAnalyticsDateFilterOpenChange={
                  actions.setIsAnalyticsDateFilterOpen
                }
                onApplyAnalyticsDateRange={
                  actions.applyAnalyticsDateRange
                }
                onClearAnalyticsDateRange={
                  actions.clearAnalyticsDateRange
                }
                onSeed={actions.eraseAllData}
              />
            )}
          </Suspense>
        </div>
        <GlobalHorizontalScrollbar />
        <ScrollToTopButton />
        {activePage === 'orders' && clientCardId && canManageClients ? (
          <Suspense fallback={null}>
            <ClientCardOverlay
              key={clientCardId}
              clientId={clientCardId}
              currentEmployee={currentEmployee}
              client={
                state.allClients.find(
                  (client) => client.id === clientCardId,
                ) ?? null
              }
              sales={state.sales}
              clientDevices={state.clientDevices}
              isSaving={state.isClientSaving}
              onClose={closeOrderClientCard}
              onOpenClientList={openClientListFromOrderCard}
              onUpdateClient={actions.updateClientCard}
              onUpdateClientDevice={actions.updateClientDeviceCard}
              onDeleteClientDevice={actions.deleteClientDeviceCard}
            />
          </Suspense>
        ) : null}
        <DashboardMobileNav
          items={sidebarItems}
          activePage={activePage}
          canAccessPage={(page) => canAccessPage(page)}
          onOpenMore={() => setIsMobileNavOpen(true)}
          onNavClick={(event, page) => {
            if (!isPlainLeftClick(event)) return;
            event.preventDefault();
            setIsMobileNavOpen(false);
            if (page === 'orders') {
              openOrdersPage();
              return;
            }
            openPage(page);
          }}
        />
      </section>
    </main>
  );
};
