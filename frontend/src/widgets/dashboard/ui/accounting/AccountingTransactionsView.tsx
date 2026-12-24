import type React from 'react';
import { Fragment, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  Cashbox,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransactionType,
} from '../../../../entities/finance';
import {
  getFinanceCategoryLabel,
  getTransactionFilterCategories,
  shouldShowWithdrawCategorySubtitle,
} from '../../../../entities/finance';
import type { Sale } from '../../../../entities/sale';
import type { SupplierOrder } from '../../../../entities/supplier-order';
import {
  CompactPaginationPanel,
  PaginationPanel,
} from '../../../../shared/ui/PaginationPanel';
import {
  canEditAccountingTransactionNote,
  formatDateDdMmYyyy,
  formatMoney,
  formatTransactionDayLabel,
  initialTransactionFilters,
  normalizeTransactionAmountFilterInput,
  resolveTransactionNoteLink,
  type TransactionFilters,
} from '../../model/accounting';
import { getOrderLink } from '../orders/create-order/create-order-card-shared';

export interface AccountingTransactionsViewProps {
  activeFiltersCount: number;
  allCurrencyCodes: string[];
  categories: FinanceCategory[];
  appliedFilters: TransactionFilters;
  balanceAfterByTransactionId: Record<string, number | null>;
  cashboxes: Cashbox[];
  draftFilters: TransactionFilters;
  isDateFilterOpen: boolean;
  isFilterOpen: boolean;
  isLoading?: boolean;
  page: number;
  pageSize: number;
  totalItems: number;
  transactions: FinanceTransaction[];
  sales: Sale[];
  selectedCashboxId: string;
  supplierOrders: SupplierOrder[];
  canCancelTransaction: (transaction: FinanceTransaction) => boolean;
  onDateFilterOpenChange: (value: SetStateAction<boolean>) => void;
  onFilterOpenChange: (value: SetStateAction<boolean>) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onSelectedCashboxIdChange: (cashboxId: string) => void;
  onSelectedSupplierOrderChange: (order: SupplierOrder) => void;
  onSetAppliedFilters: Dispatch<SetStateAction<TransactionFilters>>;
  onSetDraftFilters: Dispatch<SetStateAction<TransactionFilters>>;
  onSetTransactionToCancel: (transaction: FinanceTransaction) => void;
  onEditTransactionNote?: (transaction: FinanceTransaction) => void;
};

