---
last_modified: 2026-12-08
---

# GitHub Actions secrets

The deploy workflow needs one repository secret. Add it under **Settings → Secrets and variables → Actions → Repository secrets** before relying on automatic deploys.

| Secret         | Placeholder                         | Required  | Used by                                       | Value comes from                                                                                                                               |
| -------------- | ----------------------------------- | --------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `APIFY_TOKEN`  | `apify_api_REPLACE_WITH_YOUR_TOKEN` | To deploy | `.github/workflows/deploy-apify.yml`          | Apify Console → **Settings → API & Integrations** ([console.apify.com/settings/integrations](https://console.apify.com/settings/integrations)) |
| `GITHUB_TOKEN` | none                                | No        | `.github/workflows/dependabot-auto-merge.yml` | Provisioned automatically by GitHub Actions; do not create it                                                                                  |

The placeholder is a shape reference, not a working token. A real Apify token starts with `apify_api_` and is shown only once when it is created.

## Add or rotate `APIFY_TOKEN`

From the checked-in placeholder file:

```bash
cp .github/secrets.env.example .github/secrets.env
# Replace apify_api_REPLACE_WITH_YOUR_TOKEN with the real token.
gh secret set --repo blacksequence/terramarbrands-pdf-scrapper --env-file .github/secrets.env
rm .github/secrets.env
```

`.github/secrets.env` is gitignored, so the filled-in copy never reaches the repository. Delete it after uploading to avoid leaving the token on disk.

Web UI:

1. Open the repository's **Settings → Secrets and variables → Actions**.
2. Select **New repository secret**.
3. Name it `APIFY_TOKEN` and paste the token value.
4. Select **Add secret**. To rotate, update the same secret.

GitHub CLI (the prompt keeps the value out of shell history):

```bash
gh secret set APIFY_TOKEN --repo blacksequence/terramarbrands-pdf-scrapper
```

Confirm the secret exists (values are never read back):

```bash
gh secret list --repo blacksequence/terramarbrands-pdf-scrapper
```

## Behaviour

- `deploy-apify.yml` gates the push step with `if: ${{ env.APIFY_TOKEN != '' }}`. While the secret is missing or empty, the build and tests still run and the workflow stays green.
- Once the secret is non-empty, every push to `main` or a manual `workflow_dispatch` run executes `npx -y apify-cli@1.14.0 push`.
- The CI workflow needs no secret; `ci.yml` and the unit tests run without credentials.
