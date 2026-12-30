// The audit log's one map: which part of the back office an address belongs to, what a person reads for it, and what
// is left out. tests/audit-log.cjs fails when a route that writes is missing here. Pure data: no storage, no network.

export type Words = readonly [en: string, th: string];
/** The groups of the back-office menu, in menu order. */
export const CATEGORIES = {
  work: ["Work & approvals", "งานและการอนุมัติ"],
  marketing: ["Marketing", "การตลาด"],
  website: ["Website", "เว็บไซต์"],
  sales: ["Sales", "ฝ่ายขาย"],
  operations: ["Operations", "ปฏิบัติการ"],
  finance: ["Finance", "การเงิน"],
  products: ["Products & pricing", "สินค้าและราคา"],
  projects: ["Projects", "โปรเจกต์"],
  central: ["Company documents", "เอกสารบริษัท"],
  people: ["People & access", "บุคลากรและสิทธิ์"],
  sharing: ["External sharing", "การแชร์ให้บุคคลภายนอก"],
  tools: ["Ideas & links", "ไอเดียและลิงก์"],
  ai: ["AI Office", "AI Office"],
  settings: ["Connections & system", "การเชื่อมต่อและระบบ"],
  other: ["Other", "อื่น ๆ"],
} as const satisfies Record<string, Words>;
export type Category = keyof typeof CATEGORIES;

export type Route = {
  category: Category;
  /** What the address works on, as the reader sees it. */
  name: Words;
  /** Another category and name when the address says ?module=… */
  module?: Record<string, readonly [Category, Words]>;
  /** Body fields that hold the record's ID here, looked at before the usual ones (ID_KEYS in event.ts). */
  id?: readonly string[];
  /** The record is a colleague or collaborator, so their work email may stand as its ID. Never for customers. */
  person?: true;
  /** The record's own title may be kept. Left out wherever a title or name could be a customer's. */
  title?: true;
  /** Requests that only read although they are not GET, or that are noise. `true` leaves the whole address out. */
  skip?: true | readonly string[];
  /** Saved by itself while someone types: one entry for the same person, record and result in ten minutes. */
  quiet?: true | readonly string[];
  /** Full wording of an action whose name does not say what happened. Others are worded from VERBS. */
  actions?: Record<string, Words>;
};

const MODULES: Route["module"] = {
  partnerships: ["marketing", ["Partnership", "ความร่วมมือระยะยาว"]], ads: ["marketing", ["Advertisement", "โฆษณา"]],
  chats: ["marketing", ["Internal chat", "แชทภายใน"]], reports: ["marketing", ["Report", "รายงาน"]],
  engagement: ["marketing", ["Engagement", "การมีส่วนร่วม"]], campaign: ["marketing", ["Campaign", "แคมเปญ"]], outsource: ["marketing", ["Outsource team", "ทีมภายนอก"]],
  bookings: ["operations", ["Departure readiness", "ความพร้อมก่อนเดินทาง"]], partners: ["operations", ["Supplier or community", "ผู้ให้บริการและชุมชน"]], incidents: ["operations", ["Issue or incident", "ปัญหาและเหตุการณ์"]],
  budgets: ["finance", ["Budget", "งบประมาณ"]], expenses: ["finance", ["Expense claim", "การเบิกค่าใช้จ่าย"]],
  directory: ["people", ["Employee directory", "รายชื่อพนักงาน"]], leave: ["people", ["Leave request", "คำขอลา"]],
  policies: ["central", ["SOP or policy", "ระเบียบและนโยบาย"]], documents: ["central", ["Shared document", "เอกสารที่ใช้ร่วมกัน"]],
};

