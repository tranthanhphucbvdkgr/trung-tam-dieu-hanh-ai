# TRUNG TÂM ĐIỀU HÀNH CÔNG VIỆC THÔNG MINH
**Tác giả: Trần Thanh Phúc – Cử nhân Điều dưỡng – Tổng Giám đốc điều hành**

Văn phòng AI Agent: Giám đốc AI tiếp nhận yêu cầu, phân công cho các phòng ban, Phòng Kiểm soát rà soát, con người phê duyệt, rồi xuất Word/Excel/PowerPoint/PDF.

## 1. Mở ứng dụng (không cần cài đặt)
- Bấm đúp **`MO UNG DUNG.bat`**. Ứng dụng mở trong một cửa sổ riêng (dùng Microsoft Edge có sẵn trên Windows 10/11).
- Đóng cửa sổ là tắt ứng dụng.
- Toàn bộ dữ liệu (tài khoản, dự án, nhiệm vụ) lưu trong thư mục **`data`** bên cạnh. Chép cả thư mục `TrungTamDieuHanh` sang USB hoặc máy khác là dùng tiếp được.
- Ứng dụng chạy tại địa chỉ nội bộ `http://localhost:8765` và chỉ máy này truy cập được.

## 1b. Bản web, đăng nhập và Key
- Địa chỉ web: **https://tranthanhphucbvdkgr.github.io/trung-tam-dieu-hanh-ai/**
- **Mặc định: dùng ngay, không cần đăng nhập.** Mở trang là vào văn phòng, giao việc được ngay.
- **Chỉ Quản trị cần đăng nhập** để thay đổi cài đặt (AI chung, Skill, Nhân sự AI, Giao diện, Người dùng, Nhật ký, Sao lưu): vào **Cài đặt → 🔐 Đăng nhập Quản trị** (hoặc menu 👤 → Đăng nhập Quản trị). Xong việc bấm 👤 → **Thoát Quản trị**.
- Người dùng chỉ thấy tab **AI** (để đăng nhập tài khoản AI của mình) và **Giới thiệu**.
- Muốn quay lại chế độ bắt buộc tài khoản + Key: Quản trị vào **Cài đặt → Giao diện**, bật **Bắt buộc đăng nhập tài khoản để sử dụng**. Khi đó các mục dưới đây có hiệu lực.

**Khi bật “Bắt buộc đăng nhập” — mở ứng dụng là vào màn hình Đăng nhập:**
- **Quản trị** (`tranthanhphucbvdkgr`): đăng nhập đúng mật khẩu là vào, không cần Key, không cần nạp khóa ký. Khóa ký chỉ cần khi muốn **cấp Key / Mã tài khoản** cho người khác.
- **Người dùng đã có tài khoản trên máy:** đăng nhập là vào, miễn Key hoặc Mã tài khoản còn hiệu lực. Hết hạn hoặc bị thu hồi thì ứng dụng chuyển sang màn hình kích hoạt kèm lý do.
- **Chưa có tài khoản:** bấm **“Chưa có tài khoản? Kích hoạt Key / Mã tài khoản”** ở màn hình đăng nhập.

**Quyền Quản trị:** chỉ duy nhất tài khoản `tranthanhphucbvdkgr` là Quản trị. Không ai tạo thêm được tài khoản Quản trị, không nâng quyền được, Key cũng không cấp được quyền này. Không còn chức năng tự đăng ký tài khoản.

**Quản trị tự tạo tài khoản (không cần người dùng xin Key):**
1. Nạp tệp khóa ký một lần trên trình duyệt của anh/chị (xem phần *Chủ sở hữu cấp Key* bên dưới).
2. Vào **Cài đặt → Người dùng → ＋ Thêm người dùng**. Nhập tên đăng nhập, họ tên, vai trò, **thời hạn** (có thể chọn *Không thời hạn*) và mật khẩu tạm.
3. Ứng dụng tạo sẵn nội dung gồm địa chỉ web, tên đăng nhập, mật khẩu tạm và **Mã tài khoản**. Bấm **Sao chép tất cả** rồi gửi cho người dùng qua Zalo hoặc Email.
4. Người dùng mở trang web, dán Mã tài khoản vào ô **Bước 2**, bấm **Kích hoạt**, đăng nhập rồi đổi mật khẩu. Mã tài khoản **dùng được trên máy bất kỳ**.
5. Người dùng cũ cũng cấp được mã: bấm **🔑 Mã TK** ở dòng của họ. Thu hồi mã: **Cài đặt → 👑 Cấp Key → Thu hồi**.

