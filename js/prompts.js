// Kho 30 câu hỏi mồi. {toi} = cách người nói tự xưng, {ban} = cách gọi người nhận.
// kind "do": người lớn đố người nhỏ (có đáp án giấu sẵn).
// kind "nho": người nhỏ nhờ người lớn tư vấn / đố từ mới.

export const PROMPTS = [
  // ===== Ông/Bà (hoặc Bố/Mẹ) đố con cháu: ca dao, chuyện xưa, mẹo bếp =====
  { kind: "do", text: "{Toi} đố {ban} nói tiếp câu: Lời nói chẳng mất tiền mua…", answer: "Lựa lời mà nói cho vừa lòng nhau." },
  { kind: "do", text: "{Toi} đố {ban} nói tiếp: Công cha như núi Thái Sơn…", answer: "Nghĩa mẹ như nước trong nguồn chảy ra." },
  { kind: "do", text: "{Toi} đố {ban}: Chuồn chuồn bay thấp thì sao?", answer: "Chuồn chuồn bay thấp thì mưa, bay cao thì nắng, bay vừa thì râm." },
  { kind: "do", text: "{Toi} đố {ban} nói tiếp: Ăn quả nhớ kẻ trồng cây…", answer: "Ăn khoai nhớ kẻ cho dây mà trồng." },
  { kind: "do", text: "{Toi} đố {ban}: Con gì càng to càng nhỏ?", answer: "Con cua. Càng của nó to thì cái mai lại nhỏ, ngày xưa ông bà hay đố câu này." },
  { kind: "do", text: "{Toi} đố {ban}: Ngày xưa nhà mình nấu cơm bằng gì?", answer: "Bằng bếp củi và nồi gang, cơm cháy dưới đáy nồi là ngon nhất." },
  { kind: "do", text: "{Toi} đố {ban}: Kho cá thế nào cho không tanh?", answer: "Ướp cá với gừng, hành và chút nước cốt chanh, kho lửa liu riu, không đậy vung lúc đầu." },
  { kind: "do", text: "{Toi} đố {ban}: Luộc rau muống sao cho xanh?", answer: "Nước sôi già, thêm một nhúm muối, luộc xong vớt ra ngâm nước lạnh ngay." },
  { kind: "do", text: "{Toi} đố {ban}: Thời bao cấp, tem phiếu dùng để làm gì?", answer: "Để mua gạo, thịt, vải theo tiêu chuẩn. Không có phiếu thì không mua được." },
  { kind: "do", text: "{Toi} đố {ban}: Năm {toi} cưới, một bát phở giá bao nhiêu?", answer: "" },
  { kind: "do", text: "{Toi} đố {ban}: Muối dưa cải sao cho vàng giòn?", answer: "Phơi cải cho héo, nước muối pha vừa, thêm ít nước cơm, nén chặt 3 ngày là vàng." },
  { kind: "do", text: "{Toi} đố {ban}: Món nào ngày Tết xưa nhà mình không thể thiếu?", answer: "" },
  { kind: "do", text: "{Toi} đố {ban} nói tiếp: Một cây làm chẳng nên non…", answer: "Ba cây chụm lại nên hòn núi cao." },
  { kind: "do", text: "{Toi} đố {ban}: Trò chơi nào ngày xưa {toi} hay chơi nhất?", answer: "" },
  { kind: "do", text: "{Toi} đố {ban}: Nhìn trời thế nào thì biết sắp mưa?", answer: "Kiến tha mồi lên cao, chuồn chuồn bay thấp, trời oi bức là sắp mưa." },

  // ===== Con/Cháu nhờ Ông/Bà tư vấn tình huống thật hoặc đố từ mới =====
  { kind: "nho", text: "{Ban} ơi, {toi} đang phân vân đổi việc, hồi trẻ {ban} quyết thế nào ạ?", answer: "" },
  { kind: "nho", text: "{Ban} mách {toi} cách kho thịt cho mềm, đậm vị với ạ?", answer: "" },
  { kind: "nho", text: "Lá cây nhà {toi} cứ vàng dần, {ban} xem giúp phải chăm sao ạ?", answer: "" },
  { kind: "nho", text: "{Ban} ơi, Tết này nhà mình nên chuẩn bị gì trước ạ?", answer: "" },
  { kind: "nho", text: "Em bé hay quấy đêm, ngày xưa {ban} dỗ thế nào ạ?", answer: "" },
  { kind: "nho", text: "{Ban} chỉ {toi} cách chọn cá tươi ngoài chợ với ạ?", answer: "" },
  { kind: "nho", text: "Cãi nhau với bạn thân, {ban} bảo {toi} nên làm lành thế nào ạ?", answer: "" },
  { kind: "nho", text: "{Ban} kể {toi} nghe: hồi trẻ {ban} tiết kiệm tiền bằng cách nào ạ?", answer: "" },
  { kind: "nho", text: "Sắp giỗ cụ, {ban} dặn {toi} cần nhớ những gì ạ?", answer: "" },
  { kind: "nho", text: "{Ban} ơi, nấu canh cua sao cho riêu nổi thành tảng ạ?", answer: "" },
  { kind: "nho", text: "{Toi} đố {ban}: \"flex\" của giới trẻ nghĩa là gì?", answer: "Là khoe khoang, khoe điều mình có." },
  { kind: "nho", text: "{Toi} đố {ban}: \"chill\" nghĩa là gì ạ?", answer: "Là thư giãn, thong thả, dễ chịu." },
  { kind: "nho", text: "{Toi} đố {ban}: \"crush\" là gì ạ?", answer: "Là người mình đang thầm thích." },
  { kind: "nho", text: "{Toi} đố {ban}: \"deadline\" là gì ạ?", answer: "Là hạn chót phải làm xong việc." },
  { kind: "nho", text: "{Toi} đố {ban}: \"selfie\" là gì ạ?", answer: "Là tự chụp ảnh chính mình bằng điện thoại." },
];
