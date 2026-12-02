<p align="center"><img src="assets/logo-512.png" width="220" alt="Logo Trần Thanh Phúc"></p>

<h1 align="center">TRUNG TÂM ĐIỀU HÀNH CÔNG VIỆC THÔNG MINH</h1>
<p align="center"><b>Trần Thanh Phúc – Cử nhân Điều dưỡng – Tổng Giám đốc điều hành</b></p>

Văn phòng AI Agent dạng isometric với nhân vật Chibi. Giám đốc AI tiếp nhận yêu cầu, phân công cho các phòng ban (Hành chính, Chuyên môn Y tế, Phân tích, Đào tạo, Truyền thông). Phòng Kiểm soát rà soát, con người phê duyệt, rồi ứng dụng xuất Word, Excel, PowerPoint hoặc PDF.

## Dùng trên web
**https://tranthanhphucbvdkgr.github.io/trung-tam-dieu-hanh-ai/**

Mở trang là dùng được ngay, **không cần đăng nhập**. Chỉ Quản trị đăng nhập (trong Cài đặt) để thay đổi cài đặt. Quản trị có thể bật lại chế độ bắt buộc tài khoản + Key. Xem mục *1b* trong [HUONG DAN SU DUNG.md](HUONG%20DAN%20SU%20DUNG.md).

## Chạy ứng dụng (không cần cài đặt)
1. Tải mã về: nút **Code → Download ZIP**, rồi giải nén.
2. Bấm đúp **`MO UNG DUNG.bat`**.
3. Dùng ngay; Quản trị đăng nhập trong Cài đặt khi cần đổi cài đặt.

Yêu cầu: Windows 10/11 có Microsoft Edge (có sẵn). Dữ liệu lưu trong thư mục `data/` cạnh ứng dụng; thư mục này không có trong kho mã.

## AI
- **Chỉ cần đăng nhập tài khoản:** 🔓 đăng nhập tài khoản Puter để dùng model ChatGPT, Claude, Gemini không cần khóa API; hoặc 🌐 dùng chính trang ChatGPT / Claude / Gemini đang đăng nhập (sao chép – dán một lần).
- **Khóa API:** Gemini, Groq, OpenRouter (có model miễn phí trong hạn mức), ChatGPT (OpenAI) hoặc Claude. Đăng nhập tài khoản trên trang của hãng để tạo khóa API; OpenRouter đăng nhập trực tiếp. Hết lượt miễn phí thì tự chuyển nhà cung cấp khác (Cài đặt → AI).
- **Ngoại tuyến:** [Ollama](https://ollama.com) với mô hình `qwen2.5:3b` (máy 8 GB RAM) hoặc `qwen2.5:7b` (máy từ 16 GB RAM).
- **Tự động:** có mạng và nội dung không nhạy cảm thì dùng AI trực tuyến; mất mạng hoặc có thông tin định danh người bệnh thì dùng AI cục bộ.
- **Mô phỏng:** chạy thử quy trình khi chưa kết nối AI.

Xem chi tiết trong [HUONG DAN SU DUNG.md](HUONG%20DAN%20SU%20DUNG.md).

## Cấu trúc
```
index.html          giao diện
css/app.css         màu sắc, phông chữ
js/i18n.js          tiếng Việt / tiếng Anh
js/core.js          lưu trữ, bảo mật, đọc tài liệu, xuất Word/Excel/PowerPoint/PDF
js/ai.js            Agent, lời nhắc hệ thống, Gemini / Groq / OpenRouter / OpenAI / Claude / Ollama / mô phỏng
js/office.js        văn phòng isometric, nhân vật Chibi, hoạt ảnh
js/app.js           đăng nhập, dự án, bộ điều phối, bảng điều hành, cài đặt
khoi-dong.ps1       máy chủ nội bộ localhost:8765 + cửa sổ ứng dụng
```

## Lưu ý
Ứng dụng là công cụ hỗ trợ, không thay thế quyết định chuyên môn y tế và trách nhiệm ký ban hành của người có thẩm quyền.

© Trần Thanh Phúc. Bảo lưu mọi quyền.
