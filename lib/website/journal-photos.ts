// Reviewed legacy photo captions, keyed by source so reordering preserves identity.
const archive: Record<string, string[]> = {
  "https://office.localalike.com/api/website/photo?id=3febdbfae26224d59fb9ceb0215e79b8b61875505f5463e81bd69c8e661c2569": [
    "The valley below Phu Chom Lao",
    "A bend in the river reflects the sky below the hazy hills of Tha Li, Loei.",
    "มองจากภูชมลาว",
    "สายน้ำคดโค้งสะท้อนแสงใต้แนวเขาสลับชั้นในอำเภอท่าลี่ จังหวัดเลย"
  ],
  "https://office.localalike.com/api/website/photo?id=d54e194e5e0a4265eda8500cc8964cbde95d9d0663605f64d61dbf664bed50fc": [
    "Along the lane in Khlong Toei",
    "A guide in red walks ahead of visitors on a narrow lane in Khlong Toei, Bangkok.",
    "เดินตามเจ้าบ้านในคลองเตย",
    "เจ้าบ้านสวมเสื้อสีแดงเดินนำกลุ่มผู้มาเยือนในซอยแคบ ๆ ที่คลองเตย กรุงเทพฯ"
  ],
  "https://office.localalike.com/api/website/photo?id=a2d4c3c0a4b7ac8d745e532f7a3d068521d213a6cdb011f0432d8beb03c5a765": [
    "A pause on Koh Klang",
    "Two bicycles stand beside an open garden gate on Koh Klang in Krabi.",
    "พักระหว่างทางบนเกาะกลาง",
    "จักรยานสองคันจอดริมทางข้างประตูสวนที่เปิดอยู่บนเกาะกลาง กระบี่"
  ],
  "https://office.localalike.com/api/website/photo?id=e6297c675e5dd350fa90396e6f03dc1022f9c2294877ddc372986339cb9c33f2": [
    "The view from Pha Mi",
    "A wooden lookout beneath a Thai sign for Pha Mi overlooks the hills of Chiang Rai.",
    "วิวจากผาหมี",
    "ป้ายที่นี่ผาหมีเหนือจุดชมวิวไม้ มองเห็นแนวเขาในเชียงราย"
  ],
  "https://office.localalike.com/api/website/photo?id=8297c32b4121985fce83c624c801ecaf8351c03f37a0f80311e5b9b6ffbee714": [
    "Morning coffee aboard",
    "A man pours from a metal kettle into glasses aboard a blue wooden boat at Ban Laem, Tha Sala.",
    "มื้อเช้าบนเรือ",
    "ผู้ชายกำลังรินน้ำจากกาโลหะใส่แก้วบนเรือไม้สีฟ้าที่บ้านแหลม ท่าศาลา"
  ],
  "https://office.localalike.com/api/website/photo?id=3bf9ca54fc40e559005efb8896d7b0d8b942cd8929e4e0d7f0bb210b4245592c": [
    "Outdoors in Ban Tham Suea",
    "A group walks under trees in a Local Alike anniversary photograph about green tourism at Ban Tham Suea.",
    "วันเรียนรู้ที่บ้านถ้ำเสือ",
    "ภาพชุดครบรอบของ Local Alike ผู้ร่วมกิจกรรมเดินใต้ร่มไม้ที่บ้านถ้ำเสือ พร้อมข้อความเรื่องการท่องเที่ยวสีเขียว"
  ],
  "https://office.localalike.com/api/website/photo?id=f88a6ac82c07b18509511077e5fb1a96171d79796ded6407c5d5dd1b398a5f39": [
    "On the hillside in Hloyo",
    "Two women in embroidered clothing stand at a wooden railing overlooking hillside homes in Hloyo.",
    "บ้านหล่อโยบนไหล่เขา",
    "ผู้หญิงสองคนในชุดปักลายยืนข้างราวไม้ มีบ้านเรือนบนเนินเขาที่หล่อโยอยู่ด้านหลัง"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766485737364-WZP1MVB8PLJR15JW8NTJ/43.png": [
    "Blossoms above the village",
    "Pink blossoms rise above timber houses on a sunlit hillside.",
    "สีชมพูเหนือหลังคาบ้าน",
    "ดอกไม้สีชมพูผลิบานเหนือบ้านไม้บนเนินเขา"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484440333-58PGYNOD9ZL0POI14WII/44.png": [
    "At the coffee machine",
    "Two people stand beside a coffee machine on an open terrace.",
    "มุมกาแฟริมระเบียง",
    "สองคนยืนข้างเครื่องชงกาแฟบนระเบียงเปิดโล่ง"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483027809-AIH6QU3NRSJJKNFGL6D3/22.png": [
    "A marker in the clearing",
    "A weathered concrete marker stands at the edge of the trees.",
    "หลักเก่ากลางลาน",
    "หลักคอนกรีตที่มีรอยตามกาลเวลาตั้งอยู่ริมแนวไม้"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483022471-3ZFSVAEP9H1UN1J8GZ10/20.png": [
    "Above the clouds",
    "A visitor takes a photo from a wooden lookout above low clouds.",
    "เหนือแนวเมฆ",
    "นักท่องเที่ยวนั่งถ่ายรูปบนจุดชมวิวไม้เหนือแนวเมฆ"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483030920-35L1698BPV8ZKKMUN3HL/24.png": [
    "A path through golden fields",
    "A lone walker follows a winding path between golden rice fields, with layers of mountains beyond.",
    "ทางเล็ก ๆ กลางทุ่งสีทอง",
    "คนคนหนึ่งเดินไปตามทางคดเคี้ยวกลางนาข้าวสีทอง มีแนวเขาซ้อนกันอยู่ไกล ๆ"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483023079-G9G2H5MRILMAZ4Y9XGHP/21.png": [
    "A view across the valley",
    "A turquoise walkway extends towards the mountain ridges across the valley.",
    "มองข้ามหุบเขา",
    "ทางเดินสีฟ้าทอดออกไปทางทิวเขาอีกฝั่งของหุบเขา"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483028376-R9BQ6I01GNE6PREGIPWK/23.png": [
    "A closer look at the leaves",
    "Two visitors pause under a leafy canopy to examine a branch.",
    "ชวนกันดูใบไม้",
    "นักเดินทางสองคนหยุดดูกิ่งไม้ใต้ร่มใบเขียว"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483842531-UZ7V9FYQ3Z48NKN83VTU/25.png": [
    "On the forest veranda",
    "Three people sit on a shaded wooden deck overlooking the forest.",
    "พักบนระเบียงกลางป่า",
    "สามคนนั่งพักบนระเบียงไม้ที่มองออกไปเห็นป่า"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483875175-VSZ220H3AY97IGW9P0V6/34.png": [
    "A window onto the trees",
    "A guest sits by a tall bedroom window facing the forest.",
    "ป่านอกหน้าต่าง",
    "ผู้เข้าพักนั่งริมหน้าต่างบานสูงในห้องที่หันออกสู่ป่า"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483862149-IF8524ZOKB459YJ95IX2/30.png": [
    "Crossing the stream",
    "Walkers make their way across a shallow stream beneath the trees.",
    "ลุยลำธาร",
    "กลุ่มนักเดินทางค่อย ๆ ลุยน้ำตื้นข้ามลำธารใต้ร่มไม้"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483842984-UPZMS26O912FJFILZISA/26.png": [
    "A house among the trees",
    "Warm lights shine from a hillside house surrounded by dense forest.",
    "แสงไฟในป่า",
    "แสงไฟอุ่น ๆ ส่องออกมาจากบ้านบนไหล่เขาที่ล้อมด้วยป่า"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483854735-H8AJNVVS282IZ2VXDO9X/27.png": [
    "Picking leaves by hand",
    "Two people reach into the tall green shrubs to pick leaves.",
    "เก็บใบไม้ด้วยมือ",
    "สองคนเอื้อมมือเก็บใบจากพุ่มไม้สูง"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483855168-LZ3JV1MZ76H06I9ME1KG/28.png": [
    "Among the tea bushes",
    "Visitors spread out among green tea bushes on the slope.",
    "กลางแปลงชา",
    "นักท่องเที่ยวกระจายกันอยู่ท่ามกลางพุ่มชาบนเนิน"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483861034-B132EJP2VDW99FWFUZRG/29.png": [
    "A pause on the hillside",
    "Visitors look across a green valley from a narrow trail.",
    "พักชมวิวระหว่างทาง",
    "นักเดินทางหยุดมองหุบเขาสีเขียวจากทางเดินแคบ ๆ"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483867447-NTMMPH95W9HU4788QI4H/31.png": [
    "Across the footbridge",
    "Walkers cross a narrow bridge from the forest one at a time.",
    "ข้ามสะพานเล็ก",
    "นักเดินทางทยอยข้ามสะพานแคบ ๆ ที่เชื่อมกับเส้นทางในป่า"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483870022-PY55UIXH42NDBUKT9H49/32.png": [
    "Along the garden path",
    "Visitors stop to look at plants growing beside a village path.",
    "สวนริมทาง",
    "กลุ่มนักท่องเที่ยวหยุดดูต้นไม้ริมทางเดินในหมู่บ้าน"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766483874416-O9RHE9LYJZ9533JCXZYY/33.png": [
    "The valley at dusk",
    "Soft evening light falls on rooftops tucked between wooded hills.",
    "ยามเย็นในหุบเขา",
    "แสงอ่อนยามเย็นส่องลงบนหลังคาบ้านระหว่างเนินเขา"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/598c9715-1773-4f79-8965-5dc4e2556262/LA+IG+Instagram.png": [
    "A quiet moment in Khun Chang Kian",
    "A dog rests in the sunlight against a backdrop of pink blossoms.",
    "มุมสงบที่ขุนช่างเคี่ยน",
    "สุนัขนอนรับแดด มีดอกไม้สีชมพูเป็นฉากหลัง"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484429681-YIL896RHZMC12OYLZROP/38.png": [
    "The village road",
    "Branches arch over a quiet road lined with flowering trees.",
    "ถนนในหมู่บ้าน",
    "กิ่งไม้โน้มเหนือถนนสายเล็กที่มีต้นไม้ออกดอกอยู่สองข้างทาง"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484429202-XY682FONGS9XVWPFB8QX/39.png": [
    "Smoke in the morning light",
    "Smoke rises from a roadside stall as a vendor tends the grill.",
    "ควันเหนือเตา",
    "ควันลอยจากเตาย่างในร้านเล็ก ๆ ริมทาง"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484433286-HO17TD4O2XEZLGPFZQOR/40.png": [
    "Inside the coffee workshop",
    "A group gathers around a coffee machine in an open wooden building.",
    "เยี่ยมชมโรงกาแฟ",
    "กลุ่มผู้มาเยือนยืนล้อมเครื่องทำกาแฟในอาคารไม้เปิดโล่ง"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484434431-31VSD02WE63ACC9T29RB/41.png": [
    "Coffee by the roadside",
    "A painted coffee sign marks a small roadside shop beneath the trees.",
    "กาแฟริมทาง",
    "ป้ายกาแฟหน้าร้านเล็ก ๆ ตั้งอยู่ใต้ร่มไม้ริมถนน"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484436954-1X5SJ5JHE5ZDQNK29IZZ/42.png": [
    "Through the foliage",
    "Two visitors look up into the branches along a shaded trail.",
    "ใต้ร่มไม้",
    "นักเดินทางสองคนเงยหน้ามองกิ่งไม้ข้างทางเดินในร่ม"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484438219-251UI2O1A56C31WGHE4I/43.png": [
    "Village in bloom",
    "Wooden roofs and pink flowering trees line the hillside.",
    "ฤดูดอกไม้ในหมู่บ้าน",
    "หลังคาบ้านไม้เรียงตัวท่ามกลางต้นไม้ที่กำลังออกดอกสีชมพู"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484717042-81YEU05HA8JZU2B66HA5/36.png": [
    "Huts in the rice fields",
    "Small huts sit among sunlit rice terraces at the forest edge.",
    "กระท่อมกลางนา",
    "กระท่อมเล็ก ๆ ตั้งอยู่กลางนาขั้นบันไดริมป่า"
  ],
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/1766484717912-8B4I24OZ0AUQHUZFYWUK/35.png": [
    "At the waterfall",
    "Water pours over a rocky ledge into a stream surrounded by trees.",
    "ริมน้ำตก",
    "สายน้ำไหลลงจากชั้นหินสู่ลำธารที่ล้อมรอบด้วยต้นไม้"
  ]
};
export function journalPhoto(src:string, thai:boolean, alt:string, heading:string, context:string) {
  const row = archive[src];
  const clean = /\.(png|webp|jpe?g|gif|avif)$/i.test(alt.trim()) ? "" : alt.trim();
  const title = row?.[thai ? 2 : 0] || heading;
  const description = clean || row?.[thai ? 3 : 1] || context;
  // The bilingual Journal template opens each summary with a verified visual caption.
  const lead = src.startsWith("https://office.localalike.com/api/website/photo?id=")
    ? context.split(thai ? / ชวน| ลอง| เผื่อ/ : /[.!?]\s/)[0].trim() : "";
  return {title,description,alt:clean || row?.[thai ? 3 : 1] || lead || heading};
}
