function resolveThreeCountExportFolder_(title, key) {
  const root = getThreeCountRootFolder_();
  const baseName = sanitizeThreeCountPathComponent_(title);
  const shortKey = shortThreeCountKey_(key);
  let candidateName = baseName;
  let suffix = 1;
  while (suffix <= 100) {
    const candidates = findThreeCountFoldersByName_(root, candidateName);
    const matching = candidates.find(function (folder) {
      return folderMatchesThreeCountKey_(folder, key);
    });
    if (matching) {
      return matching;
    }
    if (!candidates.length) {
      return root.createFolder(candidateName);
    }
    suffix += 1;
    candidateName = baseName + '-' + shortKey + (suffix === 2 ? '' : '-' + suffix);
  }
  throw new Error('Could not allocate a unique export folder.');
}

function findThreeCountFoldersByName_(root, name) {
  const folders = root.getFoldersByName(name);
  const result = [];
  while (folders.hasNext()) {
    result.push(folders.next());
  }
  return result;
}

function folderMatchesThreeCountKey_(folder, key) {
  const file = findThreeCountFileByName_(folder, 'tricount-info.json');
  if (!file) {
    return false;
  }
  try {
    return JSON.parse(file.getBlob().getDataAsString('UTF-8')).tricount_key === key;
  } catch (error) {
    return false;
  }
}

function writeThreeCountJsonFile_(folder, name, data) {
  const content = JSON.stringify(data, null, 2);
  const existing = findThreeCountFileByName_(folder, name);
  if (existing) {
    existing.setContent(content);
    return existing;
  }
  return folder.createFile(name, content, 'application/json');
}

function findThreeCountFileByName_(folder, name) {
  const files = folder.getFilesByName(name);
  return files.hasNext() ? files.next() : null;
}

function downloadThreeCountAttachments_(registry, exportFolder, attachmentBudget, pendingNames) {
  if (!attachmentBudget || !Number.isInteger(attachmentBudget.remaining) ||
    attachmentBudget.remaining < 0) {
    throw new Error('Attachment download budget is invalid.');
  }
  let downloads = collectThreeCountAttachmentDownloads_(registry);
  if (Array.isArray(pendingNames)) {
    const wanted = new Set(pendingNames);
    downloads = downloads.filter(function (download) { return wanted.has(download.name); });
  }
  const result = { downloaded: 0, failures: [] };
  if (!downloads.length) {
    return result;
  }
  const pending = [];
  let attachmentFolder = null;
  downloads.forEach(function (download) {
    if (!attachmentBudget.remaining ||
      (attachmentBudget.deadline && Date.now() >= attachmentBudget.deadline)) {
      pending.push(download.name);
      return;
    }
    attachmentBudget.remaining -= 1;
    try {
      if (!attachmentFolder) {
        attachmentFolder = getOrCreateThreeCountChildFolder_(
          exportFolder,
          'Attachments ' + sanitizeThreeCountPathComponent_(String(registry.title || 'tricount'))
        );
      }
      const response = UrlFetchApp.fetch(download.url, { muteHttpExceptions: true });
      if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
        throw new Error('HTTP ' + response.getResponseCode());
      }
      const previous = attachmentFolder.getFilesByName(download.name);
      const oldFiles = [];
      while (previous.hasNext()) {
        oldFiles.push(previous.next());
      }
      attachmentFolder.createFile(response.getBlob().setName(download.name));
      oldFiles.forEach(function (file) { file.setTrashed(true); });
      result.downloaded += 1;
    } catch (error) {
      // A failed receipt is recorded without invalidating the raw export.
      result.failures.push({ name: download.name, error: String(error.message || error) });
    }
  });
  if (pending.length) {
    result.pending = pending;
  }
  return result;
}

function collectThreeCountAttachmentDownloads_(registry) {
  const entries = Array.isArray(registry.all_registry_entry) ? registry.all_registry_entry : [];
  const downloads = [];
  const seen = new Set();
  entries.forEach(function (entry) {
    const transaction = entry && entry.RegistryEntry;
    const attachments = transaction && Array.isArray(transaction.attachment) ? transaction.attachment : [];
    attachments.forEach(function (attachment) {
      const url = attachment && attachment.urls && attachment.urls[0] && attachment.urls[0].url;
      if (!url || typeof url !== 'string' || !url.startsWith('https://') || seen.has(url)) {
        return;
      }
      seen.add(url);
      // A URL-derived identity keeps reordered attachments from replacing one another.
      const identity = getThreeCountProcessedRecordKey_(url);
      downloads.push({ name: 'receipt_' + identity + getThreeCountUrlExtension_(url), url: url });
    });
  });
  return downloads;
}

function getOrCreateThreeCountChildFolder_(parent, name) {
  const folders = parent.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : parent.createFolder(name);
}

function sanitizeThreeCountPathComponent_(value) {
  const sanitized = String(value || '').trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return sanitized || 'tricount';
}

function sanitizeThreeCountFileComponent_(value) {
  const sanitized = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return sanitized || 'tricount';
}

function shortThreeCountKey_(key) {
  return sanitizeThreeCountPathComponent_(key).slice(-6) || 'shared';
}

function getThreeCountUrlExtension_(url) {
  const base = String(url || '').split('?')[0];
  const match = base.match(/(\.[A-Za-z0-9]{1,10})$/);
  return match ? match[1].toLowerCase() : '.file';
}
