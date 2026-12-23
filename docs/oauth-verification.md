# Google OAuth verification

## Table of Contents

- [Current configuration](#current-configuration)
- [Token lifetime](#token-lifetime)
- [When to verify](#when-to-verify)
- [Prepare a verification request](#prepare-a-verification-request)
- [References](#references)

## Current configuration

The Google Auth Platform console was checked on 2026-12-23 for the Cloud
project linked to the standalone Apps Script.

| Setting | Observed state |
| --- | --- |
| Audience | External |
| Publishing status | In production |
| OAuth user cap | 1 of 100 users |
| Branding | Not verified for display |
| Data access | No scopes listed in the console |
| Verification centre | Reports no sensitive or restricted scopes configured |

The console's scope list does not reflect the scopes requested by the script.
The [manifest](../apps-script/appsscript.json) requests Gmail, Drive,
outbound requests, mail sending, trigger management, and IAM. Gmail and
full Drive access are restricted scopes. The installer also requests the
script project, deployment, and identity email scopes for its OAuth client.
Review both sets before submitting any verification request.

The project has not completed formal Google verification. The console's
message about verification reflects the empty declared scope list and does
not establish approval of the scopes actually requested.

## Token lifetime

An External project in Testing normally receives refresh tokens that expire
after seven days, except when only basic identity scopes are requested.
This project is In production, so that testing-specific expiration does not
apply. Refresh tokens may still be revoked or invalidated for other reasons.
On the date above, refreshing the installer token returned HTTP 200 and
confirmed the Gmail, Drive, and IAM scopes.

Use `make apps-script-status` to check the installation and trigger. This
command does not prove a token will remain valid indefinitely. If consent
must be renewed, run the installer with the project's own Desktop OAuth
client and complete the Google consent flow.

## When to verify

For a limited audience, Google documents an exception to mandatory OAuth
verification. The unverified-app warning and user cap can still apply.
Reassess verification before expanding the audience or changing scopes.
All integrations must comply with Google's user data policies, including
those that qualify for an exception.

## Prepare a verification request

1. Select the Cloud project linked to the Apps Script and owning its Desktop
   OAuth client. Confirm the Audience page still shows In production.
2. Compare the manifest and installer scopes with the actual features.
   Declare the required scopes under Google Auth Platform Data access and
   remove unused ones. Review Google's sensitivity classifications.
3. Prepare the branding information, an accessible public homepage and
   privacy policy, and any domain ownership verification Google requires.
   Keep developer contact details current. Describe actual data access,
   storage, retention, and transfers, including the Cloud Run boundary.
4. In Verification centre, review the requirements and select Prepare for
   Verification when available. Provide a justification for each sensitive
   or restricted scope and a demonstration video showing consent and use.
5. Submit only after reviewing the public information and scope justification.
   Follow Google's review messages. Restricted scopes may require a security
   assessment and recurring reassessment, depending on the applicable rules.

Do not include OAuth tokens, shared Tricount keys, private messages, or real
financial records in public documentation or demo videos. Use test data.
Formal review is separate from publishing the app and is not needed solely
to remove the Testing-mode seven-day expiration.

## References

- [Google OAuth token expiration](https://developers.google.com/identity/protocols/oauth2)
- [Manage app audience](https://support.google.com/cloud/answer/15549945)
- [Verification exceptions](https://support.google.com/cloud/answer/13464323)
- [Submit an app for verification](https://support.google.com/cloud/answer/13461325)
- [Gmail scope classifications](https://developers.google.com/workspace/gmail/api/auth/scopes)
- [Drive scope classifications](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [Google Workspace user data policy](https://developers.google.com/workspace/workspace-api-user-data-developer-policy)
