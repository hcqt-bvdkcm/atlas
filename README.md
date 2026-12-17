# HTORC Atlas · Share R03.1 Local

Trình xem Atlas 2D. Gói ứng dụng này chỉ chứa bốn tờ giả lập, không chứa hồ sơ thật. Dùng cùng bộ ZIP dữ liệu Share R02, giữ nguyên ảnh HD.

## Cập nhật GitHub Pages

1. Giải nén gói ứng dụng, tải docs/ và README.md vào thư mục gốc nhánh main của repo Atlas.
2. Kiểm tra docs/index.html, docs/atlas.mjs, docs/device-store.mjs, docs/local-zip.mjs và docs/.nojekyll. Giữ cài đặt Pages: Deploy from a branch, main, /docs.
3. Chờ GitHub Actions hoàn tất và mở trang. Kiểm tra repo/public Pages chỉ có ảnh mẫu; không đưa ZIP dữ liệu thật hoặc ảnh bản vẽ thật lên repo.
4. Nếu từng tải hồ sơ thật lên repo công khai, việc thay file không xóa chúng khỏi lịch sử Git. Cần xử lý riêng lịch sử và các bản sao công khai.

## Sử dụng

- Biểu tượng thư mục (Mở ZIP), chọn gói dữ liệu Share R02 đã được cấp riêng. Ứng dụng kiểm tra danh mục và lưu ZIP vào IndexedDB trên chính trình duyệt.
- Đóng/mở lại trang cùng địa chỉ, cùng trình duyệt và hồ sơ người dùng sẽ tự khôi phục dữ liệu cùng tầng, bộ môn và tờ gần nhất.
- Biểu tượng hai mũi tên vòng (Cập nhật ZIP): chọn gói tương thích mới. Nếu hợp lệ, thay gói đã lưu; nếu không hợp lệ, giữ gói cũ. Nếu không đủ dung lượng, xem tạm trong phiên và giữ gói đã lưu trước đó (nếu có).
- Biểu tượng thùng rác (Xóa dữ liệu): xác nhận xóa bộ ZIP và vị trí xem đã lưu trên trình duyệt, rồi trở về dữ liệu mẫu. Tệp ZIP gốc trong thư mục tải xuống không bị xóa. Nên đóng các tab Atlas khác trước khi xóa.
- Nút mở rộng: ưu tiên toàn màn hình trình duyệt nếu được hỗ trợ; nếu không, chuyển sang chế độ bản vẽ phủ toàn bộ vùng hiển thị của trang. Nút thoát ở góc trên phải, HD/zoom/chọn tờ/tìm kiếm vẫn dùng được.
- Không có thanh thông báo hồ sơ thường trực; chỉ hiện thông báo nổi tạm thời khi thao tác hoặc có lỗi.
- Không tải dữ liệu thật lên máy chủ, không đồng bộ giữa thiết bị. Không lưu thông tin vị trí vào URL của hồ sơ thật.

## Điều kiện

Dùng trình duyệt hiện đại có ZIP DecompressionStream, IndexedDB và đủ dung lượng. Nếu dùng ẩn danh, đổi hồ sơ/trình duyệt/địa chỉ trang, xóa dữ liệu trang hoặc trình duyệt thu hồi bộ nhớ, cần nạp ZIP lại. Dữ liệu cục bộ không phải bản sao lưu hay cơ chế mã hóa/phân quyền. Luôn giữ ZIP gốc trong kênh phân phối được cấp quyền. Bản ảnh HD được giữ nguyên; trên điện thoại có ảnh xem nhanh và nút HD/1:1.
