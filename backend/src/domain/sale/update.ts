import { Client, type ClientDocument } from '../client/model';
import {
  CatalogProduct,
  type CatalogProductDocument,
} from '../catalog-product/model';
import { Product, type ProductDocument } from '../product/model';
import { Sale, type SaleDocument } from './model';
import {
  formatProduct,
  formatSale,
} from '../../shared/lib/formatters';
import { normalizeSalePayload } from '../../shared/lib/parsers';
import { isValidObjectIdOrThrow } from '../../shared/lib/query';
import type { SalePayload } from '../shared/types';
import { HttpError } from '../../shared/lib/errors';
import { withOptionalMongoSession } from '../../shared/lib/mongo-session';
import {
  getStockDeltas,
  getStockLines,
  type SaleLineItem,
} from './stock';
import {
  assertLineItemCatalogProductIds,
  assertSerialNumbersNotBoundToOtherSales,
  assertSaleKitPayload,
  assertSerializedLineItemsAreAtomic,
} from './validators';
import { attachServiceCatalogIds } from '../service-catalog/service';
import {
  assertSaleVersionPresent,
  getNewTimelineEntries,
  requireSaleVersion,
  SALE_CONFLICT_MESSAGE,
  updateSaleAtomically,
} from './atomic-write';
import { isManualCommentWorkspacePatch } from './workspace-permissions';
import type { EmployeeDocument } from '../employee/model';
import { employeeHasPermission } from '../auth/service';
import {
  assertNoUnauthorizedFinancialCostOverrides,
  buildNextStatusTransitions,
  isRepairCompletedStatus,
  prepareLineItemsWithCostSnapshots,
  type CostableSaleLineItem,
  type StatusTransitionValue,
} from './costing';
import {
  applyStockDeltas,
  assertSalePayload,
  assertWorkspaceState,
  buildClientSnapshot,
  calculateTotalAfterDiscount,
  getFallbackLineItems,
  normalizeDiscount,
  resolveActiveEmployee,
  resolveEditableSaleStatus,
  resolveEmployee,
  syncCatalogProductsFromSale,
} from './internal';

