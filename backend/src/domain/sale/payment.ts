import { randomUUID } from 'crypto';
import { Sale, type SaleDocument } from './model';
import { formatSale } from '../../shared/lib/formatters';
import { toNumber } from '../../shared/lib/parsers';
import { isValidObjectIdOrThrow } from '../../shared/lib/query';
import {
  createFinanceTransaction,
  rollbackFinanceTransaction,
} from '../finance/service';
import {
  requireSaleVersion,
  updateSaleAtomicallyWithRebase,
} from './atomic-write';
import { HttpError } from '../../shared/lib/errors';
import {
  assertEmployeeCanTransactWithCashbox,
  type EmployeeCashboxActor,
  assertStockDeltasAvailable,
  applyStockDeltas,
  assertWorkspaceState,
  calculateTotalAfterDiscount,
  getFallbackLineItems,
  resolveActiveEmployee,
} from './internal';
import {
  getSaleStatusChangeStockDeltas,
  type SaleLineItem,
} from './stock';
import { employeeHasPermission } from '../auth/service';
import type { EmployeeDocument } from '../employee/model';
import {
  buildNextStatusTransitions,
  isRepairCompletedStatus,
  prepareLineItemsWithCostSnapshots,
  type CostableSaleLineItem,
  type StatusTransitionValue,
} from './costing';

const toCostingEmployee = (actor?: EmployeeCashboxActor | null) =>
  actor as unknown as
    | Pick<EmployeeDocument, '_id' | 'name' | 'role' | 'permissions'>
    | null
    | undefined;

type SalePaymentAction = 'deposit' | 'depositAndIssue' | 'issueWithoutPayment';
type SalePaymentTargetStatus = 'issued' | 'issuedWithoutRepair' | 'paid';
type SalePaymentMethod = 'cash' | 'non-cash';
type SalePaymentHistoryEntryValue = {
  id: string;
  type: 'deposit' | 'refund';
  paymentMethod: SalePaymentMethod;
  amount: number;
  cashboxId: string;
  cashboxName: string;
  author: string;
  createdAt: Date;
};
type SaleTimelineEntryValue = {
  id: string;
  kind?: 'manual' | 'system';
  author: string;
  message: string;
  createdAt: Date;
};

const normalizePaymentAction = (value: unknown): SalePaymentAction => {
  if (
    value === 'deposit' ||
    value === 'depositAndIssue' ||
    value === 'issueWithoutPayment'
  ) {
    return value;
  }
  throw new HttpError(400, 'Payment action is not valid.');
};

const normalizePaymentTargetStatus = (
  value: unknown,
): SalePaymentTargetStatus => {
  if (value === 'paid' || value === 'issuedWithoutRepair') return value;
  return 'issued';
};

const normalizePaymentMethod = (value: unknown): SalePaymentMethod =>
  value === 'non-cash' ? 'non-cash' : 'cash';

const normalizeMoneyAmount = (value: unknown, field: string) => {
  const amount = Math.round(toNumber(value) * 100) / 100;
  if (!Number.isFinite(amount) || amount < 0) {
    throw new HttpError(400, `${field} is not valid.`);
  }
  return amount;
};

const getSaleWorkspaceLineItems = (sale: SaleDocument) =>
  sale.lineItems?.length
    ? sale.lineItems
    : getFallbackLineItems(
        sale.kind === 'sale' ? 'sale' : 'repair',
        sale.salePrice,
        sale.quantity,
        {
          _id: sale.product ?? '',
          name: sale.productSnapshot?.name ?? 'Item',
        },
      );

const getSaleKind = (sale: Pick<SaleDocument, 'kind'>) =>
  sale.kind === 'sale' ? 'sale' : 'repair';

const getPaymentStockDeltas = (
  sale: SaleDocument,
  nextStatus: string,
  lineItems: ReturnType<typeof getSaleWorkspaceLineItems>,
) =>
  getSaleStatusChangeStockDeltas(
    getSaleKind(sale),
    sale.status || 'new',
    nextStatus,
    lineItems as SaleLineItem[],
    sale.quantity,
    sale.product,
  );

