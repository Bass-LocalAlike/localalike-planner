# External sharing: verified source inventory and proposed matrix

Audit only. No new external access enabled. Live Supabase table names and source headers were inspected; D1 entities are verified against repository declarations, not a live D1 catalog. UI routes are source-verified, not a browser test of every page. This is not a claim that every existing sharing path already meets the proposed controls.

## Record inventory and capability matrix

Every row below has universal sharing disabled. “Shareable” is a proposed classification, not an authorization. All proposed fields require per-record approval; empty allowlists deny all fields. Comment/review/submission are proposed operations only. No external internal-approval, publishing, payment, assignment-acceptance or arbitrary edit permission is proposed.

### marketing.Asset — Asset

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /assets |
| Database | marketing_runtime.records (dataset_id=live; table_name=Asset) |
| Identifier | Asset ID |
| Existing permissions | marketing.assets |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Asset Name, Asset Type, Credit |
| Internal fields | Check , Date created, Asset ID, Region, Province, Village, Asset Style + Activity / Subject, Asset Link, Preview / Thumbnail, Tags, Remark, About |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Selected licensed media; raw Asset Link needs file authorization |
| Evidence | lib/marketing/database.ts |

### marketing.Competitor Activity — Competitor Activity

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /competition |
| Database | marketing_runtime.records (dataset_id=live; table_name=Competitor Activity) |
| Identifier | record_id; Activity ID |
| Existing permissions | marketing.competition |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Activity ID, Observed Date, Competitor ID, Platform, Activity Type, Campaign / Topic, Observation, Engagement / Metrics, Source URL, Opportunity / Implication, Recorded By, Remarks |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.Competitors — Competitors

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /competition |
| Database | marketing_runtime.records (dataset_id=live; table_name=Competitors) |
| Identifier | record_id; Competitor ID |
| Existing permissions | marketing.competition |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Competitor ID, Name, Category, Website, Facebook URL, Instagram URL, TikTok URL, Market / Audience, Positioning, Status, Remarks |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.Data Sources — Data Sources

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /connections |
| Database | marketing_runtime.records (dataset_id=live; table_name=Data Sources) |
| Identifier | record_id; Source ID |
| Existing permissions | settings.connections |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Source ID, Website Page, Provider, Dataset / Endpoint, Source Tab, Sync Mode, Sync Status, Last Sync, Owner, Notes |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.Database Guide — Database Guide

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /connections |
| Database | marketing_runtime.records (dataset_id=live; table_name=Database Guide) |
| Identifier | record_id; no universal business ID: deny until stable adapter |
| Existing permissions | settings.connections |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Website Page, Source Tab / Service, Record Key, Relationship / Notes, Data Ownership |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.Ideas — Ideas

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /ideation |
| Database | marketing_runtime.records (dataset_id=live; table_name=Ideas) |
| Identifier | Idea ID |
| Existing permissions | marketing.ideation |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Idea Title, Description, Content Type, Platform |
| Internal fields | Idea ID, Created Date, Suggested By, Campaign ID, Priority, Evaluation Status, Assigned To, Planned Publish Date, Content ID, Reference Link, Remarks, Board ID, Idea Group, Updated At, Archived At |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Board, campaign, converted content; no automatic scene exposure |
| Evidence | lib/marketing/database.ts |

### marketing.KPI Records — KPI Records

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /kpi |
| Database | marketing_runtime.records (dataset_id=live; table_name=KPI Records) |
| Identifier | Record ID |
| Existing permissions | Project-specific kpi.permissions (view/report/create/edit/admin/history), project scope; not page permission alone |
| Classification | Shareable with restrictions |
| Existing external capability | Existing project-token read projection in /api/kpi?share=token; no token-authorized writes |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Record Name, Record Type, Record Date, Metric Name, Metric Value, Verification Status |
| Internal fields | Record ID, Project ID, Category, Source Type, Channel, Source Reference, Planned Date, Status, Evidence URL, Related KPI IDs, Owner, Baseline, Created At, Updated At, Source Details, Record Target, Reviewed By, Reviewed At, Verification Binding |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Project, KPI IDs, evidence |
| Evidence | lib/marketing/database.ts; app/api/kpi/route.ts; lib/kpi/model.ts |

### marketing.KPI Track — KPI Track

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /kpi |
| Database | marketing_runtime.records (dataset_id=live; table_name=KPI Track) |
| Identifier | KPI ID |
| Existing permissions | Project-specific kpi.permissions (view/report/create/edit/admin/history), project scope; not page permission alone |
| Classification | Shareable with restrictions |
| Existing external capability | Existing project-token read projection in /api/kpi?share=token; no token-authorized writes |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | KPI Name, KPI Description, Start Date, Deadline, Metric Unit, Calculated Current Value, Calculated Progress (%) |
| Internal fields | KPI ID, Project ID, Project Name, KPI Category, Direction, Owner, Update Frequency, Last Updated, Data Source, Remarks, Active, Aggregation Mode, Platform, Required Clips, Created At, Created By, Updated At, Version, Request ID, Request Hash, Calculated KPI Status, Calculated Last Updated, Calculation Notes |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Project, updates, evidence; only stakeholder-approved metrics |
| Evidence | lib/marketing/database.ts; app/api/kpi/route.ts; lib/kpi/model.ts |

### marketing.KPI Updates — KPI Updates

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /kpi |
| Database | marketing_runtime.records (dataset_id=live; table_name=KPI Updates) |
| Identifier | Update ID |
| Existing permissions | Project-specific kpi.permissions (view/report/create/edit/admin/history), project scope; not page permission alone |
| Classification | Shareable with restrictions |
| Existing external capability | No external raw update-history access; derived values may appear in project-token metrics |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Reporting Date, Reported Value, Value Type |
| Internal fields | Update ID, KPI ID, Notes, Evidence URL, Updated By, Created At, Record Status, Project ID, Clip ID, Request ID, Request Hash, Supersedes Update ID, Definition Version, Definition JSON |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | KPI, project, clip; snapshots and definition JSON internal |
| Evidence | lib/marketing/database.ts; app/api/kpi/route.ts; lib/kpi/model.ts |