/** API addresses as the files under app/ name them. */
export const ROUTES: Record<string, Route> = {
  // Work & approvals
  "/api/approvals": { category: "work", name: ["Approval step", "ขั้นตอนอนุมัติ"], id: ["task"], actions: { upgrade_publish: ["Changed to a publishing approval", "เปลี่ยนเป็นการอนุมัติเผยแพร่"] } },
  "/api/assignments": { category: "work", name: ["Work request", "คำขอมอบหมายงาน"], quiet: ["edit_draft"], actions: { edit_draft: ["Edited the draft", "แก้ไขฉบับร่าง"], execute: ["Created the linked task", "สร้างงานที่เชื่อมโยง"], prepare: ["Reviewed", "ตรวจรับ"], follow_up: ["Followed up", "ติดตาม"] } },
  "/api/tasks": { category: "work", name: ["Task", "งาน"], title: true },
  "/api/task-notifications": { category: "work", name: ["Inbox", "กล่องข้อความ"], skip: true },
  "/api/work/coordination": { category: "work", name: ["Work follow-up", "การติดตามงาน"] },
  "/api/work/ownership": { category: "work", name: ["Task ownership", "ผู้รับผิดชอบงาน"] },
  "/api/work/responsibilities": { category: "work", name: ["Follow-up schedule", "กำหนดการติดตามงาน"], id: ["ref"], skip: ["notice"] },
  "/api/work/task-department": { category: "work", name: ["Task department", "แผนกของงาน"], id: ["task"] },
  "/api/workflow-templates": { category: "work", name: ["Workflow template", "แม่แบบขั้นตอนงาน"], title: true, id: ["id", "template"] },
  // The first two steps of an upload only reserve a place; "complete" is the file itself.
  "/api/private-uploads": { category: "work", name: ["File", "ไฟล์"], skip: [""], actions: { complete: ["Uploaded", "อัปโหลด"] } },
  "/api/private-uploads/token": { category: "work", name: ["File", "ไฟล์"], skip: true },
  // Marketing
  "/api/studio": { category: "marketing", name: ["Studio record", "รายการใน Studio"], title: true },
  "/api/studio/assets": { category: "marketing", name: ["Creative review", "ตรวจงานครีเอทีฟ"], id: ["content"], actions: { attach: ["Attached a file", "แนบไฟล์"], remove: ["Removed a file", "นำไฟล์ออก"], reorder: ["Reordered files", "จัดลำดับไฟล์"], resolve: ["Resolved a comment", "ปิดความเห็น"], comment: ["Commented", "แสดงความเห็น"] } },
  "/api/studio/cancelled": { category: "marketing", name: ["Tasks of cancelled records", "งานของรายการที่ยกเลิก"] },
  "/api/studio/destinations": { category: "marketing", name: ["Post destinations", "ช่องทางเผยแพร่"], id: ["content"] },
  "/api/studio/publish-plans": { category: "marketing", name: ["Publishing schedule", "กำหนดการเผยแพร่"], id: ["content"] },
  "/api/studio/publishing": { category: "marketing", name: ["Publishing", "การเผยแพร่"], id: ["content"], quiet: ["advance"], actions: { prepare: ["Prepared", "เตรียม"], advance: ["Continued", "ดำเนินการต่อ"], reconcile: ["Checked the result of", "ตรวจผล"], saveLink: ["Saved the post link of", "บันทึกลิงก์โพสต์"] } },
  "/api/studio/reminders": { category: "marketing", name: ["Task reminder email", "อีเมลเตือนงาน"], id: ["draftId"], actions: { "": ["Sent", "ส่ง"] } },
  "/api/studio/task-deadlines": { category: "marketing", name: ["Task deadline", "กำหนดส่งงาน"], id: ["task", "content"] },
  "/api/marketing-operations": { category: "marketing", name: ["Marketing record", "รายการการตลาด"], title: true },
  "/api/planner": { category: "marketing", name: ["Content row", "แถวคอนเทนต์"], id: ["row"] },
  "/api/marketing-direction": { category: "marketing", name: ["Marketing direction", "ทิศทางการตลาด"], title: true },
  "/api/marketing-direction/dashboard": { category: "marketing", name: ["Marketing direction board", "บอร์ดทิศทางการตลาด"], quiet: true },
  "/api/marketing-direction/workspace": { category: "marketing", name: ["Annual marketing plan", "แผนการตลาดประจำปี"], quiet: ["draft"], actions: { year: ["Created a year in", "สร้างปีใน"], grant: ["Changed access to", "เปลี่ยนสิทธิ์"], migrate: ["Copied the old records into", "คัดลอกข้อมูลเดิมเข้า"], draft: ["Saved a draft of", "บันทึกฉบับร่าง"] } },
  "/api/marketing-direction/media": { category: "marketing", name: ["Marketing plan file", "ไฟล์แผนการตลาด"], actions: { "": ["Uploaded", "อัปโหลด"] } },
  "/api/kpi": { category: "marketing", name: ["KPI", "KPI"], id: ["recordId", "kpiId"], skip: ["kpi.getAccess"], actions: { "kpi.setAccess": ["Changed access to", "เปลี่ยนสิทธิ์"], "kpi.recordProgress": ["Recorded progress of", "บันทึกความคืบหน้า"], "kpi.records.syncMeta": ["Refreshed from Meta", "ดึงผลจาก Meta"], "kpi.records.refreshMeta": ["Refreshed from Meta", "ดึงผลจาก Meta"] } },
  "/api/meta/comments": { category: "marketing", name: ["Social comment", "คอมเมนต์โซเชียล"], id: ["commentId"], actions: { "": ["Replied to", "ตอบ"] } },
  "/api/meta/posts": { category: "marketing", name: ["Post results", "ผลโพสต์"], skip: true },
  "/api/surveys": { category: "marketing", name: ["Survey", "แบบสอบถาม"], actions: { "case-request": ["Sent a follow-up request from", "ส่งคำขอติดตามจาก"], "save-routing": ["Saved the routing of", "บันทึกผู้รับเรื่องของ"] } },
  "/api/promotions": { category: "marketing", name: ["Promotion", "โปรโมชัน"], title: true },
  "/api/promotions/affiliates": { category: "marketing", name: ["Affiliate", "พันธมิตรแนะนำลูกค้า"], actions: { paid: ["Marked as paid", "บันทึกว่าจ่ายแล้ว"], prepare: ["Prepared payouts for", "เตรียมยอดจ่าย"], settings: ["Changed the settings of", "เปลี่ยนการตั้งค่า"] } },
  "/api/promotions/programs": { category: "marketing", name: ["Trip promotion", "โปรโมชันทริป"] },
  "/api/ugc": { category: "marketing", name: ["Creator or collaboration", "ครีเอเตอร์และความร่วมมือ"], skip: ["calculateEligibility"] },
  "/api/ugc/connection": { category: "marketing", name: ["Creator connection", "การเชื่อมต่อครีเอเตอร์"] },
  "/api/ugc/draft": { category: "marketing", name: ["Deliverable draft", "ร่างชิ้นงานครีเอเตอร์"], quiet: true },
  "/api/ugc/generation": { category: "marketing", name: ["Content from a collaboration", "คอนเทนต์จากความร่วมมือ"], skip: ["preview", "step"] },
  "/api/ugc/links": { category: "marketing", name: ["Collaboration link", "ลิงก์ความร่วมมือ"] },
  "/api/ugc/relationships": { category: "marketing", name: ["Creator relationship", "ความเชื่อมโยงของครีเอเตอร์"] },
  "/api/ugc/report": { category: "marketing", name: ["Creator report", "รายงานจากครีเอเตอร์"], skip: ["evidence", "read"] },
  "/api/ugc/uploads": { category: "marketing", name: ["Creator evidence file", "ไฟล์หลักฐานครีเอเตอร์"], actions: { "": ["Uploaded", "อัปโหลด"] } },
  // Website
  "/api/website": { category: "website", name: ["Website content", "เนื้อหาเว็บไซต์"], title: true },
  // Sales. Titles and names here can be a customer's, so none is kept.
  "/api/website/orders": { category: "sales", name: ["Booking", "การจอง"], actions: { record: ["Recorded", "บันทึก"], "pay-link": ["Made a payment link for", "สร้างลิงก์ชำระเงินของ"] } },
  "/api/finance/stripe-sales": { category: "finance", name: ["Stripe sales report", "รายงานการขายผ่าน Stripe"], id: ["intent"], skip: ["sync"], actions: { note: ["Added the trip and seller of a payment in", "ระบุทริปและผู้ขายของรายการใน"] } },
  "/api/website/questions": { category: "sales", name: ["Traveller questions", "คำถามสำหรับผู้เดินทาง"], id: ["slug"], actions: { reset: ["Went back to the default", "กลับไปใช้ค่าเริ่มต้นของ"] } },
  "/api/website/requests": { category: "sales", name: ["Customer request", "คำขอจากลูกค้า"], actions: { draft: ["Saved a draft for", "บันทึกฉบับร่างของ"] } },
  "/api/website/chats": { category: "sales", name: ["Customer chat", "แชทลูกค้า"], actions: { "": ["Replied in", "ตอบใน"], status: ["Changed the status of", "เปลี่ยนสถานะ"] } },
  "/api/trip-links": { category: "sales", name: ["Departure", "รอบเดินทาง"], id: ["departureId", "id", "trip", "tripSlug"], skip: ["checkDeparture"], actions: { setType: ["Changed the trip type of", "เปลี่ยนประเภททริปของ"], setAutoSetting: ["Changed the automatic setting of", "เปลี่ยนการตั้งค่าอัตโนมัติของ"], setLiveSeats: ["Changed live seats of", "เปลี่ยนการแสดงที่นั่งของ"] } },
  "/api/program-tasks": { category: "sales", name: ["Program task", "งานของโปรแกรม"] },
  "/api/sales/journey": { category: "sales", name: ["Group departure", "รอบเดินทางแบบกลุ่ม"], actions: { "publish-group": ["Published", "เผยแพร่"] } },
  "/api/sales-performance": { category: "sales", name: ["Sales target", "เป้าการขาย"] },
  "/api/crm": { category: "sales", name: ["Customer or organisation", "ลูกค้าและองค์กร"], actions: { "duplicate.dismiss": ["Dismissed a duplicate of", "ปิดรายการซ้ำของ"], "merge.undo": ["Undid the merge of", "ยกเลิกการรวม"], "activity.add": ["Added an activity to", "เพิ่มกิจกรรมใน"], "contact.primary": ["Changed the main contact of", "เปลี่ยนผู้ติดต่อหลักของ"], "contact.add": ["Added a contact to", "เพิ่มผู้ติดต่อใน"], "contact.remove": ["Removed a contact from", "นำผู้ติดต่อออกจาก"], "relation.add": ["Added a relation to", "เพิ่มความสัมพันธ์ของ"], "relation.end": ["Ended a relation of", "สิ้นสุดความสัมพันธ์ของ"], "link.move": ["Moved a booking or request of", "ย้ายการจองหรือคำขอของ"] } },
  "/api/itineraries": { category: "sales", name: ["Itinerary request", "คำขอแผนการเดินทาง"], module: { operationsItinerary: ["operations", ["Itinerary production", "การจัดทำแผนการเดินทาง"]] } },
  // Operations
  "/api/sales-master/files": { category: "operations", name: ["Itinerary file", "ไฟล์แผนการเดินทาง"], actions: { "": ["Uploaded", "อัปโหลด"] } },
  // Finance
  "/api/finance/payments": { category: "finance", name: ["Payments", "การชำระเงิน"], id: ["order"], actions: { refunds: ["Checked refunds in", "ตรวจการคืนเงินใน"] } },
  "/api/website/payments": { category: "finance", name: ["Online payments", "การรับชำระเงินออนไลน์"], id: ["trip"], actions: { "": ["Saved the keys of", "บันทึกคีย์ของ"], mode: ["Changed the mode of", "เปลี่ยนโหมดของ"], trip: ["Changed a trip in", "เปลี่ยนการตั้งค่าทริปใน"], clear: ["Removed the keys of", "ลบคีย์ของ"], payout: ["Sent a bank transfer from", "โอนเงินเข้าบัญชีจาก"] } },
  "/api/performance": { category: "finance", name: ["Trip cost check", "การตรวจต้นทุนทริป"], id: ["expenseId", "projectId"], actions: { mark: ["Classified a cost in", "จัดประเภทต้นทุนใน"] } },
  // Products & pricing
  "/api/pricing": { category: "products", name: ["Price or cost record", "ข้อมูลราคาและต้นทุน"], skip: ["import.plan", "import.verify"], actions: { quote: ["Changed a quotation in", "เปลี่ยนใบเสนอราคาใน"], rate: ["Changed a rate in", "เปลี่ยนอัตราใน"], toQuote: ["Made a quotation from", "สร้างใบเสนอราคาจาก"], "project.close": ["Closed the project costing in", "ปิดต้นทุนโปรเจกต์ใน"], "project.reopen": ["Reopened the project costing in", "เปิดต้นทุนโปรเจกต์อีกครั้งใน"] } },
  "/api/commerce": { category: "products", name: ["Product or order", "สินค้าและคำสั่งซื้อ"], actions: { fulfilment: ["Changed the delivery of", "เปลี่ยนสถานะจัดส่งของ"], "record-sale": ["Recorded a sale of", "บันทึกการขาย"], "move-stock": ["Moved stock of", "ปรับสต็อก"] } },
  // Projects
  "/api/projects/categories": { category: "projects", name: ["Project category", "หมวดหมู่โปรเจกต์"], title: true },
  "/api/projects/finance": { category: "projects", name: ["Project finance", "การเงินโปรเจกต์"], actions: { expense: ["Saved an expense in", "บันทึกค่าใช้จ่ายใน"], budget: ["Saved a budget in", "บันทึกงบประมาณใน"], config: ["Changed the settings of", "เปลี่ยนการตั้งค่า"], revenue: ["Changed revenue in", "เปลี่ยนรายรับใน"] } },
  "/api/project-access": { category: "projects", name: ["Project access", "สิทธิ์ในโปรเจกต์"], skip: ["POST"] },
  "/api/studio/project-creators": { category: "projects", name: ["Project creators", "ครีเอเตอร์ของโปรเจกต์"] },
  "/api/studio/project-settings": { category: "projects", name: ["Project settings", "การตั้งค่าโปรเจกต์"], actions: { catalog: ["Changed the option list of", "เปลี่ยนรายการตัวเลือกของ"] } },
  "/api/studio/project-shares": { category: "sharing", name: ["Project link", "ลิงก์โปรเจกต์"], actions: { DELETE: ["Switched off", "ปิด"] } },
  "/api/studio/project-team": { category: "projects", name: ["Project team", "ทีมโปรเจกต์"] },
  "/api/company": { category: "central", name: ["Company record", "รายการบริษัท"], title: true, module: MODULES },
  // People & access
  "/api/people": { category: "people", name: ["Person or department", "บุคคลหรือแผนก"], person: true, title: true, actions: { organization: ["Changed the organization details of", "เปลี่ยนข้อมูลองค์กรของ"], profile: ["Changed the profile of", "เปลี่ยนโปรไฟล์ของ"], unit: ["Saved a department in", "บันทึกแผนกใน"], order: ["Reordered departments in", "จัดลำดับแผนกใน"], seed: ["Set up departments in", "ตั้งต้นแผนกใน"] } },
  "/api/people/me": { category: "people", name: ["Own profile", "โปรไฟล์ของตนเอง"] },
  "/api/roles": { category: "people", name: ["Access rights", "สิทธิ์การใช้งาน"], person: true, actions: { syncDirectory: ["Matched to the directory", "จับคู่กับรายชื่อพนักงาน"], DELETE: ["Removed sign-in and", "ยกเลิกการเข้าสู่ระบบและ"] } },
  "/api/roles/department-acceptance": { category: "people", name: ["Department heads", "หัวหน้าแผนก"], person: true },
  // External sharing
  "/api/sharing": { category: "sharing", name: ["Shared link", "ลิงก์ที่แชร์"], skip: ["describe", "inspect", "preview", "preview-file", "create-batch"], actions: { "create-begin": ["Started", "เริ่มสร้าง"], "create-finish": ["Created", "สร้าง"], "disable-collaborator": ["Blocked a collaborator from", "ระงับผู้ร่วมงานจาก"], "copy-link": ["Copied", "คัดลอก"], "legacy-copy": ["Copied", "คัดลอก"] } },
  "/api/external-reviews": { category: "sharing", name: ["External review", "การตรวจงานภายนอก"], skip: ["list", "messages", "file"], actions: { message: ["Wrote in", "เขียนข้อความใน"] } },
  "/api/external-collaboration": { category: "sharing", name: ["Shared work", "งานที่แชร์ไว้"], skip: ["google-session", "verify-request", "verify", "logout", "list", "read", "open", "reviews", "review-messages", "review-file", "thread", "file"], actions: { interact: ["Responded to", "ตอบกลับ"], "review-message": ["Wrote in", "เขียนข้อความใน"], "review-decision": ["Reviewed", "ตรวจ"] } },
  "/api/external-collaboration/upload": { category: "sharing", name: ["Shared work file", "ไฟล์งานที่แชร์ไว้"], actions: { "": ["Uploaded", "อัปโหลด"] } },
  // Tools
  "/api/ideas": { category: "tools", name: ["Idea or board", "ไอเดียและบอร์ด"], title: true, skip: ["idea.position"], quiet: ["idea.save", "scene.save", "board.update"], actions: { "scene.save": ["Drew on", "วาดบน"], "board.meta": ["Changed the details of", "เปลี่ยนรายละเอียดของ"] } },
  "/api/ideas/convert": { category: "tools", name: ["Content from an idea", "คอนเทนต์จากไอเดีย"], actions: { "": ["Created", "สร้าง"] } },
  "/api/ideas/file": { category: "tools", name: ["Idea board file", "ไฟล์ในบอร์ดไอเดีย"], actions: { "": ["Uploaded", "อัปโหลด"] } },
  "/api/ideas/preview": { category: "tools", name: ["Link preview", "ตัวอย่างลิงก์"], skip: true },
  "/api/links": { category: "tools", name: ["Link", "ลิงก์"], title: true, actions: { category: ["Saved a category of", "บันทึกหมวดหมู่ของ"], removeCategory: ["Removed a category of", "ลบหมวดหมู่ของ"], orderCategories: ["Reordered the categories of", "จัดลำดับหมวดหมู่ของ"], bulk: ["Changed several of", "เปลี่ยนหลายรายการใน"] } },
  // AI Office
  "/api/workforce": { category: "ai", name: ["AI task or agent", "งานและผู้ช่วย AI"], title: true, skip: ["activity_heartbeat", "heartbeat"], actions: { chat: ["Wrote to", "เขียนถึง"], message: ["Wrote in", "เขียนข้อความใน"], ask: ["Asked in", "ถามใน"], setAgent: ["Changed the settings of", "เปลี่ยนการตั้งค่า"], setSupervision: ["Changed the supervisor of", "เปลี่ยนผู้ดูแล"] } },
  "/api/workforce/layout": { category: "ai", name: ["Office layout", "ผังออฟฟิศ"] },
  "/api/workforce/presence": { category: "ai", name: ["Presence", "สถานะออนไลน์"], skip: true },
  "/api/workforce/questions": { category: "ai", name: ["AI question", "คำถามจาก AI"] },
  "/mcp": { category: "ai", name: ["AI tool", "เครื่องมือ AI"], skip: ["", "read_company_workspace", "read_ai_workforce", "read_delegated_work", "return_ai_workforce_work.activity_heartbeat"], actions: { return_ai_workforce_work: ["Returned work through", "ส่งงานผ่าน"], remind_delegated_work: ["Sent a reminder through", "ส่งการเตือนผ่าน"], sync_approved_meta_kpis: ["Refreshed KPIs through", "อัปเดต KPI ผ่าน"] } },
  // Connections & system
  "/api/meta/callback": { category: "settings", name: ["Meta connection", "การเชื่อมต่อ Meta"], actions: { "": ["Connected", "เชื่อมต่อ"] } },
  "/api/meta/disconnect": { category: "settings", name: ["Meta connection", "การเชื่อมต่อ Meta"], actions: { DELETE: ["Disconnected", "ยกเลิก"] } },
  "/api/meta/page": { category: "settings", name: ["Meta Page connection", "การเชื่อมต่อเพจ Meta"], id: ["pageId"] },
  "/api/meta/settings": { category: "settings", name: ["Meta app settings", "การตั้งค่าแอป Meta"] },
  "/api/meta/token": { category: "settings", name: ["Meta access", "สิทธิ์เข้าถึง Meta"] },
  // Run by the schedulers with their own secret. A person is recorded only if a signed-in one calls them.
  "/api/internal/meta-sync": { category: "settings", name: ["Meta refresh", "การอัปเดต Meta"] },
  "/api/internal/migration-meta": { category: "settings", name: ["Meta migration", "การย้ายข้อมูล Meta"] },
  "/api/internal/payment-expiry": { category: "settings", name: ["Payment expiry", "การหมดอายุการชำระเงิน"] },
  "/api/internal/studio-publish": { category: "settings", name: ["Scheduled publishing", "การเผยแพร่ตามกำหนด"] },
};

