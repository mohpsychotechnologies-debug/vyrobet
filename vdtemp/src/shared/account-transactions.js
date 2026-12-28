export function getPlayerTransactionHistory(transactions) {
  return transactions.filter((transaction) => !(
    transaction.type === 'Deposit'
    && String(transaction.status || '').toLowerCase() === 'failed'
  ));
}