**Phân quyền mục Cài đặt:** chỉ Quản trị thấy đủ các tab (AI, Skill, Nhân sự AI, Người dùng, Giao diện, Nhật ký, Sao lưu, Cấp Key). Người dùng chỉ thấy **AI** (tài khoản AI của mình), **Tài khoản của tôi** (khi bật bắt buộc đăng nhập) và **Giới thiệu**.

**Người dùng xin Key:**
1. Mở trang web, điền họ tên, **tên đăng nhập mong muốn**, đơn vị, số điện thoại/email, rồi bấm **Tạo mã yêu cầu**.
2. Bấm **Sao chép mã** và gửi mã `YC-…` cho Quản trị qua Zalo/Email.
3. Nhận Key `TTDH-…`, dán vào ô **Bước 2**, rồi bấm **Kích hoạt**.
4. Tự đặt mật khẩu cho tài khoản của mình, rồi đăng nhập. Vai trò (Người dùng / Người phê duyệt / Người xem) do Quản trị chọn khi cấp Key.

**Chủ sở hữu cấp Key:**
1. Lần đầu trên một trình duyệt: ở màn hình kích hoạt, bấm **Tôi là chủ sở hữu – nạp tệp khóa ký** và chọn tệp `khoa-ky-cap-key.json` (trong thư mục *KHOA BI MAT - KHONG CHIA SE*).
2. Vào **Cài đặt → 👑 Cấp Key**, dán mã yêu cầu, chọn thời hạn và vai trò, rồi bấm **Phê duyệt & tạo Key**. Sao chép Key và gửi lại cho người dùng.
3. Gia hạn: người dùng gửi mã yêu cầu mới, anh/chị cấp Key mới.
4. Thu hồi trước hạn: bấm **Thu hồi**, tải `revoked.json`, rồi tải tệp này lên kho GitHub thay tệp cũ (Add file → Upload files).

⚠ **Tuyệt đối không chia sẻ hay tải lên GitHub tệp `khoa-ky-cap-key.json`.** Ai có tệp này đều cấp được Key. Nên sao lưu tệp vào USB riêng.

## 2. Lần đầu sử dụng
1. Xem video giới thiệu (có nút **Bỏ qua**).
2. **Tài khoản Quản trị mặc định:** tên đăng nhập `tranthanhphucbvdkgr`, mật khẩu mặc định do tác giả giữ. Lần đăng nhập đầu tiên trên mỗi trình duyệt sẽ **bắt buộc đổi mật khẩu** (≥ 8 ký tự, có chữ hoa, chữ thường, chữ số, ký tự đặc biệt). Sau đó đổi lúc nào cũng được trong **Tài khoản của tôi**.
3. Chép lại **mã khôi phục** (chỉ hiện một lần, ngay sau khi đổi mật khẩu). Dùng mã này nếu quên mật khẩu Quản trị.

