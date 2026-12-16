# HTORC Atlas · Share R02

Trình xem Atlas 2D độc lập, dùng trên máy tính và điện thoại. Gói này chỉ chứa ứng dụng và 4 bản vẽ giả lập.

## Cài GitHub Pages

1. Tạo repo mới dành riêng cho ứng dụng, ví dụ `atlas-viewer`.
2. Giải nén gói ứng dụng; tải `docs/` và `README.md` vào thư mục gốc nhánh main. Bảo đảm tồn tại `docs/index.html`.
3. Settings → Pages → Source: Deploy from a branch → Branch: main → Folder: /docs → Save.
4. Đợi Actions hoàn tất. Settings → Pages → Visit site.
5. Kiểm tra trên máy tính và điện thoại trước khi chia sẻ.

Nếu repo đã dùng Share R01, thay toàn bộ nội dung thư mục docs bằng phiên bản R02, xóa tệp thừa của R01. Không đổi visibility của repo hiện hữu nếu chưa được duyệt. Nếu .nojekyll bị ẩn khi giải nén, tạo file trống docs/.nojekyll.

## Sử dụng

Mở trang và chọn tầng, bộ môn, bản vẽ hoặc nhãn cần tìm. Nhấn Mở ZIP để mở bộ **HTORC Atlas Share R02 Data** đã được cấp riêng; không tải ZIP lên repository. Chọn Mẫu để quay về dữ liệu giả lập. Khi tải lại trang, cần chọn lại ZIP. Gói dữ liệu R01 và nội bộ không tương thích chế độ này.

Bản vẽ thật lưu ngoài repo công khai; chỉ phân phối bộ dữ liệu cho người được cấp quyền. Dùng Chrome/Edge hiện đại; kiểm tra khả năng hỗ trợ thiết bị di động thực tế trước khi triển khai rộng. Tệp dữ liệu không có chức năng tự đồng bộ; bản ứng dụng đọc ZIP trên thiết bị.
