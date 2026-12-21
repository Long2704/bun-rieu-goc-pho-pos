# Giữ 30 ngày gần nhất, dọn mỗi ngày

Mốc giữ là **ngày hôm nay và 29 ngày trước theo giờ Việt Nam**. Lịch chạy lúc **03:00 mỗi ngày**. Ví dụ ngày 30/04 thì giữ ngày 01–30/04. Dữ liệu trước 00:00 ngày 01/04 chỉ được dọn nếu mọi điều kiện nghiệp vụ đều đạt.

- Không dọn phiên bàn còn mở, món chưa thanh toán hoặc món bếp chưa xử lý xong.
- Có thanh toán, hoàn thành món, hủy món hoặc hoạt động liên quan còn mới thì giữ cả phiên. Phiên liên kết với dữ liệu cần giữ cũng được bảo vệ.
- Giữ tài khoản, bàn, nhóm món, thực đơn, cài đặt, phiếu ảnh và thứ tự/số hóa đơn tiếp theo.
- Giữ mã yêu cầu kỹ thuật tối thiểu để thiết bị cũ không gửi lại đơn đã dọn.
- Khi tạm dừng, lịch vẫn tồn tại nhưng không xóa dữ liệu; bật lại bằng nút hiện có trong Báo cáo.

Sau migration lịch hằng ngày, áp dụng `supabase/migrations/20261222000300_thirty_day_sales_retention.sql`. Migration giữ nguyên lịch và trạng thái bật hoặc tạm dừng, không chạy dọn khi cài đặt.

Kiểm tra sau áp dụng: job duy nhất `pos-weekly-sales-retention` phải có biểu thức `0 20 * * *` (20:00 UTC = 03:00 Việt Nam), status trả `retention_days=30`, `retention_mode=calendar_days`, `schedule_kind=daily`. Giao diện cũ chưa áp dụng SQL vẫn hiển thị lịch thực tế Thứ Hai, không tự báo thành mỗi ngày.

Lưu ý: đây là 30 ngày theo lịch. Dữ liệu trước ngày thứ nhất có thể được giữ lâu hơn nếu phiên chưa kết thúc hoặc liên kết nghiệp vụ còn mới. Dữ liệu đã dọn không còn trong báo cáo hoặc kỳ so sánh.

Kiểm thử: `node tests/staff-table-cancellation-sql.mjs` chạy fixture đầy đủ, gồm ranh giới đầu ngày Việt Nam, timezone khác, giữ dữ liệu chưa hoàn tất, khóa ngoại, chống gửi lại, quyền Owner, tạm dừng, chạy lại, số hóa đơn liên tục và không xóa khi cài đặt. `tests/dashboard-flow.mjs` kiểm tra hiển thị và nút bật/tạm dừng với API giả.
