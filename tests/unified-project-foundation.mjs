import assert from 'node:assert/strict';
import { initialCategoryCatalog, changeCategoryCatalog, resolveProjectCategory, projectSections } from '../lib/projects/category-catalog';
import { projectFinancialSummary } from '../lib/projects/financial-summary';
const admin = {
    email: 'admin@example.invalid', role: 'Admin'
}, initial = initialCategoryCatalog();
assert.equal(initial.categories.length, 8);
assert.equal(resolveProjectCategory('Marketing Project', undefined, initial).category.id, 'marketing');
assert.equal(resolveProjectCategory('Project', undefined, initial).state, 'needs-classification');
assert.equal(resolveProjectCategory('Join Tour', undefined, initial).state, 'related-program');
const rename = {
    requestId: 'category-rename-1', expectedRevision: 0, action: 'rename', id: 'marketing', name: 'Marketing & Brand'
};
const renamed = changeCategoryCatalog(initial, rename, admin);
assert.equal(resolveProjectCategory('Marketing Project', undefined, renamed).category.name, 'Marketing & Brand');
assert.equal(initial.categories[0].name, 'Marketing Project');
assert.equal(changeCategoryCatalog(renamed, rename, admin), renamed);
assert.throws(() => changeCategoryCatalog(initial, rename, {
    ...admin, role: 'Staff'
}), /Owner or Admin/);
assert.throws(() => changeCategoryCatalog(renamed, {
    ...rename, name: 'Changed retry'
}, admin), /unchanged/);
assert.throws(() => changeCategoryCatalog(renamed, {
    ...rename, requestId: 'stale-category-1'
}, admin), /Refresh/);
const added = changeCategoryCatalog(renamed, {
    action: 'add', id: 'special-program', name: 'Special Program', expectedRevision: 1, requestId: 'category-add-1'
}, admin);
const archived = changeCategoryCatalog(added, {
    action: 'archive', id: 'marketing', archived: true, expectedRevision: 2, requestId: 'category-archive-1'
}, admin);
assert(resolveProjectCategory('Marketing Project', undefined, archived).category.archived, 'archiving retains references');
const reversed = changeCategoryCatalog(archived, {
    action: 'reorder', ids: archived.categories.map(c => c.id).reverse(), expectedRevision: 3, requestId: 'category-order-1'
}, admin);
assert.equal(reversed.categories[0].id, 'special-program');
assert.throws(() => changeCategoryCatalog(initial, {
    action: 'reorder', ids: ['marketing'], expectedRevision: 0, requestId: 'invalid-order-1'
}, admin), /every category/);
assert.deepEqual(projectSections(['tasks']), ['overview', 'tasks', 'history']);
assert.throws(() => projectSections(['unknown']), /Unknown/);
const base = {
    approvedBudgetSatang: 200000, contractReceivableSatang: 300000, contractRevenueSatang: 280000, revenueReceivedSatang: 100000, receivableSettledSatang: 110000, recognisedRevenueSatang: null, forecastCostSatang: 180000, costsComplete: false, commitments: [{
            id: 'C1', amountSatang: 100000, approved: true
        }], expenses: [{
            id: 'E1', sourceRef: 'synthetic:claim:1', commitmentId: 'C1', recognisedCostSatang: 60000, payableSatang: 60000
        }], payments: [], allocations: []
};
let summary = projectFinancialSummary(base);
assert.equal(summary.actualExpensesSatang, 60000);
assert.equal(summary.outstandingCommitmentsSatang, 40000);
assert.equal(summary.remainingBudgetSatang, 100000);
assert.equal(summary.budgetUtilisationPercent, 50);
assert.equal(summary.outstandingRevenueSatang, 190000);
assert.equal(summary.estimatedProfitSatang, 100000);
assert.equal(summary.actualProfitSatang, null);
const advanced = {
    ...base, payments: [{
            id: 'P1', sourceRef: 'synthetic:advance:1', kind: 'advance', amountSatang: 80000
        }]
};
summary = projectFinancialSummary(advanced);
assert.equal(summary.totalPaymentsSatang, 80000);
assert.equal(summary.actualExpensesSatang, 60000);
assert.equal(summary.outstandingPaymentsSatang, 60000);
assert.equal(summary.unsettledAdvancesSatang, 80000);
const settled = {
    ...advanced, allocations: [{
            id: 'A1', expenseId: 'E1', paymentId: 'P1', amountSatang: 60000
        }]
};
summary = projectFinancialSummary(settled);
assert.equal(summary.totalPaymentsSatang, 80000, 'settlement is not another payment');
assert.equal(summary.actualExpensesSatang, 60000, 'settlement does not duplicate cost');
assert.equal(summary.outstandingPaymentsSatang, 0);
assert.equal(summary.unsettledAdvancesSatang, 20000);
const returned = {
    ...settled, payments: [...settled.payments, {
            id: 'R1', sourceRef: 'synthetic:return:1', kind: 'advance-return', amountSatang: 20000, refundOf: 'P1'
        }]
};
summary = projectFinancialSummary(returned);
assert.equal(summary.totalPaymentsSatang, 60000);
assert.equal(summary.unsettledAdvancesSatang, 0);
assert.equal(summary.actualExpensesSatang, 60000, 'unused advance return is not expense reversal');
assert.equal(summary.cashFlowSatang, 40000);
const installments = {
    ...base, payments: [{
            id: 'P2', sourceRef: 'synthetic:deposit', kind: 'expense', amountSatang: 20000
        }, {
            id: 'P3', sourceRef: 'synthetic:balance', kind: 'expense', amountSatang: 15000
        }], allocations: [{
            id: 'A2', paymentId: 'P2', expenseId: 'E1', amountSatang: 20000
        }, {
            id: 'A3', paymentId: 'P3', expenseId: 'E1', amountSatang: 15000
        }]
};
summary = projectFinancialSummary(installments);
assert.equal(summary.totalPaymentsSatang, 35000);
assert.equal(summary.outstandingPaymentsSatang, 25000);
assert.equal(summary.actualExpensesSatang, 60000, 'installments and reimbursement allocations do not create another expense');
assert.throws(() => projectFinancialSummary({
    ...returned, allocations: [...returned.allocations, {
            id: 'A4', paymentId: 'P1', expenseId: 'E1', amountSatang: 1
        }]
}), /exceed/);
assert.throws(() => projectFinancialSummary({
    ...returned, payments: [...returned.payments, {
            id: 'R2', sourceRef: 'synthetic:return:2', kind: 'advance-return', refundOf: 'P1', amountSatang: 1
        }]
}), /twice/);
assert.throws(() => projectFinancialSummary({
    ...base, expenses: [base.expenses[0], {
            ...base.expenses[0], id: 'E2'
        }]
}), /expense source/);
assert.throws(() => projectFinancialSummary({
    ...installments, payments: [...installments.payments, installments.payments[0]]
}), /payment ID/);
assert.throws(() => projectFinancialSummary({
    ...base, approvedBudgetSatang: 1.5
}), /whole satang/);
const noBudget = projectFinancialSummary({
    ...base, approvedBudgetSatang: null, forecastCostSatang: null
});
assert.equal(noBudget.remainingBudgetSatang, null);
assert.equal(noBudget.budgetUtilisationPercent, null);
assert.equal(noBudget.estimatedProfitSatang, null);
const complete = projectFinancialSummary({
    ...base, costsComplete: true, recognisedRevenueSatang: 280000, commitments: [{
            id: 'C1', amountSatang: 60000, approved: true
        }]
});
assert.equal(complete.actualProfitSatang, 220000);
assert.notEqual(complete.actualProfitSatang, complete.cashFlowSatang);
assert.equal(projectFinancialSummary({
    ...base, receivableSettledSatang: 310000
}).customerCreditSatang, 10000);
assert.equal(projectFinancialSummary({
    ...base, receivableSettledSatang: 310000
}).outstandingRevenueSatang, 0);
console.log('PASS staged category configuration, immutable legacy references, role/CAS/replay, optional sections, commitments, cash versus profit, installments, advance settlement/returns and duplicate prevention. Synthetic values only.');
const { previewProjectMigration } = await import('../lib/projects/migration-preview');
const projectRows = [{
        id: 'demo-1', name: 'Synthetic marketing', type: 'Marketing Project', revision: 4
    }, {
        id: 'demo-2', name: 'Repeated name', type: 'Project', revision: 2
    }, {
        id: 'demo-3', name: 'Repeated name', type: 'Campaign', revision: 3
    }];
