import type React from 'react';
import { useTranslation } from 'react-i18next';
import type { Cashbox } from '../../../../../entities/finance';
import type { Sale } from '../../../../../entities/sale';
import type { PrintForm } from '../../../../../entities/settings';
import type { WarehouseItem } from '../../../../../entities/warehouse-settings';
import {
  MessageModal,
  PaymentModal,
  RefundModal,
  ReturnLineItemModal,
  ReturnSaleModal,
  ReturnSerialLineModal,
} from '../modals/OrderPaymentModals';
import { OrderPrintDialog } from '../modals/OrderPrintDialog';
import {
  getDiscount,
  getOrderBaseTotal,
  getOrderTotal,
  getRemainingPayment,
  isIssueWithoutPaymentBlockedForSale,
  isRepairStatusChangeLockedByStock,
  type OrderLineItem,
  type OrderPrintRequest,
  type PaymentAction,
  type PaymentMethod,
  type PaymentTargetStatus,
  type PrintCompanySettings,
} from './orders-workspace-shared';

export interface OrdersWorkspaceModalsProps {
  printForms: PrintForm[];
  printCompanySettings: PrintCompanySettings;
  paymentSale: Sale | null;
  paymentTargetStatus: PaymentTargetStatus;
  paymentCashboxes: Cashbox[];
  refundCashboxes: Cashbox[];
  selectedCashboxId: string;
  paymentMethod: PaymentMethod;
  paymentAmount: string;
  isPaymentModalLoading: boolean;
  isPaymentSaving: boolean;
  refundSale: Sale | null;
  selectedRefundCashboxId: string;
  refundAmount: string;
  isRefundModalLoading: boolean;
  isRefundSaving: boolean;
  returnSale: Sale | null;
  returnLineItem: OrderLineItem | null;
  returnWarehouse: string;
  warehouses?: WarehouseItem[];
  isReturnModalLoading: boolean;
  isReturnSaving: boolean;
  serialReturnSale: Sale | null;
  serialReturnLineItem: OrderLineItem | null;
  serialReturnSerials: string[];
  serialReturnAmount: string;
  isSerialReturnModalLoading: boolean;
  isSerialReturnSaving: boolean;
  fullReturnSale: Sale | null;
  returnRefundAmount: string;
  isFullReturnModalLoading: boolean;
  isFullReturnSaving: boolean;
  printRequest: OrderPrintRequest | null;
  warningMessage: string | null;
  getLineItems: (sale: Sale) => OrderLineItem[];
  getPaidAmount: (sale: Sale) => number;
  onPaymentSaleClose: () => void;
  onRefundSaleClose: () => void;
  onReturnClose: () => void;
  onSerialReturnClose: () => void;
  onFullReturnClose: () => void;
  onPrintRequestClose: () => void;
  onWarningClose: () => void;
  onCashboxChange: (cashboxId: string) => void;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  onPaymentAmountChange: (amount: string) => void;
  onRefundCashboxChange: (cashboxId: string) => void;
  onRefundAmountChange: (amount: string) => void;
  onReturnWarehouseChange: (warehouse: string) => void;
  onToggleSerialReturnSerial: (serial: string) => void;
  onSerialReturnAmountChange: (amount: string) => void;
  onReturnRefundAmountChange: (amount: string) => void;
  onOpenPrint: (sale: Sale, lineItems: OrderLineItem[], paidAmount: number) => void;
  onDiscountChange: (discount: {
    mode: 'percent' | 'amount';
    value: number;
  }) => void;
  onAcceptPayment: (action: PaymentAction) => void | Promise<void>;
  onRefundPayment: () => void | Promise<void>;
  onReturnLineItemToStock: () => void | Promise<void>;
  onReturnLineItemBySerials: () => void | Promise<void>;
  onReturnFullSaleToStock: () => void | Promise<void>;
};

