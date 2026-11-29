// Trợ lý AI tạo thử thách — module độc lập.
// Lớp 1 (mặc định, luôn chạy, không cần mạng): thư viện thử thách mẫu theo độ tuổi / chủ đề / mức khó.
// Lớp 2 (tùy chọn): gọi một PROXY do gia đình tự dựng (Cloudflare Worker / Supabase Edge Function giữ API key).
//   - KHÔNG có API key nào trong mã frontend.
//   - Chỉ gửi: nhóm tuổi, chủ đề, mục tiêu, mức khó, số lượng. KHÔNG gửi tên, ảnh, giọng nói của trẻ.
//   - Chỉ gọi khi bố mẹ đã bật "Đồng ý gửi yêu cầu ẩn danh" trong Quản lý.
// Mọi kết quả đều đi qua bước bố mẹ xem + sửa trước khi giao.
import { CAT, DIFFICULTY } from "./domain.js";

export const AGE_BANDS = [
  { id: "4-6", name: "4–6 tuổi", min: 4, max: 6 },
  { id: "7-9", name: "7–9 tuổi", min: 7, max: 9 },
  { id: "10-12", name: "10–12 tuổi", min: 10, max: 12 },
  { id: "13+", name: "13 tuổi trở lên", min: 13, max: 99 },
];
export const GOALS = [
  { id: "selfdisc", name: "Rèn tính tự giác" },
  { id: "learn", name: "Học tập tốt hơn" },
  { id: "move", name: "Vận động nhiều hơn" },
  { id: "bond", name: "Gắn kết gia đình" },
  { id: "skill", name: "Kỹ năng sống" },
  { id: "feel", name: "Hiểu cảm xúc" },
];
const GOAL_CATS = {
  selfdisc: ["habit", "life", "chores"], learn: ["study", "reading"], move: ["sport"],
  bond: ["family", "help"], skill: ["life", "chores", "help"], feel: ["emotion", "family", "creative"],
};