### marketing.Leads — Leads

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /leads |
| Database | marketing_runtime.records (dataset_id=live; table_name=Leads) |
| Identifier | record_id; Lead ID |
| Existing permissions | marketing.leads |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Lead ID, Created Date, Contact Name, Organization, Email, Phone, Source, Campaign ID, Interested Service, Lead Status, Priority, Owner, Next Follow-up, Last Contact, Estimated Value (THB), Conversion Date, Remarks |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.Operation Log — Operation Log

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /operation-log |
| Database | marketing_runtime.records (dataset_id=live; table_name=Operation Log) |
| Identifier | record_id; Log ID |
| Existing permissions | marketing.operation_log |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Log ID, Date Recorded, Content ID, Task ID, Issue Type, Assigned To, Reported By, Original Deadline, Revised Deadline, Delay (Days), Issue Description, Reason, Action Required, Resolution Status, Resolved Date, Impact Level, Remarks |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.Planner — Planner

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /studio?types=Content |
| Database | marketing_runtime.records (dataset_id=live; table_name=Planner) |
| Identifier | ID |
| Existing permissions | marketing.content_studio |
| Classification | Shareable with restrictions |
| Existing external capability | Projected child read through existing project token only |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Topic / Campaign, Platform, Content Type, Publish Date, Caption, Words on Images/Videos, Call to Action |
| Internal fields | ID, Mark, Prior/Status, Project, Preference ID, Brief or Raw Assets Link, Final URL, No Ads, FB Post, IG Post, Assigned by, Note, Creator IDs, UGC Deliverable ID |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Project, creative versions, UGC deliverable; selected approved media |
| Evidence | lib/marketing/database.ts |

### marketing.Project — Project

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /studio?types=Projects |
| Database | marketing_runtime.records (dataset_id=live; table_name=Project) |
| Identifier | Project ID |
| Existing permissions | marketing.projects |
| Classification | Shareable with restrictions |
| Existing external capability | Existing project token read + revoke; linked projected content/tasks |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Project Name, Project Type, Start Date, End Date, Departure Date, Status |
| Internal fields | Project ID, Objective, Owner, Target Audience, Platforms, Budget (THB), KPI / Target, Actual Result, Drive Folder / Brief, Remarks, Booking Deadline, Minimum Pax, Maximum Pax, Confirmed Pax, Booking / CTA Link, , [Help] Active Project |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Planner content, Tracker tasks, KPI, team, UGC; children require individual authorization |
| Evidence | lib/marketing/database.ts |

### marketing.Team Directory — Team Directory

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /team |
| Database | marketing_runtime.records (dataset_id=live; table_name=Team Directory) |
| Identifier | record_id; Member ID |
| Existing permissions | marketing.team |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Member ID, Active Members, Email, Role, Team Type, Status, Start Date, Primary Responsibilities, Remarks, , Display Name |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.Team Performance — Team Performance

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /performance |
| Database | marketing_runtime.records (dataset_id=live; table_name=Team Performance) |
| Identifier | record_id; no universal business ID: deny until stable adapter |
| Existing permissions | marketing.performance |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Team Member, Assigned Tasks, Completed, In Progress, Overdue, Completion Rate, On-Time Completion Rate, Total Issues, Open Issues, Resolved Issues, Revisions / Rebounds, Delay Incidents, Total Delay Days, Average Delay Days, High / Critical Issues, Issue Resolution Rate |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.Tracker — Tracker

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /studio?types=Tasks |
| Database | marketing_runtime.records (dataset_id=live; table_name=Tracker) |
| Identifier | Task ID |
| Existing permissions | marketing.tasks |
| Classification | Shareable with restrictions |
| Existing external capability | Projected child read through existing project token only |
| Proposed capabilities | view, comment, request-changes, submit-deliverable |
| Proposed visible fields | Task Description, Workflow Stage, Start Date, Deadline, Status |
| Internal fields | Task ID, Content Reference / Planner Row, Sequence, Task Brief, Related Record Type, Assigned To, Assigned Email, Priority, Completed Date, Days Remaining, Deadline Status, Topic / Campaign, Remarks, Platform, Publish Date |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Content/Project reference; task evidence; original assignment provenance stays internal |
| Evidence | lib/marketing/database.ts |

### marketing.UGC:Activity Log — UGC:Activity Log

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /ugc |
| Database | marketing_runtime.records (dataset_id=live; table_name=UGC:Activity Log) |
| Identifier | record_id; Log ID |
| Existing permissions | marketing.ugc |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Log ID, Timestamp, Record Type, Record ID, Action, Field Changed, Previous Value, New Value, Changed By, Notes, Request ID, Request State, Request Fingerprint, Result JSON, Request Error |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.UGC:Collaborations — UGC:Collaborations

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /ugc |
| Database | marketing_runtime.records (dataset_id=live; table_name=UGC:Collaborations) |
| Identifier | Collaboration ID |
| Existing permissions | marketing.ugc + ugc.approve/ugc.finance |
| Classification | Shareable with restrictions |
| Existing external capability | Existing collaboration token portal; scoped deliverable reporting/upload |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Experience / Tour, Experience Date, Agreed Marketing Scope, Report Due Date |
| Internal fields | Collaboration ID, Creator ID, Assessment ID, Request Date, Request Source, Request Owner, Collaboration Type, Guests, Standard Price (THB), Direct Cost (THB), Suggested Discount (%), Proposed Discount (%), Approved Discount (%), Discount Amount (THB), Final Selling Price (THB), Gross Profit (THB), Gross Margin (%), Approval Status, Approved By, Approval Date, Collaboration Status, Offer Sent Date, Confirmed Date, Next Action, Follow-up Date, Assigned To, Agreement URL, Notes, Created At, Updated At, Reporting Token Reference, Creator Reporting Link, Reporting Status, Reporting Access Expires, Reporting Access Revoked At, Rejection Reason, Rejected By, Rejected At, Sponsorship Reviewed By, Sponsorship Review Date, Project ID |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Creator, assessment, deliverables, project, agreement; creator portal exists |
| Evidence | lib/marketing/database.ts |

