// The first attraction page, added once to the website content. After that staff edit it in Planner.
// Season, time of day, pier and distance were checked against Thai tourism news on 20 December 2026.
// Prices are left out on purpose: boat operators change them. Translations are rough.
export const ATTRACTION_SEED = [
  {
    slug: "red-lotus-lake-udon-thani",
    title: "Red Lotus Lake (Talay Bua Daeng)",
    province: "udn",
    categories: ["nature", "water", "seasonal"],
    bestTime: "December to February, early morning",
    excerpt: "Every cool season, pink water lilies cover Nong Han Kumphawapi, a wide shallow lake in Udon Thani. See them by boat in the early morning.",
    // The photographer's own work, CC BY-SA 4.0: keep the credit and the link with it.
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b6/Red_Lotus_Lake%2C_Thailand.jpg/1280px-Red_Lotus_Lake%2C_Thailand.jpg",
    imageCredit: "Photo: ToeHA · CC BY-SA 4.0",
    imageLink: "https://commons.wikimedia.org/wiki/File:Red_Lotus_Lake,_Thailand.jpg",
    sections: [
      [
        { type: "heading", level: 2, text: "A lake that turns pink" },
        { type: "text", text: "Nong Han Kumphawapi is a large, shallow freshwater lake in Udon Thani, in the northeast of Thailand. In the cool season its surface fills with pink water lilies. Thai people call it Talay Bua Daeng, the sea of red lotus." },
      ],
      [
        { type: "heading", level: 2, text: "When to go" },
        { type: "text", text: "The flowers usually open from December to February. Go early: they are widest from about six to ten in the morning and close as the day gets hot. The season shifts a little every year, so ask us before you choose a date." },
      ],
      [
        { type: "heading", level: 2, text: "What you do there" },
        { type: "text", text: "- Take a small boat from Ban Diam pier, out among the flowers\n- Watch the sun come up over the lake\n- Look for water birds between the leaves" },
      ],
      [
        { type: "heading", level: 2, text: "How to get there" },
        { type: "text", text: "The lake is about 40 kilometres southeast of Udon Thani city, under an hour by car. Udon Thani has flights from Bangkok. To be on the water at sunrise, stay in the city the night before." },
      ],
    ],
    translations: {
      th: {
        title: "ทะเลบัวแดง หนองหานกุมภวาปี",
        bestTime: "ธันวาคมถึงกุมภาพันธ์ ช่วงเช้าตรู่",
        excerpt: "ทุกหน้าหนาว บัวสีชมพูจะบานเต็มหนองหานกุมภวาปี อุดรธานี นั่งเรือออกไปชมได้ตั้งแต่เช้าตรู่",
        body: "## หนองน้ำที่กลายเป็นสีชมพู\n\nหนองหานกุมภวาปีเป็นทะเลสาบน้ำจืดขนาดใหญ่ในจังหวัดอุดรธานี พอเข้าหน้าหนาว ผืนน้ำจะเต็มไปด้วยดอกบัวสีชมพู จนคนเรียกกันว่าทะเลบัวแดง\n\n## ไปช่วงไหนดี\n\nดอกบัวมักบานช่วงเดือนธันวาคมถึงกุมภาพันธ์ ควรไปแต่เช้า ดอกจะบานเต็มที่ราวหกโมงถึงสิบโมง แล้วค่อย ๆ หุบเมื่อแดดแรง แต่ละปีช่วงบานต่างกันเล็กน้อย สอบถามเราก่อนเลือกวันได้\n\n## ไปแล้วทำอะไร\n\n- นั่งเรือเล็กจากท่าบ้านเดียม ออกไปกลางทุ่งบัว\n- ชมพระอาทิตย์ขึ้นเหนือหนองน้ำ\n- มองหานกน้ำตามกอบัว\n\n## ไปอย่างไร\n\nอยู่ห่างจากตัวเมืองอุดรธานีไปทางตะวันออกเฉียงใต้ราว 40 กิโลเมตร ขับรถไม่ถึงหนึ่งชั่วโมง อุดรธานีมีเที่ยวบินจากกรุงเทพฯ ถ้าอยากลงเรือทันพระอาทิตย์ขึ้น ควรค้างในเมืองคืนก่อนหน้า",
      },
      ko: {
        title: "붉은 연꽃 호수 (탈레 부아댕)",
        bestTime: "12월~2월, 이른 아침",
        excerpt: "매년 시원한 계절이면 우돈타니의 넓고 얕은 농한 쿰파와피 호수를 분홍 수련이 뒤덮습니다. 이른 아침 배를 타고 감상하세요.",
        body: "## 분홍빛으로 물드는 호수\n\n농한 쿰파와피는 태국 동북부 우돈타니에 있는 크고 얕은 담수호입니다. 시원한 계절이 되면 수면이 분홍 수련으로 가득 찹니다. 태국 사람들은 이곳을 탈레 부아댕, 붉은 연꽃 바다라고 부릅니다.\n\n## 언제 가면 좋을까요\n\n꽃은 보통 12월부터 2월까지 핍니다. 일찍 가세요. 아침 6시부터 10시쯤 가장 활짝 피고, 더워지면 오므라듭니다. 시기는 해마다 조금씩 달라지니 날짜를 정하기 전에 문의해 주세요.\n\n## 무엇을 하나요\n\n- 반디암 선착장에서 작은 배를 타고 꽃 사이로 나갑니다\n- 호수 위로 떠오르는 해를 봅니다\n- 잎 사이에서 물새를 찾아봅니다\n\n## 가는 방법\n\n호수는 우돈타니 시내에서 남동쪽으로 약 40km, 차로 한 시간이 채 걸리지 않습니다. 방콕에서 우돈타니까지 항공편이 있습니다. 해 뜰 때 배를 타려면 전날 시내에서 묵는 것이 좋습니다.",
      },
      vi: {
        title: "Hồ Sen Đỏ (Talay Bua Daeng)",
        bestTime: "Tháng 12 đến tháng 2, sáng sớm",
        excerpt: "Mỗi mùa mát, hoa súng hồng phủ kín Nong Han Kumphawapi, hồ nước nông rộng lớn ở Udon Thani. Hãy đi thuyền ngắm hoa vào sáng sớm.",
        body: "## Hồ nước chuyển sang màu hồng\n\nNong Han Kumphawapi là hồ nước ngọt rộng và nông ở Udon Thani, vùng đông bắc Thái Lan. Vào mùa mát, mặt hồ phủ đầy hoa súng hồng. Người Thái gọi nơi này là Talay Bua Daeng, biển sen đỏ.\n\n## Nên đi khi nào\n\nHoa thường nở từ tháng 12 đến tháng 2. Hãy đi sớm: hoa nở rộ nhất khoảng 6 đến 10 giờ sáng và khép lại khi trời nóng. Mùa hoa mỗi năm hơi khác nhau, vì vậy hãy hỏi chúng tôi trước khi chọn ngày.\n\n## Làm gì ở đó\n\n- Đi thuyền nhỏ từ bến Ban Diam ra giữa đồng hoa\n- Ngắm mặt trời mọc trên hồ\n- Tìm các loài chim nước giữa những tán lá\n\n## Cách đi\n\nHồ cách thành phố Udon Thani khoảng 40 km về phía đông nam, chưa đến một giờ đi xe. Có chuyến bay từ Bangkok đến Udon Thani. Để kịp ra hồ lúc bình minh, hãy ở lại thành phố đêm hôm trước.",
      },
      ms: {
        title: "Tasik Teratai Merah (Talay Bua Daeng)",
        bestTime: "Disember hingga Februari, awal pagi",
        excerpt: "Setiap musim sejuk, teratai merah jambu memenuhi Nong Han Kumphawapi, tasik cetek yang luas di Udon Thani. Lihatlah dengan bot pada awal pagi.",
        body: "## Tasik yang bertukar merah jambu\n\nNong Han Kumphawapi ialah tasik air tawar yang luas dan cetek di Udon Thani, timur laut Thailand. Pada musim sejuk, permukaannya dipenuhi teratai merah jambu. Orang Thai memanggilnya Talay Bua Daeng, lautan teratai merah.\n\n## Bila hendak pergi\n\nBunga biasanya berkembang dari Disember hingga Februari. Pergilah awal: bunga paling kembang sekitar jam enam hingga sepuluh pagi dan menguncup apabila hari panas. Musimnya berubah sedikit setiap tahun, jadi tanya kami sebelum memilih tarikh.\n\n## Apa yang dilakukan di sana\n\n- Naik bot kecil dari jeti Ban Diam ke tengah bunga\n- Lihat matahari terbit di atas tasik\n- Cari burung air di celah daun\n\n## Cara ke sana\n\nTasik ini kira-kira 40 kilometer ke tenggara bandar Udon Thani, kurang sejam dengan kereta. Ada penerbangan dari Bangkok ke Udon Thani. Untuk berada di tasik ketika matahari terbit, bermalamlah di bandar pada malam sebelumnya.",
      },
      zh: {
        title: "红莲湖（Talay Bua Daeng）",
        bestTime: "12月至2月，清晨",
        excerpt: "每年凉季，粉色睡莲铺满乌隆府宽阔的浅水湖农汉湖。清晨乘船观赏最美。",
        body: "## 变成粉色的湖\n\n农汉湖（Nong Han Kumphawapi）是泰国东北部乌隆府的一座大型浅水淡水湖。到了凉季，湖面开满粉色睡莲。泰国人称它为 Talay Bua Daeng，意为红莲之海。\n\n## 什么时候去\n\n花期通常为12月至2月。请早点出发：早上6点到10点左右开得最盛，天热后会慢慢合上。每年花期略有不同，选日期前可以先问我们。\n\n## 可以做什么\n\n- 从班点（Ban Diam）码头乘小船进入花海\n- 看太阳从湖面升起\n- 在莲叶间寻找水鸟\n\n## 如何前往\n\n湖位于乌隆市区东南约40公里，车程不到一小时。曼谷有航班飞往乌隆。想在日出时上船，建议前一晚住在市区。",
      },
      ja: {
        title: "レッドロータスレイク（タレー・ブアデーン）",
        bestTime: "12月〜2月の早朝",
        excerpt: "涼しい季節になると、ウドンターニーの広く浅いノーンハーン湖がピンクの睡蓮で埋まります。早朝に船で見に行きましょう。",
        body: "## ピンクに染まる湖\n\nノーンハーン・クムパワーピーは、タイ東北部ウドンターニーにある広く浅い淡水湖です。涼しい季節には湖面がピンクの睡蓮でいっぱいになります。タイの人はここをタレー・ブアデーン、赤い蓮の海と呼びます。\n\n## 行く時期\n\n花は例年12月から2月に咲きます。早めに出かけましょう。朝6時から10時ごろが最も開き、暑くなると閉じていきます。時期は年によって少し変わるので、日にちを決める前にご相談ください。\n\n## できること\n\n- バーンディアム船着場から小舟で花の中へ\n- 湖に昇る朝日を見る\n- 葉の間の水鳥を探す\n\n## 行き方\n\n湖はウドンターニー市内から南東へ約40km、車で1時間かかりません。バンコクからウドンターニーへ飛行機があります。日の出に船に乗るなら、前の晩は市内に泊まりましょう。",
      },
      hi: {
        title: "रेड लोटस लेक (तालय बुआ दाएंग)",
        bestTime: "दिसंबर से फ़रवरी, सुबह-सवेरे",
        excerpt: "हर ठंडे मौसम में गुलाबी कुमुदिनी उदोन थानी की चौड़ी, उथली नोंग हान झील को ढक लेती हैं। इन्हें सुबह-सवेरे नाव से देखें।",
        body: "## झील जो गुलाबी हो जाती है\n\nनोंग हान कुम्फवापी थाईलैंड के पूर्वोत्तर में उदोन थानी की एक बड़ी, उथली मीठे पानी की झील है। ठंडे मौसम में इसकी सतह गुलाबी कुमुदिनी से भर जाती है। थाई लोग इसे तालय बुआ दाएंग, यानी लाल कमल का सागर कहते हैं।\n\n## कब जाएँ\n\nफूल आम तौर पर दिसंबर से फ़रवरी तक खिलते हैं। जल्दी जाएँ: सुबह लगभग 6 से 10 बजे तक ये पूरे खिले रहते हैं और गर्मी बढ़ने पर बंद हो जाते हैं। मौसम हर साल थोड़ा बदलता है, इसलिए तारीख चुनने से पहले हमसे पूछें।\n\n## वहाँ क्या करें\n\n- बान दियाम घाट से छोटी नाव में फूलों के बीच जाएँ\n- झील पर सूर्योदय देखें\n- पत्तों के बीच जल पक्षी खोजें\n\n## कैसे पहुँचें\n\nझील उदोन थानी शहर से लगभग 40 किमी दक्षिण-पूर्व में है, कार से एक घंटे से कम। बैंकॉक से उदोन थानी की उड़ानें हैं। सूर्योदय के समय नाव पर होने के लिए पिछली रात शहर में रुकें।",
      },
      ru: {
        title: "Озеро красных лотосов (Талай Буа Дэнг)",
        bestTime: "Декабрь — февраль, раннее утро",
        excerpt: "Каждый прохладный сезон розовые кувшинки покрывают Нонг Хан Кумпхавапи, широкое мелкое озеро в Удонтхани. Смотрите их с лодки ранним утром.",
        body: "## Озеро, которое становится розовым\n\nНонг Хан Кумпхавапи — большое мелкое пресное озеро в Удонтхани, на северо-востоке Таиланда. В прохладный сезон его поверхность покрывают розовые кувшинки. Тайцы называют это место Талай Буа Дэнг, море красных лотосов.\n\n## Когда ехать\n\nЦветы обычно раскрываются с декабря по февраль. Приезжайте рано: лучше всего они раскрыты примерно с 6 до 10 утра, а в жару закрываются. Сезон каждый год немного сдвигается, поэтому спросите нас, прежде чем выбирать дату.\n\n## Что там делать\n\n- Выйти на маленькой лодке от пристани Бан Диам в цветущее поле\n- Встретить рассвет над озером\n- Искать водоплавающих птиц среди листьев\n\n## Как добраться\n\nОзеро находится примерно в 40 км к юго-востоку от города Удонтхани, меньше часа на машине. Из Бангкока в Удонтхани есть рейсы. Чтобы быть на воде на рассвете, переночуйте в городе накануне.",
      },
    },
    published: true,
    order: 0,
  },
];
