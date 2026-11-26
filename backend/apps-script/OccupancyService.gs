/**
 * Society360 - Occupancy & Tenant Management (Google Apps Script)
 * Manages tenancies, resident profiles, tenant changes, and agreement expiries.
 */

function getActiveOccupancyForFlat(flatId) {
  var allOccs = readAllRecords("Occupancies");
  var active = allOccs.filter(function(o) { return o.FlatID === flatId && o.Status === "ACTIVE"; });
  if (active.length === 0) return null;

  var occ = active[0];
  var allRes = readAllRecords("Residents");
  var residents = allRes.filter(function(r) { return r.OccupancyID === occ.OccupancyID; });

  return {
    occupancy: occ,
    residents: residents
  };
}

function getExpiringRentalAgreements(daysThreshold) {
  var allOccs = readAllRecords("Occupancies");
  var active = allOccs.filter(function(o) { return o.Status === "ACTIVE" && o.AgreementEndDate; });
  var today = new Date();
  today.setHours(0, 0, 0, 0);

  var results = [];
  for (var i = 0; i < active.length; i++) {
    var occ = active[i];
    var exp = new Date(occ.AgreementEndDate);
    exp.setHours(0, 0, 0, 0);
    var diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays <= (daysThreshold || 90)) {
      results.push({
        OccupancyID: occ.OccupancyID,
        FlatID: occ.FlatID,
        AgreementEndDate: occ.AgreementEndDate,
        DaysRemaining: diffDays
      });
    }
  }
  return results;
}