### marketing.UGC:Creators — UGC:Creators

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /ugc |
| Database | marketing_runtime.records (dataset_id=live; table_name=UGC:Creators) |
| Identifier | Creator ID |
| Existing permissions | marketing.ugc |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Creator Name, Country, Instagram URL, TikTok URL, YouTube URL, Portfolio URL |
| Internal fields | Creator ID, Contact Name, Email, Instagram Followers, TikTok Followers, YouTube Subscribers, Primary Platform, Primary Followers, Audience Target, Editing Quality, Creator Status, Metrics Updated, Notes, Created At, Updated At |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Collaborations and eligibility; contact information not public |
| Evidence | lib/marketing/database.ts |

### marketing.UGC:Deliverables — UGC:Deliverables

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /ugc |
| Database | marketing_runtime.records (dataset_id=live; table_name=UGC:Deliverables) |
| Identifier | Deliverable ID |
| Existing permissions | marketing.ugc |
| Classification | Shareable with restrictions |
| Existing external capability | Existing collaboration token portal; scoped deliverable reporting/upload |
| Proposed capabilities | view, comment, request-changes, submit-deliverable |
| Proposed visible fields | Platform, Content Type, Content Brief, Quantity, Due Date, Published Date, Status, Content URL, Views, Likes, Comments, Shares, Saves |
| Internal fields | Deliverable ID, Collaboration ID, Creator ID, Total Engagements, Engagement Rate (%), Organic Repost Rights, Paid Ad Rights, Rights Expiry, Verified By, Metrics Updated, Notes, Submitted By, Submitted At, Screenshot / Evidence URL, Verification Status, Revision Notes, Content ID |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Collaboration, creator, content, selected evidence; existing token submissions |
| Evidence | lib/marketing/database.ts |

### marketing.UGC:Eligibility Assessments — UGC:Eligibility Assessments

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /ugc |
| Database | marketing_runtime.records (dataset_id=live; table_name=UGC:Eligibility Assessments) |
| Identifier | record_id; Assessment ID |
| Existing permissions | marketing.ugc |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Assessment ID, Creator ID, Assessment Date, Target Audience, Followers, Editing Quality, Additional Content, Target Points, Follower Points, Editing Points, Content Points, Total Score, Suggested Discount (%), Eligibility Status, Required Deliverables, Reviewer, Collaboration ID, Decision / Notes, Created At |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.UGC:Guidelines — UGC:Guidelines

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /ugc |
| Database | marketing_runtime.records (dataset_id=live; table_name=UGC:Guidelines) |
| Identifier | record_id; no universal business ID: deny until stable adapter |
| Existing permissions | ugc.approve |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Tier / Discount (%), Minimum Score, Target Deliverables, Additional Conditions, Internal Approval, Active, Effective Date, Notes |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### marketing.UGC:Settings — UGC:Settings

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /ugc |
| Database | marketing_runtime.records (dataset_id=live; table_name=UGC:Settings) |
| Identifier | record_id; no universal business ID: deny until stable adapter |
| Existing permissions | marketing.ugc |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Category, Option / Key, Value / Score, Description, Active |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/marketing/database.ts |

### sales.AI ACTION LOG — AI ACTION LOG

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /operation |
| Database | sales_runtime.records (dataset_id=live; table_name=AI ACTION LOG) |
| Identifier | record_id; Action Job ID |
| Existing permissions | module-scoped AI execution |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Action Job ID, Recommendation ID, Approved Revision, Action Type, Target Record Type, Target Record ID, Approved Payload / Link, Approved By, Approved At, Execute After, Job Status, Attempt Count, Last Attempt At, Completed At, Result / Output Link, Error Details, Idempotency Key, Validation Check, Approved Revision Link Check |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/sales-master/database.ts |

### sales.AI RECOMMENDATIONS — AI RECOMMENDATIONS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /operation |
| Database | sales_runtime.records (dataset_id=live; table_name=AI RECOMMENDATIONS) |
| Identifier | record_id; Recommendation ID |
| Existing permissions | module-scoped AI reviewer |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Recommendation ID, Module, Related Record Type, Related Record ID, Rule ID, Detected At, Priority, AI Original Suggestion, Evidence / Source Link, AI Proposed Action Type, AI Proposed Owner, AI Proposed Due Date, Edited Action Type, Edited Instructions / Draft, Edited Owner, Edited Due Date, Edited By, Edited At, Review Status, Approved By, Approved At, Approved Revision, Execution Mode, Execution Status, Action Job ID, Last Checked At, Review Check, Notes, Approved Revision Verification |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/sales-master/database.ts |

### sales.AI REVISIONS — AI REVISIONS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /operation |
| Database | sales_runtime.records (dataset_id=live; table_name=AI REVISIONS) |
| Identifier | record_id; Revision ID |
| Existing permissions | module-scoped AI reviewer |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Revision ID, Recommendation ID, Revision Number, Revision Created At, Edited By, Revision Source, Action Type, Action Instructions / Draft, Assigned Owner, Action Due Date, Execution Mode, Approved Payload Snapshot / Link, Change Reason, Revision Status, Approved By, Approved At, Action Job ID, Revision Check, Notes, Source Evidence Link |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/sales-master/database.ts |

### sales.AI RULES — AI RULES

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /operation |
| Database | sales_runtime.records (dataset_id=live; table_name=AI RULES) |
| Identifier | record_id; Rule ID |
| Existing permissions | module-scoped AI control |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Rule ID, Module, Detection Rule, Trigger Type, Check Frequency, Priority, Default Owner, Approval Required, Enabled, Recommended Action, Default Delay (Hours), Evidence Source, Last Run At, Next Run At, Rule Owner, Rule Notes, Validation Check |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/sales-master/database.ts |