export const updateSale = async (
  saleId: string,
  payloadInput: SalePayload,
  actor?: Pick<EmployeeDocument, '_id' | 'name' | 'role' | 'permissions'> | null,
) => {
  isValidObjectIdOrThrow(saleId, 'saleId');

  assertSaleKitPayload(payloadInput.kit);
  const payload = normalizeSalePayload(payloadInput);
  const normalizedKind = payload.kind === 'sale' ? 'sale' : 'repair';
  isValidObjectIdOrThrow(payload.clientId, 'clientId');
  const hasProductId = Boolean(payload.productId);
  if (hasProductId) {
    isValidObjectIdOrThrow(payload.productId, 'productId');
  }
  assertSalePayload(payload.quantity, payload.salePrice);

  const existingSale = await Sale.findById(
    saleId,
  ).lean<SaleDocument | null>();
  if (!existingSale) {
    throw new HttpError(404, 'Sale not found.');
  }
  requireSaleVersion(
    payloadInput.expectedUpdatedAt,
    existingSale.updatedAt,
  );

  const [client, product, manager, master, issuedBy] =
    await Promise.all([
      Client.findById(payload.clientId).lean<ClientDocument | null>(),
      hasProductId
        ? Product.findById(
            payload.productId,
          ).lean<ProductDocument | null>()
        : null,
      resolveEmployee(
        payload.managerId,
        'managerId',
        ['manager', 'owner'],
        'orders.manage',
      ),
      resolveEmployee(
        payload.masterId,
        'masterId',
        ['master', 'owner'],
        'repairs.execute',
      ),
      resolveActiveEmployee(payload.issuedById, 'issuedById'),
    ]);
  const catalogProduct =
    hasProductId && !product
      ? await CatalogProduct.findById(
          payload.productId,
        ).lean<CatalogProductDocument | null>()
      : null;

  if (!client) {
    throw new HttpError(404, 'Client not found.');
  }
  if (client.status === 'blacklist') {
    throw new HttpError(
      400,
      'Sales are blocked for blacklist clients.',
    );
  }
  if (
    normalizedKind === 'sale' &&
    hasProductId &&
    !product &&
    !catalogProduct
  ) {
    throw new HttpError(404, 'Product not found.');
  }

  const currentLineItems = existingSale.lineItems?.length
    ? existingSale.lineItems
    : getFallbackLineItems(
        existingSale.kind === 'sale' ? 'sale' : 'repair',
        existingSale.salePrice,
        existingSale.quantity,
        {
          _id: existingSale.product ?? '',
          name: existingSale.productSnapshot?.name ?? 'Item',
        },
      );
  const fallbackProduct = product ?? catalogProduct;
  const nextLineItems =
    payload.lineItems.length > 0
      ? payload.lineItems
      : fallbackProduct
        ? getFallbackLineItems(
            normalizedKind,
            payload.salePrice,
            payload.quantity,
            fallbackProduct,
          )
        : [];
  const nextPrimaryLineItemName =
    nextLineItems
      .find((item) => item.kind === 'product')
      ?.name?.trim() ??
    nextLineItems
      .find((item) => item.kind === 'service')
      ?.name?.trim() ??
    '';
  const nextStatus = resolveEditableSaleStatus(
    normalizedKind,
    payload.status || existingSale.status || 'new',
    payload.paidAmount || 0,
    nextLineItems,
    payload.discount,
  );
  const nextStockLineItems =
    product || payload.lineItems.length > 0 ? nextLineItems : [];
  const stockDeltas = getStockDeltas(
    getStockLines(
      existingSale.kind === 'sale' ? 'sale' : 'repair',
      existingSale.status || 'new',
      currentLineItems,
      existingSale.quantity,
      existingSale.product ?? '',
    ),
    getStockLines(
      normalizedKind,
      nextStatus,
      nextStockLineItems,
      payload.quantity,
      product?._id ?? null,
    ),
  );

  await assertLineItemCatalogProductIds(nextLineItems);
  assertWorkspaceState(
    normalizedKind,
    nextStatus,
    payload.paidAmount || 0,
    nextLineItems,
    payload.discount,
  );
  const now = new Date();
  const existingSaleAny = existingSale as unknown as {
    firstStockCommittedAt?: Date | null;
    completedAt?: Date | null;
    statusTransitions?: StatusTransitionValue[];
  };
  const lineItemsWithServices = await attachServiceCatalogIds([
    ...nextLineItems,
  ]);
  assertNoUnauthorizedFinancialCostOverrides({
    kind: normalizedKind,
    existingLineItems: currentLineItems as unknown as CostableSaleLineItem[],
    incomingLineItems: lineItemsWithServices as unknown as Array<
      Record<string, unknown>
    >,
    employee: actor,
    isCommitted: Boolean(existingSaleAny.firstStockCommittedAt),
  });
  const preparedCosts = await prepareLineItemsWithCostSnapshots({
    kind: normalizedKind,
    nextStatus,
    existingLineItems: currentLineItems as unknown as CostableSaleLineItem[],
    incomingLineItems:
      lineItemsWithServices as unknown as CostableSaleLineItem[],
    existingFirstStockCommittedAt: existingSaleAny.firstStockCommittedAt ?? null,
    employee: actor,
    now,
  });
  const nextStatusTransitions = buildNextStatusTransitions({
    existingTransitions: existingSaleAny.statusTransitions ?? [],
    fromStatus: existingSale.status ?? null,
    toStatus: nextStatus,
    employee: actor,
    now,
  });
  const nextCompletedAt =
    existingSaleAny.completedAt ??
    (normalizedKind === 'repair' && isRepairCompletedStatus(nextStatus)
      ? now
      : null);
  const clientVisitCount = await Sale.countDocuments({
    client: client._id,
  });

  const result = await withOptionalMongoSession(async (session) => {
    let stockDeltasApplied = false;
    try {
      await applyStockDeltas(stockDeltas, session);
      stockDeltasApplied = true;
      const fullSet: Record<string, unknown> = {
        saleDate: payload.saleDate,
        client: client._id,
        product: product?._id ?? existingSale.product ?? null,
        manager: manager?._id ?? null,
        master: master?._id ?? null,
        issuedBy: issuedBy?._id ?? existingSale.issuedBy ?? null,
        quantity: payload.quantity,
        salePrice: payload.salePrice,
        kind: normalizedKind,
        status: nextStatus,
        paidAmount: payload.paidAmount || 0,
        note: payload.note,
        userNote: payload.userNote,
        kit:
          payloadInput.kit === undefined
            ? (existingSale.kit ?? [])
            : payload.kit,
        lineItems: preparedCosts.lineItems,
        firstStockCommittedAt: preparedCosts.firstStockCommittedAt,
        completedAt: nextCompletedAt,
        statusTransitions: nextStatusTransitions,
        discount: normalizeDiscount(payload.discount),
        productSnapshot: {
          article:
            product?.article ||
            existingSale.productSnapshot?.article ||
            (normalizedKind === 'sale' ? 'SALE' : 'REPAIR'),
          name:
            payload.deviceName ||
            product?.name ||
            catalogProduct?.name ||
            nextPrimaryLineItemName ||
            existingSale.productSnapshot?.name ||
            (normalizedKind === 'sale' ? 'Sale' : 'Repair'),
          serialNumber:
            payload.serialNumber ||
            product?.serialNumber ||
            existingSale.productSnapshot?.serialNumber ||
            '',
        },
        clientSnapshot: buildClientSnapshot(
          client,
          clientVisitCount,
        ),
        managerSnapshot: manager
          ? { name: manager.name, role: manager.role }
          : undefined,
        masterSnapshot: master
          ? { name: master.name, role: master.role }
          : existingSale.masterSnapshot,
        issuedBySnapshot: issuedBy
          ? { name: issuedBy.name, role: issuedBy.role }
          : existingSale.issuedBySnapshot,
      };
      const updatedSale = await updateSaleAtomically({
        saleId,
        expectedUpdatedAt: existingSale.updatedAt,
        update: {
          set: fullSet,
          unset: Object.entries(fullSet)
            .filter(([, value]) => value === undefined)
            .map(([key]) => key),
          prepend: {
            timeline: getNewTimelineEntries(
              existingSale.timeline,
              Array.isArray(payloadInput.timeline) ? payload.timeline : [],
            ),
            paymentHistory: getNewTimelineEntries(
              existingSale.paymentHistory,
              Array.isArray(payloadInput.paymentHistory)
                ? payload.paymentHistory
                : [],
            ),
          },
        },
        session,
      });

      if (!updatedSale) {
        throw new HttpError(404, 'Sale not found.');
      }
      const updatedProduct = product
        ? await Product.findById(
            product._id,
          ).lean<ProductDocument | null>()
        : null;

      return {
        sale: formatSale(updatedSale, {
          includeCosts: actor
            ? employeeHasPermission(actor, 'finance.view')
            : true,
        }),
        product: updatedProduct
          ? formatProduct(updatedProduct)
          : null,
        lineItems: updatedSale.lineItems ?? [],
      };
    } catch (error) {
      if (stockDeltasApplied && !session) {
        await applyStockDeltas(
          stockDeltas.map((delta) => ({
            ...delta,
            quantity: -delta.quantity,
          })),
        );
      }
      throw error;
    }
  });

  await syncCatalogProductsFromSale(
    normalizedKind === 'sale' ? 'sales-card' : 'order-card',
    result.lineItems,
  );

  return {
    sale: result.sale,
    product: result.product,
  };
};

