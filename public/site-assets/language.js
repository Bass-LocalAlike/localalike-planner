// Preserve the selected language on public navigation without changing checkout or request payloads.
(() => {
  const url = new URL(location.href),
    choice = url.searchParams.get("lang");
  const toggle = document.querySelector(".language");
  let lang = choice === "th" ? "th" : "en";
  try {
    if (choice) localStorage.setItem("la.site.lang", lang);
    else if (localStorage.getItem("la.site.lang") === "th") lang = "th";
  } catch {}
  if (document.querySelector(".mast")) {
    if (lang === "th" && document.documentElement.lang !== "th" && !choice) {
      url.searchParams.set("lang", "th");
      location.replace(url);
      return;
    }
    const menu = document.querySelector(".menu");
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary").focus();
      }
    });
    document.addEventListener("click", (e) => {
      if (!menu.contains(e.target) || e.target.closest("a")) menu.open = false;
    });
  } else if (lang === "th") {
    document.documentElement.lang = "th";
    toggle.href = "?lang=en";
    toggle.hreflang = "en";
    toggle.textContent = "EN";
    const labels = {
      "My trips": "ทริปของฉัน",
      "Your travel requests and proposals": "คำขอเดินทางและข้อเสนอของคุณ",
      "No requests yet.": "ยังไม่มีคำขอ",
      "Open an existing profile": "เปิดโปรไฟล์เดิม",
      Connect: "เชื่อมต่อ",
      "Connect another device": "เชื่อมต่ออุปกรณ์อื่น",
      "Sign out": "ออกจากระบบ",
      "Explore trips": "ดูทริปทั้งหมด",
      "Payment received": "ชำระเงินแล้ว",
      "Payment under review": "กำลังตรวจสอบการชำระเงิน",
      "Departure closed": "รอบเดินทางนี้ปิดแล้ว",
      "Waiting for more travellers": "รอผู้ร่วมเดินทาง",
      "Awaiting a proposal": "รอข้อเสนอ",
      "Awaiting a quotation": "รอใบเสนอราคา",
      "Booking confirmed": "ยืนยันการจองแล้ว",
      "Review your proposal": "ตรวจสอบข้อเสนอ",
      "View itinerary or quotation ↗": "ดูแผนการเดินทางหรือใบเสนอราคา ↗",
      "Confirm booking": "ยืนยันการจอง",
      "Pay securely": "ชำระเงิน",
      "Payment pending": "รอการชำระเงิน",
      "Online payment is currently unavailable.":
        "ยังไม่เปิดรับชำระเงินออนไลน์",
      "Contact Local Alike to restart payment.":
        "ติดต่อ Local Alike เพื่อชำระเงินอีกครั้ง",
      "Download uploaded PDF": "ดาวน์โหลด PDF",
      "Print / Save as PDF": "พิมพ์ / บันทึก PDF",
    };
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const node = walker.currentNode,
        key = node.data.trim();
      if (Object.hasOwn(labels, key))
        node.data = node.data.replace(key, labels[key]);
    }
    const code = document.querySelector("input[name=code]");
    if (code) code.placeholder = "รหัสใช้ครั้งเดียว";
  }
  // Also used by site.js after it replaces part of a page.
  const keep = (window.laKeepLanguage = () => {
    if (lang !== "th") return;
    for (const a of document.links) {
      if (
        a === toggle ||
        a.origin !== location.origin ||
        a.hasAttribute("target") ||
        a.getAttribute("href").startsWith("#") ||
        a.search.includes("pdf")
      )
        continue;
      const u = new URL(a.href);
      u.searchParams.set("lang", "th");
      a.href = u.href;
    }
  });
  keep();
})();
