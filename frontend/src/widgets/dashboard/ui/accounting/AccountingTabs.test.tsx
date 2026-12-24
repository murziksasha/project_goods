import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingTabs } from './AccountingTabs';

describe('AccountingTabs', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('renders every accounting tab as a clean anchor link and handles plain vs modified clicks', () => {
    window.history.replaceState(
      null,
      '',
      '/?page=accounting&accountingTab=cashboxes&accountingSettings=1',
    );
    const onTabChange = vi.fn();

    render(
      <AccountingTabs
        activeTab="cashboxes"
        canManageCashboxes
        isFinanceSettingsOpen
        onOpenSettings={vi.fn()}
        onTabChange={onTabChange}
      />,
    );

    const cashboxesTab = screen.getByRole('tab', {
      name: /^(cashboxes|каси)$/i,
    });
    const transactionsTab = screen.getByRole('tab', {
      name: /^(transactions|транзакції)$/i,
    });
    const ordersTab = screen.getByRole('tab', {
      name: /^(orders|замовлення)$/i,
    });
    const infoTab = screen.getByRole('tab', {
      name: /^(information|інформація)$/i,
    });
    const reportsTab = screen.getByRole('tab', {
      name: /^(reports|звіти)$/i,
    });

    expect(cashboxesTab.tagName).toBe('A');
    expect(cashboxesTab).toHaveAttribute(
      'href',
      '/?page=accounting&accountingTab=cashboxes',
    );
    expect(transactionsTab).toHaveAttribute(
      'href',
      '/?page=accounting&accountingTab=transactions',
    );
    expect(ordersTab).toHaveAttribute(
      'href',
      '/?page=accounting&accountingTab=orders',
    );
    expect(infoTab).toHaveAttribute(
      'href',
      '/?page=accounting&accountingTab=information',
    );
    expect(reportsTab).toHaveAttribute(
      'href',
      '/?page=accounting&accountingTab=reports',
    );

    const ctrlClick = createEvent.click(transactionsTab, {
      button: 0,
      ctrlKey: true,
    });
    fireEvent(transactionsTab, ctrlClick);
    expect(ctrlClick.defaultPrevented).toBe(false);
    expect(onTabChange).not.toHaveBeenCalled();

    const middleClick = createEvent.click(transactionsTab, { button: 1 });
    fireEvent(transactionsTab, middleClick);
    expect(middleClick.defaultPrevented).toBe(false);
    expect(onTabChange).not.toHaveBeenCalled();

    const plainClick = createEvent.click(transactionsTab, { button: 0 });
    fireEvent(transactionsTab, plainClick);
    expect(plainClick.defaultPrevented).toBe(true);
    expect(onTabChange).toHaveBeenCalledWith('transactions');
  });
});
