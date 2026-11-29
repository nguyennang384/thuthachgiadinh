// AI đúc rút 2 lớp: Gemini (nếu có key) -> Local Heuristic Parser (luôn chạy được, không cần mạng).

const MAX_WORDS = 20;

// Từ đánh dấu chắc chắn phần đáp án (ở đâu cũng được)
const STRONG = /(?:^|[\s,.;:!?…"“”-])(đáp án(?: là| của (?:ông|bà|bố|mẹ|con|cháu|mình|tôi))?|câu trả lời(?: là)?|lời giải(?: là)?|giải đáp(?: là)?|trả lời là|bật mí(?: luôn)?(?: là)?|nói nhỏ(?: luôn)?(?: là)?|nói trước(?: luôn)?(?: là)?|gợi ý(?: luôn)?(?: là)?)\s*[:,-]?\s*/i;
// Từ đánh dấu yếu: chỉ tính khi đứng SAU câu hỏi
const WEAK = /^(?:[\s,.;:!?…-])*(?:à mà\s+)?(chính là|ấy là|đó là|là|thật ra(?: là)?|thực ra(?: là)?|câu tiếp(?: theo)?(?: là)?|vế sau(?: là)?)\s*[:,-]?\s*/i;
// Từ để hỏi tiếng Việt (văn bản từ nhận diện giọng thường KHÔNG có dấu "?")
const QWORDS = /(^|\s)(gì|nào|sao|bao nhiêu|bao giờ|mấy|ai|đâu|không|chưa|nhỉ|hả|hở|chăng|thế nào|ra sao|làm sao|tại sao|vì sao|có biết|có nhớ)(?=$|[\s,.!?…"”])/i;
const ASKS = /(^|\s)(đố|nói tiếp|nối tiếp|đoán|kể|mách|chỉ giúp|chỉ cho|tư vấn|giúp)(?=$|\s)/i;
const FILLERS = /(^|[\s,])(ờ+|ơ+|ừ+m*|ừm+|à+|ạ ờ|hừm+|thì là|kiểu như là|nói chung là|cái này nè)(?=$|[\s,.!?])/gi;
const LEAD_INS = /^(?:(?:à|ừ|ờ|này|nghe này|thế này nhé|vậy nhé|rồi|ok|okay|được rồi|bây giờ)\s*[,.!]?\s+)+/i;

const words = s => s.trim().split(/\s+/).filter(Boolean);
export function countWords(s) { return words(String(s || "")).length; }
const cap = s => s ? s.charAt(0).toLocaleUpperCase("vi") + s.slice(1) : s;

function clean(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(FILLERS, "$1")
    .replace(/\s+([,.!?…])/g, "$1")
    .replace(/,{2,}/g, ",")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function sentences(t) {
  return (t.match(/[^.!?…\n]+[.!?…]*/g) || []).map(s => s.trim()).filter(Boolean);
}

function tidyAnswer(a) {
  let s = a.replace(/^[\s,.;:!?…"“”-]+/, "").replace(/\s*(nhé|nha|nhá|đấy|đó)[.!]*$/i, "").trim();
  if (!s) return "";
  if (!/[.!?…"”]$/.test(s)) s += ".";
  return cap(s);
}

function shortenQuestion(q) {
  let s = q.replace(LEAD_INS, "").replace(/[.…!]+$/, "").trim();
  let w = words(s);
  if (w.length > MAX_WORDS) {
    // Giữ mệnh đề có lời đố/xưng hô + mệnh đề có từ để hỏi
    const clauses = s.split(/\s*[,;:]\s*/).filter(Boolean);
    let qi = -1;
    clauses.forEach((c, i) => { if (QWORDS.test(c)) qi = i; });
    const ai = clauses.findIndex(c => ASKS.test(c));
    const voc = (s.match(/^((?:ông|bà|bố|mẹ|ba|má|con|cháu|cả nhà)(?: \p{L}+)? ơi)(?=[\s,]|$)/iu) || [])[1];
    let pick = [];
    if (qi >= 0) {
      pick = ai >= 0 && ai < qi ? [clauses[ai], clauses[qi]] : [clauses[qi]];
      if (words(pick.join(", ")).length > MAX_WORDS) pick = [clauses[qi]];
      if (voc && !pick[0].toLowerCase().startsWith(voc.toLowerCase()) && words(voc + " " + pick.join(", ")).length <= MAX_WORDS) {
        pick[0] = voc + ", " + pick[0].charAt(0).toLocaleLowerCase("vi") + pick[0].slice(1);
      }
    } else {
      pick = [clauses[clauses.length - 1]];
    }
    s = pick.join(", ");
    w = words(s);
    if (w.length > MAX_WORDS) {
      // Cắt quanh từ để hỏi: lấy 20 chữ kết thúc ngay sau từ để hỏi cuối cùng
      let end = w.length;
      for (let i = w.length - 1; i >= 0; i--) { if (QWORDS.test(" " + w[i].replace(/[^\p{L}]/gu, ""))) { end = i + 1; break; } }
      const start = Math.max(0, end - MAX_WORDS);
      s = w.slice(start, Math.max(end, start + Math.min(MAX_WORDS, w.length))).slice(0, MAX_WORDS).join(" ");
    }
  }
  s = s.replace(/[\s,;:.]+$/, "");
  const isTrailingQuote = (/(…|\.\.\.)$/.test(q.trim()) || /(^|\s)(nói tiếp|nối tiếp|nói nốt|đọc tiếp)(\s|$)/i.test(s)) && !QWORDS.test(s);
  if (isTrailingQuote) return cap(s) + "…";
  return cap(s) + (/[?]$/.test(s) ? "" : "?");
}

export function localExtract(text) {
  const t = clean(text);
  if (!t) return { challenge_question: "", hidden_answer: "", method: "local" };

  let qPart = t, aPart = "";
  const m = t.match(STRONG);
  if (m && m.index !== undefined) {
    qPart = t.slice(0, m.index);
    aPart = t.slice(m.index + m[0].length);
    if (!qPart.trim()) { qPart = aPart; aPart = ""; } // nói "đáp án" ngay đầu: không tách được
  } else {
    const ss = sentences(t);
    let qi = -1;
    ss.forEach((x, i) => { if (/\?$/.test(x) || QWORDS.test(x)) qi = i; });
    const looksLikeAnswer = r => countWords(r) <= 25 && !/\?/.test(r) && !QWORDS.test(r) &&
      !/(^|\s)(nhớ|hãy|thử|đoán|nghĩ|trả lời|cố lên|nhanh lên)(\s|$)/i.test(r);
    if (qi >= 0 && qi < ss.length - 1) {
      const rest = ss.slice(qi + 1).join(" ");
      const wm = rest.match(WEAK);
      if (wm) { qPart = ss.slice(0, qi + 1).join(" "); aPart = rest.slice(wm[0].length); }
      else if (looksLikeAnswer(rest)) { qPart = ss.slice(0, qi + 1).join(" "); aPart = rest; }
    } else if (qi === ss.length - 1 && qi >= 0) {
      // Câu hỏi liền đáp án, không dấu: "đố cháu con gì càng to càng nhỏ là con cua"
      const last = ss[qi];
      const w2 = last.match(/^(.*(?:gì|nào|sao|bao nhiêu|mấy|ai|đâu)(?:\s+[^\s]+){0,6}?)\s+(?:chính là|là)\s+(.+)$/i);
      if (w2 && !QWORDS.test(w2[2]) && countWords(w2[2]) <= 15) {
        qPart = ss.slice(0, qi).concat(w2[1]).join(" "); aPart = w2[2];
      }
    }
  }

  // Chọn câu hỏi trong phần hỏi: ưu tiên câu có "?" / từ để hỏi / lời đố
  const qs = sentences(qPart);
  let q = qs.filter(s => /\?$/.test(s) || QWORDS.test(s)).pop()
    || qs.filter(s => ASKS.test(s)).pop()
    || qs[qs.length - 1] || qPart;
  // Gộp lời dẫn "Ông đố cháu nhé." với câu hỏi ngay sau nếu còn ngắn
  const idx = qs.indexOf(q);
  if (idx > 0 && ASKS.test(qs[idx - 1]) && !ASKS.test(q)) {
    const merged = qs[idx - 1].replace(/[.!…]+$/, "") + ": " + q;
    if (words(merged).length <= MAX_WORDS) q = merged;
  }
  return { challenge_question: shortenQuestion(q), hidden_answer: tidyAnswer(aPart), method: "local" };
}


/* ---------------- Gemini ---------------- */
const MODEL = "gemini-2.5-flash";
const SYSTEM = `Bạn giúp một gia đình Việt Nam nhiều thế hệ chơi "Thử Thách Gia Đình".
Người nói là {from}, gửi cho {to}. Từ lời nói (hoặc file ghi âm), hãy trả về JSON:
- transcript: chép lại nguyên văn lời nói tiếng Việt (nếu có file ghi âm).
- challenge_question: MỘT câu hỏi thử thách ngắn, tối đa 20 chữ, giữ nguyên đại từ nhân xưng (ông, bà, bố, mẹ, con, cháu...) và giọng thân mật của người nói. Không thêm thông tin mới.
- hidden_answer: phần đáp án/lời giải nếu người nói lỡ nói ra; nếu không có thì để chuỗi rỗng. Không tự bịa đáp án.
Không dùng từ ngữ y tế, thương hại hay giáo huấn.`;

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function geminiExtract({ key, text, audio, from, to, timeoutMs = 20000 }) {
  const parts = [{ text: (text ? `Lời nói: """${text}"""` : "Hãy nghe file ghi âm đính kèm.") }];
  if (audio && (!text || text.length < 8) && audio.size < 7 * 1024 * 1024) {
    parts.push({ inline_data: { mime_type: (audio.type || "audio/webm").split(";")[0], data: await blobToBase64(audio) } });
  }
  const body = {
    system_instruction: { parts: [{ text: SYSTEM.replace("{from}", from).replace("{to}", to) }] },
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          transcript: { type: "STRING" },
          challenge_question: { type: "STRING" },
          hidden_answer: { type: "STRING" },
        },
        required: ["challenge_question", "hidden_answer"],
      },
    },
  };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) throw Object.assign(new Error("http"), { status: res.status });
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    const j = JSON.parse(raw);
    let q = String(j.challenge_question || "").trim();
    if (!q) throw new Error("empty");
    if (countWords(q) > MAX_WORDS) q = shortenQuestion(q);
    return {
      challenge_question: q,
      hidden_answer: String(j.hidden_answer || "").trim(),
      transcript: String(j.transcript || "").trim(),
      method: "gemini",
    };
  } finally {
    clearTimeout(timer);
  }
}

// Điểm vào duy nhất: không bao giờ ném lỗi ra UI
export async function extract({ key, text, audio, from, to }) {
  if (key) {
    try {
      const g = await geminiExtract({ key, text, audio, from, to });
      return g;
    } catch (e) {
      const local = localExtract(text);
      return { ...local, method: "local-fallback", status: e && e.status };
    }
  }
  return localExtract(text);
}
