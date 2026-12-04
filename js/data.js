/* =========================================================================
 * 3D 英文單字卡沉浸式學習園區 — 單字與角色資料
 * 修改單字內容只需編輯本檔，app.js 會自動依資料長度運作。
 * ========================================================================= */
"use strict";

const VOCAB_DATA = [
  {
    id: 1, unit: 1, word: "progress", ipa: "/ˈprɑːɡres/",
    zh: "n. 進步、進展；v. 進步、前進",
    tip: "make rapid progress (取得快速進步)；in progress (進行中)",
    sentences: [
      { en: "Our city has made remarkable progress in building clean public transport.", zh: "我們的城市在建設潔淨大眾運輸方面取得了顯著的進步。" },
      { en: "As the restoration project progressed, the old wooden temple regained its beauty.", zh: "隨著修復工程的推進，這座古老的木造寺廟重現了往日的美麗。" }
    ]
  },
  {
    id: 2, unit: 1, word: "preservation", ipa: "/ˌprezərˈveɪʃn/",
    zh: "n. 保存、維護、保護",
    tip: "historic preservation (古蹟保存)；environmental preservation (環境保護)",
    sentences: [
      { en: "The preservation of historic buildings helps future generations understand local culture.", zh: "歷史建築的保存有助於後代子孫了解在地文化。" },
      { en: "Experts worked together on the preservation of rare manuscripts inside the museum.", zh: "專家們齊心協力保存博物館內的珍稀手稿。" }
    ]
  },
  {
    id: 3, unit: 1, word: "glimpse", ipa: "/ɡlɪmps/",
    zh: "n. 一瞥、短暫的感受；v. 瞥見",
    tip: "catch a glimpse of (瞥見……)；a glimpse into (對……的初步了解)",
    sentences: [
      { en: "Visitors can catch a glimpse of traditional craftsmanship in the heritage pavilion.", zh: "遊客可以在文化遺產館中一窺傳統工藝的風采。" },
      { en: "Through the glass dome, I glimpsed a golden artifact shining under the spotlight.", zh: "透過玻璃圓頂，我瞥見一件在聚光燈下閃耀的黃金文物。" }
    ]
  },
  {
    id: 4, unit: 1, word: "identity", ipa: "/aɪˈdentəti/",
    zh: "n. 身分、特性、文化認同",
    tip: "cultural identity (文化認同)；sense of identity (歸屬感與認同感)",
    sentences: [
      { en: "Traditional festivals play a vital role in shaping a community's cultural identity.", zh: "傳統節慶在塑造社區文化認同方面扮演著至關重要的角色。" },
      { en: "Every neighborhood in this urban district has its own unique architectural identity.", zh: "這個都市區裡的每個街區都有其獨特的建築特色。" }
    ]
  },
  {
    id: 5, unit: 1, word: "development", ipa: "/dɪˈveləpmənt/",
    zh: "n. 發展、開發、事態發展",
    tip: "sustainable development (永續發展)；urban development (都市開發)",
    sentences: [
      { en: "Balanced urban development must respect both modern needs and historical roots.", zh: "均衡的都市發展必須同時尊重現代需求與歷史根源。" },
      { en: "The rapid development of solar technology has lowered energy costs for residents.", zh: "太陽能技術的快速發展降低了居民的能源成本。" }
    ]
  },
  {
    id: 6, unit: 1, word: "treasure", ipa: "/ˈtreʒər/",
    zh: "n. 珍寶、財富；v. 珍愛、重視",
    tip: "national treasure (國寶)；treasure memories (珍惜回憶)",
    sentences: [
      { en: "The ancient jade sculpture is displayed as a national treasure in the central hall.", zh: "這座古老的玉雕作為國寶展示在中央大廳中。" },
      { en: "Local residents deeply treasure the peaceful riverside park built by their ancestors.", zh: "當地居民深深珍愛著祖先所建造的這座寧靜河濱公園。" }
    ]
  },
  {
    id: 7, unit: 1, word: "replace", ipa: "/rɪˈpleɪs/",
    zh: "v. 取代、替換、放回原處",
    tip: "replace A with B (用 B 取代 A)",
    sentences: [
      { en: "The transit authority decided to replace old diesel buses with electric monorails.", zh: "交通局決定用電動單軌列車取代老舊的柴油公車。" },
      { en: "No modern skyscraper can ever replace the warmth of a historic town square.", zh: "沒有任何現代摩天大樓能取代歷史城鎮廣場的溫暖氛圍。" }
    ]
  },
  {
    id: 8, unit: 1, word: "endanger", ipa: "/ɪnˈdeɪndʒər/",
    zh: "v. 危及、使處於危險之中",
    tip: "endanger wildlife/heritage (危及野生動物/文化遺產)；endangered species (瀕危物種)",
    sentences: [
      { en: "Heavy flooding and unchecked construction could endanger the fragile wooden bridge.", zh: "嚴重的洪水和無節制的施工可能會危及這座脆弱的木橋。" },
      { en: "Pollution from factories will endanger the health of nearby residents if left unsolved.", zh: "工廠污染若不解決，將會危及附近居民的健康。" }
    ]
  },
  {
    id: 9, unit: 2, word: "abundance", ipa: "/əˈbʌndəns/",
    zh: "n. 大量、豐富、充裕",
    tip: "an abundance of (大量的……)；in abundance (豐富地、充裕地)",
    sentences: [
      { en: "The botanical garden features an abundance of native trees and colorful flowers.", zh: "這座植物園擁有豐富的原生樹木和五彩繽紛的花朵。" },
      { en: "Thanks to clean wind turbines, the district enjoys electricity in abundance.", zh: "多虧了潔淨的風力發電機，該地區享有充裕的電力。" }
    ]
  },
  {
    id: 10, unit: 2, word: "campaign", ipa: "/kæmˈpeɪn/",
    zh: "n. 運動、活動、戰役；v. 發起運動",
    tip: "launch a campaign (發起運動)；campaign for/against (為支持/反對……而奔走)",
    sentences: [
      { en: "Students launched a green campaign to encourage recycling across the campus.", zh: "學生們發起了一項綠色運動，鼓勵全校進行資源回收。" },
      { en: "Community leaders campaigned tirelessly to save the century-old library from demolition.", zh: "社區領袖不懈地發起請願活動，以拯救這座百年圖書館免遭拆除。" }
    ]
  },
  {
    id: 11, unit: 2, word: "conclude", ipa: "/kənˈkluːd/",
    zh: "v. 結束、推斷出、下結論",
    tip: "conclude from (從……推斷)；conclude with (以……結束)",
    sentences: [
      { en: "After reviewing all sensor data, engineers concluded that the floodgate was secure.", zh: "在檢視所有感測器數據後，工程師推斷水閘門是安全無虞的。" },
      { en: "The teacher concluded the vocabulary lesson with an interactive 3D quiz.", zh: "老師以一場互動式 3D 測驗結束了這堂單字課。" }
    ]
  },
  {
    id: 12, unit: 2, word: "transport", ipa: "/ˈtrænspɔːrt/",
    zh: "v. 運送、運輸；n. 交通運輸",
    tip: "public transport (大眾運輸)；transport goods (運送貨物)",
    sentences: [
      { en: "The elevated monorail can transport thousands of commuters smoothly every hour.", zh: "這條高架單軌電車每小時可平穩運送數千名通勤者。" },
      { en: "Special climate-controlled trucks were used to transport the fragile paintings.", zh: "人們使用特製的恆溫卡車來運送這些脆弱的畫作。" }
    ]
  },
  {
    id: 13, unit: 2, word: "situated", ipa: "/ˈsɪtʃueɪtɪd/",
    zh: "adj. 位於……的、處於……境地的",
    tip: "be situated in/on/near (位於……)",
    sentences: [
      { en: "The heritage pavilion is situated beside a clear canal in the west plaza.", zh: "文化遺產亭位於西側廣場一條清澈運河的旁邊。" },
      { en: "Ideally situated near the transit hub, the academy welcomes learners from everywhere.", zh: "這座學院地理位置優越，鄰近交通樞紐，歡迎來自各地的學習者。" }
    ]
  },
  {
    id: 14, unit: 2, word: "drown", ipa: "/draʊn/",
    zh: "v. 淹沒、溺水、壓過（聲音）",
    tip: "drown out (壓過聲音)；be drowned by floodwater (被洪水淹沒)",
    sentences: [
      { en: "Without a strong floodgate, rising river water could drown the low-lying gardens.", zh: "如果沒有堅固的水閘門，上漲的河水可能會淹沒低窪的花園。" },
      { en: "The cheerful applause drowned out the noise of the passing train.", zh: "歡快的掌聲壓過了疾駛而過的火車噪音。" }
    ]
  },
  {
    id: 15, unit: 2, word: "spare", ipa: "/sper/",
    zh: "adj. 備用的、空閒的；v. 抽出（時間）、饒恕",
    tip: "spare time (空閒時間)；spare parts (備用零件)；spare no effort (不遺餘力)",
    sentences: [
      { en: "In her spare time, Maya volunteers at the museum to restore antique clocks.", zh: "在空閒時間，小雅在博物館擔任志工修復古董時鐘。" },
      { en: "The control center always keeps spare power generators ready for emergencies.", zh: "控制中心總是準備好備用發電機以應對緊急情況。" }
    ]
  },
  {
    id: 16, unit: 2, word: "priceless", ipa: "/ˈpraɪsləs/",
    zh: "adj. 無價的、極其珍貴的",
    tip: "注意：priceless 意為「無價的（極珍貴）」，而非「沒有價值的 (worthless)」",
    sentences: [
      { en: "The golden crown inside the glass dome is a priceless relic from ancient times.", zh: "玻璃圓頂內的黃金王冠是來自古代的無價文物。" },
      { en: "Hands-on experience in a supportive community is truly priceless for students.", zh: "在充滿支持的社群中獲得實作經驗對學生而言真是無價的。" }
    ]
  },
  {
    id: 17, unit: 3, word: "relieve", ipa: "/rɪˈliːv/",
    zh: "v. 減輕、緩和、解除",
    tip: "relieve stress/pressure (減輕壓力)；relieve traffic congestion (緩解交通擁堵)",
    sentences: [
      { en: "Building the new monorail line helped relieve heavy traffic congestion downtown.", zh: "興建新的單軌電車路線有助於緩解市中心嚴重的交通擁堵。" },
      { en: "Listening to soft music and walking by the canal can relieve daily stress.", zh: "聆聽輕柔的音樂並在運河邊散步可以減輕日常壓力。" }
    ]
  },
  {
    id: 18, unit: 3, word: "urban", ipa: "/ˈɜːrbən/",
    zh: "adj. 都市的、城市的",
    tip: "urban planning (都市規劃)；urban area (市區) — 反義詞為 rural (鄉村的)",
    sentences: [
      { en: "Modern urban planners design green rooftops to cool down tall glass buildings.", zh: "現代都市規劃師設計綠色屋頂來為高聳的玻璃建築降溫。" },
      { en: "Urban parks provide essential spaces for city dwellers to relax and exercise.", zh: "都市公園為城市居民提供了放鬆和運動的重要空間。" }
    ]
  },
  {
    id: 19, unit: 3, word: "resident", ipa: "/ˈrezɪdənt/",
    zh: "n. 居民、住戶；adj. 居住的",
    tip: "local residents (當地居民)；resident advisor (駐區顧問)",
    sentences: [
      { en: "Every resident in the neighborhood receives real-time weather alerts on their phone.", zh: "社區裡的每位居民都會在手機上收到即時天氣警報。" },
      { en: "Local residents voted to turn the abandoned lot into a solar-powered plaza.", zh: "當地居民投票決定將這塊廢棄空地改造成太陽能廣場。" }
    ]
  },
  {
    id: 20, unit: 3, word: "crucial", ipa: "/ˈkruːʃl/",
    zh: "adj. 至關重要的、關鍵性的",
    tip: "play a crucial role in (在……中扮演關鍵角色)；be crucial to/for (對……至關重要)",
    sentences: [
      { en: "Accurate sensor monitoring is crucial for preventing flood damage during storms.", zh: "精準的感測器監測對於防止暴風雨期間的洪水災害至關重要。" },
      { en: "Daily practice is crucial to mastering new English vocabulary and pronunciation.", zh: "每天練習對於掌握新的英文單字與發音至關重要。" }
    ]
  },
  {
    id: 21, unit: 3, word: "urgent", ipa: "/ˈɜːrdʒənt/",
    zh: "adj. 緊急的、迫切的",
    tip: "urgent mission (緊急任務)；in urgent need of (迫切需要……)",
    sentences: [
      { en: "When the water gauge flashed red, the team received an urgent alert to close the gate.", zh: "當水位計閃爍紅燈時，團隊收到緊急警報要求關閉閘門。" },
      { en: "Protecting endangered cultural sites is an urgent task that requires immediate action.", zh: "保護瀕危文化遺址是一項需要立即採取行動的迫切任務。" }
    ]
  },
  {
    id: 22, unit: 3, word: "enormous", ipa: "/ɪˈnɔːrməs/",
    zh: "adj. 巨大的、龐大的",
    tip: "enormous tower (高聳巨大的塔樓)；enormous amount of (大量的……)",
    sentences: [
      { en: "An enormous glass skyscraper stands proudly in the eastern innovation district.", zh: "一座巨大的玻璃摩天大樓自豪地矗立在東側創新區。" },
      { en: "Restoring the ancient clock tower required an enormous amount of patience and skill.", zh: "修復這座古老的鐘樓需要極大的耐心與技巧。" }
    ]
  },
  {
    id: 23, unit: 3, word: "mission", ipa: "/ˈmɪʃn/",
    zh: "n. 使命、任務、代表團",
    tip: "accomplish a mission (完成任務)；mission control (任務指揮中心)",
    sentences: [
      { en: "Our academy's mission is to blend immersive 3D technology with language education.", zh: "我們學院的使命是將沉浸式 3D 科技與語言教育融為一體。" },
      { en: "The rescue team successfully completed its mission before the typhoon arrived.", zh: "救援隊在颱風來臨前成功完成了任務。" }
    ]
  },
  {
    id: 24, unit: 3, word: "fond", ipa: "/fɑːnd/",
    zh: "adj. 喜愛的、深情的",
    tip: "be fond of + N/V-ing (喜愛……)；fond memories (美好的回憶)",
    sentences: [
      { en: "Visitors are especially fond of watching the glowing monorail glide across the plaza.", zh: "遊客特別喜歡觀看發光的單軌電車滑過廣場。" },
      { en: "I have fond memories of learning English words with my classmates in this park.", zh: "我對和同學們在這座公園裡學習英文單字有著美好的回憶。" }
    ]
  }
];

