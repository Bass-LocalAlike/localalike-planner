export const plans = {
  personalized: ["Personalized for you", "ออกแบบทริปในแบบคุณ", "Tell us where you’d like to go, what you enjoy and your budget. We’ll suggest an itinerary and quote.", "บอกจุดหมาย กิจกรรมที่ชอบ และงบประมาณ เพื่อให้เราจัดแผนเที่ยวและใบเสนอราคา"],
  team: ["Travel as a team", "ทริปส่วนตัวสำหรับกลุ่ม", "Plan a private trip with friends, family or colleagues. Include your starting point, preferred pace and any accessibility needs.", "เที่ยวกับเพื่อน ครอบครัว หรือเพื่อนร่วมงาน ระบุจุดเริ่มต้น จังหวะการเที่ยว และความต้องการพิเศษ"],
  proposal: ["Request a proposal", "ขอข้อเสนอโครงการ", "Share your organization’s goals, preferred location and budget so we can propose a community program.", "บอกเป้าหมายองค์กร พื้นที่ และงบประมาณ เพื่อให้เราเสนอกิจกรรมร่วมกับชุมชน"],
  corporate: ["Corporate & team building", "ทริปองค์กรและกิจกรรมสร้างทีม", "What would bring your team closer? Tell us about your team, the skills you want to build and how much time you have.", "เล่าเรื่องทีมของคุณ ทักษะที่ต้องการพัฒนา และเวลาสำหรับกิจกรรม"],
  csr: ["CSR & community programs", "กิจกรรม CSR และชุมชน", "Tell us which community priorities you’d like to support, where you can travel and how you’ll measure impact.", "ระบุประเด็นชุมชนที่อยากสนับสนุน พื้นที่ และวิธีวัดผล"],
  education: ["Education & study trips", "ทัศนศึกษาและดูงาน", "Share the learners’ ages, learning goals and supervision needs so local hosts can plan hands-on activities.", "ระบุช่วงอายุผู้เรียน เป้าหมายการเรียนรู้ และการดูแลที่ต้องการ เพื่อให้ชุมชนออกแบบกิจกรรม"],
  government: ["Government & funded projects", "โครงการภาครัฐและโครงการที่ได้รับทุน", "Include your agency, project scope, funding requirements and proposal deadline.", "ระบุหน่วยงาน ขอบเขตงาน เงื่อนไขทุน และกำหนดส่งข้อเสนอ"],
} as const;
export type Plan = keyof typeof plans;
export const planKind = (key: Plan) => key === "personalized" || key === "team" ? "private" : "corporate";
export const isPlan = (value: string): value is Plan => Object.hasOwn(plans, value);