### sales.CONTACTS — CONTACTS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /customers |
| Database | sales_runtime.records (dataset_id=live; table_name=CONTACTS) |
| Identifier | Contact ID |
| Existing permissions | sales.pipeline |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Full Name, Job Title |
| Internal fields | Contact ID, Customer ID, Email, Phone, Preferred Channel, Primary Contact, Last Contact, Next Follow-up, Notes, Linked Customer, Error Flag |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Customer; named participant consent required |
| Evidence | lib/sales-master/database.ts |

### sales.CUSTOMERS — CUSTOMERS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /customers |
| Database | sales_runtime.records (dataset_id=live; table_name=CUSTOMERS) |
| Identifier | Customer ID |
| Existing permissions | sales.pipeline |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Customer / Organization, Country |
| Internal fields | Customer ID, Customer Type, Segment, Source, Relationship Owner, Relationship Status, First Contact, Last Activity, Next Follow-up, Email, Phone, Total Bookings, Total Won (THB), Notes, Data Quality, Created At |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Contacts/bookings; only own-client projection |
| Evidence | lib/sales-master/database.ts |

### sales.INVOICES — INVOICES

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /invoices-payments |
| Database | sales_runtime.records (dataset_id=live; table_name=INVOICES) |
| Identifier | Invoice ID |
| Existing permissions | finance.invoices |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Invoice Number, Invoice Date, Invoice Amount (THB), VAT (THB), WHT (THB), Net Invoice (THB), Payment Due Date, Balance Due (THB) |
| Internal fields | Invoice ID, Booking ID, Legacy Payment Status (Manual), Legacy Paid Date (Manual), Legacy Paid Amount (Manual), Document Folder, Notes, Linked Project, Linked Client, Linked Sales Status, Invoice Type, Installment #, Document Status (Finance), Reconciled Paid (THB), Computed Payment State, DMC / Partner, External Booking Reference, Quotation No., Program (Finance Reference), Trip Date, Invoice Sending Date, Payment Date (Team Tracker), Team Workflow Status, Task Sync Status, Task ID — Issue, Task ID — Send, Task ID — Payment Due, Team Workflow Check, Suggested Next Action, Source Tracker / Notes, Finance Data Quality, Task Completion Check, Finance Action Status |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Own booking/invoice document only; no reconciliation history |
| Evidence | lib/sales-master/database.ts |

### sales.ITINERARY BOARD — ITINERARY BOARD

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /itinerary; /operations-itinerary |
| Database | sales_runtime.records (dataset_id=live; table_name=ITINERARY BOARD) |
| Identifier | Itinerary ID |
| Existing permissions | sales.itinerary / project.operation |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Itinerary Title, Destination, Trip Start, Trip End, Pax, Version |
| Internal fields | Itinerary ID, Booking ID, Brief Owner, Draft Owner, Current Stage, Draft Due, Client Feedback Due, Final Due, Itinerary Link, Quotation Link, Client Approved, Brief / Requirements, Notes, Error Flag, Linked Project, Linked Client, Linked Sales Status, Linked Sales Owner, Linked Quoted Value |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Booking, operation, selected itinerary version/file; client feedback is not internal approval |
| Evidence | lib/sales-master/database.ts |

### sales.MONTH-END SNAPSHOTS — MONTH-END SNAPSHOTS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /sales-performance |
| Database | sales_runtime.records (dataset_id=live; table_name=MONTH-END SNAPSHOTS) |
| Identifier | record_id; no universal business ID: deny until stable adapter |
| Existing permissions | sales.performance |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Month (1st day), Snapshot As Of, Active Pipeline Count, Active Pipeline Value (THB), Data Coverage, Approved By, Source Watermark, Snapshot Method, Notes |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/sales-master/database.ts |

### sales.PAYMENTS — PAYMENTS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /invoices-payments |
| Database | sales_runtime.records (dataset_id=live; table_name=PAYMENTS) |
| Identifier | Payment ID |
| Existing permissions | finance.invoices |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Payment Date, Amount Received (THB), Payment Type |
| Internal fields | Payment ID, Booking ID, Invoice ID (optional), Payment Method, Transaction Reference, Evidence Link, Refund / Adjustment, Recorded By, Reconciliation Status, Notes, Linked Project, Linked Client, Error Flag, Invoice Link Check, Payment Data Quality, Fiscal Year |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Own invoice receipt only; transaction reference/evidence withheld |
| Evidence | lib/sales-master/database.ts |

### sales.SALES PIPELINE — SALES PIPELINE

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /pipeline |
| Database | sales_runtime.records (dataset_id=live; table_name=SALES PIPELINE) |
| Identifier | Booking ID |
| Existing permissions | sales.pipeline |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Project / Inquiry, Travel Start, Travel End |
| Internal fields | Booking ID, First Contact Date, Client, Contact, Segment, Sales Owner, Status, Stage, Quoted Value (THB), Confidence %, Expected Close Date, Next Follow-up, Rejection / Cancellation Cause, Closed Date, Winning Confirmed Date, Approved Winning Value (THB), Itinerary ID, Operation ID, Evidence / Folder Link, Notes, Data Quality, Customer ID, Primary Contact ID, Linked Customer, Linked Contact, CRM Link Check, Confirmation Evidence, Invoice Requirement, Payment Terms, Winning Check, Is Demo, Winning Workflow, Imported Data Quality Notes |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Customer, contact, itinerary, operation, invoices, tasks; client-facing brief only |
| Evidence | lib/sales-master/database.ts |

### sales.SETTINGS — SETTINGS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /pipeline |
| Database | sales_runtime.records (dataset_id=live; table_name=SETTINGS) |
| Identifier | record_id; no universal business ID: deny until stable adapter |
| Existing permissions | sales.pipeline |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Category, Value, Description, Active |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/sales-master/database.ts |