// [chủ đề, tuổi từ, tuổi đến, mức, tên, mô tả]
const LIB = [
  ["study", 4, 6, "easy", "Tô màu và đọc tên 5 con vật", "Tô màu tranh và nói to tên từng con vật."],
  ["study", 7, 9, "easy", "Học 5 từ tiếng Anh mới", "Viết mỗi từ 2 lần và đặt một câu thật ngắn."],
  ["study", 7, 9, "medium", "Tự hoàn thành bài tập về nhà", "Tự làm hết bài, chỉ hỏi bố mẹ khi đã thử 2 lần."],
  ["study", 7, 12, "medium", "Ôn bảng cửu chương", "Đọc thuộc một bảng và làm 10 phép tính bố mẹ đố."],
  ["study", 10, 12, "medium", "Tóm tắt bài học hôm nay", "Kể lại cho bố mẹ 3 điều con học được trên lớp."],
  ["study", 10, 99, "hard", "Dự án nhỏ một tuần", "Tìm hiểu một chủ đề con thích và làm một tấm áp phích."],
  ["study", 13, 99, "hard", "Lập kế hoạch ôn thi", "Chia lịch ôn 7 ngày, đánh dấu mỗi ngày đã học."],
  ["reading", 4, 6, "easy", "Nghe bố mẹ đọc truyện rồi kể lại", "Kể lại đoạn con thích nhất bằng lời của con."],
  ["reading", 7, 9, "easy", "Đọc sách 20 phút", "Chọn một cuốn sách và đọc liền 20 phút."],
  ["reading", 7, 12, "medium", "Đọc xong một truyện ngắn", "Đọc hết truyện và kể cho cả nhà nghe nhân vật con thích."],
  ["reading", 10, 99, "medium", "Viết cảm nhận sau khi đọc", "Viết 5 câu về điều con học được từ cuốn sách."],
  ["reading", 10, 99, "hard", "Đọc hết một cuốn sách trong tuần", "Mỗi ngày đọc một chương, cuối tuần kể lại cho cả nhà."],
  ["sport", 4, 6, "easy", "Nhảy lò cò 20 lần", "Đổi chân sau mỗi 10 lần."],
  ["sport", 7, 12, "easy", "Nhảy dây 50 cái", "Chia thành nhiều lượt, nghỉ khi mệt."],
  ["sport", 4, 99, "easy", "Đi bộ cùng bố mẹ 15 phút", "Vừa đi vừa kể chuyện trong ngày."],
  ["sport", 7, 99, "medium", "Nhảy dây 100 cái", "Chia 4 lượt, nghỉ giữa mỗi lượt."],
  ["sport", 10, 99, "medium", "Tập thể dục buổi sáng 3 ngày liền", "Mỗi sáng 10 phút: khởi động, chạy tại chỗ, giãn cơ."],
  ["sport", 10, 99, "hard", "Chạy bộ 1 km cùng bố", "Chạy chậm đều, không cần nhanh, quan trọng là về đích."],
  ["chores", 4, 6, "easy", "Cất đồ chơi sau khi chơi", "Mỗi món về đúng chỗ của nó."],
  ["chores", 7, 9, "easy", "Tự gấp quần áo của mình", "Gấp gọn và cất vào tủ."],
  ["chores", 7, 12, "medium", "Lau bàn học sạch sẽ", "Dọn hết đồ thừa, lau bàn và xếp sách gọn."],
  ["chores", 10, 99, "medium", "Rửa bát sau bữa tối", "Rửa sạch, úp ráo và lau khô bồn rửa."],
  ["chores", 13, 99, "hard", "Dọn phòng của mình cả buổi", "Quét, lau, sắp xếp tủ và phân loại đồ cũ."],
  ["life", 4, 6, "easy", "Tự đánh răng sáng và tối", "Đánh đủ 2 phút, bố mẹ hẹn giờ giúp."],
  ["life", 7, 9, "easy", "Tự chuẩn bị cặp sách", "Xếp sách vở theo thời khóa biểu ngày mai."],
  ["life", 7, 12, "easy", "Tự sắp xếp góc học tập", "Bút một chỗ, sách một chỗ, bàn gọn gàng."],
  ["life", 10, 12, "medium", "Tự pha một cốc nước cam", "Có bố mẹ đứng cạnh, tự rửa dụng cụ sau đó."],
  ["life", 10, 99, "medium", "Lên danh sách đi chợ cùng mẹ", "Viết danh sách và cùng mẹ tính tiền."],
  ["life", 13, 99, "hard", "Nấu một bữa sáng đơn giản", "Chọn món, chuẩn bị nguyên liệu và dọn bếp sau khi nấu."],
  ["creative", 4, 6, "easy", "Vẽ bức tranh về gia đình", "Vẽ cả nhà và kể ai đang làm gì."],
  ["creative", 7, 12, "medium", "Làm thiệp tặng ông bà", "Tự trang trí và viết một lời chúc."],
  ["creative", 7, 99, "medium", "Sáng tác một câu chuyện ngắn", "Kể cho cả nhà nghe vào buổi tối."],
  ["creative", 10, 99, "hard", "Làm đồ chơi từ vật liệu tái chế", "Dùng hộp giấy, chai nhựa sạch để làm một món đồ chơi."],
  ["help", 4, 6, "easy", "Giúp mẹ dọn bàn ăn", "Mang bát đũa ra bồn rửa sau bữa ăn."],
  ["help", 7, 9, "easy", "Tưới cây giúp bố", "Tưới vừa đủ nước cho các chậu cây."],
  ["help", 7, 12, "medium", "Phụ mẹ nhặt rau", "Nhặt rau và rửa sạch cùng mẹ."],
  ["help", 10, 99, "medium", "Trông em 30 phút", "Chơi cùng em một trò an toàn khi bố mẹ bận."],
  ["family", 4, 99, "easy", "Kể cho bố mẹ một chuyện vui trong ngày", "Trong bữa tối, mỗi người kể một chuyện."],
  ["family", 4, 99, "medium", "Cả nhà cùng chơi một trò chơi", "Tắt TV và điện thoại 30 phút để chơi cùng nhau."],
  ["family", 7, 99, "medium", "Gọi điện hỏi thăm ông bà", "Kể cho ông bà nghe một điều con làm được tuần này."],
  ["family", 7, 99, "hard", "Lên kế hoạch buổi dã ngoại cuối tuần", "Chọn địa điểm, đồ mang theo và trò chơi cho cả nhà."],
  ["emotion", 4, 6, "easy", "Gọi tên cảm xúc hôm nay", "Chọn một biểu tượng vui, buồn, giận… và kể vì sao."],
  ["emotion", 7, 12, "easy", "Nói lời cảm ơn 3 người", "Cảm ơn ai đó đã giúp con hôm nay."],
  ["emotion", 7, 99, "medium", "Viết nhật ký biết ơn", "Viết 3 điều con thấy biết ơn hôm nay."],
  ["emotion", 10, 99, "medium", "Làm lành sau khi giận", "Tự nói lời xin lỗi hoặc tha thứ cho bạn / anh chị em."],
  ["habit", 4, 6, "easy", "Uống đủ 4 cốc nước", "Đánh dấu mỗi cốc trên tờ giấy."],
  ["habit", 7, 99, "easy", "Đi ngủ đúng giờ", "Lên giường trước giờ bố mẹ hẹn, không mang điện thoại."],
  ["habit", 7, 99, "medium", "Một ngày không xem màn hình sau 8 giờ tối", "Đọc sách hoặc chơi cùng gia đình thay thế."],
  ["habit", 10, 99, "medium", "Tự dậy đúng giờ 3 ngày liền", "Tự đặt báo thức và dậy không cần gọi."],
  ["habit", 13, 99, "hard", "Duy trì thói quen mới 7 ngày", "Chọn một thói quen tốt và đánh dấu đủ 7 ngày."],
].map(([category, min, max, difficulty, title, desc], i) => ({ id: "lib" + i, category, min, max, difficulty, title, desc }));

