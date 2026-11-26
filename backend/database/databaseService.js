/**
 * Society360 - Centralized Database Service Layer
 * Supports Google Sheets schema (27 worksheets) with row-level locking,
 * batch read/writes, UUID primary keys, and ISO-8601 timestamps.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const schemas = require('../../config/schemas.json');

const DB_DIR = path.resolve(__dirname, '../../.sheets_db');

class LockManager {
  constructor() {
    this.locks = new Map();
  }

  async acquire(tableName, timeoutMs = 10000) {
    const startTime = Date.now();
    while (this.locks.get(tableName)) {
      if (Date.now() - startTime > timeoutMs) {
        throw new Error(`Lock timeout on table ${tableName}`);
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    this.locks.set(tableName, true);
  }

  release(tableName) {
    this.locks.delete(tableName);
  }
}

const lockManager = new LockManager();

class DatabaseService {
  constructor() {
    this.dbDir = DB_DIR;
    this.schemas = schemas;
    this.ensureDbDir();
  }

  ensureDbDir() {
    if (!fs.existsSync(this.dbDir)) {
      fs.mkdirSync(this.dbDir, { recursive: true });
    }
  }

  getTablePath(tableName) {
    return path.join(this.dbDir, `${tableName}.json`);
  }

  generateUUID(prefix = '') {
    const uuid = crypto.randomUUID();
    return prefix ? `${prefix}_${uuid}` : uuid;
  }

  getTimestamp() {
    return new Date().toISOString();
  }

  initDatabase(force = false) {
    this.ensureDbDir();
    const results = {};

    for (const [tableName, schema] of Object.entries(this.schemas)) {
      const filePath = this.getTablePath(tableName);
      if (!fs.existsSync(filePath) || force) {
        const tableData = {
          tableName,
          primaryKey: schema.primaryKey,
          headers: schema.columns,
          rows: []
        };
        fs.writeFileSync(filePath, JSON.stringify(tableData, null, 2), 'utf8');
        results[tableName] = 'INITIALIZED';
      } else {
        results[tableName] = 'ALREADY_EXISTS';
      }
    }
    return results;
  }

  _readTableRaw(tableName) {
    if (!this.schemas[tableName]) {
      throw new Error(`Unknown table: ${tableName}`);
    }
    const filePath = this.getTablePath(tableName);
    if (!fs.existsSync(filePath)) {
      this.initDatabase();
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  }

  _writeTableRaw(tableName, tableData) {
    const filePath = this.getTablePath(tableName);
    fs.writeFileSync(filePath, JSON.stringify(tableData, null, 2), 'utf8');
  }

  _rowToObject(headers, row) {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] !== undefined ? row[i] : null;
    });
    return obj;
  }

  _objectToRow(headers, obj) {
    return headers.map(h => (obj[h] !== undefined ? obj[h] : ''));
  }

  async getAll(tableName) {
    const tableData = this._readTableRaw(tableName);
    return tableData.rows.map(row => this._rowToObject(tableData.headers, row));
  }

  async getById(tableName, id) {
    const tableData = this._readTableRaw(tableName);
    const pkIndex = tableData.headers.indexOf(tableData.primaryKey);
    const row = tableData.rows.find(r => String(r[pkIndex]) === String(id));
    return row ? this._rowToObject(tableData.headers, row) : null;
  }

  async find(tableName, filterFnOrObj) {
    const all = await this.getAll(tableName);
    if (typeof filterFnOrObj === 'function') {
      return all.filter(filterFnOrObj);
    }
    if (typeof filterFnOrObj === 'object' && filterFnOrObj !== null) {
      return all.filter(item => {
        return Object.entries(filterFnOrObj).every(([key, val]) => String(item[key]) === String(val));
      });
    }
    return all;
  }

  async insert(tableName, record, userId = 'SYSTEM') {
    await lockManager.acquire(tableName);
    try {
      const tableData = this._readTableRaw(tableName);
      const schema = this.schemas[tableName];
      const pk = schema.primaryKey;

      if (!record[pk]) {
        record[pk] = this.generateUUID(tableName.substring(0, 3).toUpperCase());
      }

      const now = this.getTimestamp();
      if (schema.columns.includes('CreatedAt') && !record.CreatedAt) {
        record.CreatedAt = now;
      }
      if (schema.columns.includes('UpdatedAt')) {
        record.UpdatedAt = now;
      }

      const newRow = this._objectToRow(tableData.headers, record);
      tableData.rows.push(newRow);
      this._writeTableRaw(tableName, tableData);

      return this._rowToObject(tableData.headers, newRow);
    } finally {
      lockManager.release(tableName);
    }
  }

  async batchInsert(tableName, records, userId = 'SYSTEM') {
    await lockManager.acquire(tableName);
    try {
      const tableData = this._readTableRaw(tableName);
      const schema = this.schemas[tableName];
      const pk = schema.primaryKey;
      const now = this.getTimestamp();

      const inserted = [];
      for (const record of records) {
        if (!record[pk]) {
          record[pk] = this.generateUUID(tableName.substring(0, 3).toUpperCase());
        }
        if (schema.columns.includes('CreatedAt') && !record.CreatedAt) {
          record.CreatedAt = now;
        }
        if (schema.columns.includes('UpdatedAt')) {
          record.UpdatedAt = now;
        }
        const newRow = this._objectToRow(tableData.headers, record);
        tableData.rows.push(newRow);
        inserted.push(this._rowToObject(tableData.headers, newRow));
      }

      this._writeTableRaw(tableName, tableData);
      return inserted;
    } finally {
      lockManager.release(tableName);
    }
  }

  async update(tableName, id, updates, userId = 'SYSTEM') {
    await lockManager.acquire(tableName);
    try {
      const tableData = this._readTableRaw(tableName);
      const pkIndex = tableData.headers.indexOf(tableData.primaryKey);
      const rowIndex = tableData.rows.findIndex(r => String(r[pkIndex]) === String(id));

      if (rowIndex === -1) {
        return null;
      }

      const currentRow = tableData.rows[rowIndex];
      const currentObj = this._rowToObject(tableData.headers, currentRow);

      // Merge updates
      const updatedObj = { ...currentObj, ...updates };

      if (tableData.headers.includes('UpdatedAt')) {
        updatedObj.UpdatedAt = this.getTimestamp();
      }

      const newRow = this._objectToRow(tableData.headers, updatedObj);
      tableData.rows[rowIndex] = newRow;
      this._writeTableRaw(tableName, tableData);

      return updatedObj;
    } finally {
      lockManager.release(tableName);
    }
  }

  async delete(tableName, id, userId = 'SYSTEM') {
    await lockManager.acquire(tableName);
    try {
      const tableData = this._readTableRaw(tableName);
      const pkIndex = tableData.headers.indexOf(tableData.primaryKey);
      const rowIndex = tableData.rows.findIndex(r => String(r[pkIndex]) === String(id));

      if (rowIndex === -1) {
        return false;
      }

      tableData.rows.splice(rowIndex, 1);
      this._writeTableRaw(tableName, tableData);
      return true;
    } finally {
      lockManager.release(tableName);
    }
  }

  /**
   * Replaces entire table contents with new records under write lock (for disaster restoration)
   */
  async replaceAll(tableName, records = []) {
    await lockManager.acquire(tableName);
    try {
      const tableData = this._readTableRaw(tableName);
      const rows = records.map(r => this._objectToRow(tableData.headers, r));
      tableData.rows = rows;
      this._writeTableRaw(tableName, tableData);
      return rows.length;
    } finally {
      lockManager.release(tableName);
    }
  }

  async getTableStats() {
    const stats = {};
    for (const tableName of Object.keys(this.schemas)) {
      const data = this._readTableRaw(tableName);
      stats[tableName] = {
        rowCount: data.rows.length,
        columnCount: data.headers.length,
        primaryKey: data.primaryKey
      };
    }
    return stats;
  }
}

module.exports = new DatabaseService();
