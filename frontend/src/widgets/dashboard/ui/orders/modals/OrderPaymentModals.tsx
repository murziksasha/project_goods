import type React from 'react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Sale } from '../../../../../entities/sale';
import { isRepairOrder } from '../../../../../entities/sale';
import type { Cashbox } from '../../../../../entities/finance';
import type { WarehouseItem } from '../../../../../entities/warehouse-settings';
import type { PrintForm } from '../../../../../entities/settings';
import { formatCurrency } from '../../../../../shared/lib/format';
import {
  formatMoneyRemainder,
  parseDecimal,
  parseMoney,
  roundMoney,
} from '../../../../../shared/lib/decimal';
import {
  PRICE_STEPPER_PRECISION,
  PRICE_STEPPER_STEP,
} from '../../../../../shared/lib/price-stepper';
import { NumberStepper } from '../../../../../shared/ui/NumberStepper';
import { Modal } from '../../../../../shared/ui/Modal';
import { Button } from '../../../../../shared/ui/Button';
import {
  getProductLinesMissingWarehouseSerials,
  getSerialSelectionMaxRefund,
  isOrderEditableStatus,
  normalizeOrderStatus,
} from '../workspace/orders-workspace-shared';
import {
  OrderPaymentDiscountControl,
  type OrderPaymentDiscountValue,
} from '../order-detail/OrderPaymentDiscountControl';
import { UnboundSerialIssueModal } from './UnboundSerialIssueModal';
import {
  defaultPrintForms,
  normalizePrintFormsForView,
} from '../../../../../entities/settings';

type PaymentAction =
  | 'deposit'
  | 'depositAndIssue'
  | 'issueWithoutPayment';
type PaymentTargetStatus =
  | 'issued'
  | 'issuedWithoutRepair'
  | 'paid';
type PaymentMethod = 'cash' | 'non-cash';
type OrderLineItem = {
  id: string;
  kind: 'product' | 'service';
  name: string;
  price: number;
  quantity: number;
  warrantyPeriod?: number;
  serialNumbers?: string[];
};


const PrinterIcon = () => (
  <svg
    className='print-button-icon'
    viewBox='0 0 24 24'
    aria-hidden='true'
    focusable='false'
  >
    <path
      d='M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4a2 2 0 0 1-2 2h-2M7 14h10v7H7zM17 12h.01'
      fill='none'
      stroke='currentColor'
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth='2'
    />
  </svg>
);

const getLineItemsTotal = (lineItems: OrderLineItem[]) =>
  lineItems.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );

export interface PaymentModalProps {
  sale: Sale;
  paymentTargetStatus: PaymentTargetStatus;
  printForms: PrintForm[];
  cashboxes: Cashbox[];
  selectedCashboxId: string;
  paymentMethod: PaymentMethod;
  amount: string;
  paidAmount: number;
  total: number;
  discount: OrderPaymentDiscountValue;
  currentPaymentRemaining: number;
  isRepairTargetStatusBlockedByStock: boolean;
  isIssueWithoutPaymentBlocked: boolean;
  isLoading: boolean;
  isSaving: boolean;
  onCashboxChange: (cashboxId: string) => void;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  onAmountChange: (amount: string) => void;
  onDiscountChange: (discount: OrderPaymentDiscountValue) => void;
  onClose: () => void;
  onOpenPrint: () => void;
  onSubmit: (action: PaymentAction) => void;
};

