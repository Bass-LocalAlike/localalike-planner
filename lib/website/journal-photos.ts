// Reviewed legacy photo captions, keyed by source so reordering preserves identity.
const archive: Record<string, string[]> = {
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
  return {title,description,alt:clean || row?.[thai ? 3 : 1] || heading};
}
