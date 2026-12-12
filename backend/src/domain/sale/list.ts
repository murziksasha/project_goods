import mongoose from 'mongoose';
import { formatSale } from '../../shared/lib/formatters';
import { HttpError } from '../../shared/lib/errors';
import { isValidObjectIdOrThrow } from '../../shared/lib/query';
import type { EmployeeDocument } from '../employee/model';
import { employeeHasPermission } from '../auth/service';
import { Sale, type SaleDocument } from './model';
import { requireSaleVersion, SALE_CONFLICT_MESSAGE } from './atomic-write';
import {
  buildSalesFilter,
  parseListSalesQuery,
  SALES_LIST_COMPACT_EXCLUDE,
} from './list-sales-query';
import { findOccupiedSerialNumbers } from './validators';

const canIncludeSaleCosts = (
  employee?: Pick<EmployeeDocument, 'role' | 'permissions'> | null,
) => (employee ? employeeHasPermission(employee, 'finance.view') : true);

const parseOccupiedSerialsQuery = (value: unknown): string[] => {
  const raw = Array.isArray(value)
    ? value.flatMap((item) => String(item ?? '').split(','))
    : String(value ?? '').split(',');
  return raw.map((item) => item.trim()).filter(Boolean);
};

export const listOccupiedSerialNumbers = async (
  query: Record<string, unknown> = {},
) => {
  const serials = parseOccupiedSerialsQuery(query.serials);
  if (serials.length === 0) {
    return { occupied: [] as string[] };
  }

  const excludeSaleId = String(query.excludeSaleId ?? '').trim();
  const occupied = await findOccupiedSerialNumbers({
    excludeSaleId: mongoose.isValidObjectId(excludeSaleId)
      ? excludeSaleId
      : undefined,
    serials,
  });
  return { occupied };
};

export const getSaleById = async (
  saleId: string,
  employee?: Pick<EmployeeDocument, 'role' | 'permissions'> | null,
) => {
  isValidObjectIdOrThrow(saleId, 'saleId');
  const sale = await Sale.findById(saleId).lean<SaleDocument | null>();
  if (!sale) {
    throw new HttpError(404, 'Sale not found.');
  }
  return formatSale(sale, { includeCosts: canIncludeSaleCosts(employee) });
};

export const listSales = async (
  query: Record<string, unknown> = {},
  employee?: Pick<EmployeeDocument, 'role' | 'permissions'> | null,
) => {
  const options = parseListSalesQuery(query);
  const filter = buildSalesFilter(options);
  const includeCosts = canIncludeSaleCosts(employee);

  // Query builder is typed loosely: Mongoose select() changes generics and breaks reassignment.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let findQuery: any = Sale.find(filter).sort({ saleDate: -1 });
  if (options.compact) {
    findQuery = findQuery.select(SALES_LIST_COMPACT_EXCLUDE);
  }

  if (options.page !== undefined && options.pageSize !== undefined) {
    const skip = (options.page - 1) * options.pageSize;
    const [total, sales] = await Promise.all([
      Sale.countDocuments(filter),
      findQuery.skip(skip).limit(options.pageSize).lean() as Promise<SaleDocument[]>,
    ]);
    return {
      items: sales.map((sale) => formatSale(sale, { includeCosts })),
      total,
      page: options.page,
      pageSize: options.pageSize,
    };
  }

  if (options.limit !== undefined) {
    findQuery = findQuery.limit(options.limit);
  }

  const sales = (await findQuery.lean()) as SaleDocument[];
  return sales.map((sale) => formatSale(sale, { includeCosts }));
};

export const updateSaleFavorite = async (
  saleId: string,
  payload: { isFavorite?: unknown; expectedUpdatedAt?: unknown },
  employee?: Pick<EmployeeDocument, 'role' | 'permissions'> | null,
) => {
  isValidObjectIdOrThrow(saleId, 'saleId');
  const existingSale = await Sale.findById(saleId).lean<SaleDocument | null>();
  if (!existingSale) {
    throw new HttpError(404, 'Sale not found.');
  }
  requireSaleVersion(payload.expectedUpdatedAt, existingSale.updatedAt);

  const updatedSale = await Sale.findOneAndUpdate(
    { _id: saleId, updatedAt: existingSale.updatedAt },
    { $set: { isFavorite: payload.isFavorite === true } },
    { returnDocument: 'after', runValidators: true },
  ).lean<SaleDocument | null>();

  if (!updatedSale) {
    const exists = await Sale.exists({ _id: saleId });
    if (!exists) {
      throw new HttpError(404, 'Sale not found.');
    }
    throw new HttpError(409, SALE_CONFLICT_MESSAGE);
  }

  return formatSale(updatedSale, {
    includeCosts: canIncludeSaleCosts(employee),
  });
};
