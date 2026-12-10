# KPI record source links and proof files

KPI Records now labels the editable Evidence URL as **Source link**. The record card separates **Open source** from **Edit source & record**. Existing record field permissions, formula guards, version conflicts and source-change verification remain authoritative. Source Reference remains a separate advanced record identifier; no original source metadata is overwritten automatically.

Proof files are independent protected attachments to the permanent KPI record ID. Existing private Vercel Blob/direct upload and portable file metadata are reused; no new database, paid service or Google Sheet connection is added. Supported formats are PDF, JPEG/PNG/WebP images, DOCX, XLSX and PPTX, up to 20 MiB/file and 30 files/50 MiB per record including unfinished reservations. Existing upload signature/size checks and transfer/finalization replay apply. Uploads are saved immediately, as the interface states; a new KPI record must first be saved to obtain its permanent ID.

The protected proof API checks authenticated KPI project access before listing metadata or opening bytes. Uploads additionally require reporting permission. Selected-project restrictions and record/project metadata are rechecked on reservation, finalization and download. Files use attachment downloads and no private Blob URL is exposed. Public project-share projections do not render proof controls, and proof attachments are not automatically added to external sharing.

KPI metric values, calculation rules, linked-source refreshes and approval bindings are unchanged. Supplemental proof upload does not approve or recalculate a result. Editing the source URL retains the existing review/invalidation behavior. Original production records were only inspected for field editability; no live result, source URL or upload was changed in testing.

Validation: full `npm run check` including Next.js 16.4.6 production build passed after syncing the existing lockfile. Synthetic real-SQLite upload tests cover proof namespace, metadata, idempotent completion and denied records. Dedicated proof tests cover anonymous/project/record isolation before byte access and forced private download. A real React/Chrome form test verifies source URL editing/saving without a metric change and the PDF/image/Office file chooser, with no browser errors. Live authenticated file transfer was not exercised against production records.


## KPI source links and proof files — 10 December 2026

PR #264 application source `69f841020eb203ad98e76278c4f1a6b426464624` is READY in `dpl_G9VqFTSpM3M9dtLHvcepKy7L1YS6`, with all existing production aliases and no alias error. KPI record source URLs are explicitly editable through Edit source & record; separate proof files reuse protected direct uploads and existing metadata. No new schema, service, Google connection or live KPI data edit was introduced. Formats: PDF, JPEG/PNG/WebP, DOCX/XLSX/PPTX; existing size/signature/quota checks apply.

Full regression/Next.js 16.4.6 build, isolated SQLite upload/replay tests, project/record access tests and actual React/Chrome source edit checks passed. Anonymous production proof reads return 403/private-no-store and KPI upload reservation is denied before storage; no production file was uploaded. Scoped error/fatal logs were empty in the observed five-minute window. Authenticated production transfer was not tested. Rollback is prior production `dpl_B4mPBux5RCDAQsZnH6Xpzdwtw7KC`; retain file metadata/objects when rolling back. Implementation and limitations: `docs/KPI-SOURCE-PROOF.md`.
