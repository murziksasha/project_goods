import type { Sale } from '../../../entities/sale';

export type SaleWorkspaceQueuePayload = {
  status?: string;
  paidAmount?: number;
  masterId?: string;
  issuedById?: string;
  deviceName?: string;
  serialNumber?: string;
  discount?: Sale['discount'];
  timeline?: Sale['timeline'];
  paymentHistory?: Sale['paymentHistory'];
  lineItems?: Sale['lineItems'];
  userNote?: string;
  kit?: string[];
  kanbanRank?: number;
};

export type SaleWorkspaceUpdater = (
  latest: Sale,
) => SaleWorkspaceQueuePayload | null | undefined;

type SaleWorkspaceUpdateQueueOptions = {
  persist: (sale: Sale, payload: SaleWorkspaceQueuePayload) => Promise<Sale>;
  getLatestSale: (saleId: string) => Sale | undefined;
  onError: (
    error: unknown,
    fallback?: string,
    saleId?: string,
  ) => void | Promise<void>;
};

export const createSaleWorkspaceUpdateQueue = ({
  persist,
  getLatestSale,
  onError,
}: SaleWorkspaceUpdateQueueOptions) => {
  const chains = new Map<string, Promise<void>>();

  const chainTask = <T,>(
    saleId: string,
    fn: () => Promise<T>,
  ): Promise<T> => {
    const previous = chains.get(saleId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(fn);
    chains.set(
      saleId,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  };

  const runLatest = async <T,>(
    saleId: string,
    task: (latest: Sale) => Promise<T>,
  ): Promise<T> => {
    const latest = getLatestSale(saleId);
    if (!latest) {
      throw new Error('Sale is no longer loaded.');
    }
    return task(latest);
  };

  const runExclusive = <T,>(
    saleId: string,
    task: (latest: Sale) => Promise<T>,
  ): Promise<T> => chainTask(saleId, () => runLatest(saleId, task));

  const enqueue = (
    saleId: string,
    updater: SaleWorkspaceUpdater,
    fallback?: string,
  ): Promise<boolean> =>
    chainTask(saleId, async () => {
      try {
        return await runLatest(saleId, async (latest) => {
          const payload = updater(latest);
          if (!payload) return false;
          await persist(latest, payload);
          return true;
        });
      } catch (error: unknown) {
        await onError(error, fallback, saleId);
        return false;
      }
    });

  return { enqueue, runExclusive };
};