### sales.STATUS EVENTS — STATUS EVENTS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /sales-performance |
| Database | sales_runtime.records (dataset_id=live; table_name=STATUS EVENTS) |
| Identifier | record_id; Event ID |
| Existing permissions | sales.performance |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Event ID, Booking ID, Recorded At, Effective Date, Event Type, Previous Status, New Status, Previous Value (THB), New Value (THB), Owner, Reason, Source, Evidence Link, Idempotency Key, Loss Cause, Approved By, Error Flag |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/sales-master/database.ts |

### sales.TARGETS — TARGETS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /sales-performance |
| Database | sales_runtime.records (dataset_id=live; table_name=TARGETS) |
| Identifier | record_id; no universal business ID: deny until stable adapter |
| Existing permissions | sales.performance |
| Classification | Internal only |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | Year, Month, Owner / Team, Monthly Winning Goal (THB), Monthly Pipeline Goal (THB), Notes |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Internal source references/evidence only; no relationship traversal |
| Evidence | lib/sales-master/database.ts |

### sales.TASKS & FOLLOWUPS — TASKS & FOLLOWUPS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /operation |
| Database | sales_runtime.records (dataset_id=live; table_name=TASKS & FOLLOWUPS) |
| Identifier | Task ID |
| Existing permissions | project.operation |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes, submit-deliverable |
| Proposed visible fields | Task Type, Task, Due Date, Status |
| Internal fields | Task ID, Booking ID, Operation ID, Owner, Assigned Date, Priority, Completed At, Evidence Link, Remarks, Error Flag, Linked Project, Linked Client, Linked Sales Status, AI Recommendation ID, Execution Source, Approval Reference |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Booking/operation/evidence; AI approval reference stays internal |
| Evidence | lib/sales-master/database.ts |

### sales.TOUR OPERATIONS — TOUR OPERATIONS

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /operation; /project-performance; /project-reports |
| Database | sales_runtime.records (dataset_id=live; table_name=TOUR OPERATIONS) |
| Identifier | Operation ID |
| Existing permissions | project.operation / project.performance / project.reports |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record sharing verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Trip Name, Trip Start, Trip End, Pax, Operation Stage |
| Internal fields | Operation ID, Booking ID, Itinerary ID, Sales Owner, OP Owner, Guide, Category, Subcategory, Client, Booking Reference, Supplier Confirmation, Transport Status, Accommodation Status, Guide Status, Quotation Link, Invoice Link, Slip / Receipt Link, Payment Due, Payment Status, Selling (THB), Direct Cost (THB), Profit (THB), Profit Margin %, Remarks, Error Flag, Linked Sales Project, Linked Sales Status, Linked First Contact, Linked Approved Win Value |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Booking/itinerary/tasks/suppliers; audience-specific run sheet only |
| Evidence | lib/sales-master/database.ts |

### company.partnerships — Long-Term Partnerships

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /long-term-partnerships |
| Database | D1 company_records (module=partnerships) |
| Identifier | id (COR-UUID) |
| Existing permissions | marketing.partnerships; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.ads — Advertisement

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /advertisement |
| Database | D1 company_records (module=ads) |
| Identifier | id (COR-UUID) |
| Existing permissions | marketing.advertisement; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.bookings — Bookings & Departures

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /bookings-departures |
| Database | D1 company_records (module=bookings) |
| Identifier | id (COR-UUID) |
| Existing permissions | operations.bookings; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.partners — Suppliers & Communities

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /suppliers-communities |
| Database | D1 company_records (module=partners) |
| Identifier | id (COR-UUID) |
| Existing permissions | operations.partners; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.incidents — Issues & Incidents

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /issues-incidents |
| Database | D1 company_records (module=incidents) |
| Identifier | id (COR-UUID) |
| Existing permissions | operations.incidents; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.budgets — Budgets

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /budgets |
| Database | D1 company_records (module=budgets) |
| Identifier | id (COR-UUID) |
| Existing permissions | finance.budgets; approval states require Owner/Admin where configured |
| Classification | Internal only |
| Existing external capability | No external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.expenses — Expenses & Reimbursements

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /expenses-reimbursements |
| Database | D1 company_records (module=expenses) |
| Identifier | id (COR-UUID) |
| Existing permissions | finance.expenses; approval states require Owner/Admin where configured |
| Classification | Internal only |
| Existing external capability | No external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.directory — Employee Directory

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /employee-directory |
| Database | D1 company_records (module=directory) |
| Identifier | id (COR-UUID) |
| Existing permissions | people.directory; approval states require Owner/Admin where configured |
| Classification | Internal only |
| Existing external capability | No external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.leave — Leave Requests

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /leave-requests |
| Database | D1 company_records (module=leave) |
| Identifier | id (COR-UUID) |
| Existing permissions | people.leave; approval states require Owner/Admin where configured |
| Classification | Internal only |
| Existing external capability | No external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.policies — SOPs & Policies

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /sops-policies |
| Database | D1 company_records (module=policies) |
| Identifier | id (COR-UUID) |
| Existing permissions | resources.policies; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.documents — Shared Documents

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /shared-documents |
| Database | D1 company_records (module=documents) |
| Identifier | id (COR-UUID) |
| Existing permissions | resources.documents; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.chats — Chats

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /chats |
| Database | D1 company_records (module=chats) |
| Identifier | id (COR-UUID) |
| Existing permissions | marketing.chats; approval states require Owner/Admin where configured |
| Classification | Internal only |
| Existing external capability | No external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.reports — Reports

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /reports |
| Database | D1 company_records (module=reports) |
| Identifier | id (COR-UUID) |
| Existing permissions | marketing.reports; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.engagement — Engagement

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /engagement |
| Database | D1 company_records (module=engagement) |
| Identifier | id (COR-UUID) |
| Existing permissions | marketing.engagement; approval states require Owner/Admin where configured |
| Classification | Internal only |
| Existing external capability | No external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.campaign — Campaign

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /campaign |
| Database | D1 company_records (module=campaign) |
| Identifier | id (COR-UUID) |
| Existing permissions | marketing.campaign; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### company.outsource — Outsource Team