export const PaymentModal: React.FC<PaymentModalProps> = ({
  sale,
  paymentTargetStatus,
  printForms,
  cashboxes,
  selectedCashboxId,
  paymentMethod,
  amount,
  paidAmount,
  total,
  discount,
  currentPaymentRemaining,
  isRepairTargetStatusBlockedByStock,
  isIssueWithoutPaymentBlocked,
  isLoading,
  isSaving,
  onCashboxChange,
  onPaymentMethodChange,
  onAmountChange,
  onDiscountChange,
  onClose,
  onOpenPrint,
  onSubmit,
}) => {
  const { t } = useTranslation();
  const [isUnboundSerialIssueOpen, setIsUnboundSerialIssueOpen] =
    useState(false);
  const missingWarehouseSerialLines = getProductLinesMissingWarehouseSerials(
    sale,
    sale.lineItems ?? [],
  );
  const parsedAmount = parseMoney(amount);
  const roundedRemaining = roundMoney(currentPaymentRemaining);
  const nextPaymentRemaining = formatMoneyRemainder(
    currentPaymentRemaining,
    amount,
  );
  const submitWithStatusLabel =
    paymentTargetStatus === 'paid'
      ? t('orders.payment.acceptAndMarkPaid')
      : t('orders.payment.acceptAndIssue');
  const submitWithoutPaymentLabel =
    paymentTargetStatus === 'paid'
      ? t('orders.payment.markPaidWithoutPayment')
      : t('orders.payment.issueWithoutPayment');
  const hasAvailablePrintForms = normalizePrintFormsForView(
    printForms.length > 0 ? printForms : defaultPrintForms,
  ).some((form) => form.isActive);
  const isSubmitDisabled =
    isLoading ||
    isSaving ||
    !selectedCashboxId ||
    !Number.isFinite(parsedAmount) ||
    parsedAmount <= 0 ||
    parsedAmount > roundedRemaining;
  const isIssueDisabled =
    isLoading || isSaving || isIssueWithoutPaymentBlocked;
  const isDiscountDisabled =
    isLoading ||
    isSaving ||
    !isOrderEditableStatus(sale, normalizeOrderStatus(sale.status));
  const requestPaymentAction = (action: PaymentAction) => {
    if (
      action === 'depositAndIssue' &&
      paymentTargetStatus === 'issued' &&
      missingWarehouseSerialLines.length > 0
    ) {
      setIsUnboundSerialIssueOpen(true);
      return;
    }
    onSubmit(action);
  };

  return (
    <>
    <Modal
      isOpen
      title={t('orders.payment.acceptPayment')}
      onClose={onClose}
      closeLabel={t('orders.payment.closePayment')}
      shellClassName="payment-modal modal-dialog"
      bodyClassName="payment-modal-body"
      closeOnBackdrop={!isSaving && !isUnboundSerialIssueOpen}
      closeOnEscape={!isSaving && !isUnboundSerialIssueOpen}
      footer={
        <footer className="payment-modal-footer">
          <button
            type="button"
            className="secondary-button print-action-button"
            onClick={onOpenPrint}
            disabled={isSaving || !hasAvailablePrintForms}
          >
            <PrinterIcon />
            {t('orders.payment.print')}
          </button>
          <div className="payment-modal-actions">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>
              {t('orders.payment.cancel')}
            </Button>
            <button
              type="button"
              className="orders-create-button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                requestPaymentAction('deposit');
              }}
              disabled={isSubmitDisabled}
            >
              {isSaving
                ? t('orders.payment.saving')
                : t('orders.payment.acceptToCashbox')}
            </button>
            <button
              type="button"
              className="payment-issue-button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                requestPaymentAction('depositAndIssue');
              }}
              disabled={
                isSubmitDisabled || isRepairTargetStatusBlockedByStock
              }
              title={
                isRepairTargetStatusBlockedByStock
                  ? t('orders.payment.stockLocked')
                  : undefined
              }
            >
              {submitWithStatusLabel}
            </button>
            <button
              type="button"
              className="payment-issue-secondary-button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                requestPaymentAction('issueWithoutPayment');
              }}
              disabled={isIssueDisabled}
              title={
                isIssueWithoutPaymentBlocked
                  ? isRepairTargetStatusBlockedByStock
                    ? t('orders.payment.stockLocked')
                    : isRepairOrder(sale)
                      ? t('orders.payment.repairProductsNeedFullPayment')
                      : t('orders.payment.issuedRequiresPayment')
                  : undefined
              }
            >
              {submitWithoutPaymentLabel}
            </button>
          </div>
        </footer>
      }
    >
      <div className="payment-modal-summary">
        <dl>
          <div>
            <dt>{t('orders.payment.repairCost')}</dt>
            <dd>{formatCurrency(total)}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.paid')}</dt>
            <dd>{formatCurrency(paidAmount)}</dd>
          </div>
          <OrderPaymentDiscountControl
            discount={discount}
            disabled={isDiscountDisabled}
            resetKey={sale.id}
            onDiscountChange={onDiscountChange}
          />
          <div>
            <dt>{t('orders.payment.toPay')}</dt>
            <dd>{formatCurrency(currentPaymentRemaining)}</dd>
          </div>
        </dl>
        <button
          type="button"
          className={
            paymentMethod === 'non-cash'
              ? 'payment-cash-badge payment-cash-badge-non-cash'
              : 'payment-cash-badge'
          }
          onClick={() =>
            onPaymentMethodChange(
              paymentMethod === 'cash' ? 'non-cash' : 'cash',
            )
          }
          disabled={isLoading || isSaving}
        >
          {paymentMethod === 'cash'
            ? t('orders.payment.cash')
            : t('orders.payment.nonCash')}
        </button>
      </div>

      <div className="payment-modal-form">
        <label className="field payment-cashbox-field">
          <span>* {t('orders.payment.cashbox')}</span>
          <select
            value={selectedCashboxId}
            onChange={(event) => onCashboxChange(event.target.value)}
            disabled={isLoading || isSaving || cashboxes.length === 0}
          >
            {cashboxes.length === 0 ? (
              <option value="">{t('orders.modals.noCashboxesAvailable')}</option>
            ) : (
              cashboxes.map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="field">
          <span>{t('orders.payment.amount')}</span>
          <NumberStepper
            min={0}
            max={currentPaymentRemaining}
            step={1}
            precision={2}
            keepTrailingZeros
            value={amount}
            onChange={onAmountChange}
            disabled={isLoading || isSaving}
          />
        </label>
        <label className="field">
          <span>{t('orders.payment.toPay')}</span>
          <input value={nextPaymentRemaining} disabled readOnly />
        </label>
      </div>
    </Modal>
    {isUnboundSerialIssueOpen ? (
      <UnboundSerialIssueModal
        productNames={missingWarehouseSerialLines.map((item) => item.name)}
        onCancel={() => setIsUnboundSerialIssueOpen(false)}
        onContinue={() => {
          setIsUnboundSerialIssueOpen(false);
          onSubmit('depositAndIssue');
        }}
      />
    ) : null}
    </>
  );
};

