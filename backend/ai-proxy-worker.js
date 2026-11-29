// Cloudflare Worker: proxy AI cho "Trợ lý AI tạo thử thách". Giữ API key ở máy chủ (biến môi trường GEMINI_KEY),
// frontend KHÔNG bao giờ thấy key. Chỉ nhận dữ liệu ẩn danh: nhóm tuổi, chủ đề, mục tiêu, mức khó, số lượng.
// Triển khai: npx wrangler deploy backend/ai-proxy-worker.js --name ttgd-ai ; npx wrangler secret put GEMINI_KEY
// Rồi trong app: Quản lý → Trợ lý AI → "AI qua máy chủ trung gian" → dán https://ttgd-ai.<tài-khoản>.workers.dev
const ALLOW_ORIGIN = "https://nguyennang384.github.io"; // đổi theo tên miền của bạn
const CATS = ["study", "reading", "sport", "chores", "life", "creative", "help", "family", "emotion", "habit"];
const AGES = ["4-6", "7-9", "10-12", "13+"];

export default {
  async fetch(req, env) {
    const cors = { "Access-Control-Allow-Origin": ALLOW_ORIGIN, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });
    let body;
    try { body = await req.json(); } catch { return json({ error: "bad json" }, 400, cors); }
    const ageBand = AGES.includes(body.ageBand) ? body.ageBand : "7-9";
    const category = CATS.includes(body.category) ? body.category : null;
    const difficulty = ["easy", "medium", "hard"].includes(body.difficulty) ? body.difficulty : null;
    const goal = typeof body.goal === "string" ? body.goal.slice(0, 20) : null;
    const count = Math.min(6, Math.max(1, Number(body.count) || 4));

    const prompt = `Bạn là chuyên gia giáo dục gia đình Việt Nam. Gợi ý ${count} thử thách ngắn, an toàn, tích cực cho trẻ ${ageBand} tuổi` +
      `${category ? `, chủ đề ${category}` : ""}${goal ? `, mục tiêu ${goal}` : ""}${difficulty ? `, mức ${difficulty}` : ""}. ` +
      `Không giao việc nguy hiểm (lửa, dao, điện, ra đường một mình). Không phạt, không so sánh. Trả JSON.`;
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7, responseMimeType: "application/json",
          responseSchema: { type: "OBJECT", properties: { items: { type: "ARRAY", items: { type: "OBJECT", properties: {
            title: { type: "STRING" }, desc: { type: "STRING" }, category: { type: "STRING", enum: CATS },
            difficulty: { type: "STRING", enum: ["easy", "medium", "hard"] }, points: { type: "INTEGER" } }, required: ["title", "desc", "category", "difficulty"] } } }, required: ["items"] },
        },
      }),
    });
    if (!r.ok) return json({ error: "upstream " + r.status }, 502, cors);
    const data = await r.json();
    try {
      const out = JSON.parse(data.candidates[0].content.parts.map(p => p.text || "").join(""));
      return json({ items: (out.items || []).slice(0, count) }, 200, cors);
    } catch { return json({ error: "parse" }, 502, cors); }
  },
};
const json = (o, status, h) => new Response(JSON.stringify(o), { status, headers: { ...h, "Content-Type": "application/json" } });