/** Pages whose forms save directly (server actions). The longest matching start wins. */
export const PAGES: Record<string, Route> = {
  "/programs/partners": { category: "sales", name: ["Program partners", "พาร์ตเนอร์ของโปรแกรม"] },
  "/programs": { category: "sales", name: ["Tour programs", "โปรแกรมทัวร์"] },
};

/** GET addresses that change something. */
export const WRITING_READS = new Set(["/api/meta/callback"]);

/** Not back-office work: the public website, partners who sell our trips, payment notices and signing in. */
export const OUT_OF_SCOPE = ["/api/site/", "/api/v1/", "/api/partner-site/", "/api/auth/", "/api/stripe/", "/site", "/partner-site", "/partner-rates", "/proposal", "/go/"];
export const outOfScope = (path: string) => OUT_OF_SCOPE.some((start) => path === start.replace(/\/$/, "") || path.startsWith(start.endsWith("/") ? start : start + "/"));

const UNKNOWN: Route = { category: "other", name: ["Back office", "ระบบหลังบ้าน"] };
const patterns = Object.entries(ROUTES).filter(([path]) => path.includes("[")).map(([path, route]) => [new RegExp("^" + path.replace(/\[\.\.\.[^\]]+\]/g, ".+").replace(/\[[^\]]+\]/g, "[^/]+") + "$"), route] as const);
/** A new address that nobody has named yet is still recorded, under Other. */
export function routeFor(path: string): Route {
  const at = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (Object.hasOwn(ROUTES, at)) return ROUTES[at];
  const matched = patterns.find(([pattern]) => pattern.test(at));
  if (matched) return matched[1];
  const page = Object.keys(PAGES).filter((start) => at === start || at.startsWith(start + "/")).sort((a, b) => b.length - a.length)[0];
  return page ? PAGES[page] : UNKNOWN;
}

