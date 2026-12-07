import { paymentBalances } from '@/lib/business/payment-balances';
import { historyDependencies } from '@/lib/business/history-server';
export const GET = (request: Request) => paymentBalances(request, historyDependencies);
