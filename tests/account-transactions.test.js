import assert from 'node:assert/strict';
import test from 'node:test';
import { getPlayerTransactionHistory } from '../src/shared/account-transactions.js';

test('excludes failed deposits from player transaction history only', () => {
  const transactions = [
    { id: 'failed-deposit', type: 'Deposit', status: 'Failed' },
    { id: 'pending-deposit', type: 'Deposit', status: 'Pending' },
    { id: 'completed-deposit', type: 'Deposit', status: 'Completed' },
    { id: 'failed-withdrawal', type: 'Withdrawal', status: 'Failed' },
  ];

  assert.deepEqual(
    getPlayerTransactionHistory(transactions).map((transaction) => transaction.id),
    ['pending-deposit', 'completed-deposit', 'failed-withdrawal'],
  );
});
