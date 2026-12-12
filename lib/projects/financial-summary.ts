/** Rehearsal model only. Feed authorised, Finance-normalised THB satang; this is not a tax or permission engine. */
export type Commitment = {
    id: string;
    amountSatang: number;
    approved: boolean;
};
export type ProjectExpense = {
    id: string;
    sourceRef: string;
    commitmentId?: string;
    recognisedCostSatang: number;
    payableSatang: number;
};
export type ProjectPayment = {
    id: string;
    sourceRef: string;
    kind: 'expense' | 'advance' | 'advance-return';
    amountSatang: number;
    refundOf?: string;
};
export type PaymentAllocation = {
    id: string;
    expenseId: string;
    paymentId: string;
    amountSatang: number;
};
export type ProjectFinancialInput = {
    approvedBudgetSatang: number | null;
    contractReceivableSatang: number | null;
    contractRevenueSatang: number | null;
    revenueReceivedSatang: number;
    receivableSettledSatang: number;
    recognisedRevenueSatang: number | null;
    forecastCostSatang: number | null;
    costsComplete: boolean;
    commitments: Commitment[];
    expenses: ProjectExpense[];
    payments: ProjectPayment[];
    allocations: PaymentAllocation[];
};
function money(n: number) {
    if (!Number.isSafeInteger(n) || n < 0)
        throw Error('Amounts must be non-negative whole satang.');
    return n;
}
function total(values: number[]) {
    const n = Number(values.reduce((sum, v) => sum + BigInt(v), BigInt(0)));
    if (!Number.isSafeInteger(n))
        throw Error('Financial total exceeds safe precision.');
    return n;
}
function unique<T>(rows: T[], key: (row: T) => string, label: string) {
    const seen = new Set<string>();
    for (const row of rows) {
        const id = key(row);
        if (!id || seen.has(id))
            throw Error('Duplicate or missing ' + label + '.');
        seen.add(id);
    }
}
export function projectFinancialSummary(input: ProjectFinancialInput) {
    const { commitments, expenses, payments, allocations } = input;
    for (const n of [input.approvedBudgetSatang, input.contractReceivableSatang, input.contractRevenueSatang, input.revenueReceivedSatang, input.receivableSettledSatang, input.recognisedRevenueSatang, input.forecastCostSatang])
        if (n !== null)
            money(n);
    for (const [rows, label] of [[commitments, 'commitment'], [expenses, 'expense'], [payments, 'payment'], [allocations, 'allocation']] as const)
        unique(rows as Array<{
            id: string;
        }>, r => r.id, label + ' ID');
    unique(expenses, r => r.sourceRef, 'expense source');
    unique(payments, r => r.sourceRef, 'payment source');
    const costs = new Map<string, number>(), paidExpenses = new Map<string, number>(), usedPayments = new Map<string, number>(), returns = new Map<string, number>();
    if (typeof input.costsComplete !== 'boolean')
        throw Error('Cost completeness must be explicit.');
    for (const c of commitments) {
        money(c.amountSatang);
        if (typeof c.approved !== 'boolean')
            throw Error('Commitment approval must be explicit.');
    }
    for (const e of expenses) {
        money(e.recognisedCostSatang);
        money(e.payableSatang);
        if (e.commitmentId) {
            if (!commitments.some(c => c.id === e.commitmentId))
                throw Error('Expense commitment unavailable.');
            costs.set(e.commitmentId, total([costs.get(e.commitmentId) || 0, e.recognisedCostSatang]));
        }
    }
    for (const p of payments) {
        money(p.amountSatang);
        if (!['expense', 'advance', 'advance-return'].includes(p.kind) || !p.amountSatang)
            throw Error('Choose a valid payment type and amount.');
        if (p.kind === 'advance-return') {
            const original = payments.find(o => o.id === p.refundOf);
            if (!original || original.kind !== 'advance')
                throw Error('Advance return must reference the original advance.');
            returns.set(original.id, total([returns.get(original.id) || 0, p.amountSatang]));
        }
        else if (p.refundOf)
            throw Error('Only advance returns use an advance reference.');
    }
    for (const a of allocations) {
        money(a.amountSatang);
        const e = expenses.find(e => e.id === a.expenseId), p = payments.find(p => p.id === a.paymentId);
        if (!e || !p || p.kind === 'advance-return' || !a.amountSatang)
            throw Error('Allocation requires an expense and outgoing payment.');
        paidExpenses.set(e.id, total([paidExpenses.get(e.id) || 0, a.amountSatang]));
        usedPayments.set(p.id, total([usedPayments.get(p.id) || 0, a.amountSatang]));
    }
    for (const e of expenses)
        if ((paidExpenses.get(e.id) || 0) > e.payableSatang)
            throw Error('Payments exceed the expense payable.');
    for (const p of payments) {
        if (p.kind === 'advance-return')
            continue;
        const used = usedPayments.get(p.id) || 0, returned = returns.get(p.id) || 0;
        if (total([used, returned]) > p.amountSatang)
            throw Error('An advance cannot be settled or returned twice.');
        if (p.kind === 'expense' && used !== p.amountSatang)
            throw Error('Expense payments must be fully allocated.');
    }
    const actualExpensesSatang = total(expenses.map(e => e.recognisedCostSatang)), committedCostsSatang = total(commitments.filter(c => c.approved).map(c => c.amountSatang)), outstandingCommitmentsSatang = total(commitments.filter(c => c.approved).map(c => Math.max(0, c.amountSatang - (costs.get(c.id) || 0))));
    const grossPaymentsSatang = total(payments.filter(p => p.kind !== 'advance-return').map(p => p.amountSatang)), advanceReturnsSatang = total(payments.filter(p => p.kind === 'advance-return').map(p => p.amountSatang)), totalPaymentsSatang = total([grossPaymentsSatang, -advanceReturnsSatang]), recordedCostExposureSatang = total([actualExpensesSatang, outstandingCommitmentsSatang]);
    return {
        committedCostsSatang, actualExpensesSatang, outstandingCommitmentsSatang, grossPaymentsSatang, advanceReturnsSatang, totalPaymentsSatang, outstandingPaymentsSatang: total(expenses.map(e => e.payableSatang - (paidExpenses.get(e.id) || 0))), unsettledAdvancesSatang: total(payments.filter(p => p.kind === 'advance').map(p => p.amountSatang - (usedPayments.get(p.id) || 0) - (returns.get(p.id) || 0))), remainingBudgetSatang: input.approvedBudgetSatang === null ? null : total([input.approvedBudgetSatang, -recordedCostExposureSatang]), budgetUtilisationPercent: input.approvedBudgetSatang ? 100 * recordedCostExposureSatang / input.approvedBudgetSatang : null, outstandingRevenueSatang: input.contractReceivableSatang === null ? null : Math.max(0, total([input.contractReceivableSatang, -input.receivableSettledSatang])), customerCreditSatang: input.contractReceivableSatang === null ? null : Math.max(0, total([input.receivableSettledSatang, -input.contractReceivableSatang])), cashFlowSatang: total([input.revenueReceivedSatang, -totalPaymentsSatang]), estimatedProfitSatang: input.contractRevenueSatang === null || input.forecastCostSatang === null ? null : total([input.contractRevenueSatang, -input.forecastCostSatang]), actualProfitSatang: !input.costsComplete || input.recognisedRevenueSatang === null || outstandingCommitmentsSatang > 0 ? null : total([input.recognisedRevenueSatang, -actualExpensesSatang])
    };
}