const CHARACTERS_DATA = {
  chen: {
    id: "chen",
    name: "陳老師 Ms. Chen",
    role: "英文與文化導覽教師",
    zoneTag: "駐點：中央 3D 單字卡舞台",
    avatar: "👩‍🏫",
    color: 0x6366f1,
    accent: 0xfbbf24,
    pos: { x: 3.4, y: 0.45, z: 3.4 },
    camOffset: { dist: 7.5, theta: 0.72, phi: 1.18 },
    wordIds: [1, 4, 11, 24],
    dialogues: [
      {
        en: "Welcome to our 3D plaza! Let's make steady progress and preserve our priceless cultural identity.",
        zh: "歡迎來到我們的 3D 學習廣場！讓我們穩步前進，並保存我們無價的文化認同。"
      },
      {
        en: "I am very fond of how our students conclude every lesson by exploring the 3D flashcards!",
        zh: "我非常喜歡學生們在每堂課結束時探索 3D 單字卡的樣子！"
      }
    ]
  },
  leo: {
    id: "leo",
    name: "阿哲 Leo",
    role: "現代都市規劃師",
    zoneTag: "駐點：東側現代都市塔與單軌站",
    avatar: "👷‍♂️",
    color: 0x0284c7,
    accent: 0x38bdf8,
    pos: { x: 14.5, y: 0.2, z: 3.5 },
    camOffset: { dist: 10.5, theta: 1.25, phi: 1.15 },
    wordIds: [5, 7, 12, 17, 18, 22],
    dialogues: [
      {
        en: "Look at that enormous glass tower! Our urban development mission is to relieve traffic with clean transport.",
        zh: "看看那座巨大的玻璃塔樓！我們的都市發展任務是用潔淨運輸來緩解交通。"
      },
      {
        en: "We replaced old diesel engines with electric monorails and wind turbines for sustainable progress.",
        zh: "我們用電動單軌電車和風力發電機取代了老舊柴油引擎，以實現永續進步。"
      }
    ]
  },
  maya: {
    id: "maya",
    name: "小雅 Maya",
    role: "文物與古蹟保存員",
    zoneTag: "駐點：西側古蹟保存亭與珍寶圓頂",
    avatar: "👩‍🔬",
    color: 0xd97706,
    accent: 0xfde047,
    pos: { x: -14.2, y: 0.2, z: 3.2 },
    camOffset: { dist: 10.5, theta: -1.25, phi: 1.15 },
    wordIds: [2, 3, 6, 9, 13, 16],
    dialogues: [
      {
        en: "Situated beside the canal, our pavilion protects a priceless golden treasure for every visitor to glimpse.",
        zh: "我們的展亭位於運河旁，保護著一件無價的黃金珍寶，讓每位訪客都能一睹風采。"
      },
      {
        en: "Careful preservation ensures an abundance of historical wisdom remains alive for future residents.",
        zh: "細心的保存工作能確保豐富的歷史智慧為未來的居民延續下去。"
      }
    ]
  },
  david: {
    id: "david",
    name: "大衛 David",
    role: "社區行動與防災隊長",
    zoneTag: "駐點：北側行動指揮塔與運河水閘",
    avatar: "🧑‍🚒",
    color: 0x059669,
    accent: 0x34d399,
    pos: { x: -3.2, y: 0.2, z: -14.2 },
    camOffset: { dist: 10.5, theta: 2.95, phi: 1.15 },
    wordIds: [8, 10, 14, 15, 19, 20, 21, 23],
    dialogues: [
      {
        en: "Monitoring the canal gauge is crucial! If heavy rain threatens to drown the plaza, we take urgent action.",
        zh: "監測運河水位計至關重要！如果大雨威脅要淹沒廣場，我們就會採取緊急行動。"
      },
      {
        en: "Local residents joined our green campaign and even donated spare time to support our safety mission.",
        zh: "當地居民加入了我們的綠色運動，甚至抽出空閒時間來支持我們的安全任務。"
      }
    ]
  }
};
