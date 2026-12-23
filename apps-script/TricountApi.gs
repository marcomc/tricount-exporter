function exportThreeCountShare_(share, message, attachmentBudget) {
  const rawData = fetchThreeCountRegistry_(share.key);
  const registry = getThreeCountRegistry_(rawData);
  const title = String(registry.title || '').trim();
  if (!title) {
    throw new Error('The Tricount registry has no title.');
  }
  const exportFolder = resolveThreeCountExportFolder_(title, share.key);
  const fileStem = sanitizeThreeCountFileComponent_(title);
  writeThreeCountJsonFile_(exportFolder, 'transactions-' + fileStem + '.json', rawData);
  const metadata = {
    title: title,
    tricount_key: share.key,
    source_url: share.sourceUrl,
    gmail_message_id: message.getId(),
    received_at: message.getDate().toISOString(),
    downloaded_at: new Date().toISOString(),
    attachment_result: { downloaded: 0, failures: [] }
  };
  writeThreeCountJsonFile_(exportFolder, 'tricount-info.json', metadata);

  let attachmentResult;
  try {
    attachmentResult = downloadThreeCountAttachments_(
      registry, exportFolder, attachmentBudget
    );
  } catch (error) {
    attachmentResult = {
      downloaded: 0,
      failures: [{ name: '', error: String(error.message || error) }]
    };
    console.warn('Tricount attachment download failed: ' + attachmentResult.failures[0].error);
  }
  metadata.attachment_result = attachmentResult;
  writeThreeCountJsonFile_(exportFolder, 'tricount-info.json', metadata);
  return {
    title: title,
    folderId: exportFolder.getId(),
    folderUrl: exportFolder.getUrl(),
    attachmentCount: attachmentResult.downloaded,
    attachmentFailures: attachmentResult.failures.length,
    attachmentPending: Boolean(attachmentResult.pending && attachmentResult.pending.length)
  };
}

function resumeThreeCountAttachments_(exported, attachmentBudget, key) {
  const folder = DriveApp.getFolderById(exported.folderId);
  const infoFile = findThreeCountFileByName_(folder, 'tricount-info.json');
  const rawFile = findThreeCountFileByName_(
    folder, 'transactions-' + sanitizeThreeCountFileComponent_(exported.title) + '.json'
  );
  if (!infoFile || !rawFile) {
    throw new Error('The saved export is missing its metadata or registry.');
  }
  const metadata = JSON.parse(infoFile.getBlob().getDataAsString('UTF-8'));
  if (metadata.tricount_key !== key) {
    throw new Error('The saved export belongs to a different Tricount.');
  }
  const previous = metadata.attachment_result;
  if (!previous || !Array.isArray(previous.failures)) {
    throw new Error('The saved export has invalid receipt state.');
  }
  // The metadata may have been written before a prior checkpoint failed.
  if (!Array.isArray(previous.pending)) {
    return Object.assign({}, exported, {
      attachmentCount: Number(previous.downloaded || 0),
      attachmentFailures: previous.failures.length,
      attachmentPending: false
    });
  }
  const raw = JSON.parse(rawFile.getBlob().getDataAsString('UTF-8'));
  const result = downloadThreeCountAttachments_(
    getThreeCountRegistry_(raw), folder, attachmentBudget, previous.pending
  );
  const combined = {
    downloaded: Number(previous.downloaded || 0) + result.downloaded,
    failures: (previous.failures || []).concat(result.failures)
  };
  if (result.pending && result.pending.length) {
    combined.pending = result.pending;
  }
  metadata.attachment_result = combined;
  writeThreeCountJsonFile_(folder, 'tricount-info.json', metadata);
  return Object.assign({}, exported, {
    attachmentCount: combined.downloaded,
    attachmentFailures: combined.failures.length,
    attachmentPending: Boolean(combined.pending)
  });
}

function fetchThreeCountRegistry_(key) {
  const config = getThreeCountCloudRunConfig_();
  const tokenUrl = 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' +
    encodeURIComponent(config.callerServiceAccount) + ':generateIdToken';
  const tokenResponse = fetchThreeCountJson_(tokenUrl, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ audience: config.url, includeEmail: true })
  }, 'obtain Cloud Run identity');
  if (!tokenResponse.token) {
    throw new Error('IAM Credentials did not return an identity token.');
  }
  return fetchThreeCountJson_(config.url + '/v1/registry', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + tokenResponse.token },
    payload: JSON.stringify({ key: key })
  }, 'fetch registry');
}

function fetchThreeCountJson_(url, options, operation) {
  const response = UrlFetchApp.fetch(url, Object.assign({ muteHttpExceptions: true }, options));
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    let detail = '';
    if (operation === 'fetch registry' && response.getResponseCode() === 502) {
      try {
        const diagnostic = JSON.parse(response.getContentText());
        if (diagnostic.error === 'tricount_upstream' &&
          ['authenticate', 'fetch_registry'].indexOf(diagnostic.stage) >= 0 &&
          ['timeout', 'upstream'].indexOf(diagnostic.reason) >= 0) {
          detail = ' ' + diagnostic.stage + ': ' + diagnostic.reason;
          if (Number.isInteger(diagnostic.upstream_status) &&
            diagnostic.upstream_status >= 100 && diagnostic.upstream_status <= 599) {
            detail += ' (upstream HTTP ' + diagnostic.upstream_status + ')';
          }
        }
      } catch (error) {
        // An infrastructure error may not contain JSON.
      }
    }
    throw new Error('Tricount ' + operation + ' failed with HTTP ' +
      response.getResponseCode() + '.' + detail);
  }
  try {
    return JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error('Tricount ' + operation + ' returned invalid JSON.');
  }
}

function sanitizeThreeCountApiError_(value) {
  return String(value).replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/https?:\/\/\S+/gi, '[redacted URL]')
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, '[redacted]').trim().slice(0, 240);
}

function getThreeCountRegistry_(rawData) {
  if (!rawData || !Array.isArray(rawData.Response) || !rawData.Response.length ||
    !rawData.Response[0].Registry) {
    throw new Error('The Tricount registry response has an unexpected shape.');
  }
  return rawData.Response[0].Registry;
}