export const updateSaleWorkspace = async (
  saleId: string,
  payloadInput: SalePayload,
  actor?: Pick<EmployeeDocument, '_id' | 'name' | 'role' | 'permissions'> | null,
) => {
  isValidObjectIdOrThrow(saleId, 'saleId');
  const payload = normalizeSalePayload(payloadInput);
  const existingSale = await Sale.findById(
    saleId,
  ).lean<SaleDocument | null>();

  if (!existingSale) {
    throw new HttpError(404, 'Sale not found.');
  }
  const appendedTimeline = getNewTimelineEntries(
    existingSale.timeline,
    Array.isArray(payloadInput.timeline) ? payload.timeline : [],
  );
  if (
    appendedTimeline.length > 0 &&
    isManualCommentWorkspacePatch(existingSale, payloadInput)
  ) {
    assertSaleVersionPresent(payloadInput.expectedUpdatedAt);
    // Live feed comment: append-only, no version check, never rewrites history.
    const updatedSale = await updateSaleAtomically({
      saleId,
      expectedUpdatedAt: null,
      update: { prepend: { timeline: appendedTimeline } },
    });
    return formatSale(updatedSale, {
      includeCosts: actor
        ? employeeHasPermission(actor, 'finance.view')
        : true,
    });
  }
  requireSaleVersion(
    payloadInput.expectedUpdatedAt,
    existingSale.updatedAt,
  );

  const nextKind =
    payload.kind === 'sale' || existingSale.kind === 'sale'
      ? 'sale'
      : 'repair';
  const nextPaidAmount =
    payloadInput.paidAmount === undefined
      ? (existingSale.paidAmount ?? 0)
      : payload.paidAmount;
  const issuedBy = await resolveActiveEmployee(
    payload.issuedById,
    'issuedById',
  );
  const hasIssuedByUpdate = payloadInput.issuedById !== undefined;
  const hasMasterUpdate = payloadInput.masterId !== undefined;
  const hasUserNoteUpdate = payloadInput.userNote !== undefined;
  const nextUserNote = hasUserNoteUpdate
    ? payload.userNote
    : (existingSale.userNote ?? '');
  assertSaleKitPayload(payloadInput.kit);
  const nextKit =
    payloadInput.kit === undefined
      ? (existingSale.kit ?? [])
      : payload.kit;
  const appendedPaymentHistory = getNewTimelineEntries(
    existingSale.paymentHistory,
    Array.isArray(payloadInput.paymentHistory)
      ? payload.paymentHistory
      : [],
  );
  const lineItemsProvided = Array.isArray(payloadInput.lineItems);
  const nextLineItems = lineItemsProvided
    ? payload.lineItems
    : existingSale.lineItems?.length
      ? existingSale.lineItems
      : getFallbackLineItems(
          nextKind,
          existingSale.salePrice,
          existingSale.quantity,
          {
            _id: existingSale.product ?? '',
            name: existingSale.productSnapshot?.name ?? 'Item',
          },
        );
  const nextDeviceName =
    payload.deviceName || existingSale.productSnapshot?.name || '';
  const nextSerialNumber =
    payload.serialNumber !== undefined
      ? payload.serialNumber
      : (existingSale.productSnapshot?.serialNumber ?? '');
  const normalizedLineItems = nextLineItems;
  const nextDiscount =
    payloadInput.discount === undefined
      ? normalizeDiscount(existingSale.discount)
      : normalizeDiscount(payload.discount);
  const nextStatus = resolveEditableSaleStatus(
    nextKind,
    payload.status || existingSale.status || 'new',
    nextPaidAmount,
    normalizedLineItems,
    nextDiscount,
  );
  const master = await resolveEmployee(
    payload.masterId,
    'masterId',
    ['master', 'owner'],
    'repairs.execute',
  );

  const remainingTotal = calculateTotalAfterDiscount(
    normalizedLineItems,
    nextDiscount,
  );

  if (
    nextKind === 'sale' &&
    nextStatus === 'returned' &&
    (normalizedLineItems.some((item) => item.kind === 'product') ||
      Math.round(nextPaidAmount * 100) > Math.round(remainingTotal * 100))
  ) {
    throw new HttpError(
      404,
      'Sale can be marked returned only after products are returned to stock and client payment is fully refunded.',
    );
  }

  assertWorkspaceState(
    nextKind,
    nextStatus,
    nextPaidAmount,
    normalizedLineItems,
    nextDiscount,
  );

  await assertSerialNumbersNotBoundToOtherSales(
    saleId,
    normalizedLineItems,
  );
  await assertSerializedLineItemsAreAtomic(normalizedLineItems);
  await assertLineItemCatalogProductIds(normalizedLineItems);
  const now = new Date();
  const existingWorkspaceAny = existingSale as unknown as {
    firstStockCommittedAt?: Date | null;
    completedAt?: Date | null;
    statusTransitions?: StatusTransitionValue[];
  };
  const lineItemsWithServices = await attachServiceCatalogIds([
    ...normalizedLineItems,
  ]);
  if (lineItemsProvided) {
    assertNoUnauthorizedFinancialCostOverrides({
      kind: nextKind,
      existingLineItems: (existingSale.lineItems ?? []) as unknown as CostableSaleLineItem[],
      incomingLineItems: lineItemsWithServices as unknown as Array<
        Record<string, unknown>
      >,
      employee: actor,
      isCommitted: Boolean(existingWorkspaceAny.firstStockCommittedAt),
    });
  }
  const preparedCosts = await prepareLineItemsWithCostSnapshots({
    kind: nextKind,
    nextStatus,
    existingLineItems: (existingSale.lineItems ?? []) as unknown as CostableSaleLineItem[],
    incomingLineItems:
      lineItemsWithServices as unknown as CostableSaleLineItem[],
    existingFirstStockCommittedAt:
      existingWorkspaceAny.firstStockCommittedAt ?? null,
    employee: actor,
    now,
  });
  const nextStatusTransitions = buildNextStatusTransitions({
    existingTransitions: existingWorkspaceAny.statusTransitions ?? [],
    fromStatus: existingSale.status ?? null,
    toStatus: nextStatus,
    employee: actor,
    now,
  });
  const nextCompletedAt =
    existingWorkspaceAny.completedAt ??
    (nextKind === 'repair' && isRepairCompletedStatus(nextStatus)
      ? now
      : null);

  const currentStockLines = getStockLines(
    existingSale.kind === 'sale' ? 'sale' : 'repair',
    existingSale.status || 'new',
    (existingSale.lineItems?.length
      ? existingSale.lineItems
      : getFallbackLineItems(
          existingSale.kind === 'sale' ? 'sale' : 'repair',
          existingSale.salePrice,
          existingSale.quantity,
          {
            _id: existingSale.product ?? '',
            name: existingSale.productSnapshot?.name ?? 'Item',
          },
        )) as SaleLineItem[],
    existingSale.quantity,
    existingSale.product ?? '',
  );
  const nextStockLines = getStockLines(
    nextKind,
    nextStatus,
    normalizedLineItems,
    existingSale.quantity,
    existingSale.product ?? '',
  );
  const stockDeltas = getStockDeltas(
    currentStockLines,
    nextStockLines,
  );

  const result = await withOptionalMongoSession(async (session) => {
    let stockDeltasApplied = false;
    try {
      await applyStockDeltas(stockDeltas, session);
      stockDeltasApplied = true;

      const hasKanbanRankUpdate =
        (payloadInput as { kanbanRank?: unknown }).kanbanRank !==
        undefined;
      const hasDeviceUpdate =
        payloadInput.deviceName !== undefined ||
        payloadInput.serialNumber !== undefined;
      const isChanged = (left: unknown, right: unknown) =>
        JSON.stringify(left ?? null) !== JSON.stringify(right ?? null);
      // Line items are written only when the client sent them, or when a
      // status/kind transition re-prepared their cost snapshots. A patch that
      // does not mention lineItems never rewrites them from the snapshot.
      const statusOrKindChanged =
        nextStatus !== existingSale.status || nextKind !== existingSale.kind;
      const shouldWriteLineItems =
        lineItemsProvided ||
        (statusOrKindChanged &&
          isChanged(existingSale.lineItems ?? [], preparedCosts.lineItems));
      const set: Record<string, unknown> = {
        ...(nextKind !== existingSale.kind ? { kind: nextKind } : {}),
        ...(nextStatus !== existingSale.status ? { status: nextStatus } : {}),
        ...(payloadInput.paidAmount !== undefined
          ? { paidAmount: nextPaidAmount }
          : {}),
        ...(hasMasterUpdate
          ? {
              master: master?._id ?? null,
              masterSnapshot: master
                ? { name: master.name, role: master.role }
                : null,
            }
          : {}),
        ...(hasIssuedByUpdate
          ? {
              issuedBy: issuedBy?._id ?? null,
              issuedBySnapshot: issuedBy
                ? { name: issuedBy.name, role: issuedBy.role }
                : null,
            }
          : {}),
        ...(shouldWriteLineItems
          ? { lineItems: preparedCosts.lineItems }
          : {}),
        ...(isChanged(
          existingWorkspaceAny.firstStockCommittedAt,
          preparedCosts.firstStockCommittedAt,
        )
          ? { firstStockCommittedAt: preparedCosts.firstStockCommittedAt }
          : {}),
        ...(isChanged(existingWorkspaceAny.completedAt, nextCompletedAt)
          ? { completedAt: nextCompletedAt }
          : {}),
        ...(isChanged(
          existingWorkspaceAny.statusTransitions ?? [],
          nextStatusTransitions,
        )
          ? { statusTransitions: nextStatusTransitions }
          : {}),
        ...(payloadInput.discount !== undefined
          ? { discount: nextDiscount }
          : {}),
        ...(hasUserNoteUpdate ? { userNote: nextUserNote } : {}),
        ...(payloadInput.kit !== undefined ? { kit: nextKit } : {}),
        ...(hasDeviceUpdate
          ? {
              productSnapshot: {
                article: existingSale.productSnapshot?.article ?? '',
                name:
                  nextDeviceName ||
                  existingSale.productSnapshot?.name ||
                  '',
                serialNumber: nextSerialNumber ?? '',
              },
            }
          : {}),
        ...(hasKanbanRankUpdate
          ? {
              kanbanRank: (payload as unknown as { kanbanRank?: number })
                .kanbanRank,
            }
          : {}),
      };
      const updatedSale = await updateSaleAtomically({
        saleId,
        expectedUpdatedAt: existingSale.updatedAt,
        update: {
          set,
          prepend: {
            timeline: appendedTimeline,
            paymentHistory: appendedPaymentHistory,
          },
        },
        session,
      });

      if (!updatedSale) {
        throw new HttpError(404, 'Sale not found.');
      }

      return {
        sale: formatSale(updatedSale, {
          includeCosts: actor
            ? employeeHasPermission(actor, 'finance.view')
            : true,
        }),
        lineItems: updatedSale.lineItems ?? [],
      };
    } catch (error) {
      if (stockDeltasApplied && !session) {
        await applyStockDeltas(
          stockDeltas.map((delta) => ({
            ...delta,
            quantity: -delta.quantity,
          })),
        );
      }
      throw error;
    }
  });

  await syncCatalogProductsFromSale(
    nextKind === 'sale' ? 'sales-card' : 'order-card',
    result.lineItems,
  );

  return result.sale;
};