export function ageFromBirthYear(y) { return y ? Math.max(1, new Date().getFullYear() - Number(y)) : null; }
export function bandOf(age) { if (!age) return null; return AGE_BANDS.find(b => age >= b.min && age <= b.max) || AGE_BANDS[AGE_BANDS.length - 1]; }

function shuffle(a, seed) {
  const r = mulberry(seed || Date.now());
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function suggestLocal({ age, category, goal, difficulty, count = 4, exclude = [], seed } = {}) {
  const cats = category ? [category] : goal ? GOAL_CATS[goal] : null;
  const ex = new Set(exclude);
  let pool = LIB.filter(x => !ex.has(x.id))
    .filter(x => !age || (age >= x.min && age <= x.max))
    .filter(x => !cats || cats.includes(x.category))
    .filter(x => !difficulty || x.difficulty === difficulty);
  if (pool.length < count && difficulty) pool = LIB.filter(x => !ex.has(x.id) && (!age || (age >= x.min && age <= x.max)) && (!cats || cats.includes(x.category)));
  return shuffle(pool.slice(), seed).slice(0, count).map(x => ({ ...x, points: DIFFICULTY[x.difficulty].def, source: "library" }));
}

// Thử thách hôm nay: cố định trong ngày (cùng seed), đổi mỗi ngày
export function dailyChallenge(age) {
  const d = new Date(); const seed = d.getFullYear() * 1000 + d.getMonth() * 40 + d.getDate();
  return suggestLocal({ age, count: 1, seed, difficulty: "easy" })[0] || suggestLocal({ count: 1, seed })[0];
}

const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

// Gọi proxy (nếu bố mẹ đã cấu hình + đồng ý). Lỗi gì cũng quay về thư viện.
export async function suggest(opts, settings = {}) {
  const local = () => ({ items: suggestLocal(opts), source: "library" });
  const url = String(settings.aiEndpoint || "").trim();
  if (settings.aiMode !== "proxy" || !url || !settings.aiConsent || !/^https:\/\//i.test(url)) return local();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const band = bandOf(opts.age);
    const res = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: ctl.signal, credentials: "omit",
      body: JSON.stringify({ ageBand: band ? band.id : null, category: opts.category || null, goal: opts.goal || null, difficulty: opts.difficulty || null, count: Math.min(6, opts.count || 4), lang: "vi" }),
    });
    if (!res.ok) throw new Error("http " + res.status);
    const j = await res.json();
    const items = (Array.isArray(j.items) ? j.items : []).slice(0, 6).map((x, i) => {
      const category = CAT[x.category] ? x.category : (opts.category || "family");
      const difficulty = DIFFICULTY[x.difficulty] ? x.difficulty : "easy";
      const p = Number(x.points);
      return { id: "ai" + Date.now() + i, category, difficulty, title: clean(x.title, 80), desc: clean(x.desc, 300), points: Number.isInteger(p) && p >= 1 && p <= 50 ? p : DIFFICULTY[difficulty].def, source: "ai" };
    }).filter(x => x.title.length >= 2);
    if (!items.length) throw new Error("empty");
    return { items, source: "ai" };
  } catch {
    return { ...local(), fallback: true };
  } finally { clearTimeout(timer); }
}

export const LIBRARY_SIZE = LIB.length;
