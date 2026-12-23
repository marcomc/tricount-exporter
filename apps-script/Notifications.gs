function sendThreeCountSuccessNotification_(message, share, exported, config) {
  if (!config.send_success_notification) {
    return 'disabled';
  }
  try {
    const recipient = String(config.notification_email || '').trim();
    if (!recipient) {
      return 'not-sent:no-recipient';
    }
    const title = normalizeThreeCountNotificationText_(exported.title);
    const folderUrl = normalizeThreeCountNotificationText_(exported.folderUrl);
    const sourceUrl = normalizeThreeCountNotificationText_(share.sourceUrl);
    const messageUrl = normalizeThreeCountNotificationText_(getThreeCountGmailMessageUrl_(message));
    MailApp.sendEmail({
      to: recipient,
      subject: '[Tricount-Exporter] Exported: ' + title,
      body: [
        'Tricount exported successfully.',
        '',
        'Title: ' + title,
        'Export folder: ' + folderUrl,
        'Tricount URL: ' + sourceUrl,
        'Source Gmail message: ' + messageUrl,
        'Attachments downloaded: ' + exported.attachmentCount,
        'Attachment failures: ' + exported.attachmentFailures
      ].join('\n')
    });
    return 'sent';
  } catch (error) {
    console.warn('Tricount success notification failed: ' + String(error.message || error));
    return 'not-sent:' + String(error.message || error);
  }
}

function normalizeThreeCountNotificationText_(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
}

function sendThreeCountFailureNotification_(errors, config) {
  const properties = PropertiesService.getScriptProperties();
  const propertyKey = THREE_COUNT_CONFIG.PROPERTY_KEYS.LAST_FAILURE_NOTIFICATION;
  if (!errors.length) {
    properties.deleteProperty(propertyKey);
    return 'no-errors';
  }
  const recipient = String(config.notification_email || '').trim();
  if (!recipient) {
    return 'not-sent:no-recipient';
  }
  try {
    const details = errors.map(function (entry) {
      return sanitizeThreeCountApiError_(entry.error);
    }).sort();
    const identity = errors.map(function (entry) {
      return JSON.stringify([entry.recordId || '', entry.threadId || '', entry.error]);
    }).sort();
    const fingerprint = getThreeCountProcessedRecordKey_(JSON.stringify(identity));
    if (properties.getProperty(propertyKey) === fingerprint) {
      return 'already-sent';
    }
    MailApp.sendEmail({
      to: recipient,
      subject: '[Tricount-Exporter] Export failed',
      body: ['One or more exports failed. The next run will retry.', ''].concat(details).join('\n')
    });
    properties.setProperty(propertyKey, fingerprint);
    return 'sent';
  } catch (error) {
    console.warn('Tricount failure notification failed.');
    return 'not-sent';
  }
}
