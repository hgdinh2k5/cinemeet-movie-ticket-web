# Dữ liệu mẫu CineMeet theo vị trí Profile

Lệnh dưới đây thêm hoặc cập nhật 55 tài khoản demo trong database đang cấu hình ở `backend-express/.env`: 5 tài khoản trước đó và 50 tài khoản mới. Lệnh không xóa người dùng, vé hoặc phim hiện có. `npm run seed` là seed cũ và có xóa nhiều collection, nên không dùng lệnh đó để làm mới demo CineMeet.

```powershell
cd backend-express
npm run seed:cinemeet
```

Script lưu vị trí Profile quanh tọa độ mẫu tại Đà Nẵng. Tài khoản 01 ở tâm; 02/03/04 và 06–55 nằm trong bán kính 10 km; 05 ở ngoài bán kính. Discover trả tối đa 5 hồ sơ mỗi lượt. Mật khẩu chung được tạo ngẫu nhiên và in ra sau mỗi lần chạy; chạy lại sẽ đổi mật khẩu của các tài khoản demo.

Đăng nhập `cinemeet.demo.01@example.test` bằng mật khẩu vừa in, sau đó mở `/cinemeet`. Discover tự dùng vị trí Profile, không cần quyền Location của trình duyệt. Nếu sửa địa chỉ Profile, tọa độ cũ sẽ được xóa; khi không có tọa độ, hệ thống chỉ gợi ý hồ sơ cùng quận/huyện và không hiển thị số km.

Có thể đổi tâm tọa độ của cả bộ demo bằng:

```powershell
npm run seed:cinemeet -- --latitude 16.05 --longitude 108.22
```

Hai số trên là tọa độ mẫu. Tùy chọn này thay tọa độ để thử khoảng cách; tên tỉnh/quận của Profile demo vẫn là Đà Nẵng. Chỉ dùng các tài khoản demo trên database phát triển hoặc thử nghiệm.
