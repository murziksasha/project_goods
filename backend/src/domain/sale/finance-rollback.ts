import { rollbackFinanceTransaction } from '../finance/service';
import { describeErrorSafely } from '../../shared/lib/redact-mongo-credentials';

/**
 * Reverse a cashbox transaction booked before a Sale write.
 * A failed reversal is logged with the transaction id and does not replace
 * the original Sale error: stock rollback and the client response continue.
 */
export const rollbackBookedFinanceTransaction = async (
  transactionId: string,
) => {
  try {
    await rollbackFinanceTransaction(transactionId);
  } catch (rollbackError) {
    console.error(
      `Finance rollback failed for transaction ${transactionId}. Cashbox movement remains and must be reconciled manually.`,
      describeErrorSafely(rollbackError),
    );
  }
};
