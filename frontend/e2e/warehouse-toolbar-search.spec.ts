import { expect, test, type Page } from '@playwright/test';
import { e2eEmployee, installE2eApiMocks } from './helpers/mock-api';

const iso = '2026-08-31T12:00:00.000Z';

const mockWarehouseSettings = {
  id: 'ws-1',
  serviceCenters: [],
  warehouses: [
    {
      id: 'wh-1',
      name: 'Main Warehouse',
      isActive: true,
      serviceCenterId: 'sc-1',
      receiptAddress: '',
      receiptPhone: '',
      locations: [{ id: 'loc-1', name: 'Shelf 1' }],
    },
  ],
  administrators: [],
  createdAt: iso,
  updatedAt: iso,
};

const products = [
  {
    id: 'p-alpha',
    name: 'Alpha Filter',
    article: 'ART-A',
    serialNumber: 'S000101',
    warehouseId: 'wh-1',
    locationId: 'loc-1',
    costPrice: 10,
    retailPrice: 20,
    wholesalePrice: 15,
    quantity: 1,
    createdAt: iso,
    updatedAt: iso,
  },
  {
    id: 'p-beta',
    name: 'Beta Cable',
    article: 'ART-B',
    serialNumber: 'S000202',
    warehouseId: 'wh-1',
    locationId: 'loc-1',
    costPrice: 8,
    retailPrice: 16,
    wholesalePrice: 12,
    quantity: 1,
    createdAt: iso,
    updatedAt: iso,
  },
];

const openWarehouse = async (page: Page) => {
  await installE2eApiMocks(page);
  await page.route(
    (url) => url.pathname.includes('/api/warehouse-settings'),
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockWarehouseSettings),
      });
    },
  );
  await page.route(
    (url) => url.pathname.includes('/api/products'),
    async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(products),
        });
        return;
      }
      await route.fulfill({ status: 200, body: JSON.stringify({}) });
    },
  );
  await page.addInitScript((employee) => {
    window.localStorage.setItem('project-goods.lang', 'en');
    window.localStorage.setItem('project-goods.auth-token', 'e2e-token');
    window.localStorage.setItem(
      'project-goods.employee-snapshot',
      JSON.stringify(employee),
    );
  }, e2eEmployee);
  await page.goto('/?page=warehouse&warehouseTab=stock');
  await expect(page.locator('.dashboard-shell')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Alpha Filter').first()).toBeVisible();
  await expect(page.getByText('Beta Cable').first()).toBeVisible();
};

test.describe('Warehouse toolbar search', () => {
  test('types without filtering, then commits on the magnifier and Enter', async ({
    page,
  }) => {
    await openWarehouse(page);

    await page.getByRole('combobox', { name: 'Search by' }).selectOption('name');
    const search = page.getByPlaceholder('Search by product name');
    const lup = page.getByRole('button', { name: 'Search', exact: true });
    await expect(lup).toBeVisible();

    const groupBox = await page.locator('.warehouse-search-group').boundingBox();
    expect(groupBox).toBeTruthy();
    expect(groupBox?.width ?? 0).toBeLessThanOrEqual(321);

    await search.fill('Alpha');
    await expect(lup).toHaveClass(/warehouse-search-submit-pending/);
    await expect(page.getByText('Beta Cable').first()).toBeVisible();

    await lup.click();
    await expect(page.getByText('Alpha Filter').first()).toBeVisible();
    await expect(page.getByText('Beta Cable')).toHaveCount(0);
    await expect(lup).not.toHaveClass(/warehouse-search-submit-pending/);

    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.getByText('Beta Cable').first()).toBeVisible();

    await search.fill('Beta');
    await search.press('Enter');
    await expect(page.getByText('Beta Cable').first()).toBeVisible();
    await expect(page.getByText('Alpha Filter')).toHaveCount(0);

    await page.locator('.orders-tab', { hasText: 'Receipts' }).click();
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();
  });

  test('keeps the magnifier on the same row as the input on a narrow viewport', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWarehouse(page);

    const inputBox = await page.locator('.warehouse-search-group').boundingBox();
    const lupBox = await page.getByRole('button', { name: 'Search', exact: true }).boundingBox();
    expect(inputBox).toBeTruthy();
    expect(lupBox).toBeTruthy();
    expect(Math.abs((inputBox?.y ?? 0) - (lupBox?.y ?? 0))).toBeLessThan(12);
  });
});
