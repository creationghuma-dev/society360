/**
 * Society360 - Operational Expense Register Service
 * Tracks society operational expenses, payment modes, and category summaries.
 * Strict financial privacy: Residents cannot view detailed expenses.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');

class ExpenseService {
  async getAll(user, { category = '', month = '' } = {}) {
    // Financial privacy check
    if (user.Role === 'RESIDENT' || user.Role === 'GUARD') {
      throw new Error('Access to society expense register is restricted to Committee and Admin');
    }

    let expenses = await db.getAll('Expenses');
    const vendors = await db.getAll('Vendors');
    const vendorMap = new Map(vendors.map(v => [v.VendorID, v.VendorName]));

    let enriched = expenses.map(e => ({
      ...e,
      VendorName: vendorMap.get(e.VendorID) || '—'
    }));

    if (category) {
      enriched = enriched.filter(e => e.Category.toLowerCase() === category.toLowerCase());
    }
    if (month) {
      enriched = enriched.filter(e => e.ExpenseDate && e.ExpenseDate.startsWith(month));
    }

    return enriched.sort((a, b) => new Date(b.ExpenseDate || 0) - new Date(a.ExpenseDate || 0));
  }

  async addExpense(data, adminUser) {
    if (!data.Amount || isNaN(parseFloat(data.Amount))) {
      throw new Error('Valid expense Amount is required');
    }
    if (!data.ExpenseDate || !validationService.isValidDate(data.ExpenseDate)) {
      throw new Error('Valid ExpenseDate is required');
    }

    const record = await db.insert('Expenses', {
      ExpenseDate: data.ExpenseDate,
      Category: data.Category || 'General Maintenance',
      VendorID: data.VendorID || '',
      Description: data.Description ? data.Description.trim() : '',
      Amount: parseFloat(data.Amount),
      PaymentMode: data.PaymentMode || 'NEFT',
      InvoiceID: data.InvoiceID || '',
      ApprovedBy: data.ApprovedBy || adminUser.Name || adminUser.UserID
    }, adminUser.UserID);

    await auditService.logAction({
      userId: adminUser.UserID,
      role: adminUser.Role,
      action: 'ADD_EXPENSE',
      module: 'EXPENSES',
      recordId: record.ExpenseID,
      result: 'SUCCESS',
      details: `Logged expense of Rs. ${record.Amount} for ${record.Category} (${record.PaymentMode})`
    });

    return record;
  }

  async getSummary(user) {
    if (user.Role === 'RESIDENT' || user.Role === 'GUARD') {
      throw new Error('Access restricted');
    }

    const expenses = await db.getAll('Expenses');
    const categoryTotals = {};
    let totalExpenditure = 0;

    for (const e of expenses) {
      const amt = parseFloat(e.Amount) || 0;
      totalExpenditure += amt;
      const cat = e.Category || 'Other';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;
    }

    return {
      totalExpenditure,
      expenseCount: expenses.length,
      categoryTotals
    };
  }
}

module.exports = new ExpenseService();