| Item | Verified inventory / proposal |
|---|---|
| Module | company |
| Route | /outsource-team |
| Database | D1 company_records (module=outsource) |
| Identifier | id (COR-UUID) |
| Existing permissions | marketing.outsource; approval states require Owner/Admin where configured |
| Classification | Shareable with restrictions |
| Existing external capability | No external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | title, status |
| Internal fields | notes, history, createdBy, fields (deny until module-specific field adapter) |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Source-linked records via companySources; source URLs are not attachment authorization |
| Evidence | lib/company/modules.ts; lib/company/store.ts; app/api/company/route.ts |

### marketing.Project.Exhibitions — Exhibitions (Project category)

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /studio?types=Exhibitions |
| Database | marketing_runtime.records (dataset_id=live; table_name=Project) |
| Identifier | Project ID + validated Project Type category |
| Existing permissions | marketing.exhibitions |
| Classification | Shareable with restrictions |
| Existing external capability | Existing project token read + revoke; linked projected content/tasks |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Project Name, Project Type, Start Date, End Date, Departure Date, Status |
| Internal fields | Project ID, Objective, Owner, Target Audience, Platforms, Budget (THB), KPI / Target, Actual Result, Drive Folder / Brief, Remarks, Booking Deadline, Minimum Pax, Maximum Pax, Confirmed Pax, Booking / CTA Link, , [Help] Active Project |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Planner content, Tracker tasks, KPI, team, UGC; children require individual authorization |
| Evidence | lib/marketing/database.ts |

### marketing.Project.Join-Tour — Join-Tour (Project category)

| Item | Verified inventory / proposal |
|---|---|
| Module | marketing |
| Route | /studio?types=Join-Tour |
| Database | marketing_runtime.records (dataset_id=live; table_name=Project) |
| Identifier | Project ID + validated Project Type category |
| Existing permissions | marketing.join_tour |
| Classification | Shareable with restrictions |
| Existing external capability | Existing project token read + revoke; linked projected content/tasks |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | Project Name, Project Type, Start Date, End Date, Departure Date, Status |
| Internal fields | Project ID, Objective, Owner, Target Audience, Platforms, Budget (THB), KPI / Target, Actual Result, Drive Folder / Brief, Remarks, Booking Deadline, Minimum Pax, Maximum Pax, Confirmed Pax, Booking / CTA Link, , [Help] Active Project |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Planner content, Tracker tasks, KPI, team, UGC; children require individual authorization |
| Evidence | lib/marketing/database.ts |

### work.request — Assignment request

| Item | Verified inventory / proposal |
|---|---|
| Module | work |
| Route | /assign-work; /my-requests; department work hubs |
| Database | Supabase work_runtime.assignment_requests |
| Identifier | id |
| Existing permissions | sender/recipient/department-head participant rules |
| Classification | Internal only |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Clarifications, original sender/requester, on-behalf-of department, source, accepted task; never leak entire intake |
| Evidence | lib/assignments/request-store.ts; lib/assignments/database.ts |

### work.task — Accepted execution task

| Item | Verified inventory / proposal |
|---|---|
| Module | work |
| Route | /my-tasks; /my-team-tasks; department work hubs |
| Database | Supabase work_runtime.tasks |
| Identifier | id; unique request_id |
| Existing permissions | owner/reviewer/department and existing source permissions |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Original request, work_refs, evidence, internal review; external delivery is a separate recipient role |
| Evidence | lib/assignments/request-store.ts; lib/assignments/database.ts |

### studio.creative — Creative asset/version

| Item | Verified inventory / proposal |
|---|---|
| Module | studio |
| Route | /studio (content detail) |
| Database | D1 studio_creative.state_json |
| Identifier | content_id + asset.id + version.id |
| Existing permissions | creative-access source permission; internal approval authority |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Selected versions only; annotations have version identity; old/private versions and internal approval manifests withheld |
| Evidence | lib/studio/creative-model.ts; lib/studio/creative-access.ts |

### studio.comment — Creative annotation

| Item | Verified inventory / proposal |
|---|---|
| Module | studio |
| Route | /studio (content detail) |
| Database | D1 studio_creative.state_json.comments |
| Identifier | content_id + comment.id |
| Existing permissions | creative-access |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Only explicitly external-thread comments; all existing comments internal |
| Evidence | lib/studio/creative-model.ts; lib/studio/creative-access.ts |

### ideas.board — Idea board/scene

| Item | Verified inventory / proposal |
|---|---|
| Module | ideas |
| Route | /ideation |
| Database | D1 idea_boards + idea_positions + idea_scenes |
| Identifier | board id; idea id |
| Existing permissions | marketing.ideation and existing board rules |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Allowlisted chosen cards/scene only; scene JSON can contain unrelated data |
| Evidence | lib/ideas |

### tracking.link — Tracked URL / QR

| Item | Verified inventory / proposal |
|---|---|
| Module | tracking |
| Route | /link-tracker |
| Database | D1 tracked_links + tracked_link_details + tracked_link_associations |
| Identifier | id; unique slug |
| Existing permissions | marketing.link_tracker |
| Classification | Shareable |
| Existing external capability | Public redirect/QR only |
| Proposed capabilities | view |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Public redirect / QR already exists; analytics, visitor hashes, association IDs remain internal |
| Evidence | db/schema.ts |

### meta.post — Published social post

| Item | Verified inventory / proposal |
|---|---|
| Module | meta |
| Route | /post-today; /performance |
| Database | Meta API; Planner FB Post/IG Post references |
| Identifier | platform + post ID |
| Existing permissions | Meta connection and source page access |
| Classification | Shareable |
| Existing external capability | Public social permalink only |
| Proposed capabilities | view |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Existing public platform permalink only; publishing jobs/tokens/private comments excluded |
| Evidence | lib/meta |

### meta.comment — Social inbox comment

| Item | Verified inventory / proposal |
|---|---|
| Module | meta |
| Route | /comments |
| Database | Meta API via server |
| Identifier | platform + comment ID |
| Existing permissions | marketing.comments plus connected asset access |
| Classification | Internal only |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Private moderation/contact context; not a generic external record |
| Evidence | lib/meta |

