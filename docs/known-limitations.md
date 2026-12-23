# AIRecruit360 — Known Limitations

**Updated:** December 23, 2026

1. **Local Disk File Storage:** Uploaded resumes and optional project ZIPs are stored in `server/uploads/`. Ephemeral cloud hosts will not persist these files across redeploys until replaced with private object storage (S3, Cloudflare R2, or GCS).
2. **Dependency Major-Version Advisories:** `npm audit` reports upstream advisories in `server` (6: 1 moderate, 1 high, 4 critical) and `client` (8: 2 moderate, 4 high, 2 critical). Remediating all advisories requires major upgrades (`mongoose@9`, `zod@4`, `react-router-dom@7`, `vitest@5`, `jsdom@29`) which should be done on a dedicated branch with full regression testing.
3. **No OCR for Scanned PDFs:** `pdf-parse` extracts embedded text only. Image-only scanned PDF resumes will yield little/no text for skill extraction.
4. **No E-Signature or Calendar OAuth Sync:** Offers are tracked internally without legal e-signatures. Interviews store manually provided meeting URLs and send optional SMTP emails (no Google Calendar / Outlook OAuth sync).
5. **Single-Workspace RBAC:** Authenticated recruiters share the same workspace data without `organizationId` multi-tenant isolation.
6. **Real SMTP Delivery Not Run in Automated Suite:** Automated tests mock SMTP via `setTestEmailSender` or clear `SMTP_*` variables to avoid sending real emails during CI/testing.
7. **No ESLint Configuration:** Strict TypeScript (`tsc --noEmit --noUnusedLocals --noUnusedParameters`) and `node --check` are verified, but no ESLint script is currently configured.
8. **Code0 Activity Log Pending Developer Input:** `docs/code0-development-log.md` contains an empty template only. The developer must record 3–5 genuine Code0 VS Code extension sessions before final assessment submission.