export const AccountingTransactionsView: React.FC<AccountingTransactionsViewProps> = ({
  activeFiltersCount,
  allCurrencyCodes,
  categories,
  appliedFilters,
  balanceAfterByTransactionId,
  cashboxes,
  draftFilters,
  isDateFilterOpen,
  isFilterOpen,
  isLoading = false,
  page,
  pageSize,
  totalItems,
  transactions,
  sales,
  selectedCashboxId,
  supplierOrders,
  canCancelTransaction,
  onDateFilterOpenChange,
  onFilterOpenChange,
  onPageChange,
  onPageSizeChange,
  onSelectedCashboxIdChange,
  onSelectedSupplierOrderChange,
  onSetAppliedFilters,
  onSetDraftFilters,
  onSetTransactionToCancel,
  onEditTransactionNote,
}) => {
  const { t } = useTranslation();
  const transactionTypeLabel = (type: FinanceTransactionType) =>
    t(`accounting.cashboxes.${type}`);

  const draftAmountFrom = draftFilters.amountFrom ?? '';
  const draftAmountTo = draftFilters.amountTo ?? '';
  const appliedAmountFrom = appliedFilters.amountFrom ?? '';
  const appliedAmountTo = appliedFilters.amountTo ?? '';

  const hasAmountFilterValue = Boolean(
    draftAmountFrom.trim() ||
      draftAmountTo.trim() ||
      appliedAmountFrom.trim() ||
      appliedAmountTo.trim(),
  );

  const handleApplyAmountFilter = () => {
    const amountFrom = normalizeTransactionAmountFilterInput(
      draftFilters.amountFrom,
    );
    const amountTo = normalizeTransactionAmountFilterInput(
      draftFilters.amountTo,
    );
    onSetDraftFilters((current) => ({
      ...current,
      amountFrom,
      amountTo,
    }));
    onSetAppliedFilters((current) => ({
      ...current,
      amountFrom,
      amountTo,
    }));
    onPageChange(1);
  };

  const handleClearAmountFilter = () => {
    onSetDraftFilters((current) => ({
      ...current,
      amountFrom: '',
      amountTo: '',
    }));
    onSetAppliedFilters((current) => ({
      ...current,
      amountFrom: '',
      amountTo: '',
    }));
    onPageChange(1);
  };

  const handleAmountKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleApplyAmountFilter();
    }
  };

  return (
    <>
      <div className='orders-toolbar'>
        <div className='orders-toolbar-left finance-transactions-toolbar-left'>
          <CompactPaginationPanel
            totalItems={totalItems}
            page={page}
            pageSize={pageSize}
            onPageChange={onPageChange}
          />
          <button
            type='button'
            className='toolbar-filter-button toolbar-filter-toggle-button'
            aria-expanded={isFilterOpen}
            onClick={() => onFilterOpenChange((current) => !current)}
          >
            {t('accounting.transactions.filter')}
            {activeFiltersCount > 0 ? (
              <span className='toolbar-filter-count'>{activeFiltersCount}</span>
            ) : null}
          </button>
          <button
            type='button'
            className='toolbar-filter-button toolbar-filter-toggle-button'
            aria-expanded={isDateFilterOpen}
            onClick={() => onDateFilterOpenChange((current) => !current)}
          >
            {t('accounting.transactions.date')}
            {appliedFilters.dateFrom || appliedFilters.dateTo ? (
              <span className='toolbar-filter-count'>
                {appliedFilters.dateFrom && appliedFilters.dateTo ? '2' : '1'}
              </span>
            ) : null}
          </button>
          <div className='finance-transactions-category-select'>
            <select
              value={appliedFilters.category ?? ''}
              onChange={(event) => {
                const category = event.target.value;
                onSetDraftFilters((current) => ({ ...current, category }));
                onSetAppliedFilters((current) => ({ ...current, category }));
                onPageChange(1);
              }}
              aria-label={t('accounting.transactions.filterByCategoryAriaLabel')}
            >
              <option value=''>
                {t('accounting.transactions.allCategories')}
              </option>
              {getTransactionFilterCategories(categories).map((category) => (
                <option key={category.slug} value={category.slug}>
                  {getFinanceCategoryLabel(category.slug, t, categories)}
                </option>
              ))}
            </select>
          </div>
          <div
            className='finance-transactions-amount-filter'
            role='group'
            aria-label={t('accounting.transactions.amount')}
          >
            <input
              type='number'
              min='0'
              step='0.01'
              inputMode='decimal'
              className='finance-transactions-amount-input'
              value={draftAmountFrom}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  amountFrom: event.target.value,
                }))
              }
              onKeyDown={handleAmountKeyDown}
              placeholder={t('accounting.transactions.amountFromPlaceholder')}
              aria-label={t('accounting.transactions.amountFromAriaLabel')}
            />
            <span className='finance-transactions-amount-sep' aria-hidden='true'>
              –
            </span>
            <input
              type='number'
              min='0'
              step='0.01'
              inputMode='decimal'
              className='finance-transactions-amount-input'
              value={draftAmountTo}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  amountTo: event.target.value,
                }))
              }
              onKeyDown={handleAmountKeyDown}
              placeholder={t('accounting.transactions.amountToPlaceholder')}
              aria-label={t('accounting.transactions.amountToAriaLabel')}
            />
            <button
              type='button'
              className='toolbar-filter-button finance-transactions-amount-apply'
              onClick={handleApplyAmountFilter}
              aria-label={t('accounting.transactions.applyAmountFilterAriaLabel')}
              title={t('accounting.transactions.applyAmountFilterAriaLabel')}
            >
              {t('accounting.transactions.apply')}
            </button>
            {hasAmountFilterValue ? (
              <button
                type='button'
                className='toolbar-filter-button finance-transactions-amount-clear'
                onClick={handleClearAmountFilter}
                aria-label={t('accounting.transactions.clearAmountFilterAriaLabel')}
                title={t('accounting.transactions.clearAmountFilterAriaLabel')}
              >
                &times;
              </button>
            ) : null}
          </div>
          <div className='finance-transactions-cashbox-select'>
            <select
              value={selectedCashboxId}
              onChange={(event) => {
                onSelectedCashboxIdChange(event.target.value);
                onPageChange(1);
              }}
              aria-label={t('accounting.transactions.filterByCashboxAriaLabel')}
            >
              <option value=''>{t('accounting.transactions.allCashboxes')}</option>
              {cashboxes.map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <section
        className={
          isFilterOpen
            ? 'orders-filter-panel orders-filter-panel-open'
            : 'orders-filter-panel'
        }
      >
        <button
          type='button'
          className='orders-filter-panel-close'
          aria-label={t('accounting.transactions.closeFiltersPanelAriaLabel')}
          onClick={() => onFilterOpenChange(false)}
        >
          &times;
        </button>
        <div className='orders-filter-grid'>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.type')}</span>
            <select
              value={draftFilters.type}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  type: event.target.value as '' | FinanceTransactionType,
                }))
              }
            >
              <option value=''>{t('accounting.transactions.all')}</option>
              <option value='deposit'>{t('accounting.cashboxes.deposit')}</option>
              <option value='withdraw'>{t('accounting.cashboxes.withdraw')}</option>
              <option value='transfer'>{t('accounting.cashboxes.transfer')}</option>
            </select>
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.currency')}</span>
            <select
              value={draftFilters.currency}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  currency: event.target.value,
                }))
              }
            >
              <option value=''>{t('accounting.transactions.all')}</option>
              {allCurrencyCodes.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.fromCashbox')}</span>
            <select
              value={draftFilters.fromCashboxId}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  fromCashboxId: event.target.value,
                }))
              }
            >
              <option value=''>{t('accounting.transactions.all')}</option>
              {cashboxes.map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))}
            </select>
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.toCashbox')}</span>
            <select
              value={draftFilters.toCashboxId}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  toCashboxId: event.target.value,
                }))
              }
            >
              <option value=''>{t('accounting.transactions.all')}</option>
              {cashboxes.map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))}
            </select>
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.amountFrom')}</span>
            <input
              type='number'
              min='0'
              step='0.01'
              inputMode='decimal'
              value={draftAmountFrom}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  amountFrom: event.target.value,
                }))
              }
              placeholder={t('accounting.transactions.amountFromPlaceholder')}
            />
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.amountTo')}</span>
            <input
              type='number'
              min='0'
              step='0.01'
              inputMode='decimal'
              value={draftAmountTo}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  amountTo: event.target.value,
                }))
              }
              placeholder={t('accounting.transactions.amountToPlaceholder')}
            />
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.note')}</span>
            <input
              type='text'
              value={draftFilters.note}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  note: event.target.value,
                }))
              }
              placeholder={t('accounting.transactions.notePlaceholder')}
            />
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.sortBy')}</span>
            <select
              value={draftFilters.sortBy}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  sortBy: event.target.value as TransactionFilters['sortBy'],
                }))
              }
            >
              <option value='date'>{t('accounting.transactions.date')}</option>
              <option value='type'>{t('accounting.transactions.type')}</option>
              <option value='amount'>{t('accounting.transactions.amount')}</option>
              <option value='currency'>{t('accounting.transactions.currency')}</option>
              <option value='from'>{t('accounting.transactions.fromCashbox')}</option>
              <option value='to'>{t('accounting.transactions.toCashbox')}</option>
            </select>
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.direction')}</span>
            <select
              value={draftFilters.sortDirection}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  sortDirection: event.target
                    .value as TransactionFilters['sortDirection'],
                }))
              }
            >
              <option value='desc'>{t('accounting.transactions.descending')}</option>
              <option value='asc'>{t('accounting.transactions.ascending')}</option>
            </select>
          </label>
        </div>
        <div className='orders-filter-actions'>
          <button
            type='button'
            className='toolbar-filter-button orders-filter-apply'
            onClick={() => {
              const normalizedFilters: TransactionFilters = {
                ...draftFilters,
                note: draftFilters.note.trim(),
                amountFrom: normalizeTransactionAmountFilterInput(
                  draftFilters.amountFrom,
                ),
                amountTo: normalizeTransactionAmountFilterInput(
                  draftFilters.amountTo,
                ),
              };
              onSetDraftFilters(normalizedFilters);
              onSetAppliedFilters(normalizedFilters);
              onPageChange(1);
            }}
          >
            {t('accounting.transactions.apply')}
          </button>
          <button
            type='button'
            className='toolbar-filter-button'
            onClick={() => {
              onSetDraftFilters(initialTransactionFilters);
              onSetAppliedFilters(initialTransactionFilters);
              onPageChange(1);
            }}
          >
            {t('accounting.transactions.clear')}
          </button>
        </div>
      </section>
      <section
        className={
          isDateFilterOpen
            ? 'orders-filter-panel orders-filter-panel-open'
            : 'orders-filter-panel'
        }
      >
        <button
          type='button'
          className='orders-filter-panel-close'
          aria-label={t('accounting.transactions.closeDateFiltersPanelAriaLabel')}
          onClick={() => onDateFilterOpenChange(false)}
        >
          &times;
        </button>
        <div className='orders-filter-grid'>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.dateFrom')}</span>
            <input
              type='date'
              value={draftFilters.dateFrom}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  dateFrom: event.target.value,
                }))
              }
            />
          </label>
          <label className='orders-filter-field'>
            <span>{t('accounting.transactions.dateTo')}</span>
            <input
              type='date'
              value={draftFilters.dateTo}
              onChange={(event) =>
                onSetDraftFilters((current) => ({
                  ...current,
                  dateTo: event.target.value,
                }))
              }
            />
          </label>
        </div>
        <div className='orders-filter-actions'>
          <button
            type='button'
            className='toolbar-filter-button orders-filter-apply'
            onClick={() => {
              onSetAppliedFilters((current) => ({
                ...current,
                dateFrom: draftFilters.dateFrom,
                dateTo: draftFilters.dateTo,
              }));
              onPageChange(1);
            }}
          >
            {t('accounting.transactions.apply')}
          </button>
          <button
            type='button'
            className='toolbar-filter-button'
            onClick={() => {
              onSetDraftFilters((current) => ({
                ...current,
                dateFrom: '',
                dateTo: '',
              }));
              onSetAppliedFilters((current) => ({
                ...current,
                dateFrom: '',
                dateTo: '',
              }));
              onPageChange(1);
            }}
          >
            {t('accounting.transactions.clear')}
          </button>
        </div>
      </section>

      <div className='finance-table-wrap finance-card-table-wrap'>
        <table className='orders-table finance-transactions-table'>
          <thead>
            <tr>
              <th>{t('accounting.transactions.date')}</th>
              <th>{t('accounting.transactions.type')}</th>
              <th>{t('accounting.transactions.amount')}</th>
              <th>{t('accounting.transactions.total')}</th>
              <th>{t('accounting.transactions.from')}</th>
              <th>{t('accounting.transactions.to')}</th>
              <th>{t('accounting.transactions.note')}</th>
              <th>{t('accounting.transactions.action')}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8} className='orders-empty'>
                  {t('accounting.transactions.loading')}
                </td>
              </tr>
            ) : totalItems === 0 ? (
              <tr>
                <td colSpan={8} className='orders-empty'>
                  {t('accounting.transactions.notFound')}
                </td>
              </tr>
            ) : (
              transactions.map((transaction, index) => {
                const currentDay = transaction.transactionDate.slice(0, 10);
                const previousDay = transactions[
                  index - 1
                ]?.transactionDate.slice(0, 10);
                const isNewDay = index === 0 || currentDay !== previousDay;
                const isCancelled =
                  (transaction.status ?? 'active') === 'cancelled';
                const isCancellation =
                  transaction.isCancellation ||
                  Boolean(transaction.cancelsTransactionId);
                const canCancel = canCancelTransaction(transaction);
                const cancelLabelKey =
                  transaction.type === 'deposit'
                    ? 'accounting.transactions.cancelDeposit'
                    : transaction.type === 'withdraw'
                      ? 'accounting.transactions.cancelWithdraw'
                      : 'accounting.transactions.cancelTransfer';
                return (
                  <Fragment key={transaction.id}>
                    {isNewDay ? (
                      <tr className='finance-day-separator-row'>
                        <td colSpan={8} className='finance-day-separator-cell'>
                          {formatTransactionDayLabel(transaction.transactionDate)}
                        </td>
                      </tr>
                    ) : null}
                    <tr
                      className={
                        isCancelled
                          ? 'finance-transaction-row-cancelled'
                          : undefined
                      }
                    >
                      <td data-label={t('accounting.transactions.date')}>
                        {formatDateDdMmYyyy(transaction.transactionDate)}
                      </td>
                      <td
                        className={`finance-transaction-type finance-transaction-type-${transaction.type}`}
                        data-label={t('accounting.transactions.type')}
                      >
                        {transactionTypeLabel(transaction.type)}
                        {isCancelled ? (
                          <span className='finance-transaction-badge finance-transaction-badge-cancelled'>
                            {t('accounting.transactions.cancelled')}
                          </span>
                        ) : null}
                        {isCancellation ? (
                          <span className='finance-transaction-badge finance-transaction-badge-cancellation'>
                            {t('accounting.transactions.cancellation')}
                          </span>
                        ) : null}
                        {shouldShowWithdrawCategorySubtitle(transaction) ? (
                          <span className='finance-transaction-category'>
                            {getFinanceCategoryLabel(
                              transaction.category as string,
                              t,
                              categories,
                            )}
                          </span>
                        ) : null}
                      </td>
                      <td data-label={t('accounting.transactions.amount')}>
                        {formatMoney(transaction.amount, transaction.currency)}
                      </td>
                      <td data-label={t('accounting.transactions.total')}>
                        {balanceAfterByTransactionId[transaction.id] === null ||
                        balanceAfterByTransactionId[transaction.id] === undefined
                          ? '-'
                          : formatMoney(
                              balanceAfterByTransactionId[
                                transaction.id
                              ] as number,
                              transaction.currency,
                            )}
                      </td>
                      <td data-label={t('accounting.transactions.from')}>
                        {transaction.fromCashbox?.name ?? '-'}
                      </td>
                      <td data-label={t('accounting.transactions.to')}>
                        {transaction.toCashbox?.name ?? '-'}
                      </td>
                      <td data-label={t('accounting.transactions.note')}>
                        {(() => {
                          const noteLink = resolveTransactionNoteLink({
                            note: transaction.note,
                            sales,
                            supplierOrders,
                          });

                          if (noteLink.kind === 'sale') {
                            return (
                              <button
                                type='button'
                                className='catalog-name-button'
                                onClick={() => {
                                  const url = getOrderLink(
                                    noteLink.sale.id,
                                    noteLink.sale.kind,
                                  );
                                  window.open(url, '_blank', 'noopener,noreferrer');
                                }}
                              >
                                {transaction.note}
                              </button>
                            );
                          }

                          if (noteLink.kind === 'supplier') {
                            return (
                              <button
                                type='button'
                                className='catalog-name-button'
                                onClick={() =>
                                  onSelectedSupplierOrderChange(
                                    noteLink.supplierOrder,
                                  )
                                }
                              >
                                {transaction.note}
                              </button>
                            );
                          }

                          if (noteLink.kind === 'linked') {
                            return transaction.note?.trim() ? transaction.note : '-';
                          }

                          if (!canEditAccountingTransactionNote(transaction)) {
                            return transaction.note?.trim() ? transaction.note : '-';
                          }

                          if (transaction.note?.trim()) {
                            return (
                              <button
                                type='button'
                                className='catalog-name-button'
                                title={t('accounting.transactions.editNoteTitle')}
                                onClick={() =>
                                  onEditTransactionNote?.(transaction)
                                }
                              >
                                {transaction.note}
                              </button>
                            );
                          }

                          return (
                            <button
                              type='button'
                              className='catalog-name-button'
                              title={t('accounting.transactions.editNoteTitle')}
                              onClick={() =>
                                onEditTransactionNote?.(transaction)
                              }
                            >
                              {t('accounting.transactions.addNote')}
                            </button>
                          );
                        })()}
                      </td>
                      <td
                        className='finance-transaction-action-cell'
                        data-label={t('accounting.transactions.action')}
                      >
                        {canCancel ? (
                          <button
                            type='button'
                            className='toolbar-filter-button finance-transaction-cancel-button'
                            onClick={() => onSetTransactionToCancel(transaction)}
                          >
                            {t(cancelLabelKey)}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <PaginationPanel
        totalItems={totalItems}
        page={page}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </>
  );
};