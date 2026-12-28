# Permissions

A person needs three things: a sign-in, access to Marketing Direction in Team access, and an entry in the annual plan's own **Access** list. The Owner needs no entry. The list starts empty, so the release gives nobody new access.

## Levels

| Level | Can |
|---|---|
| Hidden | See nothing there, even if a wider entry allows it |
| View | Read. Sees the approved version while a newer draft is being written |
| Edit | Change content, comment, ask for approval, add files |
| Approve | Edit, and approve or send back |
| Manage | Approve, and change structure, locks, years and access |

An entry covers every year, one year, one section with its subsections, one component, one dataset or one file. **The most specific entry decides.** Only the Owner can give Manage.

## Financial figures

Financial access is a separate switch. Without it the server leaves out financial measures, sections, components, datasets and files, and anything calculated from them. This covers views, search, comparison, history, comments, approvals, files and slides. A person cannot place a hidden dataset or picture in a component they can see.

## Role templates

A role fills in the level and the financial switch. Both can be changed before saving.

| Role | Level | Financial |
|---|---|---|
| Administrator | Manage | Yes |
| Head of Marketing | Approve | Yes |
| Marketing Manager | Edit | No |
| Content Editor | Edit | No |
| Designer | Edit | No |
| Analyst | View | Yes |
| Finance | Edit | Yes |
| Viewer | View | No |
| AI Agent | View | No |

Owner is the existing Owner account and is not given here.

## AI agents

An entry with the AI Agent role can only read, whatever level is chosen, and only approved or active versions. Suggestions from AI must start with `[AI]`. There is no path that approves AI content automatically.

## Approval

`Draft > In review > Changes requested or Approved > Active`, and `Archived`. A request is for one saved version and there can be only one open for a record. A new save closes the request as replaced. Asking for changes needs a comment. The deadline is shown; no message is sent. These approvals stay in Marketing Direction and do not appear on the office **Approvals** page.