### legacy.exhibition — Legacy exhibition

| Item | Verified inventory / proposal |
|---|---|
| Module | legacy |
| Route | /exhibitions (redirect) |
| Database | Historical Exhibition source; current Project category |
| Identifier | Exhibition ID (legacy) |
| Existing permissions | marketing.exhibitions |
| Classification | Internal only |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Compatibility only; no live definition found; use Project adapter after exact identity resolution |
| Evidence | db/schema.ts |

### workforce.assignment — AI task / conversation / question / decision

| Item | Verified inventory / proposal |
|---|---|
| Module | workforce |
| Route | /ai-workforce |
| Database | Marketing Tracker Remarks + Supabase marketing_runtime.journal_* |
| Identifier | Task ID + journal event hash/question ID |
| Existing permissions | workforce actor/control and source-task access |
| Classification | Internal only |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Messages, answers, approval snapshots and AI execution must not be shared as task descriptions |
| Evidence | db/schema.ts |

### sales.itinerary-version — Itinerary submitted version / review

| Item | Verified inventory / proposal |
|---|---|
| Module | sales |
| Route | /itinerary; /operations-itinerary |
| Database | ITINERARY BOARD Version + STATUS EVENTS snapshots + private file metadata |
| Identifier | Itinerary ID + Version + selected file key |
| Existing permissions | Sales review / operations production module rules |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Explicit chosen immutable document projection; private review comments/audit remain internal |
| Evidence | db/schema.ts |

### studio.approval — Creative internal approval

| Item | Verified inventory / proposal |
|---|---|
| Module | studio |
| Route | /studio |
| Database | D1 studio_creative.state_json.approvals |
| Identifier | content_id + manifest |
| Existing permissions | Internal creative approver |
| Classification | Internal only |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | None |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Approval provenance is not an external review permission |
| Evidence | lib/studio/creative-model.ts; lib/studio/creative-access.ts |

### meta.analytics — Social metrics / ad spend

| Item | Verified inventory / proposal |
|---|---|
| Module | meta |
| Route | /performance; /advertisement |
| Database | Meta API server projections |
| Identifier | platform + account/post ID + reporting interval |
| Existing permissions | Source-page and connected-account permissions |
| Classification | Shareable with restrictions |
| Existing external capability | No standalone external record capability verified |
| Proposed capabilities | view, comment, request-changes |
| Proposed visible fields | None until explicit field adapter |
| Internal fields | All raw payload fields pending explicit adapter |
| Sensitive boundary | All non-allowlisted fields; notes/remarks/history, identities/contact details, costs/margins/budgets, strategy, credentials, approval snapshots, request hashes, private URLs and private reminders remain internal. |
| Relations / attachments | Only approved aggregate report; audience/user details, account credentials and raw analytics internal |
| Evidence | lib/meta |

## Physical storage inventory

Raw tables are never externally accessible. Business rows inside records/company_records/creative JSON require registered projections. Receipts, audit events, grants, tokens, settings, staff presence, inbox, private follow-ups, ownership corrections and automation state remain internal. D1 declarations may include compatibility stores now superseded by Supabase; existence in source is not proof they are actively used.

| Entity | Identifier | Classification | Evidence |
|---|---|---|---|
| D1.project_creator_links | See declared primary key in evidence; never row position | Internal only (raw storage) | app/api/studio/project-creators/route.ts |
| D1.assignment_head_policies | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/head-store.ts |
| D1.assignment_head_receipts | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/head-store.ts |
| D1.execution_tasks | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/request-store.ts |
| D1.execution_task_receipts | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/request-store.ts |
| D1.assignment_requests | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/request-store.ts |
| D1.assignment_request_receipts | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/request-store.ts |
| D1.assignment_request_events | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/request-store.ts |
| D1.work_refs | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/responsibilities.ts |
| D1.work_followups | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/responsibilities.ts |
| D1.work_duty_receipts | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/responsibilities.ts |
| D1.work_duty_events | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/responsibilities.ts |
| D1.work_notices | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/assignments/responsibilities.ts |
| D1.company_records | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/company/store.ts; cloudflare/company-records-schema.sql |
| D1.dashboard_save_receipts | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/save-receipts.ts; cloudflare/supplemental-schema.sql |
| D1.studio_creative | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/studio/creative-store.ts |
| D1.project_team_maps | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/studio/project-team-access.ts |
| D1.studio_publishing | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/studio/publishing/database.ts |
| D1.tracked_link_associations | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/tracked-links.ts |
| D1.tracked_link_details | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/tracked-links.ts |
| D1.ugc_generation_jobs | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/ugc/generation-server.ts; cloudflare/ugc-generation-schema.sql |
| D1.notification_inbox | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/workforce/inbox-store.ts |
| D1.workforce_journal_heads | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/workforce/journal-store.ts |
| D1.workforce_journal_events | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/workforce/journal-store.ts |
| D1.workforce_journal_receipts | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/workforce/journal-store.ts |
| D1.office_layout | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/workforce/office-layout-store.ts |
| D1.office_layout_receipts | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/workforce/office-layout-store.ts |
| D1.office_presence | See declared primary key in evidence; never row position | Internal only (raw storage) | lib/workforce/presence-store.ts |
| D1.members | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.meta_settings | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.meta_connections | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.tracked_links | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.tracked_link_clicks | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.project_shares | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.ugc_record_links | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.ugc_deliverable_drafts | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.idea_boards | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.idea_positions | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.idea_conversions | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.idea_scenes | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.sales_action_revisions | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.sales_action_jobs | See declared primary key in evidence; never row position | Internal only (raw storage) | db/schema.ts |
| D1.portable_files | See declared primary key in evidence; never row position | Internal only (raw storage) | cloudflare/portable-files-schema.sql |
| D1.portable_uploads | See declared primary key in evidence; never row position | Internal only (raw storage) | cloudflare/portable-files-schema.sql |
| D1.portable_scheduler_receipts | See declared primary key in evidence; never row position | Internal only (raw storage) | cloudflare/scheduler-schema.sql |
| marketing_runtime.audit | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.datasets | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.journal_events | task, event_hash | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.journal_heads | task | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.journal_receipts | request | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.receipts | dataset_id, request_id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.records | dataset_id, table_name, source_position | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.reminder_drafts | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.reminder_outbox | request_id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_runtime.table_definitions | dataset_id, table_name | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| sales_runtime.datasets | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| sales_runtime.records | dataset_id, table_name, source_position | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| sales_runtime.table_definitions | dataset_id, table_name | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| sales_runtime.write_receipts | dataset_id, request_id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.assignment_request_events | entity, revision | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.assignment_request_receipts | mutation | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.assignment_requests | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.control | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.ownership_events | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.ownership_records | ref | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.task_receipts | mutation | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.tasks | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.work_duty_events | mutation | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.work_duty_receipts | mutation | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.work_followups | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.work_notices | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| work_runtime.work_refs | ref | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_private.import_runs | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| marketing_private.source_chunks | import_id, table_name, first_row | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| sales_private.import_runs | id | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| sales_private.reconciliation_reports | run_id, checker_version | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| sales_private.source_rows | run_id, table_name, source_position | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |
| sales_private.source_tables | run_id, table_name | Internal only (raw storage); business projections separately registered | Live Supabase information_schema metadata |

