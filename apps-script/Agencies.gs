/**
 * Agencies.gs — agency master data.
 * AgencyID is the permanent relational key; renaming an institution never
 * touches collaborations, activities or reports.
 */

function apiSaveAgency(input) {
  try {
    var session = requireCapability_('agency.manage');
    var payload = input || {};
    return withLock_(function () {
      var existing = payload.AgencyID ? getObjectById_('agencies', payload.AgencyID) : null;
      if (payload.AgencyID && !existing) throw new Error('Agency not found.');

      var name = assertText_(payload.AgencyName, 'Agency name', 200);
      var record = {
        AgencyID: existing ? existing.AgencyID : newId_('AGY'),
        AgencyName: name,
        ShortName: optionalText_(payload.ShortName, 40),
        AgencyType: assertEnum_(payload.AgencyType || 'UNIVERSITY', CONFIG.AGENCY_TYPES, 'Agency type'),
        Country: optionalText_(payload.Country, 80),
        City: optionalText_(payload.City, 80),
        Website: optionalUrl_(payload.Website, 'Website'),
        LogoURL: optionalUrl_(payload.LogoURL, 'Logo URL'),
        ContactPerson: optionalText_(payload.ContactPerson, 200),
        ContactEmail: payload.ContactEmail ? assertEmail_(payload.ContactEmail, 'Contact email') : null,
        Description: optionalText_(payload.Description, 2000),
        Status: payload.Status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
        CreatedAt: existing ? existing.CreatedAt : nowIso_(),
        UpdatedAt: nowIso_(),
        Version: existing ? Number(existing.Version || 1) + 1 : 1
      };

      if (existing) {
        if (payload.Version !== undefined && payload.Version !== null && Number(payload.Version) !== Number(existing.Version || 1)) {
          throw new Error('This agency was updated by another user. Reload and try again.');
        }
        updateObject_('agencies', record.AgencyID, record);
        audit_(session, 'AGENCY_UPDATE', 'AGENCY', record.AgencyID,
          { name: existing.AgencyName, type: existing.AgencyType, country: existing.Country, status: existing.Status },
          { name: record.AgencyName, type: record.AgencyType, country: record.Country, status: record.Status });
      } else {
        appendObject_('agencies', record);
        audit_(session, 'AGENCY_CREATE', 'AGENCY', record.AgencyID, null, { name: record.AgencyName, country: record.Country });
      }

      var revision = bumpRevisionUnlocked_(session);
      return ok_({ record: record, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}

function apiArchiveAgency(agencyID) {
  try {
    var session = requireCapability_('agency.manage');
    if (!agencyID) throw new Error('Agency is required.');
    return withLock_(function () {
      var existing = getObjectById_('agencies', agencyID);
      if (!existing) throw new Error('Agency not found.');
      var nextStatus = (existing.Status || 'ACTIVE') === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
      var updated = updateObject_('agencies', agencyID, {
        Status: nextStatus,
        UpdatedAt: nowIso_(),
        Version: Number(existing.Version || 1) + 1
      });
      audit_(session, 'AGENCY_STATUS', 'AGENCY', agencyID, { status: existing.Status }, { status: nextStatus });
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ record: updated, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}


/**
 * Faculty / centre master records. FacultyID is permanent; the code is unique
 * and used only for display and matching.
 */
function apiSaveFaculty(input) {
  try {
    var session = requireCapability_('agency.manage');
    var payload = input || {};
    var existing = payload.FacultyID ? getObjectById_('faculties', payload.FacultyID) : null;
    if (payload.FacultyID && !existing) throw new Error('Faculty not found.');

    var code = assertText_(payload.FacultyCode, 'Faculty code', 20).toUpperCase();
    var duplicate = readObjects_('faculties').filter(function (f) {
      return String(f.FacultyCode || '').toUpperCase() === code && (!existing || f.FacultyID !== existing.FacultyID);
    });
    if (duplicate.length) throw new Error('That faculty code is already in use.');

    return withLock_(function () {
      var record = {
        FacultyID: existing ? existing.FacultyID : newId_('FAC'),
        FacultyCode: code,
        FacultyName: assertText_(payload.FacultyName, 'Faculty name', 200),
        ContactEmail: payload.ContactEmail ? assertEmail_(payload.ContactEmail, 'Contact email') : null,
        Status: payload.Status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'
      };
      if (existing) {
        updateObject_('faculties', record.FacultyID, record);
        audit_(session, 'FACULTY_UPDATE', 'FACULTY', record.FacultyID,
          { code: existing.FacultyCode, name: existing.FacultyName }, { code: record.FacultyCode, name: record.FacultyName });
      } else {
        appendObject_('faculties', record);
        audit_(session, 'FACULTY_CREATE', 'FACULTY', record.FacultyID, null, { code: record.FacultyCode, name: record.FacultyName });
      }
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ record: record, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}