export const deleteSale = async (
  saleId: string,
  payload: { expectedUpdatedAt?: unknown } = {},
) => {
  isValidObjectIdOrThrow(saleId, 'saleId');

  const existingSale = await Sale.findById(
    saleId,
  ).lean<SaleDocument | null>();
  if (!existingSale) {
    throw new HttpError(404, 'Sale not found.');
  }
  requireSaleVersion(payload.expectedUpdatedAt, existingSale.updatedAt);

  const lineItems = existingSale.lineItems?.length
    ? existingSale.lineItems
    : getFallbackLineItems(
        existingSale.kind === 'sale' ? 'sale' : 'repair',
        existingSale.salePrice,
        existingSale.quantity,
        {
          _id: existingSale.product ?? '',
          name: existingSale.productSnapshot?.name ?? 'Item',
        },
      );
  const stockDeltas = getStockLines(
    existingSale.kind === 'sale' ? 'sale' : 'repair',
    existingSale.status || 'new',
    lineItems,
    existingSale.quantity,
    existingSale.product ?? '',
  ).map((line) => ({
    ...line,
    quantity: -line.quantity,
  }));

  await withOptionalMongoSession(async (session) => {
    let stockDeltasApplied = false;
    try {
      await applyStockDeltas(stockDeltas, session);
      stockDeltasApplied = true;
      const deletedSale = await Sale.findOneAndDelete(
        { _id: saleId, updatedAt: existingSale.updatedAt },
        { session },
      );
      if (!deletedSale) {
        const exists = await Sale.exists({ _id: saleId });
        if (!exists) {
          throw new HttpError(404, 'Sale not found.');
        }
        throw new HttpError(409, SALE_CONFLICT_MESSAGE);
      }
    } catch (error) {
      if (stockDeltasApplied && !session) {
        await applyStockDeltas(
          stockDeltas.map((delta) => ({
            ...delta,
            quantity: -delta.quantity,
          })),
        );
      }
      throw error;
    }
  });

  return {
    id: saleId,
    restoredProductId: existingSale.product?.toString() ?? '',
  };
};
