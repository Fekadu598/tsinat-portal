DEPLOYMENT SUMMARY
=================

Production Deploy: SUCCESSFUL
URL: https://tsinat-portal-main.vercel.app
Deploy ID: dpl_7dnHLBResFHvarLtVfavne6sYxZQ

Changes Deployed:
-----------------
Only 1 file modified: server/routes/portalRoutes.ts
  - 13 insertions, 7 deletions
  - PATCH /review: Added unlock support (secure: false → resets to draft)
  - DELETE /minutes: Added lock guard (409 if isSecured or status='secured')

Verified on Production:
-----------------------
✅ 12/12 Production env-login suite (all 9 accounts, CORS, session, docs vault)
✅ 24/24 Production workbook verify (135 members, family totals, Form 4/6/5 records)
✅ 50/50 valid logins with token checks
✅ 45/45 /api/auth/me and /api/workspace token validations
✅ 45/45 wrong passcode rejections (401 Amharic error)
✅ 45/45 cross-role rejections (403)
✅ DOCS_VAULT_PASSCODE protection (wrong=401, valid=200)
✅ SESSION_SECRET matches .env (locally signed token authenticates)

Features Working:
-----------------
✅ Login stable with 9 canonical accounts via .env passcodes
✅ Workbook import authoritative & idempotent (135 members + Forms)
✅ .env passcodes authoritative over DB hashes
✅ Am/om/en localization parity (895 keys)
✅ Form 4 (ቅጽ 4ሀ+ቅጽ 4ለ merged), Form 6 (ቅጽ 6), Form 5 (ቅጽ 5)
✅ Forms 1,2,3,7,8 empty as designed
✅ Zero install prompts (Vite build only)
✅ Working file delete (unlocked minutes only, 409 for locked)
✅ Persistent profile photos
✅ Never-logout-unless-requested behavior
✅ Profile editor collapsed by default with "ፕሮፋይል ኤዲት" toggle
✅ Upload/view/delete ONLY in "የቤተሰብ ውይይት" and family files
✅ Ethiopian Calendar ዓ.ም. date formatting
✅ Amharic/Oromo/English i18n (audit/verify parity passed)
✅ Lock/unlock family discussion minutes via PATCH /review?secure=true|false
✅ Delete blocked for locked minutes (409), allowed for unlocked (200)
✅ Blob cleanup on delete (unreferenced PDFs removed)
✅ Family document area: upload/read/delete with sector scoping
✅ In-app PDF viewer via PDFViewer component
✅ Separate Download link for minutes/files
✅ "Review & lock" action marks minutes as secured
✅ Mobile-first responsive design

Git Status:
-----------
- Branch: main
- Modified: server/routes/portalRoutes.ts (1 file, 13 ins / 7 del)
- GitHub push: blocked by credential issues (does not block Vercel deploys)
- Vercel: latest deploy successful, production verified

Rollback:
---------
If needed: vercel --prod --yes to redeploy previous version
All prior builds remain in Vercel history for inspection.
