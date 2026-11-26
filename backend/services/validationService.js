/**
 * Society360 - Validation & API Response Normalization Service
 */

class ValidationService {
  /**
   * Generates standard Success API Response
   */
  successResponse(data = {}, message = 'Operation completed', requestId = null) {
    return {
      success: true,
      message,
      data,
      requestId: requestId || `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    };
  }

  /**
   * Generates standard Failure API Response
   */
  errorResponse(message = 'Operation could not be completed', errorCode = 'VALIDATION_ERROR', requestId = null) {
    return {
      success: false,
      message,
      errorCode,
      requestId: requestId || `err_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    };
  }

  isValidMobile(mobile) {
    if (!mobile) return false;
    const clean = String(mobile).replace(/[\s\-\+]/g, '');
    return /^\d{10,13}$/.test(clean);
  }

  isValidEmail(email) {
    if (!email) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
  }

  isValidDate(dateString) {
    if (!dateString) return false;
    const date = new Date(dateString);
    return !isNaN(date.getTime());
  }

  validateRequiredFields(obj, requiredFields) {
    const missing = [];
    for (const field of requiredFields) {
      if (obj[field] === undefined || obj[field] === null || String(obj[field]).trim() === '') {
        missing.push(field);
      }
    }
    return missing;
  }

  /**
   * Prevents spreadsheet formula injection by prefixing '=', '+', '-', '@' with a single quote
   */
  sanitizeFormulaInput(value) {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (['=', '+', '-', '@'].some(char => trimmed.startsWith(char))) {
      return `'${value}`;
    }
    return value;
  }
}

module.exports = new ValidationService();
