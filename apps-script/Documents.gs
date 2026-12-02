/**
 * Documents.gs — Drive links with visibility.
 * The dashboard never proxies file content. Visibility here controls whether a
 * link is returned to an external viewer; Drive sharing must be verified
 * separately (see verifyDriveLinks_).
 */

function apiSaveDocument(input) {
  try {
    var session = requireCapability_('document.manage');
    var payload = input || {};
    var entityType = assertEnum_(payload.EntityType || 'COLLABORATION', ['COLLABORATION', 'ACTIVITY'], 'Entity type');
    var entityID = assertText_(payload.EntityID, 'Entity', 80);

    if (entityType === 'COLLABORATION' && !getObjectById_('collaborations', entityID)) throw new Error('Collaboration not found.');
    if (entityType === 'ACTIVITY' && !getObjectById_('activities', entityID)) throw new Error('Activity not found.');

    var ctx = permissionContext_();
    if (entityType === 'COLLABORATION') {
      if (!Perm.visibleCollaborationIDs(session, ctx).has(entityID)) throw new Error('Not permitted.');
    } else {
      var activity = getObjectById_('activities', entityID);
      if (!Perm.canEditActivity(session, activity, ctx)) throw new Error('Not permitted.');
    }

    return withLock_(function () {
      var record = {
        DocumentID: newId_('DOC'),
        EntityType: entityType,
        EntityID: entityID,
        DocumentTitle: assertText_(payload.DocumentTitle, 'Document title', 300),
        DocumentCategory: optionalEnum_(payload.DocumentCategory, CONFIG.DOCUMENT_CATEGORIES, 'Document category') || 'OTHER',
        DriveFileID: optionalText_(payload.DriveFileID, 200),
        DocumentURL: optionalUrl_(payload.DocumentURL, 'Document URL'),
        Visibility: payload.Visibility === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
        UploadedBy: session.userID,
        UploadedAt: nowIso_()
      };
      if (!record.DocumentURL) throw new Error('Document URL is required.');
      appendObject_('documents', record);
      audit_(session, 'DOCUMENT_ADD', 'DOCUMENT', record.DocumentID, null,
        { title: record.DocumentTitle, visibility: record.Visibility, entity: entityID });
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ record: record, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}

/**
 * Super-admin diagnostic: reports Drive sharing state for every stored file ID
 * that the caller can see. Run from the editor, not from the web app.
 */
function verifyDriveLinks_() {
  var output = [];
  readObjects_('documents').forEach(function (doc) {
    if (!doc.DriveFileID) {
      output.push({ document: doc.DocumentTitle, fileId: null, status: 'no file id' });
      return;
    }
    try {
      var file = DriveApp.getFileById(doc.DriveFileID);
      var access = file.getSharingAccess();
      var permission = file.getSharingPermission();
      output.push({
        document: doc.DocumentTitle,
        fileId: doc.DriveFileID,
        visibility: doc.Visibility,
        sharingAccess: String(access),
        sharingPermission: String(permission),
        warning: doc.Visibility === 'EXTERNAL' && String(access) === 'PRIVATE'
          ? 'Marked externally shareable but the Drive file is private.'
          : null
      });
    } catch (err) {
      output.push({ document: doc.DocumentTitle, fileId: doc.DriveFileID, status: 'inaccessible: ' + err.message });
    }
  });
  console.log(JSON.stringify(output, null, 2));
  return output;
}