export const acceptSalePayment = async (
  saleId: string,
  payload: {
    cashboxId?: unknown;
    amount?: unknown;
    paymentMethod?: unknown;
    action?: unknown;
    targetStatus?: unknown;
    author?: unknown;
    issuedById?: unknown;
    expectedUpdatedAt?: unknown;
  },
  actor?: EmployeeCashboxActor | null,
) => {
  isValidObjectIdOrThrow(saleId, 'saleId');

  const sale = await Sale.findById(saleId).lean<SaleDocument | null>();
  if (!sale) {
    throw new HttpError(404, 'Sale not found.');
  }
  // Reject payments started from a stale card before any money is booked.
  requireSaleVersion(payload.expectedUpdatedAt, sale.updatedAt);

  const action = normalizePaymentAction(payload.action);
  const targetStatus = normalizePaymentTargetStatus(payload.targetStatus);
  const paymentMethod = normalizePaymentMethod(payload.paymentMethod);
  const author = String(payload.author ?? '').trim() || 'System';
  const createdAt = new Date();
  const lineItems = getSaleWorkspaceLineItems(sale);
  const orderTotal = calculateTotalAfterDiscount(lineItems, sale.discount);
  const currentPaidAmount = sale.paidAmount ?? 0;
  const currentRemaining = Math.max(
    Math.round((orderTotal - currentPaidAmount) * 100) / 100,
    0,
  );
  const amount =
    action === 'issueWithoutPayment'
      ? 0
      : normalizeMoneyAmount(payload.amount, 'Payment amount');

  if (action !== 'issueWithoutPayment') {
    const cashboxId = String(payload.cashboxId ?? '').trim();
    assertEmployeeCanTransactWithCashbox(actor, cashboxId);
    if (amount <= 0 || amount > currentRemaining) {
      throw new HttpError(400, 'Payment amount cannot exceed the remaining balance.');
    }
  }

  const nextPaidAmount = Math.min(
    Math.round((currentPaidAmount + amount) * 100) / 100,
    orderTotal,
  );
  const nextPaymentRemaining = Math.max(
    Math.round((orderTotal - nextPaidAmount) * 100) / 100,
    0,
  );
  const hasProducts = lineItems.some((item) => item.kind === 'product');

  if (
    (action === 'depositAndIssue' || action === 'issueWithoutPayment') &&
    hasProducts &&
    targetStatus !== 'paid' &&
    nextPaymentRemaining > 0
  ) {
    throw new HttpError(400, 'Product shipped but payment has not been received.');
  }

  const nextStatus =
    action === 'depositAndIssue' || action === 'issueWithoutPayment'
      ? targetStatus
      : action === 'deposit' && nextPaymentRemaining === 0
        ? 'paid'
        : sale.status;
  const issuedById = String(payload.issuedById ?? '').trim();
  const shouldSetIssuedBy =
    nextStatus === 'issued' ||
    nextStatus === 'issuedWithoutRepair' ||
    nextStatus === 'clientRejected';
  const issuedBy =
    shouldSetIssuedBy && issuedById
      ? await resolveActiveEmployee(issuedById, 'issuedById')
      : null;

  const newPaymentHistory: SalePaymentHistoryEntryValue[] = [];
  let newTimeline: SaleTimelineEntryValue[] = [];

  assertWorkspaceState(
    sale.kind,
    nextStatus,
    nextPaidAmount,
    lineItems,
    sale.discount,
  );

  const stockDeltas = getPaymentStockDeltas(sale, nextStatus, lineItems);
  await assertStockDeltasAvailable(stockDeltas);

  let transactionId: string | null = null;
  let stockDeltasApplied = false;
  try {
    if (action !== 'issueWithoutPayment') {
      const cashboxId = String(payload.cashboxId ?? '').trim();
      const transaction = await createFinanceTransaction({
        type: 'deposit',
        amount: String(amount),
        currency: 'UAH',
        toCashboxId: cashboxId,
        note: `Payment for order ${sale.recordNumber ?? sale._id.toString()}`,
        category: 'client_payment',
      });
      transactionId = transaction.id ?? null;
      const cashboxName = transaction.toCashbox?.name ?? 'Cashbox';
      newPaymentHistory.unshift({
        id: randomUUID(),
        type: 'deposit' as const,
        paymentMethod,
        amount,
        cashboxId,
        cashboxName,
        author,
        createdAt,
      });
      newTimeline = [
        {
          id: randomUUID(),
          kind: 'system',
          author,
          message: `${author} accepted ${amount} UAH to ${cashboxName} (${paymentMethod}).`,
          createdAt,
        },
        ...newTimeline,
      ];
    }

    if (nextStatus !== sale.status) {
      newTimeline = [
        {
          id: randomUUID(),
          kind: 'system',
          author,
          message: `${author} changed status to "${nextStatus}".`,
          createdAt,
        },
        ...newTimeline,
      ];
    }

    const saleAny = sale as unknown as {
      firstStockCommittedAt?: Date | null;
      completedAt?: Date | null;
      statusTransitions?: StatusTransitionValue[];
    };
    const costEmployee = toCostingEmployee(actor);
    const preparedCosts = await prepareLineItemsWithCostSnapshots({
      kind: sale.kind,
      nextStatus,
      existingLineItems: (sale.lineItems ?? []) as unknown as CostableSaleLineItem[],
      incomingLineItems: lineItems as unknown as CostableSaleLineItem[],
      existingFirstStockCommittedAt: saleAny.firstStockCommittedAt ?? null,
      employee: costEmployee,
      now: createdAt,
      canOverrideCosts: true,
    });
    const nextStatusTransitions = buildNextStatusTransitions({
      existingTransitions: saleAny.statusTransitions ?? [],
      fromStatus: sale.status ?? null,
      toStatus: nextStatus,
      employee: costEmployee,
      now: createdAt,
    });
    const nextCompletedAt =
      saleAny.completedAt ??
      (sale.kind === 'repair' && isRepairCompletedStatus(nextStatus)
        ? createdAt
        : null);

    await applyStockDeltas(stockDeltas);
    stockDeltasApplied = true;

    const issuedBySnapshot =
      shouldSetIssuedBy && issuedBy
        ? { name: issuedBy.name, role: issuedBy.role }
        : undefined;
    const set: Record<string, unknown> = {
      status: nextStatus,
      paidAmount: nextPaidAmount,
      issuedBy: shouldSetIssuedBy ? issuedBy?._id ?? null : null,
      ...(issuedBySnapshot ? { issuedBySnapshot } : {}),
      firstStockCommittedAt: preparedCosts.firstStockCommittedAt,
      completedAt: nextCompletedAt,
      statusTransitions: nextStatusTransitions,
    };
    if ((sale.lineItems ?? []).length > 0) {
      set.lineItems = preparedCosts.lineItems;
    }

    const updatedSale = await updateSaleAtomicallyWithRebase({
      saleId,
      snapshot: sale,
      update: {
        set,
        unset: issuedBySnapshot ? [] : ['issuedBySnapshot'],
        prepend: {
          paymentHistory: newPaymentHistory,
          timeline: newTimeline,
        },
      },
    });

    return formatSale(updatedSale, {
      includeCosts:
        costEmployee && costEmployee.permissions !== undefined
          ? employeeHasPermission(costEmployee, 'finance.view')
          : true,
    });
  } catch (error) {
    if (transactionId) {
      try {
        await rollbackFinanceTransaction(transactionId);
      } catch {
        // Keep rolling back stock and surface the original Sale write error.
      }
    }
    if (stockDeltasApplied) {
      await applyStockDeltas(
        stockDeltas.map((delta) => ({
          ...delta,
          quantity: -delta.quantity,
        })),
      );
    }
    throw error;
  }
};