## 3. Quy trình làm việc
1. **Văn phòng → ＋** để tạo dự án (hoặc vào mục **Dự án**).
2. Kéo thả tài liệu vào khung bên phải hoặc bấm **Đính kèm**. Đọc được: .docx, .xlsx, .pptx, .pdf (bản có chữ), .txt, .md, .csv.
3. Nhập yêu cầu rồi bấm **Giao việc** (hoặc Ctrl+Enter).
4. Theo dõi văn phòng làm việc: **trước khi làm, tất cả nhân viên AI vào Phòng họp giao ban**, rồi Giám đốc đi giao việc, phòng ban sáng đèn, nhân viên gõ máy, chuyển hồ sơ, Phòng Kiểm soát rà soát. Thỉnh thoảng có người **đau bụng**, ôm bụng chạy hoảng loạn vào 🚽 Nhà vệ sinh rồi nhẹ nhõm quay về (bấm vào nhân vật → **😖 Cho đau bụng!** để xem ngay).
5. Khi có thông báo **Chờ phê duyệt**: bấm **Xem kết quả**. Ở đây bạn có thể đọc, chỉnh sửa, **Phê duyệt** hoặc **Yêu cầu sửa**, rồi xuất tệp.

## 3b. Dự án (giống "Projects" trên Claude)
Mỗi dự án có bốn phần:
- **📌 Hướng dẫn dự án:** bối cảnh, quy định, văn phong, người ký… Mọi Agent đọc phần này trước khi làm bất kỳ việc nào trong dự án.
- **📚 Kiến thức dự án:** tài liệu, số liệu, văn bản tham khảo. Bấm ⭐ để đánh dấu **Biểu mẫu**; sản phẩm sẽ trình bày theo đúng bố cục của biểu mẫu.
- **🧠 Skill:** chọn *Tự động* (Agent tự chọn trong thư viện) hoặc chỉ định các skill được dùng.
- **🧾 Nhiệm vụ**, **🖼 Hình ảnh** và **📤 Kết quả đã xuất.**

**Quản lý dự án** (mục **Dự án**):
- ✏️ **Sửa:** ở thẻ dự án, trang dự án, hoặc cạnh ô chọn dự án trong Văn phòng.
- 💾 **Lưu:** tải dự án về máy thành tệp `.aiop` (gồm hướng dẫn, tài liệu, nhiệm vụ, kết quả, hình ảnh). **💾 Lưu tất cả** gom mọi dự án vào một tệp.
- 📂 **Mở dự án từ tệp:** nạp lại tệp `.aiop` (chọn được nhiều tệp cùng lúc), trên máy này hoặc máy khác.
- 🗑 **Xóa:** xóa hẳn dự án cùng tài liệu, nhiệm vụ, hình ảnh (ứng dụng nhắc 💾 Lưu trước khi xóa).

## 3c. Tạo hình ảnh (🎨)
- Bấm **🎨 Tạo hình ảnh** ở Văn phòng hoặc trang dự án, hoặc gõ yêu cầu bắt đầu bằng "Tạo/Vẽ/Thiết kế hình ảnh / poster / banner / logo…" rồi bấm Giao việc.
- Nhập mô tả, chọn **phong cách** (ảnh thật, minh họa phẳng, Chibi, poster y tế, infographic, 3D, màu nước) và **khổ ảnh** (vuông, ngang 16:9, dọc 9:16). Có thể nhờ AI viết lại mô tả cho chi tiết hơn.
- **Nguồn tạo ảnh:** 🔓 đăng nhập tài khoản AI (Puter) — không cần khóa; hoặc 🌸 khóa Pollinations miễn phí (đăng nhập enter.pollinations.ai để lấy); hoặc khóa Gemini / OpenAI đã nhập ở Cài đặt → AI.
- **⬇ Tải ảnh PNG** để dùng ngay, hoặc **💾 Lưu vào dự án**. Ảnh đã lưu xem ở trang dự án và **Kho dữ liệu**.
- Không đưa thông tin định danh người bệnh vào mô tả. AI vẽ chữ tiếng Việt thường chưa chuẩn — nên chèn chữ sau bằng PowerPoint/Canva.

## 3d. Kho dữ liệu
- Tìm theo từ khóa, loại (kết quả nhiệm vụ / hình ảnh / tài liệu), dự án, phòng, trạng thái, ngày.
- **Xóa dữ liệu:** 🗑 ở từng dòng, hoặc tích chọn rồi **Xóa mục đã chọn**, hoặc **Xóa tất cả mục đang hiển thị** (theo bộ lọc). Xóa là vĩnh viễn — muốn giữ thì 💾 Lưu dự án trước.

