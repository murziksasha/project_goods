import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildDashboardHref,
  getDashboardHref,
  navigateDashboard,
  parseDashboardLocation,
} from './dashboard-navigation';

const emptySectionTabs = {
  accountingTab: null,
  warehouseTab: null,
  catalogTab: null,
  clientsTab: null,
  settingsTab: null,
  employeesTab: null,
};

describe('dashboard-navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('parses and builds a round-trip location', () => {
    window.history.replaceState(
      null,
      '',
      '/?page=orders&ordersTab=sales&saleId=sale-1',
    );

    expect(parseDashboardLocation(window.location.search)).toEqual({
      page: 'orders',
      ordersTab: 'sales',
      createOrder: null,
      saleId: 'sale-1',
      ...emptySectionTabs,
      clientCard: null,
    });

    expect(
      buildDashboardHref({
        page: 'orders',
        ordersTab: 'sales',
        createOrder: null,
        saleId: 'sale-1',
        ...emptySectionTabs,
        clientCard: null,
      }),
    ).toBe('/?page=orders&ordersTab=sales&saleId=sale-1');
  });

  it('derives orders tab from createOrder when ordersTab is absent', () => {
    expect(
      parseDashboardLocation('?page=orders&createOrder=sale'),
    ).toEqual({
      page: 'orders',
      ordersTab: 'sales',
      createOrder: 'sale',
      saleId: null,
      ...emptySectionTabs,
      clientCard: null,
    });
  });

  it('keeps accounting tab only on the accounting page', () => {
    expect(
      parseDashboardLocation('?page=accounting&accountingTab=reports'),
    ).toEqual({
      page: 'accounting',
      ordersTab: 'orders',
      createOrder: null,
      saleId: null,
      ...emptySectionTabs,
      accountingTab: 'reports',
      clientCard: null,
    });

    expect(
      parseDashboardLocation('?page=accounting&accountingTab=information'),
    ).toEqual({
      page: 'accounting',
      ordersTab: 'orders',
      createOrder: null,
      saleId: null,
      ...emptySectionTabs,
      accountingTab: 'information',
      clientCard: null,
    });

    expect(
      buildDashboardHref({
        page: 'clients',
        ordersTab: 'orders',
        createOrder: null,
        saleId: null,
        accountingTab: 'reports',
      }),
    ).toBe('/?page=clients');
  });

  it('parses and builds all 5 new section tab query params only on their owning page', () => {
    expect(
      parseDashboardLocation('?page=warehouse&warehouseTab=receipts'),
    ).toEqual({
      page: 'warehouse',
      ordersTab: 'orders',
      createOrder: null,
      saleId: null,
      ...emptySectionTabs,
      warehouseTab: 'receipts',
      clientCard: null,
    });

    expect(
      parseDashboardLocation('?page=catalog&catalogTab=services'),
    ).toEqual({
      page: 'catalog',
      ordersTab: 'orders',
      createOrder: null,
      saleId: null,
      ...emptySectionTabs,
      catalogTab: 'services',
      clientCard: null,
    });

    expect(
      parseDashboardLocation('?page=clients&clientsTab=suppliers'),
    ).toEqual({
      page: 'clients',
      ordersTab: 'orders',
      createOrder: null,
      saleId: null,
      ...emptySectionTabs,
      clientsTab: 'suppliers',
      clientCard: null,
    });

    expect(
      parseDashboardLocation('?page=settings&settingsTab=print'),
    ).toEqual({
      page: 'settings',
      ordersTab: 'orders',
      createOrder: null,
      saleId: null,
      ...emptySectionTabs,
      settingsTab: 'print',
      clientCard: null,
    });

    expect(
      parseDashboardLocation('?page=employees&employeesTab=information'),
    ).toEqual({
      page: 'employees',
      ordersTab: 'orders',
      createOrder: null,
      saleId: null,
      ...emptySectionTabs,
      employeesTab: 'information',
      clientCard: null,
    });

    expect(
      parseDashboardLocation('?page=clients&warehouseTab=receipts'),
    ).toEqual({
      page: 'clients',
      ordersTab: 'orders',
      createOrder: null,
      saleId: null,
      ...emptySectionTabs,
      clientCard: null,
    });

    expect(
      buildDashboardHref({
        page: 'warehouse',
        warehouseTab: 'transfers',
      }),
    ).toBe('/?page=warehouse&warehouseTab=transfers');

    expect(
      buildDashboardHref({
        page: 'catalog',
        catalogTab: 'catalogProducts',
      }),
    ).toBe('/?page=catalog&catalogTab=catalogProducts');

    expect(
      buildDashboardHref({
        page: 'clients',
        clientsTab: 'suppliers',
      }),
    ).toBe('/?page=clients&clientsTab=suppliers');

    expect(
      buildDashboardHref({
        page: 'settings',
        settingsTab: 'database',
      }),
    ).toBe('/?page=settings&settingsTab=database');

    expect(
      buildDashboardHref({
        page: 'employees',
        employeesTab: 'information',
      }),
    ).toBe('/?page=employees&employeesTab=information');
  });

  it('falls back invalid section tab query values to the first tab of that section', () => {
    expect(
      parseDashboardLocation('?page=accounting&accountingTab=invalid')
        .accountingTab,
    ).toBe('cashboxes');
    expect(
      parseDashboardLocation('?page=warehouse&warehouseTab=invalid')
        .warehouseTab,
    ).toBe('stock');
    expect(
      parseDashboardLocation('?page=catalog&catalogTab=invalid').catalogTab,
    ).toBe('products');
    expect(
      parseDashboardLocation('?page=clients&clientsTab=invalid').clientsTab,
    ).toBe('clients');
    expect(
      parseDashboardLocation('?page=settings&settingsTab=invalid')
        .settingsTab,
    ).toBe('company');
    expect(
      parseDashboardLocation('?page=employees&employeesTab=invalid')
        .employeesTab,
    ).toBe('employees');
    expect(
      parseDashboardLocation('?page=orders&ordersTab=invalid').ordersTab,
    ).toBe('orders');
  });

  it('strips open card, overlay, and finance settings params when building clean tab hrefs', () => {
    window.history.replaceState(
      null,
      '',
      '/?page=orders&ordersTab=orders&saleId=sale-1&createOrder=repair&clientCard=client-1&accountingSettings=1',
    );

    expect(getDashboardHref('orders', { ordersTab: 'sales' })).toBe(
      '/?page=orders&ordersTab=sales',
    );
    expect(
      getDashboardHref('accounting', { accountingTab: 'transactions' }),
    ).toBe('/?page=accounting&accountingTab=transactions');
    expect(getDashboardHref('warehouse', { warehouseTab: 'receipts' })).toBe(
      '/?page=warehouse&warehouseTab=receipts',
    );
    expect(getDashboardHref('catalog', { catalogTab: 'services' })).toBe(
      '/?page=catalog&catalogTab=services',
    );
    expect(getDashboardHref('clients', { clientsTab: 'suppliers' })).toBe(
      '/?page=clients&clientsTab=suppliers',
    );
    expect(getDashboardHref('settings', { settingsTab: 'print' })).toBe(
      '/?page=settings&settingsTab=print',
    );
    expect(
      getDashboardHref('employees', { employeesTab: 'information' }),
    ).toBe('/?page=employees&employeesTab=information');

    window.history.replaceState(
      null,
      '',
      '/?page=accounting&accountingTab=cashboxes&accountingSettings=1',
    );
    expect(
      getDashboardHref('accounting', { accountingTab: 'orders' }),
    ).toBe('/?page=accounting&accountingTab=orders');
  });

  it('maps legacy page=kanban to orders tab kanban', () => {
    expect(parseDashboardLocation('?page=kanban&saleId=sale-9')).toEqual({
      page: 'orders',
      ordersTab: 'kanban',
      createOrder: null,
      saleId: 'sale-9',
      ...emptySectionTabs,
      clientCard: null,
    });

    expect(
      buildDashboardHref({
        page: 'kanban',
        ordersTab: 'orders',
        createOrder: null,
        saleId: 'sale-9',
        accountingTab: null,
        clientCard: null,
      }),
    ).toBe('/?page=orders&ordersTab=kanban&saleId=sale-9');
  });

  it('keeps clientCard on the orders page beside saleId or createOrder', () => {
    expect(
      parseDashboardLocation(
        '?page=orders&ordersTab=orders&saleId=sale-2&clientCard=client-2',
      ),
    ).toEqual({
      page: 'orders',
      ordersTab: 'orders',
      createOrder: null,
      saleId: 'sale-2',
      ...emptySectionTabs,
      clientCard: 'client-2',
    });

    expect(
      parseDashboardLocation(
        '?page=orders&ordersTab=sales&createOrder=sale&clientCard=client-3',
      ).clientCard,
    ).toBe('client-3');

    expect(
      parseDashboardLocation('?page=clients&clientCard=client-4').clientCard,
    ).toBeNull();

    expect(
      buildDashboardHref({
        page: 'orders',
        ordersTab: 'sales',
        createOrder: 'sale',
        saleId: 'sale-9',
        accountingTab: null,
        clientCard: 'client-3',
      }),
    ).toBe(
      '/?page=orders&ordersTab=sales&createOrder=sale&clientCard=client-3',
    );

    expect(
      buildDashboardHref({
        page: 'clients',
        ordersTab: 'orders',
        createOrder: null,
        saleId: null,
        accountingTab: null,
        clientCard: 'client-4',
      }),
    ).toBe('/?page=clients');
  });

  it('builds sidebar hrefs through getDashboardHref', () => {
    expect(getDashboardHref('home')).toBe('/');
    expect(
      getDashboardHref('orders', {
        ordersTab: 'sales',
        createOrder: 'sale',
      }),
    ).toBe('/?page=orders&ordersTab=sales&createOrder=sale');
  });

  it('uses pushState by default and replaceState when requested', () => {
    const pushState = vi.spyOn(window.history, 'pushState');
    const replaceState = vi.spyOn(window.history, 'replaceState');

    navigateDashboard({ page: 'clients' });
    expect(pushState).toHaveBeenCalledWith(null, '', '/?page=clients');

    pushState.mockClear();
    replaceState.mockClear();

    navigateDashboard({ page: 'catalog' }, { replace: true });
    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).toHaveBeenCalledWith(null, '', '/?page=catalog');
  });

  it('skips history updates when the href is unchanged', () => {
    const pushState = vi.spyOn(window.history, 'pushState');
    const replaceState = vi.spyOn(window.history, 'replaceState');

    window.history.replaceState(null, '', '/?page=clients');
    pushState.mockClear();
    replaceState.mockClear();

    navigateDashboard({ page: 'clients' });

    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