const legacyLinks = [{
        id: 'content-1', projectReference: 'Synthetic marketing'
    }, {
        id: 'content-2', projectReference: 'Repeated name'
    }, {
        id: 'content-3', projectReference: 'Missing'
    }, {
        id: 'content-4', projectReference: 'demo-2'
    }, {
        id: 'content-5', projectReference: ''
    }];
const before = JSON.stringify({
    projectRows, legacyLinks
});
const preview = previewProjectMigration(projectRows, legacyLinks);
assert.equal(preview.mode, 'preview-only');
assert.equal(preview.requiresApproval, true);
assert.equal(preview.projects[0].proposedCategoryId, 'marketing');
assert.equal(preview.projects[0].expectedRevision, 4);
assert.equal(preview.projects[1].proposedCategoryId, null);
assert.deepEqual(preview.links.map(link => link.state), ['resolved', 'ambiguous', 'unresolved', 'resolved', 'unassigned']);
assert.equal(preview.links[0].projectReference, 'Synthetic marketing');
assert.equal(preview.links[0].proposedProjectId, 'demo-1');
assert.equal(JSON.stringify({
    projectRows, legacyLinks
}), before);
assert.throws(() => previewProjectMigration([...projectRows, projectRows[0]], []), /unique/);
assert.throws(() => previewProjectMigration(projectRows, [legacyLinks[0], legacyLinks[0]]), /unique/);
const collision = previewProjectMigration([{
        id: 'demo-1', name: 'Other', type: 'Project', revision: 0
    }, {
        id: 'demo-2', name: 'demo-1', type: 'Project', revision: 0
    }], [{
        id: 'content-1', projectReference: 'demo-1'
    }]);
assert.equal(collision.links[0].state, 'ambiguous', 'ID versus name collision requires review');
console.log('PASS read-only migration preview preserves IDs/revisions/source references, rejects duplicates and holds ambiguous/unresolved links for review.');