## 3e. Thư viện Skill (Cài đặt → 🧠 Skill)
- **Skill của tác giả** (đóng gói sẵn): viết văn bản theo Nghị định 30, kiểm tra lỗi AI, viết như người, viết lách như người thật, xử lý PDF, prompt master, ghi thông tin tác giả cho tệp Office.
- **Skill từ Claude trên máy:** chạy `nap-skill-tu-claude.ps1` (bấm chuột phải → *Run with PowerShell*). Bản `MO UNG DUNG.bat` tự nạp. Bản web: bấm **Nạp skill** và chọn tệp `skill-claude-cua-toi.ttdh-skills` trên Desktop. Các skill này có bản quyền của Anthropic và các bên khác, nên chỉ nằm trên máy, không đưa lên GitHub.
- Nạp thêm skill bất kỳ: tệp `SKILL.md`, `.zip` hoặc `.skill`.
- **Cách Agent dùng skill:**
  - Mỗi phòng có skill mặc định (Hành chính dùng Nghị định 30; Kiểm soát dùng kiểm tra lỗi AI…).
  - Khi dùng Claude, Giám đốc AI đọc danh mục skill và giao skill phù hợp cho từng phòng.
  - Ngoài ra Agent tự chọn thêm theo nội dung việc.
  - Skill đã dùng hiện ngay dưới mỗi nhiệm vụ.
- Skill gắn nhãn **cần công cụ** (gọi lệnh máy tính, Notion, Gmail…) mặc định tắt vì ứng dụng không có các công cụ đó.

## 4. Kết nối AI (Cài đặt → AI)
| Chế độ | Cách dùng |
|---|---|
| **Trực tuyến** | Gemini, Groq, OpenRouter, ChatGPT (OpenAI) hoặc Claude. Kết nối một hoặc nhiều nơi (xem bảng dưới). Khóa được mã hóa và lưu trên máy. |
| **Ngoại tuyến – AI cục bộ** | Cài Ollama (ollama.com), chạy lệnh `ollama pull qwen2.5:3b` (máy ≥ 16 GB RAM có thể dùng `qwen2.5:7b`). Không cần Internet. |
| **Tự động** (mặc định) | Có mạng và nội dung không nhạy cảm thì dùng AI trực tuyến. Mất mạng hoặc có thông tin định danh người bệnh thì dùng AI cục bộ. |
| **Mô phỏng** | Chưa có AI: văn phòng vẫn chạy quy trình nhưng không viết được nội dung thật (chỉ báo cần kết nối AI). |

**Chỉ cần đăng nhập tài khoản (không cần khóa API):**
1. **🔓 Đăng nhập tài khoản AI** (thẻ đầu tiên): bấm nút, đăng nhập hoặc tạo tài khoản Puter miễn phí trong cửa sổ bật lên. Sau đó dùng được các model ChatGPT (gpt-4o-mini, gpt-4o…), Claude, Gemini. Chọn model ở ô **Mô hình** hoặc bấm 📋. Mỗi tài khoản có hạn mức miễn phí do Puter cấp.
2. **🌐 Dùng trang ChatGPT / Claude / Gemini đang đăng nhập** (kể cả gói Plus/Pro): bấm **Bật**. Khi giao việc, ứng dụng hiện một hộp có sẵn câu lệnh đầy đủ: bấm **Chép & mở ChatGPT** (hoặc Claude, Gemini), dán (Ctrl+V) vào ô chat, gửi, rồi chép câu trả lời dán lại vào ứng dụng và bấm **Xong**. Ở chế độ này toàn bộ việc gộp thành **một lần dán**.

**Hoặc dùng khóa API:** trong thẻ của từng nhà cung cấp, bấm **🔑 Đăng nhập & tạo khóa API**, đăng nhập tài khoản trên trang của hãng, tạo khóa rồi dán vào ô **Khóa API** và bấm **Lưu**. Bấm **📋** để tải danh sách model của tài khoản, **🔌 Kiểm tra kết nối** để thử.