## Route discovery appendix

Dynamic pages and aliases: see `app/[section]/page.tsx`, `app/navigation/company-structure.ts`, `app/navigation/company-menu.ts`, `lib/company/modules.ts` and the complete source snapshots in `sharing-navigation.txt`. A route/view is not a new shareable record type. My Tasks, My Team Tasks, department work hubs, Studio categories, dashboards and reports reuse source records. Placeholder pages do not establish a new persisted entity.

- page: `app/[section]/page.tsx`
- API: `app/api/assignments/route.ts`
- API: `app/api/auth/[...nextauth]/route.ts`
- API: `app/api/company/route.ts`
- API: `app/api/ideas/convert/route.ts`
- API: `app/api/ideas/route.ts`
- API: `app/api/internal/marketing-verification/route.ts`
- API: `app/api/internal/meta-sync/route.ts`
- API: `app/api/internal/migration-meta/route.ts`
- API: `app/api/kpi/route.ts`
- API: `app/api/marketing-operations/route.ts`
- API: `app/api/me/route.ts`
- API: `app/api/meta/callback/route.ts`
- API: `app/api/meta/comments/route.ts`
- API: `app/api/meta/connect/route.ts`
- API: `app/api/meta/disconnect/route.ts`
- API: `app/api/meta/overview/route.ts`
- API: `app/api/meta/page/route.ts`
- API: `app/api/meta/posts/route.ts`
- API: `app/api/meta/settings/route.ts`
- API: `app/api/meta/status/route.ts`
- API: `app/api/meta/token/route.ts`
- API: `app/api/planner/route.ts`
- API: `app/api/private-uploads/route.ts`
- API: `app/api/private-uploads/token/route.ts`
- API: `app/api/project-marketing/route.ts`
- API: `app/api/roles/department-acceptance/route.ts`
- API: `app/api/roles/route.ts`
- API: `app/api/sales-master/automation/route.ts`
- API: `app/api/sales-master/files/route.ts`
- API: `app/api/sales-master/route.ts`
- API: `app/api/sales-master/runner/route.ts`
- API: `app/api/sales-performance/route.ts`
- API: `app/api/sales-pipeline/route.ts`
- API: `app/api/shared-project/[token]/route.ts`
- API: `app/api/studio/assets/file/route.ts`
- API: `app/api/studio/assets/route.ts`
- API: `app/api/studio/project-creators/route.ts`
- API: `app/api/studio/project-shares/route.ts`
- API: `app/api/studio/project-team/route.ts`
- API: `app/api/studio/publishing/media/route.ts`
- API: `app/api/studio/publishing/route.ts`
- API: `app/api/studio/reminders/route.ts`
- API: `app/api/studio/route.ts`
- API: `app/api/task-notifications/route.ts`
- API: `app/api/tasks/files/route.ts`
- API: `app/api/tasks/route.ts`
- API: `app/api/tracked-links/[id]/qr/route.ts`
- API: `app/api/tracked-links/[id]/route.ts`
- API: `app/api/tracked-links/route.ts`
- API: `app/api/ugc/connection/route.ts`
- API: `app/api/ugc/draft/route.ts`
- API: `app/api/ugc/evidence/[key]/route.ts`
- API: `app/api/ugc/generation/route.ts`
- API: `app/api/ugc/links/route.ts`
- API: `app/api/ugc/relationships/route.ts`
- API: `app/api/ugc/report/route.ts`
- API: `app/api/ugc/route.ts`
- API: `app/api/ugc/uploads/route.ts`
- API: `app/api/work/coordination/route.ts`
- API: `app/api/work/ownership/route.ts`
- API: `app/api/work/responsibilities/route.ts`
- API: `app/api/work/route.ts`
- API: `app/api/work/studio/route.ts`
- API: `app/api/workforce/help/route.ts`
- API: `app/api/workforce/layout/route.ts`
- API: `app/api/workforce/presence/route.ts`
- API: `app/api/workforce/questions/route.ts`
- API: `app/api/workforce/route.ts`
- API: `app/data-deletion/route.ts`
- API: `app/go/[slug]/route.ts`
- page: `app/kpi/page.tsx`
- API: `app/mcp/route.ts`
- page: `app/migration-check/page.tsx`
- page: `app/page.tsx`
- API: `app/privacy/route.ts`
- page: `app/shared/[token]/page.tsx`
- API: `app/signin-with-chatgpt/route.ts`
- API: `app/signout-with-chatgpt/route.ts`
- API: `app/terms/route.ts`
- page: `app/ugc/report/[token]/page.tsx`