export const OrdersWorkspaceModals: React.FC<OrdersWorkspaceModalsProps> = ({
  printForms,
  printCompanySettings,
  paymentSale,
  paymentTargetStatus,
  paymentCashboxes,
  refundCashboxes,
  selectedCashboxId,
  paymentMethod,
  paymentAmount,
  isPaymentModalLoading,
  isPaymentSaving,
  refundSale,
  selectedRefundCashboxId,
  refundAmount,
  isRefundModalLoading,
  isRefundSaving,
  returnSale,
  returnLineItem,
  returnWarehouse,
  warehouses,
  isReturnModalLoading,
  isReturnSaving,
  serialReturnSale,
  serialReturnLineItem,
  serialReturnSerials,
  serialReturnAmount,
  isSerialReturnModalLoading,
  isSerialReturnSaving,
  fullReturnSale,
  returnRefundAmount,
  isFullReturnModalLoading,
  isFullReturnSaving,
  printRequest,
  warningMessage,
  getLineItems,
  getPaidAmount,
  onPaymentSaleClose,
  onRefundSaleClose,
  onReturnClose,
  onSerialReturnClose,
  onFullReturnClose,
  onPrintRequestClose,
  onWarningClose,
  onCashboxChange,
  onPaymentMethodChange,
  onPaymentAmountChange,
  onRefundCashboxChange,
  onRefundAmountChange,
  onReturnWarehouseChange,
  onToggleSerialReturnSerial,
  onSerialReturnAmountChange,
  onReturnRefundAmountChange,
  onOpenPrint,
  onDiscountChange,
  onAcceptPayment,
  onRefundPayment,
  onReturnLineItemToStock,
  onReturnLineItemBySerials,
  onReturnFullSaleToStock,
}) => {
  const { t } = useTranslation();

  return (
    <>
      {paymentSale ? (
        <PaymentModal
          sale={paymentSale}
          paymentTargetStatus={paymentTargetStatus}
          printForms={printForms}
          cashboxes={paymentCashboxes}
          selectedCashboxId={selectedCashboxId}
          paymentMethod={paymentMethod}
          amount={paymentAmount}
          paidAmount={getPaidAmount(paymentSale)}
          total={getOrderBaseTotal(paymentSale, getLineItems(paymentSale))}
          discount={getDiscount(paymentSale)}
          currentPaymentRemaining={getRemainingPayment(
            paymentSale,
            getPaidAmount(paymentSale),
            getLineItems(paymentSale),
          )}
          isRepairTargetStatusBlockedByStock={isRepairStatusChangeLockedByStock(
            paymentSale,
            paymentTargetStatus,
            getLineItems(paymentSale),
          )}
          isIssueWithoutPaymentBlocked={isIssueWithoutPaymentBlockedForSale(
            paymentSale,
            paymentTargetStatus,
            getLineItems(paymentSale),
            getRemainingPayment(
              paymentSale,
              getPaidAmount(paymentSale),
              getLineItems(paymentSale),
            ),
          )}
          isLoading={isPaymentModalLoading}
          isSaving={isPaymentSaving}
          onCashboxChange={onCashboxChange}
          onPaymentMethodChange={onPaymentMethodChange}
          onAmountChange={onPaymentAmountChange}
          onDiscountChange={onDiscountChange}
          onClose={onPaymentSaleClose}
          onOpenPrint={() =>
            onOpenPrint(
              paymentSale,
              getLineItems(paymentSale),
              getPaidAmount(paymentSale),
            )
          }
          onSubmit={onAcceptPayment}
        />
      ) : null}

      {printRequest ? (
        <OrderPrintDialog
          request={printRequest}
          printForms={printForms}
          companySettings={printCompanySettings}
          onClose={onPrintRequestClose}
        />
      ) : null}

      {refundSale ? (
        <RefundModal
          cashboxes={refundCashboxes}
          selectedCashboxId={selectedRefundCashboxId}
          amount={refundAmount}
          paidAmount={getPaidAmount(refundSale)}
          total={getOrderTotal(refundSale, getLineItems(refundSale))}
          isLoading={isRefundModalLoading}
          isSaving={isRefundSaving}
          onCashboxChange={onRefundCashboxChange}
          onAmountChange={onRefundAmountChange}
          onClose={onRefundSaleClose}
          onSubmit={onRefundPayment}
        />
      ) : null}

      {returnSale && returnLineItem ? (
        <ReturnLineItemModal
          sale={returnSale}
          item={returnLineItem}
          warehouse={returnWarehouse}
          warehouses={warehouses}
          isLoading={isReturnModalLoading}
          isSaving={isReturnSaving}
          onWarehouseChange={onReturnWarehouseChange}
          onClose={onReturnClose}
          onSubmit={onReturnLineItemToStock}
        />
      ) : null}

      {serialReturnSale && serialReturnLineItem ? (
        <ReturnSerialLineModal
          sale={serialReturnSale}
          item={serialReturnLineItem}
          lineItems={getLineItems(serialReturnSale)}
          cashboxes={refundCashboxes}
          selectedCashboxId={selectedRefundCashboxId}
          selectedSerials={serialReturnSerials}
          amount={serialReturnAmount}
          warehouse={returnWarehouse}
          warehouses={warehouses}
          paidAmount={getPaidAmount(serialReturnSale)}
          isLoading={isSerialReturnModalLoading}
          isSaving={isSerialReturnSaving}
          onToggleSerial={onToggleSerialReturnSerial}
          onCashboxChange={onRefundCashboxChange}
          onAmountChange={onSerialReturnAmountChange}
          onWarehouseChange={onReturnWarehouseChange}
          onClose={onSerialReturnClose}
          onSubmit={onReturnLineItemBySerials}
        />
      ) : null}

      {fullReturnSale ? (
        <ReturnSaleModal
          sale={fullReturnSale}
          lineItems={getLineItems(fullReturnSale)}
          cashboxes={refundCashboxes}
          selectedCashboxId={selectedRefundCashboxId}
          amount={returnRefundAmount}
          warehouse={returnWarehouse}
          warehouses={warehouses}
          paidAmount={getPaidAmount(fullReturnSale)}
          isLoading={isFullReturnModalLoading}
          isSaving={isFullReturnSaving}
          onCashboxChange={onRefundCashboxChange}
          onAmountChange={onReturnRefundAmountChange}
          onWarehouseChange={onReturnWarehouseChange}
          onClose={onFullReturnClose}
          onSubmit={onReturnFullSaleToStock}
        />
      ) : null}

      {warningMessage ? (
        <MessageModal
          title={t('orders.payment.warningTitle')}
          message={warningMessage}
          onClose={onWarningClose}
        />
      ) : null}
    </>
  );
};