| Nhà cung cấp | Chi phí | Lấy khóa |
|---|---|---|
| ✨ Google Gemini | Miễn phí trong hạn mức (giới hạn lượt/phút, /ngày) | aistudio.google.com/apikey (tài khoản Google) |
| ⚡ Groq (Llama, Qwen…) | Miễn phí trong hạn mức, rất nhanh | console.groq.com/keys |
| 🔀 OpenRouter | Model có đuôi `:free` miễn phí trong hạn mức/ngày | Bấm **🔐 Đăng nhập bằng tài khoản OpenRouter**, không cần chép khóa |
| 🟢 OpenAI (ChatGPT) | Trả phí theo lượng dùng | platform.openai.com/api-keys |
| ☁️ Anthropic Claude | Trả phí theo lượng dùng | console.anthropic.com/settings/keys |

- Gói **ChatGPT Plus, Gemini (ứng dụng), Claude Pro** không cho ứng dụng khác gọi trực tiếp; muốn dùng chính các gói này thì dùng cách 🌐 sao chép – dán ở trên.
- Bấm **⭐ Dùng nơi này trước** để chọn nơi dùng đầu tiên. Khi một nơi hết lượt miễn phí hoặc báo lỗi, ứng dụng **tự chuyển sang nơi kế tiếp** đã kết nối. Có thể chọn nhà cung cấp riêng cho từng phòng ở **Nhân sự AI**.
- Người dùng tự đăng nhập tài khoản AI của mình ở **Cài đặt → AI** (hoặc bấm vào ô trạng thái AI trên thanh trên cùng).

**AI làm thật theo yêu cầu:** Giám đốc AI xác định đúng **sản phẩm cuối** người dùng cần (bài viết, câu trả lời, văn bản, bảng, giáo án…), giao phòng phù hợp nhất viết trọn sản phẩm; Phòng Kiểm soát trả lại nếu bản nháp chỉ là kế hoạch/dàn ý trong khi người dùng yêu cầu sản phẩm khác; khi nhiều phòng cùng làm, Giám đốc AI ghép thành một sản phẩm hoàn chỉnh. Chỉ khi yêu cầu là "lập kế hoạch" thì kết quả mới là kế hoạch.

**Dùng AI cục bộ trên bản web:** mỗi máy cần cho phép trang web gọi Ollama. Mở PowerShell, chạy lệnh dưới đây, rồi thoát Ollama (biểu tượng ở khay hệ thống → Quit) và mở lại:
```powershell
[Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS","https://tranthanhphucbvdkgr.github.io","User")
```
Bản chạy bằng `MO UNG DUNG.bat` không cần bước này.

## 5. Bảo mật
- Mật khẩu chỉ lưu dạng băm (PBKDF2-SHA256, 210.000 vòng).
- Đăng nhập sai 5 lần thì tài khoản bị khóa 5 phút. Tự đăng xuất sau 30 phút không thao tác (chỉnh được).
- Trước khi gửi lên AI trực tuyến, ứng dụng quét thông tin định danh (CCCD, BHYT, số điện thoại, họ tên, địa chỉ người bệnh) và đề nghị ẩn danh hóa hoặc xử lý ngoại tuyến.
- Nhật ký ghi lại đăng nhập, tạo/xóa dự án, phê duyệt, xuất tệp, thay đổi tài khoản.
- Sao lưu tự động mỗi ngày (giữ 7 bản). Cài đặt → Sao lưu để tải về hoặc khôi phục.

## 6. Lưu ý
- Ứng dụng là công cụ hỗ trợ, không thay thế quyết định chuyên môn y tế và trách nhiệm ký ban hành của người có thẩm quyền.
- Khóa API OpenAI và Claude tính phí theo lượng dùng; theo dõi số token tại **Bảng điều hành**.
- Phông chữ Be Vietnam Pro tải từ Google Fonts khi có mạng. Khi không có mạng, ứng dụng dùng Segoe UI của Windows (hiển thị tiếng Việt đầy đủ).
