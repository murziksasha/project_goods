import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrdersWorkspaceTabList } from './OrdersWorkspaceTabList';
import type { OrdersTab } from './orders-workspace-shared';

const permittedTabs: OrdersTab[] = [
  'orders',
  'kanban',
  'sales',
  'supplierOrders',
  'supplierInformation',
];

describe('OrdersWorkspaceTabList', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('renders only visible tabs and opens permitted checkboxes', () => {
    const onToggleTabVisibility = vi.fn();

    render(
      <OrdersWorkspaceTabList
        activeTab="orders"
        visibleTabs={['orders', 'sales']}
        permittedTabs={permittedTabs}
        onActiveTabChange={vi.fn()}
        onToggleTabVisibility={onToggleTabVisibility}
      />,
    );

    expect(
      screen.getByRole('tab', { name: /^(orders|замовлення)$/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: /^(kanban|канбан)$/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /choose visible tabs|видимі вкладки/i,
      }),
    );

    const kanban = screen.getByRole('checkbox', {
      name: /^(kanban|канбан)$/i,
    });
    expect(kanban).not.toBeChecked();
    fireEvent.click(kanban);
    expect(onToggleTabVisibility).toHaveBeenCalledWith('kanban');
  });

  it('disables the last remaining visible tab checkbox', () => {
    render(
      <OrdersWorkspaceTabList
        activeTab="orders"
        visibleTabs={['orders']}
        permittedTabs={['orders', 'sales']}
        onActiveTabChange={vi.fn()}
        onToggleTabVisibility={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: /choose visible tabs|видимі вкладки/i,
      }),
    );

    expect(
      screen.getByRole('checkbox', { name: /^(orders|замовлення)$/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole('checkbox', { name: /^(sales|продажі)$/i }),
    ).not.toBeDisabled();
    expect(
      screen.queryByRole('checkbox', {
        name: /^(information|інформація)$/i,
      }),
    ).not.toBeInTheDocument();
  });

  it('renders tabs as clean anchor links and only intercepts plain left-clicks', () => {
    window.history.replaceState(
      null,
      '',
      '/?page=orders&ordersTab=orders&saleId=sale-1&clientCard=client-1',
    );
    const onActiveTabChange = vi.fn();

    render(
      <OrdersWorkspaceTabList
        activeTab="orders"
        visibleTabs={['orders', 'sales']}
        permittedTabs={['orders', 'sales']}
        onActiveTabChange={onActiveTabChange}
      />,
    );

    const ordersTab = screen.getByRole('tab', {
      name: /^(orders|замовлення)$/i,
    });
    const salesTab = screen.getByRole('tab', {
      name: /^(sales|продажі)$/i,
    });

    expect(ordersTab.tagName).toBe('A');
    expect(ordersTab).toHaveAttribute('href', '/?page=orders&ordersTab=orders');
    expect(salesTab.tagName).toBe('A');
    expect(salesTab).toHaveAttribute('href', '/?page=orders&ordersTab=sales');

    const ctrlClick = createEvent.click(salesTab, {
      button: 0,
      ctrlKey: true,
    });
    fireEvent(salesTab, ctrlClick);
    expect(ctrlClick.defaultPrevented).toBe(false);
    expect(onActiveTabChange).not.toHaveBeenCalled();

    const middleClick = createEvent.click(salesTab, { button: 1 });
    fireEvent(salesTab, middleClick);
    expect(middleClick.defaultPrevented).toBe(false);
    expect(onActiveTabChange).not.toHaveBeenCalled();

    const plainClick = createEvent.click(salesTab, { button: 0 });
    fireEvent(salesTab, plainClick);
    expect(plainClick.defaultPrevented).toBe(true);
    expect(onActiveTabChange).toHaveBeenCalledWith('sales');
  });
});