export interface RefundModalProps {
  cashboxes: Cashbox[];
  selectedCashboxId: string;
  amount: string;
  paidAmount: number;
  total: number;
  isLoading: boolean;
  isSaving: boolean;
  onCashboxChange: (cashboxId: string) => void;
  onAmountChange: (amount: string) => void;
  onClose: () => void;
  onSubmit: () => void;
};

export const RefundModal: React.FC<RefundModalProps> = ({
  cashboxes,
  selectedCashboxId,
  amount,
  paidAmount,
  total,
  isLoading,
  isSaving,
  onCashboxChange,
  onAmountChange,
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation();
  const numericAmount = parseDecimal(amount);
  const isSubmitDisabled =
    isLoading ||
    isSaving ||
    !selectedCashboxId ||
    !Number.isFinite(numericAmount) ||
    numericAmount <= 0 ||
    numericAmount > paidAmount;

  return (
    <Modal
      isOpen
      title={t('orders.payment.refundTitle')}
      onClose={onClose}
      closeLabel={t('orders.payment.closeRefund')}
      shellClassName="payment-modal modal-dialog"
      bodyClassName="payment-modal-body"
      closeOnBackdrop={!isSaving}
      closeOnEscape={!isSaving}
      footer={
        <footer className="payment-modal-footer">
          <div />
          <div className="payment-modal-actions">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>
              {t('orders.payment.cancel')}
            </Button>
            <button
              type="button"
              className="payment-issue-secondary-button"
              onClick={onSubmit}
              disabled={isSubmitDisabled}
            >
              {isSaving
                ? t('orders.payment.saving')
                : t('orders.payment.refundToClient')}
            </button>
          </div>
        </footer>
      }
    >
      <div className="payment-modal-summary">
        <dl>
          <div>
            <dt>{t('orders.payment.orderTotal')}</dt>
            <dd>{formatCurrency(total)}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.paid')}</dt>
            <dd>{formatCurrency(paidAmount)}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.refundAmount')}</dt>
            <dd>
              {formatCurrency(
                Number.isFinite(numericAmount) ? numericAmount : 0,
              )}
            </dd>
          </div>
        </dl>
        <span className="payment-cash-badge">
          {t('orders.payment.refundBadge')}
        </span>
      </div>

      <div className="payment-modal-form">
        <label className="field payment-cashbox-field">
          <span>* {t('orders.payment.cashbox')}</span>
          <select
            value={selectedCashboxId}
            onChange={(event) => onCashboxChange(event.target.value)}
            disabled={isLoading || isSaving || cashboxes.length === 0}
          >
            {cashboxes.length === 0 ? (
              <option value="">{t('orders.modals.noCashboxesAvailable')}</option>
            ) : (
              cashboxes.map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="field">
          <span>{t('orders.payment.amount')}</span>
          <NumberStepper
            min={0}
            max={paidAmount}
            step={PRICE_STEPPER_STEP}
            precision={PRICE_STEPPER_PRECISION}
            value={amount}
            onChange={onAmountChange}
            disabled={isLoading || isSaving}
          />
        </label>
        <label className="field">
          <span>{t('orders.payment.available')}</span>
          <input value={String(paidAmount)} disabled readOnly />
        </label>
      </div>
    </Modal>
  );
};

const getReturnWarehouseOptions = (
  warehouses: WarehouseItem[] | undefined,
  currentWarehouse: string,
  fallbackLabel: string,
) => {
  const activeWarehouses = (warehouses ?? []).filter((item) => item.isActive);
  const available =
    activeWarehouses.length > 0 ? activeWarehouses : (warehouses ?? []);
  const options = available.map((item) => ({ id: item.id, name: item.name }));
  if (options.length === 0) {
    const name = currentWarehouse || fallbackLabel;
    return [{ id: 'default', name }];
  }
  if (
    currentWarehouse &&
    !options.some((opt) => opt.name === currentWarehouse)
  ) {
    return [{ id: 'current', name: currentWarehouse }, ...options];
  }
  return options;
};

export interface ReturnLineItemModalProps {
  sale: Sale;
  item: OrderLineItem;
  warehouse: string;
  warehouses?: WarehouseItem[];
  isLoading: boolean;
  isSaving: boolean;
  onWarehouseChange: (warehouse: string) => void;
  onClose: () => void;
  onSubmit: () => void;
};

export interface ReturnSaleModalProps {
  sale: Sale;
  lineItems: OrderLineItem[];
  cashboxes: Cashbox[];
  selectedCashboxId: string;
  amount: string;
  warehouse: string;
  warehouses?: WarehouseItem[];
  paidAmount: number;
  isLoading: boolean;
  isSaving: boolean;
  onCashboxChange: (cashboxId: string) => void;
  onAmountChange: (amount: string) => void;
  onWarehouseChange: (warehouse: string) => void;
  onClose: () => void;
  onSubmit: () => void;
};

export const ReturnSaleModal: React.FC<ReturnSaleModalProps> = ({
  sale,
  lineItems,
  cashboxes,
  selectedCashboxId,
  amount,
  warehouse,
  warehouses,
  paidAmount,
  isLoading,
  isSaving,
  onCashboxChange,
  onAmountChange,
  onWarehouseChange,
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation();
  const warehouseOptions = useMemo(
    () =>
      getReturnWarehouseOptions(
        warehouses,
        warehouse,
        t('orders.columns.serviceCenter'),
      ),
    [warehouses, warehouse, t],
  );
  const productItems = lineItems.filter(
    (item) => item.kind === 'product',
  );
  const productTotal = getLineItemsTotal(productItems);
  const goodsOnlyAmount = Math.max(0, Math.min(productTotal, paidAmount));
  const numericAmount = parseDecimal(amount);
  const hasDifferentGoodsOnlyAmount =
    Math.abs(paidAmount - goodsOnlyAmount) >= 0.005;

  const suggestedCashboxName =
    cashboxes.find((cashbox) => cashbox.id === selectedCashboxId)
      ?.name ?? t('orders.payment.cashbox');
  const isSubmitDisabled =
    isLoading ||
    isSaving ||
    !selectedCashboxId ||
    !warehouse.trim() ||
    !Number.isFinite(numericAmount) ||
    numericAmount <= 0 ||
    numericAmount > paidAmount;

  return (
    <Modal
      isOpen
      title={t('orders.payment.returnSale')}
      onClose={onClose}
      closeLabel={t('orders.payment.closeReturn')}
      shellClassName="payment-modal modal-dialog"
      bodyClassName="payment-modal-body"
      closeOnBackdrop={!isSaving}
      closeOnEscape={!isSaving}
      footer={
        <footer className="payment-modal-footer">
          <p className="muted-copy">
            {t('orders.payment.suggestedCashbox', {
              name: suggestedCashboxName,
            })}
          </p>
          <div className="payment-modal-actions">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>
              {t('orders.payment.cancel')}
            </Button>
            <button
              type="button"
              className="payment-issue-secondary-button"
              onClick={onSubmit}
              disabled={isSubmitDisabled}
            >
              {isSaving
                ? t('orders.payment.saving')
                : t('orders.payment.returnSaleButton')}
            </button>
          </div>
        </footer>
      }
    >
      <div className="payment-modal-summary">
        <dl>
          <div>
            <dt>{t('orders.payment.order')}</dt>
            <dd>{sale.recordNumber ?? 'r------'}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.productsToStock')}</dt>
            <dd>
              {productItems
                .map((item) => `${item.name} x${item.quantity}`)
                .join(', ')}
            </dd>
          </div>
          <div>
            <dt>{t('orders.payment.productTotal')}</dt>
            <dd>{formatCurrency(productTotal)}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.paid')}</dt>
            <dd>{formatCurrency(paidAmount)}</dd>
          </div>
        </dl>
        <span className="return-sale-presets">
          {hasDifferentGoodsOnlyAmount ? (
            <button
              type="button"
              className="payment-cash-badge payment-cash-button"
              onClick={() => onAmountChange(String(goodsOnlyAmount))}
              disabled={isLoading || isSaving}
            >
              {t('orders.payment.goodsOnly')}
            </button>
          ) : null}
          <button
            type="button"
            className="payment-cash-badge payment-cash-button"
            onClick={() => onAmountChange(String(paidAmount))}
            disabled={isLoading || isSaving}
          >
            {t('orders.payment.fullAmount')}
          </button>
        </span>
      </div>

      <div className="payment-modal-form return-sale-form">
        <label className="field return-sale-warehouse-field">
          <span>{t('orders.payment.receiveToWarehouse')}</span>
          <select
            value={warehouse}
            onChange={(event) => onWarehouseChange(event.target.value)}
            disabled={isLoading || isSaving}
          >
            {warehouseOptions.map((option) => (
              <option key={option.id} value={option.name}>
                {option.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('orders.payment.refundFromCashbox')}</span>
          <select
            value={selectedCashboxId}
            onChange={(event) => onCashboxChange(event.target.value)}
            disabled={isLoading || isSaving || cashboxes.length === 0}
          >
            {cashboxes.length === 0 ? (
              <option value="">{t('orders.modals.noCashboxesAvailable')}</option>
            ) : (
              cashboxes.map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="field">
          <span>{t('orders.payment.refundAmount')}</span>
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(event) => onAmountChange(event.target.value)}
            disabled={isLoading || isSaving}
          />
        </label>
      </div>
    </Modal>
  );
};

export interface ReturnSerialLineModalProps {
  sale: Sale;
  item: OrderLineItem;
  lineItems: OrderLineItem[];
  cashboxes: Cashbox[];
  selectedCashboxId: string;
  selectedSerials: string[];
  amount: string;
  warehouse: string;
  warehouses?: WarehouseItem[];
  paidAmount: number;
  isLoading: boolean;
  isSaving: boolean;
  onToggleSerial: (serial: string) => void;
  onCashboxChange: (cashboxId: string) => void;
  onAmountChange: (amount: string) => void;
  onWarehouseChange: (warehouse: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export const ReturnSerialLineModal: React.FC<ReturnSerialLineModalProps> = ({
  sale,
  item,
  lineItems,
  cashboxes,
  selectedCashboxId,
  selectedSerials,
  amount,
  warehouse,
  warehouses,
  paidAmount,
  isLoading,
  isSaving,
  onToggleSerial,
  onCashboxChange,
  onAmountChange,
  onWarehouseChange,
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation();
  const warehouseOptions = useMemo(
    () =>
      getReturnWarehouseOptions(
        warehouses,
        warehouse,
        t('orders.columns.serviceCenter'),
      ),
    [warehouses, warehouse, t],
  );
  const boundSerials = useMemo(
    () =>
      Array.from(
        new Set(
          (item.serialNumbers ?? [])
            .map((serial) => String(serial ?? '').trim().toUpperCase())
            .filter(Boolean),
        ),
      ),
    [item.serialNumbers],
  );
  const selectedSet = useMemo(
    () =>
      new Set(
        selectedSerials.map((serial) => String(serial ?? '').trim().toUpperCase()),
      ),
    [selectedSerials],
  );
  const selectedCount = boundSerials.filter((serial) =>
    selectedSet.has(serial),
  ).length;
  const maxRefundForSelection = getSerialSelectionMaxRefund(
    sale,
    { ...item, warrantyPeriod: item.warrantyPeriod ?? 0 },
    lineItems.map((line) => ({
      ...line,
      warrantyPeriod: line.warrantyPeriod ?? 0,
    })),
    selectedCount,
    paidAmount,
  );
  const numericAmount = parseDecimal(amount);
  const suggestedCashboxName =
    cashboxes.find((cashbox) => cashbox.id === selectedCashboxId)
      ?.name ?? t('orders.payment.cashbox');
  const isSubmitDisabled =
    isLoading ||
    isSaving ||
    selectedCount === 0 ||
    !selectedCashboxId ||
    !warehouse.trim() ||
    !Number.isFinite(numericAmount) ||
    numericAmount <= 0 ||
    numericAmount > maxRefundForSelection;

  return (
    <Modal
      isOpen
      title={t('orders.payment.returnSerialLineTitle')}
      onClose={onClose}
      closeLabel={t('orders.payment.closeReturn')}
      shellClassName="payment-modal modal-dialog"
      bodyClassName="payment-modal-body"
      closeOnBackdrop={!isSaving}
      closeOnEscape={!isSaving}
      footer={
        <footer className="payment-modal-footer">
          <p className="muted-copy">
            {t('orders.payment.suggestedCashbox', {
              name: suggestedCashboxName,
            })}
          </p>
          <div className="payment-modal-actions">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>
              {t('orders.payment.cancel')}
            </Button>
            <button
              type="button"
              className="payment-issue-secondary-button"
              onClick={onSubmit}
              disabled={isSubmitDisabled}
            >
              {isSaving
                ? t('orders.payment.saving')
                : t('orders.payment.returnProduct')}
            </button>
          </div>
        </footer>
      }
    >
      <div className="payment-modal-summary">
        <dl>
          <div>
            <dt>{t('orders.payment.order')}</dt>
            <dd>{sale.recordNumber ?? 'r------'}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.product')}</dt>
            <dd>{item.name}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.paid')}</dt>
            <dd>{formatCurrency(paidAmount)}</dd>
          </div>
        </dl>
        <button
          type="button"
          className="payment-cash-badge payment-cash-button"
          onClick={() => onAmountChange(String(maxRefundForSelection))}
          disabled={isLoading || isSaving || selectedCount === 0}
        >
          {t('orders.payment.selectionMaxButton')}
        </button>
      </div>

      <div className="payment-modal-form return-sale-form">
        <div className="field return-serials-field">
          <span>* {t('orders.payment.serialNumbers')}</span>
          <div className="return-serial-checkbox-list">
            {boundSerials.map((serial) => {
              const isChecked = selectedSet.has(serial);
              return (
                <label key={serial} className="return-serial-checkbox-item">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={
                      isLoading ||
                      isSaving ||
                      (isChecked && selectedCount <= 1)
                    }
                    onChange={() => onToggleSerial(serial)}
                  />
                  <span>{serial}</span>
                </label>
              );
            })}
          </div>
        </div>
        <label className="field return-sale-warehouse-field">
          <span>{t('orders.payment.receiveToWarehouse')}</span>
          <select
            value={warehouse}
            onChange={(event) => onWarehouseChange(event.target.value)}
            disabled={isLoading || isSaving}
          >
            {warehouseOptions.map((option) => (
              <option key={option.id} value={option.name}>
                {option.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('orders.payment.refundFromCashbox')}</span>
          <select
            value={selectedCashboxId}
            onChange={(event) => onCashboxChange(event.target.value)}
            disabled={isLoading || isSaving || cashboxes.length === 0}
          >
            {cashboxes.length === 0 ? (
              <option value="">{t('orders.modals.noCashboxesAvailable')}</option>
            ) : (
              cashboxes.map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="field">
          <span>{t('orders.payment.refundAmount')}</span>
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(event) => onAmountChange(event.target.value)}
            disabled={isLoading || isSaving}
          />
          <small className="return-serial-max-hint">
            {t('orders.payment.selectionMaxHint', {
              amount: formatCurrency(maxRefundForSelection),
            })}
          </small>
        </label>
      </div>
    </Modal>
  );
};

export const ReturnLineItemModal: React.FC<ReturnLineItemModalProps> = ({
  sale,
  item,
  warehouse,
  warehouses,
  isLoading,
  isSaving,
  onWarehouseChange,
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation();
  const warehouseOptions = useMemo(
    () =>
      getReturnWarehouseOptions(
        warehouses,
        warehouse,
        t('orders.columns.serviceCenter'),
      ),
    [warehouses, warehouse, t],
  );
  const itemTotal = item.price * item.quantity;
  const isSubmitDisabled =
    isLoading ||
    isSaving ||
    !warehouse.trim();

  return (
    <Modal
      isOpen
      title={t('orders.payment.returnProduct')}
      onClose={onClose}
      closeLabel={t('orders.payment.closeReturn')}
      shellClassName="payment-modal modal-dialog"
      bodyClassName="payment-modal-body"
      closeOnBackdrop={!isSaving}
      closeOnEscape={!isSaving}
      footer={
        <footer className="payment-modal-footer">
          <p className="muted-copy">
            {t('orders.payment.refundBeforeReturn')}
          </p>
          <div className="payment-modal-actions">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>
              {t('orders.payment.cancel')}
            </Button>
            <button
              type="button"
              className="payment-issue-secondary-button"
              onClick={onSubmit}
              disabled={isSubmitDisabled}
            >
              {isSaving
                ? t('orders.payment.saving')
                : t('orders.payment.returnProduct')}
            </button>
          </div>
        </footer>
      }
    >
      <div className="payment-modal-summary">
        <dl>
          <div>
            <dt>{t('orders.payment.product')}</dt>
            <dd>{item.name}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.order')}</dt>
            <dd>{sale.recordNumber ?? 'r------'}</dd>
          </div>
          <div>
            <dt>{t('orders.payment.itemTotal')}</dt>
            <dd>{formatCurrency(itemTotal)}</dd>
          </div>
        </dl>
        <span className="payment-cash-badge">
          {t('orders.payment.returnBadge')}
        </span>
      </div>

      <div className="payment-modal-form">
        <label className="field">
          <span>{t('orders.payment.receiveToWarehouse')}</span>
          <select
            value={warehouse}
            onChange={(event) => onWarehouseChange(event.target.value)}
            disabled={isLoading || isSaving}
          >
            {warehouseOptions.map((option) => (
              <option key={option.id} value={option.name}>
                {option.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Modal>
  );
};

export interface MessageModalProps {
  title: string;
  message: string;
  onClose: () => void;
};

export const MessageModal: React.FC<MessageModalProps> = ({
  title,
  message,
  onClose,
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      isOpen
      title={title}
      onClose={onClose}
      closeLabel={t('common.close')}
      shellClassName="payment-modal payment-modal-message modal-dialog"
      bodyClassName="payment-modal-body"
      footer={
        <footer className="payment-modal-footer">
          <div />
          <div className="payment-modal-actions">
            <Button variant="primary" onClick={onClose}>
              {t('common.ok')}
            </Button>
          </div>
        </footer>
      }
    >
      <p>{message}</p>
    </Modal>
  );
};
