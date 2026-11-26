/**
 * Society360 - Resident Complaint Management Service
 * Manages grievance tickets, assignments, status progressions,
 * and immutable timeline audit in Complaint_Updates.
 */

const db = require('../database/databaseService');
const auditService = require('./auditService');
const validationService = require('./validationService');

const VALID_STATUSES = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const VALID_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'EMERGENCY'];

class ComplaintService {
  async getComplaints(user) {
    let complaints = await db.getAll('Complaints');

    // Flat isolation: Resident only views complaints for their own flat
    if (user.Role === 'RESIDENT') {
      complaints = complaints.filter(c => c.FlatID === user.FlatID);
    }

    const flats = await db.getAll('Flats');
    const flatMap = new Map(flats.map(f => [f.FlatID, f.FlatNumber]));

    return complaints.map(c => ({
      ...c,
      FlatNumber: flatMap.get(c.FlatID) || c.FlatID
    })).sort((a, b) => new Date(b.CreatedAt || 0) - new Date(a.CreatedAt || 0));
  }

  async getById(complaintId, user) {
    const complaint = await db.getById('Complaints', complaintId);
    if (!complaint) return null;

    // Isolation check
    if (user.Role === 'RESIDENT' && complaint.FlatID !== user.FlatID) {
      throw new Error('Access forbidden to complaints from other flats');
    }

    const updates = await db.find('Complaint_Updates', { ComplaintID: complaintId });
    const flats = await db.getAll('Flats');
    const flatMap = new Map(flats.map(f => [f.FlatID, f.FlatNumber]));

    return {
      ...complaint,
      FlatNumber: flatMap.get(complaint.FlatID) || complaint.FlatID,
      updates: updates.sort((a, b) => new Date(a.UpdateDate || 0) - new Date(b.UpdateDate || 0))
    };
  }

  async create(data, user) {
    if (!data.Category || !data.Description) {
      throw new Error('Category and Description are required');
    }

    const flatId = user.Role === 'RESIDENT' ? user.FlatID : data.FlatID;
    if (!flatId) {
      throw new Error('Destination FlatID is required');
    }

    const priority = VALID_PRIORITIES.includes(String(data.Priority).toUpperCase()) ? String(data.Priority).toUpperCase() : 'MEDIUM';

    const complaint = await db.insert('Complaints', {
      ResidentID: user.ProfileID || user.UserID,
      FlatID: flatId,
      Category: data.Category,
      Description: data.Description.trim(),
      Priority: priority,
      AssignedTo: '',
      Status: 'OPEN',
      ClosedAt: ''
    }, user.UserID);

    // Initial update in Complaint_Updates
    await db.insert('Complaint_Updates', {
      ComplaintID: complaint.ComplaintID,
      UpdatedBy: user.Name || user.UserID,
      UpdateDate: new Date().toISOString(),
      Remarks: 'Complaint ticket created by resident',
      AttachmentID: data.AttachmentID || ''
    }, user.UserID);

    await auditService.logAction({
      userId: user.UserID,
      role: user.Role,
      action: 'CREATE_COMPLAINT',
      module: 'COMPLAINTS',
      recordId: complaint.ComplaintID,
      result: 'SUCCESS',
      details: `Created complaint [${complaint.ComplaintID}] for Flat ${flatId} (${complaint.Category}, Priority: ${priority})`
    });

    return complaint;
  }

  async updateStatus(complaintId, { status, assignedTo, remarks, attachmentId }, user) {
    const complaint = await db.getById('Complaints', complaintId);
    if (!complaint) throw new Error('Complaint not found');

    const nextStatus = status ? status.toUpperCase() : complaint.Status;
    if (!VALID_STATUSES.includes(nextStatus)) {
      throw new Error(`Invalid status: ${nextStatus}. Allowed: ${VALID_STATUSES.join(', ')}`);
    }

    const updates = {
      Status: nextStatus,
      AssignedTo: assignedTo !== undefined ? assignedTo : complaint.AssignedTo
    };

    if (nextStatus === 'CLOSED' && !complaint.ClosedAt) {
      updates.ClosedAt = new Date().toISOString();
    }

    const updatedComplaint = await db.update('Complaints', complaintId, updates, user.UserID);

    // Record timeline update
    await db.insert('Complaint_Updates', {
      ComplaintID: complaintId,
      UpdatedBy: user.Name || user.UserID,
      UpdateDate: new Date().toISOString(),
      Remarks: remarks || `Status changed to ${nextStatus}${assignedTo ? ` (Assigned to: ${assignedTo})` : ''}`,
      AttachmentID: attachmentId || ''
    }, user.UserID);

    await auditService.logAction({
      userId: user.UserID,
      role: user.Role,
      action: 'UPDATE_COMPLAINT',
      module: 'COMPLAINTS',
      recordId: complaintId,
      result: 'SUCCESS',
      details: `Complaint ${complaintId} status updated to ${nextStatus}`
    });

    return updatedComplaint;
  }
}

module.exports = new ComplaintService();
