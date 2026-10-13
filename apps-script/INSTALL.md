# Apps Script v3 installation

1. Keep the existing `Code.gs` and `OperationLog.gs`.
2. Add `MarketingOperationsV3.gs` from this folder to the same Apps Script project.
3. In `doPost(e)`, immediately after `authorizeRequest_(body.secret);`, add:

```javascript
var v3 = laV3Dispatch_(body);
if (v3 !== null) return apiJson_(v3);
```

4. Supply the missing `appsscript.json` for audit. The v3 extension uses Spreadsheet, Properties, Cache, URL Fetch, and script-trigger services already used by the existing backend.
5. Save and run `runMarketingOperationsV3Diagnostics`.
6. Confirm `laPermanentIdOnEdit` and `olTrackerOnEdit` are both installed and `permanentIdOnEdit` is absent.
7. Run `olInitializeTrackerBaseline` repeatedly until it reports complete.
8. Deploy a new Web App version without changing the existing execution identity or access configuration.
9. Test `v3.capabilities`, `v3.schema`, `v3.readRecords`, and a controlled create/update before enabling the related website module.

Do not add Join Tour, Team Performance, or Comments to `LA_ID_CONFIG` until their actual ID headers and columns have been verified.
