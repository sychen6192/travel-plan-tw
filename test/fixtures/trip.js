// 每個契約欄位都有值的行程，給各測試共用。test/contract.test.js 會檢查它真的涵蓋整份契約。
module.exports = function fullTrip() {
  return {
    title: '台南 3 天 2 夜',
    destination: '台南',
    startDate: '2026-10-10',
    researchedAt: '2026-09-01',
    timezone: 'Asia/Taipei',
    theme: 'tea',
    disclaimer: '本頁全部資訊為 AI 整理的參考，可能不準確或過時，請以官方公告為準。',
    preTrip: {
      weather: { summary: '10 月台南約 24–30°C', alerts: '秋季仍可能有颱風，出發前三天留意中央氣象署警特報' },
      packing: ['薄外套', '好走的鞋'],
      entry: '帶健保卡，買敬老票要身分證',
      payment: '夜市多數只收現金',
      apps: ['Google 地圖', '台灣高鐵 T Express'],
      ticketTip: '高鐵早鳥 28 天前開賣',
      passes: [{ name: '府城三館聯票', price: 'NT$150', note: '現場售票口買' }],
      emergency: [{ name: '旅遊諮詢熱線', phone: '0800-011-765', note: '24 小時' }, { name: '駐外館處', phone: '+33 1 44 39 88 30（平日 09:30–17:30）' }],
    },
    transport: {
      booked: [{
        kind: 'hsr', label: '台北 → 台南', code: '0837 班次', date: '2026-10-10', time: '06:30–08:15', note: '第 5 車',
        actionLink: { url: 'https://www.thsrc.com.tw/', label: '高鐵官網' },
      }],
      candidates: [{
        kind: 'tra', label: '回程 台南 → 台北', code: '自強 3000', date: '2026-10-10', time: '約 18:00', note: '開車前 28 天開放訂票',
        actionLink: { url: 'https://www.railway.gov.tw/', label: '台鐵官網' },
      }],
    },
    hotelAreas: [{
      area: '中西區',
      reason: '景點步行可達',
      options: [
        { tier: '平價', name: '巷口旅店', priceRange: '約 NT$1,600/晚', note: '近赤崁樓', actionLink: { url: 'https://example.com/a', label: '訂房' } },
        { tier: '中價位', name: '友愛旅館', priceRange: '約 NT$3,200/晚', note: '有洗衣房', booked: true },
      ],
    }],
    budget: { items: [{ label: '高鐵來回', amount: '約 NT$2,700', note: '早鳥 8 折' }], total: '約 NT$11,000／人', note: '兩人同行、不含購物' },
    tips: ['牛肉湯熱門店早上六點就開始排'],
    reminders: [
      { item: '高鐵早鳥票', date: '2026-10-10', leadDays: 29, time: '00:00', opens: true },
      { item: '預約赤崁樓夜間導覽', leadDays: 7 },
    ],
    dataSources: [{ name: '某地圖 skill', scope: '路線規劃' }],
    days: [{
      date: '2026-10-10',
      theme: '古蹟與小吃',
      timezone: 'Asia/Taipei',
      tips: ['下午最熱，室內行程排中段'],
      stay: {
        name: '友愛旅館', note: '15:00 後入住',
        transport: { mode: '公車 0 左', duration: '約 20 分鐘', fare: 'NT$18', actionLink: { url: 'https://example.com/bus', label: '末班車' } },
      },
      alternatives: [
        { label: '方案 A 奇美博物館', summary: '需預約' },
        { label: '方案 B 安平老街', summary: '免門票' },
      ],
      slots: [{
        period: 'morning', name: '赤崁樓', time: '09:00–10:30', lat: 22.9975, lng: 120.2025,
        photo: 'https://commons.wikimedia.org/wiki/Special:FilePath/Chihkan_Tower.jpg?width=640', photoCredit: '王小明／CC BY-SA 4.0',
        rating: 4.4, review: '台南地標，清晨人少好拍',
        openingHours: '08:30–21:30', closedDays: '除夕休', ticketPrice: '全票 NT$70', seasonal: '10 月有夜間點燈',
        officialUrl: 'https://historic.tainan.gov.tw/',
        transport: { mode: '步行', duration: '約 10 分鐘', fare: '免費', actionLink: { url: 'https://example.com/walk', label: '散步地圖' } },
        needsBooking: true, leadDays: 7,
      }, {
        period: 'noon', name: '林百貨', time: '14:00–15:30', lat: 22.992, lng: 120.1993, openingHours: '11:00–21:00', closedDays: '無休',
        transport: { mode: '公車 103 路', duration: '約 12 分鐘', fare: 'NT$18' },
      }, {
        period: 'evening', name: '花園夜市', time: '18:30–21:00', lat: 23.0117, lng: 120.2006, closedDays: '只開週四、五、六、日',
        transport: { from: '旅館', mode: '計程車', duration: '約 10 分鐘', fare: '約 NT$150' },
      }],
      dining: [
        { meal: '宵夜', time: '21:30', place: '阿川鹹酥雞', dishes: [{ name: '鹹酥雞', price: 'NT$80' }] },
        { meal: '午餐', place: '阿堂鹹粥', hours: '05:00–12:30，週二休', dishes: [{ name: '綜合鹹粥', price: 'NT$150' }], note: '賣完就收' },
      ],
    }],
  };
};