export const refundSalePayment = async (
  saleId: string,
  payload: {
    cashboxId?: unknown;
    amount?: unknown;
    author?: unknown;
    issuedById?: unknown;
    expectedUpdatedAt?: unknown;
  },
  actor?: EmployeeCashboxActor | null,
) => {
  isValidObjectIdOrThrow(saleId, 'saleId');

  const sale = await Sale.findById(saleId).lean<SaleDocument | null>();
  if (!sale) {
    throw new HttpError(404, 'Sale not found.');
  }
  // Reject payments started from a stale card before any money is booked.
  requireSaleVersion(payload.expectedUpdatedAt, sale.updatedAt);

  const currentPaidAmount = sale.paidAmount ?? 0;
  const amount = normalizeMoneyAmount(payload.amount, 'Refund amount');
  if (amount <= 0 || amount > currentPaidAmount) {
    throw new HttpError(400, 'Refund amount cannot exceed the paid amount.');
  }

  const author = String(payload.author ?? '').trim() || 'System';
  const cashboxId = String(payload.cashboxId ?? '').trim();
  assertEmployeeCanTransactWithCashbox(actor, cashboxId);
  const createdAt = new Date();
  const lineItems = getSaleWorkspaceLineItems(sale);
  const orderTotal = calculateTotalAfterDiscount(lineItems, sale.discount);
  const nextPaidAmount = Math.max(
    Math.round((currentPaidAmount - amount) * 100) / 100,
    0,
  );
  const hasProducts = lineItems.some(
    (item) => item.kind === 'product' && item.quantity > 0,
  );
  const shouldDowngradeIssuedStatus =
    sale.kind !== 'repair' &&
    sale.status === 'issued' &&
    hasProducts &&
    nextPaidAmount < orderTotal;
  const nextStatus = shouldDowngradeIssuedStatus ? 'reserved' : sale.status;
  const issuedById = String(payload.issuedById ?? '').trim();
  const shouldSetIssuedBy =
    nextStatus === 'issued' ||
    nextStatus === 'issuedWithoutRepair' ||
    nextStatus === 'clientRejected';
  const issuedBy =
    shouldSetIssuedBy && issuedById
      ? await resolveActiveEmployee(issuedById, 'issuedById')
      : null;

  assertWorkspaceState(
    sale.kind,
    nextStatus,
    nextPaidAmount,
    lineItems,
    sale.discount,
    { allowPaidExceedTotal: true },
  );

  const stockDeltas = getPaymentStockDeltas(sale, nextStatus, lineItems);
  await assertStockDeltasAvailable(stockDeltas);

  let transactionId: string | null = null;
  let stockDeltasApplied = false;
  try {
    const transaction = await createFinanceTransaction({
      type: 'withdraw',
      amount: String(amount),
      currency: 'UAH',
      fromCashboxId: cashboxId,
      note: `Refund for order ${sale.recordNumber ?? sale._id.toString()}`,
      category: 'client_refund',
    });
    transactionId = transaction.id ?? null;
    const cashboxName = transaction.fromCashbox?.name ?? 'Cashbox';
    const newPaymentHistory = [
      {
        id: randomUUID(),
        type: 'refund' as const,
        paymentMethod: 'cash' as const,
        amount,
        cashboxId,
        cashboxName,
        author,
        createdAt,
      },
    ];
    const newTimeline = [
      ...(shouldDowngradeIssuedStatus
        ? [
            {
              id: randomUUID(),
              kind: 'system',
              author,
              message: `${author} changed status to "${nextStatus}".`,
              createdAt,
            },
          ]
        : []),
      {
        id: randomUUID(),
        kind: 'system',
        author,
        message: `${author} refunded ${amount} UAH from ${cashboxName}.`,
        createdAt,
      },
    ];

    const saleAny = sale as unknown as {
      firstStockCommittedAt?: Date | null;
      completedAt?: Date | null;
      statusTransitions?: StatusTransitionValue[];
    };
    const costEmployee = toCostingEmployee(actor);
    const preparedCosts = await prepareLineItemsWithCostSnapshots({
      kind: sale.kind,
      nextStatus,
      existingLineItems: (sale.lineItems ?? []) as unknown as CostableSaleLineItem[],
      incomingLineItems: lineItems as unknown as CostableSaleLineItem[],
      existingFirstStockCommittedAt: saleAny.firstStockCommittedAt ?? null,
      employee: costEmployee,
      now: createdAt,
      canOverrideCosts: true,
    });
    const nextStatusTransitions = buildNextStatusTransitions({
      existingTransitions: saleAny.statusTransitions ?? [],
      fromStatus: sale.status ?? null,
      toStatus: nextStatus,
      employee: costEmployee,
      now: createdAt,
    });
    const nextCompletedAt =
      saleAny.completedAt ??
      (sale.kind === 'repair' && isRepairCompletedStatus(nextStatus)
        ? createdAt
        : null);

    await applyStockDeltas(stockDeltas);
    stockDeltasApplied = true;

    const issuedBySnapshot =
      shouldSetIssuedBy && issuedBy
        ? { name: issuedBy.name, role: issuedBy.role }
        : undefined;
    const set: Record<string, unknown> = {
      status: nextStatus,
      paidAmount: nextPaidAmount,
      issuedBy: shouldSetIssuedBy ? issuedBy?._id ?? null : null,
      ...(issuedBySnapshot ? { issuedBySnapshot } : {}),
      firstStockCommittedAt: preparedCosts.firstStockCommittedAt,
      completedAt: nextCompletedAt,
      statusTransitions: nextStatusTransitions,
    };
    if ((sale.lineItems ?? []).length > 0) {
      set.lineItems = preparedCosts.lineItems;
    }

    const updatedSale = await updateSaleAtomicallyWithRebase({
      saleId,
      snapshot: sale,
      update: {
        set,
        unset: issuedBySnapshot ? [] : ['issuedBySnapshot'],
        prepend: {
          paymentHistory: newPaymentHistory,
          timeline: newTimeline,
        },
      },
    });

    return formatSale(updatedSale, {
      includeCosts:
        costEmployee && costEmployee.permissions !== undefined
          ? employeeHasPermission(costEmployee, 'finance.view')
          : true,
    });
  } catch (error) {
    if (transactionId) {
      try {
        await rollbackFinanceTransaction(transactionId);
      } catch {
        // Keep rolling back stock and surface the original Sale write error.
      }
    }
    if (stockDeltasApplied) {
      await applyStockDeltas(
        stockDeltas.map((delta) => ({
          ...delta,
          quantity: -delta.quantity,
        })),
      );
    }
    throw error;
  }
};