/** What an action name says happened. The first known word of the name decides, so "board.create" reads as "Created". */
const VERBS: Record<string, Words> = {
  create: ["Created", "สร้าง"], add: ["Added", "เพิ่ม"], insert: ["Added", "เพิ่ม"], save: ["Saved", "บันทึก"], record: ["Recorded", "บันทึก"], update: ["Updated", "แก้ไข"], edit: ["Edited", "แก้ไข"], amend: ["Changed", "แก้ไข"], set: ["Changed", "เปลี่ยน"],
  delete: ["Deleted", "ลบ"], remove: ["Removed", "นำออก"], clear: ["Cleared", "ล้าง"], archive: ["Archived", "เก็บถาวร"], restore: ["Restored", "กู้คืน"], rename: ["Renamed", "เปลี่ยนชื่อ"], reorder: ["Reordered", "จัดลำดับ"], order: ["Reordered", "จัดลำดับ"], move: ["Moved", "ย้าย"], duplicate: ["Copied", "ทำสำเนา"], merge: ["Merged", "รวม"],
  approve: ["Approved", "อนุมัติ"], decline: ["Declined", "ปฏิเสธ"], reject: ["Rejected", "ปฏิเสธ"], revise: ["Sent back", "ส่งกลับให้แก้"], decide: ["Decided", "ตัดสินใจ"], request: ["Asked for approval of", "ขออนุมัติ"], submit: ["Submitted", "ส่ง"], resubmit: ["Submitted again", "ส่งอีกครั้ง"], withdraw: ["Withdrew", "ถอนคำขอ"], review: ["Reviewed", "ตรวจ"], verify: ["Verified", "ยืนยัน"], confirm: ["Confirmed", "ยืนยัน"], accept: ["Accepted", "ตอบรับ"],
  cancel: ["Cancelled", "ยกเลิก"], refund: ["Refunded", "คืนเงิน"], suspend: ["Suspended", "ระงับ"], disable: ["Switched off", "ปิด"], revoke: ["Revoked", "ยกเลิกสิทธิ์"], renew: ["Renewed", "ต่ออายุ"], activate: ["Activated", "เปิดใช้"], publish: ["Published", "เผยแพร่"], schedule: ["Scheduled", "ตั้งเวลา"], retry: ["Tried again", "ลองอีกครั้ง"],
  assign: ["Assigned", "มอบหมาย"], reassign: ["Reassigned", "มอบหมายใหม่"], handoff: ["Handed over", "ส่งต่อ"], start: ["Started", "เริ่ม"], complete: ["Completed", "ทำเสร็จ"], close: ["Closed", "ปิด"], reopen: ["Reopened", "เปิดอีกครั้ง"], resolve: ["Resolved", "แก้ไขแล้ว"], block: ["Marked as blocked", "แจ้งว่าติดปัญหา"], wait: ["Marked as waiting", "แจ้งว่ารอ"],
  send: ["Sent", "ส่ง"], remind: ["Sent a reminder for", "ส่งเตือน"], comment: ["Commented on", "แสดงความเห็นใน"], respond: ["Answered", "ตอบ"], answer: ["Answered", "ตอบ"], ask: ["Asked about", "ถามเกี่ยวกับ"], share: ["Shared", "แชร์"], copy: ["Copied", "คัดลอก"], link: ["Linked", "เชื่อมโยง"], attach: ["Attached", "แนบ"], upload: ["Uploaded", "อัปโหลด"], apply: ["Applied", "นำไปใช้"], convert: ["Converted", "แปลง"], import: ["Imported", "นำเข้า"], adopt: ["Took on", "รับไปทำ"], vote: ["Voted on", "โหวต"], plan: ["Planned", "วางแผน"], settle: ["Settled", "ปิดยอด"],
};
const METHODS: Record<string, Words> = { POST: ["Saved", "บันทึก"], PUT: ["Saved", "บันทึก"], PATCH: ["Updated", "แก้ไข"], DELETE: ["Removed", "นำออก"], GET: ["Changed", "เปลี่ยน"] };
export const wordsOf = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** One readable line in both languages. The address and action name are kept beside it, so nothing is lost. */
export function describe(route: Route, method: string, action: string, module = ""): { category: Category; label: Words } {
  const at = route.module?.[module], category = at?.[0] ?? route.category, name = at?.[1] ?? route.name;
  const key = action || (route.actions?.[method] ? method : ""), found = route.actions && Object.hasOwn(route.actions, key) ? route.actions[key] : undefined;
  // "decide.approve" says more than "decide", so the decision is read first.
  const known = wordsOf(action), verb = known.includes("decide") && known.length > 1 ? known.filter((word) => word !== "decide") : known;
  const hit = [...verb, ...known].find((word) => Object.hasOwn(VERBS, word));
  const [en, th] = found ?? (hit ? VERBS[hit] : route.actions?.[action.split(".")[0]] ? route.actions[action.split(".")[0]] : action ? [known.join(" ").replace(/^./, (letter) => letter.toUpperCase()) + ":", known.join(" ") + ":"] as const : METHODS[method] ?? METHODS.POST);
  return { category, label: [`${en} ${/^[A-Z][a-z]/.test(name[0]) ? name[0][0].toLowerCase() + name[0].slice(1) : name[0]}`, `${th}${name[1]}`] };
}
