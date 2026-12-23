'use strict';

const fs = require('node:fs');
const [source, config] = process.argv.slice(2);
const marker = 'const THREE_COUNT_DEPLOYMENT_CLOUD_RUN_FALLBACK = null;';
const text = fs.readFileSync(source, 'utf8');
if (!text.includes(marker)) throw new Error('Cloud Run fallback marker missing');
const value = JSON.parse(fs.readFileSync(config, 'utf8'));
const fallback = { url: value.url, callerServiceAccount: value.callerServiceAccount };
fs.writeFileSync(source, text.replace(marker,
  'const THREE_COUNT_DEPLOYMENT_CLOUD_RUN_FALLBACK = ' + JSON.stringify(fallback) + ';'));
