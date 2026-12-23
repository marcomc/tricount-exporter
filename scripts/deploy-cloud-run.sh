#!/usr/bin/env bash
set -euo pipefail

project="${1:?Usage: deploy-cloud-run.sh PROJECT REGION APPS_SCRIPT_OWNER_EMAIL}"
region="${2:?Usage: deploy-cloud-run.sh PROJECT REGION APPS_SCRIPT_OWNER_EMAIL}"
owner="${3:?Usage: deploy-cloud-run.sh PROJECT REGION APPS_SCRIPT_OWNER_EMAIL}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
service='tricount-exporter'
runtime_account="tricount-runtime@${project}.iam.gserviceaccount.com"
caller_account="tricount-script@${project}.iam.gserviceaccount.com"
build_account="tricount-build@${project}.iam.gserviceaccount.com"
active_account="$(gcloud auth list --filter=status:ACTIVE --format='value(account)')"

[[ "${active_account}" == "${owner}" ]] || {
  printf '%s\n' 'The active gcloud account must match the Apps Script owner.' >&2
  exit 1
}
billing_enabled="$(gcloud billing projects describe "${project}" --format='value(billingEnabled)')"
[[ "${billing_enabled}" == 'True' || "${billing_enabled}" == 'true' ]] || {
  printf '%s\n' 'Billing is not enabled for the selected project. Link an approved billing account first.' >&2
  exit 1
}

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  iam.googleapis.com iamcredentials.googleapis.com --project="${project}" --quiet

for account in tricount-runtime tricount-script tricount-build; do
  if ! gcloud iam service-accounts describe "${account}@${project}.iam.gserviceaccount.com" \
    --project="${project}" >/dev/null 2>&1; then
    gcloud iam service-accounts create "${account}" --project="${project}" --quiet
  fi
done

for attempt in {1..12}; do
  if binding_output="$(gcloud projects add-iam-policy-binding "${project}" \
    --member="serviceAccount:${build_account}" --role=roles/run.builder \
    --condition=None --quiet 2>&1)"; then
    break
  fi
  if [[ "${binding_output}" != *'does not exist'* || "${attempt}" == '12' ]]; then
    printf '%s\n' "${binding_output}" >&2
    exit 1
  fi
  # Newly created service accounts can take time to appear in IAM.
  sleep 10
done

gcloud iam service-accounts add-iam-policy-binding "${caller_account}" --project="${project}" \
  --member="user:${owner}" --role=roles/iam.serviceAccountOpenIdTokenCreator --quiet >/dev/null

context="$(mktemp -d)"
trap 'rm -rf "${context}"' EXIT
mkdir -p "${context}/src/tricount_exporter"
cp "${root}/cloud-run/Dockerfile" "${root}/cloud-run/requirements.txt" "${context}/"
cp "${root}/src/tricount_exporter/"{__init__.py,api.py,service.py} "${context}/src/tricount_exporter/"

gcloud run deploy "${service}" --source="${context}" --project="${project}" --region="${region}" \
  --build-service-account="projects/${project}/serviceAccounts/${build_account}" \
  --service-account="${runtime_account}" --no-allow-unauthenticated --max-instances=1 \
  --concurrency=2 --timeout=120 --quiet

gcloud run services add-iam-policy-binding "${service}" --project="${project}" --region="${region}" \
  --member="serviceAccount:${caller_account}" --role=roles/run.invoker --quiet >/dev/null

url="$(gcloud run services describe "${service}" --project="${project}" --region="${region}" \
  --format='value(status.url)')"
jq -n --arg url "${url}" --arg account "${caller_account}" \
  '{url:$url,callerServiceAccount:$account}' >"${root}/config.cloud-run.local.json"
printf '%s\n' "Cloud Run deployed at ${url}. Run make apps-script-install to configure Apps Script."
