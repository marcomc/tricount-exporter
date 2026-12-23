// The installer supplies this non-secret fallback in its private source copy.
const THREE_COUNT_DEPLOYMENT_CLOUD_RUN_FALLBACK = null;

const THREE_COUNT_CONFIG = Object.freeze({
  APP_VERSION: '1.0.0',
  DAILY_HANDLER: 'runDailyThreeCountExporter',
  DEFAULT_MAX_SHARE_URLS_PER_RUN: 100,
  MAX_RUNTIME_MS: 280000,
  PROPERTY_KEYS: Object.freeze({
    AUTOMATION_CONFIG_JSON: 'AUTOMATION_CONFIG_JSON',
    DRIVE_ROOT_FOLDER_ID: 'DRIVE_ROOT_FOLDER_ID',
    INSTALLER_COMPLETED_AT: 'INSTALLER_COMPLETED_AT',
    PROCESSED_RECORDS_MANIFEST_JSON: 'PROCESSED_RECORDS_MANIFEST_JSON',
    PROCESSED_RECORDS_JSON: 'PROCESSED_RECORDS_JSON',
    PROCESSED_RECORDS_SHARD_PREFIX: 'PROCESSED_RECORDS_V2_',
    LAST_FAILURE_NOTIFICATION: 'LAST_FAILURE_NOTIFICATION',
    CLOUD_RUN_CONFIG: 'CLOUD_RUN_CONFIG'
  })
});

function getThreeCountSetupStatus() {
  const properties = PropertiesService.getScriptProperties();
  const triggerStatus = getThreeCountTriggerStatus_();
  return {
    applicationVersion: THREE_COUNT_CONFIG.APP_VERSION,
    configured: Boolean(properties.getProperty(THREE_COUNT_CONFIG.PROPERTY_KEYS.AUTOMATION_CONFIG_JSON)),
    driveRootConfigured: Boolean(properties.getProperty(THREE_COUNT_CONFIG.PROPERTY_KEYS.DRIVE_ROOT_FOLDER_ID)),
    cloudRunConfigured: Boolean(properties.getProperty(THREE_COUNT_CONFIG.PROPERTY_KEYS.CLOUD_RUN_CONFIG)),
    triggerCounts: triggerStatus.triggerCounts,
    missingTriggerHandlers: triggerStatus.missingTriggerHandlers,
    duplicateTriggerHandlers: triggerStatus.duplicateTriggerHandlers
  };
}

function getThreeCountConfig_() {
  const properties = PropertiesService.getScriptProperties();
  const raw = properties.getProperty(
    THREE_COUNT_CONFIG.PROPERTY_KEYS.AUTOMATION_CONFIG_JSON
  );
  if (!raw) {
    throw new Error('Tricount-Exporter has not been configured.');
  }
  let config;
  try {
    config = JSON.parse(raw);
  } catch (error) {
    throw new Error('AUTOMATION_CONFIG_JSON is invalid: ' + error.message);
  }
  const requiresMigration = !Object.prototype.hasOwnProperty.call(
    config, 'max_share_urls_per_run'
  );
  if (requiresMigration) {
    config.max_share_urls_per_run =
      THREE_COUNT_CONFIG.DEFAULT_MAX_SHARE_URLS_PER_RUN;
  }
  validateThreeCountConfig_(config);
  if (requiresMigration) {
    properties.setProperty(
      THREE_COUNT_CONFIG.PROPERTY_KEYS.AUTOMATION_CONFIG_JSON,
      JSON.stringify(config)
    );
  }
  return config;
}

function validateThreeCountConfig_(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('Automation configuration must be an object.');
  }
  ['time_zone', 'gmail_query', 'drive_folder_name'].forEach(function (key) {
    if (!String(config[key] || '').trim()) {
      throw new Error('Automation configuration requires ' + key + '.');
    }
  });
  [
    'run_interval_hours', 'lookback_days', 'max_messages_per_run',
    'max_share_urls_per_run', 'max_attachments_per_run'
  ]
    .forEach(function (key) {
      if (!Number.isInteger(config[key]) || config[key] < 1) {
        throw new Error('Automation configuration requires a positive integer ' + key + '.');
      }
    });
  if (config.run_interval_hours > 23 || config.max_messages_per_run > 500 ||
    config.max_share_urls_per_run > 500 ||
    config.max_attachments_per_run > 500) {
    throw new Error('Automation configuration exceeds the supported bounds.');
  }
  ['archive_processed_threads', 'send_success_notification'].forEach(function (key) {
    if (typeof config[key] !== 'boolean') {
      throw new Error('Automation configuration requires boolean ' + key + '.');
    }
  });
  if (typeof config.notification_email !== 'string') {
    throw new Error('Automation configuration requires string notification_email.');
  }
  const outputFolderUrl = String(config.drive_output_folder_url || '').trim();
  if (outputFolderUrl) {
    extractThreeCountDriveFolderId_(outputFolderUrl);
  }
}

function getThreeCountRootFolder_() {
  const folderId = PropertiesService.getScriptProperties().getProperty(
    THREE_COUNT_CONFIG.PROPERTY_KEYS.DRIVE_ROOT_FOLDER_ID
  );
  if (!folderId) {
    throw new Error('DRIVE_ROOT_FOLDER_ID is not configured.');
  }
  return DriveApp.getFolderById(folderId);
}

function validateThreeCountCloudRunConfig_(config) {
  if (!config || typeof config !== 'object' ||
    !/^https:\/\/[a-z0-9][a-z0-9.-]*\.run\.app$/.test(String(config.url || '')) ||
    !/^[a-z][a-z0-9-]*@[a-z][a-z0-9-]*\.iam\.gserviceaccount\.com$/
      .test(String(config.callerServiceAccount || ''))) {
    throw new Error('A Cloud Run URL and caller service account are required.');
  }
  return config;
}

function getThreeCountCloudRunConfig_() {
  const raw = PropertiesService.getScriptProperties().getProperty(
    THREE_COUNT_CONFIG.PROPERTY_KEYS.CLOUD_RUN_CONFIG
  );
  if (!raw) {
    return validateThreeCountCloudRunConfig_(THREE_COUNT_DEPLOYMENT_CLOUD_RUN_FALLBACK);
  }
  return validateThreeCountCloudRunConfig_(JSON.parse(raw));
}

function assertThreeCountConfiguration_() {
  getThreeCountConfig_();
  getThreeCountRootFolder_();
  getThreeCountCloudRunConfig_();
}
