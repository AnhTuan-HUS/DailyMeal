# Bảng Quy Đổi Đơn Vị Nguyên Liệu Sang Gram

- **Tổng số cặp `(ingredient_id, unit)` (ngoài `g`, `ml`):** 497
- **Tổng số lượt xuất hiện trong `recipe_ingredient`:** 5595
- **Tỷ lệ lượt dùng được chuẩn hóa riêng (`VDD` / `USDA` / `EXACT` / `ESTIMATED_ITEM`):** 4775/5595 (85.3%)

## Quy ước nguồn (`source_type`)
- `VDD` (11 cặp): Theo tài liệu Đơn vị chuyển đổi thực phẩm của Viện Dinh dưỡng Quốc gia.
- `USDA` (15 cặp): Theo dữ liệu khẩu phần USDA FoodData Central.
- `EXACT` (1 cặp): Quy đổi định lượng chuẩn đóng gói.
- `ESTIMATED_ITEM` (92 cặp): Ước lượng theo nguyên liệu cụ thể (chuẩn chợ Việt Nam).
- `ESTIMATED_GROUP` (378 cặp): Ước lượng fallback theo `(nhóm thực phẩm, đơn vị)`.

## Bảng chi tiết

| STT | ID | Nguyên liệu | Nhóm thực phẩm | Đơn vị | Gram / 1 đơn vị | Nguồn | Số lượt dùng |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: |
| 1 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | quả | 100.0 | USDA | 347 |
| 2 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | tép | 5.0 | USDA | 342 |
| 3 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | củ | 15.0 | ESTIMATED_ITEM | 327 |
| 4 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | củ | 150.0 | USDA | 281 |
| 5 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | quả | 80.0 | VDD | 264 |
| 6 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | củ | 100.0 | USDA | 247 |
| 7 | 9001 | Trứng gà | Trứng và sản phẩm chế biến | quả | 47.0 | VDD | 209 |
| 8 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | cái | 120.0 | ESTIMATED_ITEM | 187 |
| 9 | 5003 | Chanh | Quả chín | quả | 35.0 | ESTIMATED_ITEM | 185 |
| 10 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | củ | 35.0 | USDA | 143 |
| 11 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | con | 1200.0 | ESTIMATED_ITEM | 114 |
| 12 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | quả | 150.0 | USDA | 113 |
| 13 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_ITEM | 72 |
| 14 | 13003 | Gừng tươi | Gia vị, nước chấm | củ | 40.0 | ESTIMATED_ITEM | 67 |
| 15 | 13003 | Gừng tươi | Gia vị, nước chấm | nhánh | 15.0 | ESTIMATED_ITEM | 66 |
| 16 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | cây | 15.0 | USDA | 57 |
| 17 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_ITEM | 55 |
| 18 | 5055 | Xoài chín | Quả chín | quả | 250.0 | ESTIMATED_ITEM | 52 |
| 19 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | con | 250.0 | ESTIMATED_ITEM | 49 |
| 20 | 9007 | Trứng chim cút | Trứng và sản phẩm chế biến | quả | 13.5 | VDD | 46 |
| 21 | 2014 | Khoai tây | Khoai củ và sản phẩm chế biến | củ | 100.0 | VDD | 45 |
| 22 | 13004 | Hạt tiêu | Gia vị, nước chấm | cái | 2.0 | ESTIMATED_ITEM | 43 |
| 23 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_ITEM | 41 |
| 24 | 7054 | Tai lợn | Thịt và sản phẩm chế biến | cái | 300.0 | ESTIMATED_ITEM | 41 |
| 25 | 13036 | Bột chiên giòn / Bột chiên xù | Ngũ cốc và sản phẩm chế biến | gói | 150.0 | ESTIMATED_ITEM | 41 |
| 26 | 5014 | Dứa ta | Quả chín | quả | 600.0 | ESTIMATED_ITEM | 38 |
| 27 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | củ | 20.0 | ESTIMATED_ITEM | 37 |
| 28 | 8029 | Cá trắm cỏ | Thủy sản và sản phẩm chế biến | con | 800.0 | ESTIMATED_ITEM | 33 |
| 29 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | miếng | 30.0 | ESTIMATED_ITEM | 31 |
| 30 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_ITEM | 31 |
| 31 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | quả | 117.0 | VDD | 30 |
| 32 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | miếng | 40.0 | ESTIMATED_ITEM | 26 |
| 33 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | cái | 5.0 | ESTIMATED_ITEM | 25 |
| 34 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | nhánh | 5.0 | ESTIMATED_ITEM | 25 |
| 35 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | nhánh | 15.0 | ESTIMATED_ITEM | 25 |
| 36 | 13021 | Tương ớt | Gia vị, nước chấm | quả | 10.0 | ESTIMATED_ITEM | 25 |
| 37 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | cái | 15.0 | USDA | 23 |
| 38 | 5051 | Táo tây | Quả chín | quả | 80.0 | VDD | 22 |
| 39 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | bìa | 150.0 | ESTIMATED_ITEM | 20 |
| 40 | 4051 | Măng khô | Rau, quả, củ dùng làm rau | cái | 30.0 | ESTIMATED_ITEM | 20 |
| 41 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | cái | 400.0 | USDA | 20 |
| 42 | 8012 | Cá khô (chim, thu, nục, đé) | Thủy sản và sản phẩm chế biến | con | 80.0 | ESTIMATED_ITEM | 20 |
| 43 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | bắp | 250.0 | ESTIMATED_ITEM | 19 |
| 44 | 13003 | Gừng tươi | Gia vị, nước chấm | lát | 5.0 | ESTIMATED_ITEM | 19 |
| 45 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | miếng | 26.0 | VDD | 18 |
| 46 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | củ | 150.0 | ESTIMATED_ITEM | 18 |
| 47 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | nhánh | 5.0 | ESTIMATED_ITEM | 18 |
| 48 | 13008 | Ớt khô bột | Gia vị, nước chấm | quả | 5.0 | ESTIMATED_ITEM | 18 |
| 49 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | gói | 100.0 | ESTIMATED_ITEM | 18 |
| 50 | 9004 | Trứng vịt | Trứng và sản phẩm chế biến | quả | 65.0 | USDA | 17 |
| 51 | 13031 | Rau thơm tổng hợp | Rau, quả, củ dùng làm rau | cái | 10.0 | ESTIMATED_ITEM | 17 |
| 52 | 14001 | Bia (cồn: 4,5 g) | Nước giải khát, bia, rượu | lon | 330.0 | EXACT | 17 |
| 53 | 1010 | Bánh đa nem | Ngũ cốc và sản phẩm chế biến | cái | 10.0 | ESTIMATED_ITEM | 16 |
| 54 | 4002 | Bí đao (bí xanh) | Rau, quả, củ dùng làm rau | quả | 500.0 | ESTIMATED_ITEM | 16 |
| 55 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | tép | 10.0 | ESTIMATED_ITEM | 16 |
| 56 | 13001 | Cary bột | Gia vị, nước chấm | gói | 10.0 | ESTIMATED_ITEM | 16 |
| 57 | 13003 | Gừng tươi | Gia vị, nước chấm | cái | 25.0 | ESTIMATED_ITEM | 16 |
| 58 | 13003 | Gừng tươi | Gia vị, nước chấm | tép | 10.0 | ESTIMATED_ITEM | 16 |
| 59 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | bìa | 150.0 | ESTIMATED_GROUP | 15 |
| 60 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 15 |
| 61 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | tép | 10.0 | ESTIMATED_ITEM | 15 |
| 62 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_ITEM | 15 |
| 63 | 4090 | Rau xà lách | Rau, quả, củ dùng làm rau | cây | 150.0 | ESTIMATED_ITEM | 15 |
| 64 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | quả | 300.0 | ESTIMATED_ITEM | 15 |
| 65 | 4090 | Rau xà lách | Rau, quả, củ dùng làm rau | cái | 150.0 | ESTIMATED_ITEM | 14 |
| 66 | 4095 | Sấu xanh | Rau, quả, củ dùng làm rau | quả | 15.0 | ESTIMATED_ITEM | 14 |
| 67 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_ITEM | 14 |
| 68 | 1020 | Bún | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 13 |
| 69 | 4043 | Hoa chuối | Rau, quả, củ dùng làm rau | cái | 300.0 | ESTIMATED_ITEM | 13 |
| 70 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | con | 25.0 | ESTIMATED_ITEM | 13 |
| 71 | 3001 | Cùi dừa già | Hạt, quả giàu đạm, béo và sản phẩm chế biến | quả | 300.0 | ESTIMATED_ITEM | 12 |
| 72 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 150.0 | ESTIMATED_ITEM | 12 |
| 73 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | cái | 200.0 | ESTIMATED_ITEM | 12 |
| 74 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | cái | 80.0 | ESTIMATED_ITEM | 12 |
| 75 | 4033 | Đu đủ xanh | Rau, quả, củ dùng làm rau | quả | 600.0 | ESTIMATED_ITEM | 12 |
| 76 | 4054 | Mướp | Rau, quả, củ dùng làm rau | quả | 200.0 | ESTIMATED_ITEM | 12 |
| 77 | 8062 | Sứa biển | Thủy sản và sản phẩm chế biến | gói | 250.0 | ESTIMATED_ITEM | 12 |
| 78 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | lon | 250.0 | ESTIMATED_ITEM | 11 |
| 79 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | quả | 100.0 | USDA | 11 |
| 80 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | cây | 80.0 | ESTIMATED_ITEM | 11 |
| 81 | 4045 | Khế | Rau, quả, củ dùng làm rau | quả | 80.0 | ESTIMATED_ITEM | 11 |
| 82 | 4055 | Mướp đắng | Rau, quả, củ dùng làm rau | quả | 150.0 | ESTIMATED_ITEM | 11 |
| 83 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | cây | 8.0 | ESTIMATED_ITEM | 11 |
| 84 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_ITEM | 11 |
| 85 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | cái | 15.0 | USDA | 11 |
| 86 | 5002 | Cam | Quả chín | quả | 150.0 | USDA | 11 |
| 87 | 5003 | Chanh | Quả chín | tép | 5.0 | ESTIMATED_ITEM | 11 |
| 88 | 9001 | Trứng gà | Trứng và sản phẩm chế biến | cái | 47.0 | VDD | 11 |
| 89 | 13003 | Gừng tươi | Gia vị, nước chấm | miếng | 15.0 | ESTIMATED_ITEM | 11 |
| 90 | 13024 | Hạt nêm / Bột nêm | Gia vị, nước chấm | cái | 5.0 | ESTIMATED_ITEM | 11 |
| 91 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 11 |
| 92 | 13030 | Hoa hồi / Vị thảo mộc | Gia vị, nước chấm | cái | 2.0 | ESTIMATED_ITEM | 11 |
| 93 | 4009 | Cà tím | Rau, quả, củ dùng làm rau | quả | 150.0 | ESTIMATED_ITEM | 10 |
| 94 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | bó | 300.0 | ESTIMATED_ITEM | 10 |
| 95 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | củ | 12.0 | ESTIMATED_ITEM | 10 |
| 96 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | miếng | 80.0 | ESTIMATED_ITEM | 10 |
| 97 | 8020 | Cá nục | Thủy sản và sản phẩm chế biến | con | 120.0 | ESTIMATED_ITEM | 10 |
| 98 | 9002 | Lòng đỏ trứng gà | Trứng và sản phẩm chế biến | quả | 18.0 | VDD | 10 |
| 99 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | gói | 80.0 | ESTIMATED_ITEM | 9 |
| 100 | 4001 | Bầu | Rau, quả, củ dùng làm rau | quả | 600.0 | ESTIMATED_ITEM | 9 |
| 101 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | cây | 80.0 | ESTIMATED_ITEM | 9 |
| 102 | 5017 | Đu đủ chín | Quả chín | quả | 600.0 | ESTIMATED_ITEM | 9 |
| 103 | 8026 | Cá thu | Thủy sản và sản phẩm chế biến | lát | 120.0 | ESTIMATED_ITEM | 9 |
| 104 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | củ | 25.0 | ESTIMATED_GROUP | 9 |
| 105 | 13035 | Nước sốt trộn / Sốt ướp | Gia vị, nước chấm | gói | 50.0 | ESTIMATED_ITEM | 9 |
| 106 | 1012 | Bánh mỳ | Ngũ cốc và sản phẩm chế biến | cái | 80.0 | ESTIMATED_ITEM | 8 |
| 107 | 3020 | Vừng (đen, trắng) | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 8 |
| 108 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | nhánh | 25.0 | ESTIMATED_ITEM | 8 |
| 109 | 4096 | Su hào | Rau, quả, củ dùng làm rau | củ | 250.0 | ESTIMATED_ITEM | 8 |
| 110 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | cây | 400.0 | USDA | 8 |
| 111 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | gói | 150.0 | ESTIMATED_ITEM | 8 |
| 112 | 4129 | Rong biển / Rong sụn | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 8 |
| 113 | 5014 | Dứa ta | Quả chín | cái | 600.0 | ESTIMATED_ITEM | 8 |
| 114 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | lát | 100.0 | ESTIMATED_ITEM | 8 |
| 115 | 13004 | Hạt tiêu | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 8 |
| 116 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 7 |
| 117 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 7 |
| 118 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | quả | 800.0 | ESTIMATED_ITEM | 7 |
| 119 | 4019 | Chuối xanh | Rau, quả, củ dùng làm rau | quả | 80.0 | VDD | 7 |
| 120 | 4098 | Su su | Rau, quả, củ dùng làm rau | quả | 250.0 | ESTIMATED_ITEM | 7 |
| 121 | 4101 | Thìa là | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_ITEM | 7 |
| 122 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_ITEM | 7 |
| 123 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | cây | 8.0 | ESTIMATED_ITEM | 7 |
| 124 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | cái | 35.0 | USDA | 7 |
| 125 | 5043 | Quả cóc | Quả chín | quả | 40.0 | ESTIMATED_ITEM | 7 |
| 126 | 6001 | Bơ | Dầu, mỡ, bơ | quả | 200.0 | ESTIMATED_ITEM | 7 |
| 127 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 6 |
| 128 | 2008 | Khoai lang | Khoai củ và sản phẩm chế biến | củ | 150.0 | ESTIMATED_ITEM | 6 |
| 129 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 6 |
| 130 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 6 |
| 131 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | cây | 40.0 | ESTIMATED_ITEM | 6 |
| 132 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 6 |
| 133 | 7005 | Thịt bò, lưng, nạc | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 6 |
| 134 | 7005 | Thịt bò, lưng, nạc | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 6 |
| 135 | 7032 | Chân giò lợn (bỏ xương) | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 6 |
| 136 | 7071 | Lạp xường | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 6 |
| 137 | 7077 | Xúc xích | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 6 |
| 138 | 9012 | Lòng đỏ trứng muối | Trứng và sản phẩm chế biến | quả | 18.0 | ESTIMATED_GROUP | 6 |
| 139 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 6 |
| 140 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 5 |
| 141 | 4013 | Cải cúc | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 5 |
| 142 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 5 |
| 143 | 4065 | Quả me chua | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 5 |
| 144 | 4072 | Rau dền | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 5 |
| 145 | 4101 | Thìa là | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 5 |
| 146 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 5 |
| 147 | 4127 | Nấm đùi gà | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 5 |
| 148 | 4127 | Nấm đùi gà | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 5 |
| 149 | 5007 | Chuối tiêu | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 5 |
| 150 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 5 |
| 151 | 7028 | Thịt vịt | Thịt và sản phẩm chế biến | con | 1200.0 | ESTIMATED_GROUP | 5 |
| 152 | 13007 | Nghệ tươi | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 5 |
| 153 | 13028 | Tương cà | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 5 |
| 154 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 5 |
| 155 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | bắp | 117.0 | VDD | 4 |
| 156 | 2004 | Củ sắn | Khoai củ và sản phẩm chế biến | củ | 120.0 | ESTIMATED_GROUP | 4 |
| 157 | 2015 | Miến dong | Khoai củ và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 4 |
| 158 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 159 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 4 |
| 160 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 4 |
| 161 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 4 |
| 162 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 4 |
| 163 | 4046 | Lá lốt | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 4 |
| 164 | 4080 | Rau mồng tơi | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 4 |
| 165 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 4 |
| 166 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 4 |
| 167 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 4 |
| 168 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 4 |
| 169 | 4129 | Rong biển / Rong sụn | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 170 | 4132 | Khoai mỡ | Khoai củ và sản phẩm chế biến | củ | 120.0 | ESTIMATED_GROUP | 4 |
| 171 | 5001 | Bưởi | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 4 |
| 172 | 7053 | Sườn lợn (bỏ xương) | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 173 | 7082 | Lòng gà (cả bộ) | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 4 |
| 174 | 8020 | Cá nục | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 4 |
| 175 | 8024 | Cá rô phi | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 4 |
| 176 | 8026 | Cá thu | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 4 |
| 177 | 8040 | Mực tươi | Thủy sản và sản phẩm chế biến | con | 30.0 | ESTIMATED_GROUP | 4 |
| 178 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 4 |
| 179 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | củ | 50.0 | ESTIMATED_GROUP | 4 |
| 180 | 13005 | Muối | Gia vị, nước chấm | gói | 50.0 | ESTIMATED_GROUP | 4 |
| 181 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 182 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 4 |
| 183 | 13030 | Hoa hồi / Vị thảo mộc | Gia vị, nước chấm | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 184 | 13031 | Rau thơm tổng hợp | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 4 |
| 185 | 1012 | Bánh mỳ | Ngũ cốc và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 3 |
| 186 | 1013 | Bánh phở | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 187 | 2015 | Miến dong | Khoai củ và sản phẩm chế biến | bó | 250.0 | ESTIMATED_GROUP | 3 |
| 188 | 3012 | Hạt dẻ tươi | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 189 | 3017 | Lạc hạt | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 190 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 3 |
| 191 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 3 |
| 192 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 193 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 3 |
| 194 | 4042 | Hẹ lá | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 3 |
| 195 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | lát | 10.0 | ESTIMATED_GROUP | 3 |
| 196 | 4072 | Rau dền | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 3 |
| 197 | 4075 | Rau húng | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 3 |
| 198 | 4076 | Rau khoai lang | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 3 |
| 199 | 4077 | Rau kinh giới | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 3 |
| 200 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 3 |
| 201 | 4098 | Su su | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 3 |
| 202 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 3 |
| 203 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 3 |
| 204 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 205 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 3 |
| 206 | 5003 | Chanh | Quả chín | lát | 10.0 | ESTIMATED_GROUP | 3 |
| 207 | 5003 | Chanh | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 3 |
| 208 | 6001 | Bơ | Dầu, mỡ, bơ | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 209 | 7071 | Lạp xường | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 210 | 8003 | Cá chép | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 3 |
| 211 | 8062 | Sứa biển | Thủy sản và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 212 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | hộp | 150.0 | ESTIMATED_GROUP | 3 |
| 213 | 13001 | Cary bột | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 214 | 13005 | Muối | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 3 |
| 215 | 13009 | Riềng | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 216 | 13015 | Nước mắm loại I | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 3 |
| 217 | 13026 | Giấm ăn | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 218 | 13026 | Giấm ăn | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 3 |
| 219 | 13031 | Rau thơm tổng hợp | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 3 |
| 220 | 13037 | Sa tế / Ớt chưng | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 3 |
| 221 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | củ | 50.0 | ESTIMATED_GROUP | 2 |
| 222 | 1010 | Bánh đa nem | Ngũ cốc và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 223 | 1013 | Bánh phở | Ngũ cốc và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 224 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 225 | 2013 | Khoai sọ | Khoai củ và sản phẩm chế biến | củ | 120.0 | ESTIMATED_GROUP | 2 |
| 226 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 227 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 228 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | lon | 330.0 | ESTIMATED_GROUP | 2 |
| 229 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 230 | 4001 | Bầu | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 231 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 232 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 2 |
| 233 | 4006 | Cà pháo | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 234 | 4017 | Cần ta | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 235 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 236 | 4029 | Đậu cô ve | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 237 | 4036 | Giá đậu xanh | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 238 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 239 | 4052 | Măng tây | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 240 | 4065 | Quả me chua | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 241 | 4077 | Rau kinh giới | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 242 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 243 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 244 | 4082 | Rau mùi tàu | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 2 |
| 245 | 4082 | Rau mùi tàu | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 246 | 4083 | Rau muống | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 247 | 4085 | Rau ngổ | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 248 | 4090 | Rau xà lách | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 249 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 250 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 251 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 2 |
| 252 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 2 |
| 253 | 4128 | Rau càng cua | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 2 |
| 254 | 4130 | Rau mầm | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 2 |
| 255 | 4133 | Bông atiso | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 256 | 5003 | Chanh | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 257 | 5007 | Chuối tiêu | Quả chín | bắp | 200.0 | ESTIMATED_GROUP | 2 |
| 258 | 5007 | Chuối tiêu | Quả chín | cái | 2.0 | ESTIMATED_GROUP | 2 |
| 259 | 5014 | Dứa ta | Quả chín | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 260 | 5014 | Dứa ta | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 261 | 5016 | Đào | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 262 | 5040 | Ổi | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 263 | 5047 | Quýt | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 264 | 5052 | Vải | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 265 | 5055 | Xoài chín | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 266 | 6001 | Bơ | Dầu, mỡ, bơ | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 267 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 2 |
| 268 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 269 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 270 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 271 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 2 |
| 272 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | lát | 120.0 | ESTIMATED_GROUP | 2 |
| 273 | 7053 | Sườn lợn (bỏ xương) | Thịt và sản phẩm chế biến | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 274 | 8001 | Cá bống | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 2 |
| 275 | 8019 | Cá ngừ | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 2 |
| 276 | 8029 | Cá trắm cỏ | Thủy sản và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 277 | 8030 | Cá trê | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 2 |
| 278 | 8048 | Sò | Thủy sản và sản phẩm chế biến | củ | 50.0 | ESTIMATED_GROUP | 2 |
| 279 | 9003 | Lòng trắng trứng gà | Trứng và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 280 | 9003 | Lòng trắng trứng gà | Trứng và sản phẩm chế biến | quả | 55.0 | ESTIMATED_GROUP | 2 |
| 281 | 9007 | Trứng chim cút | Trứng và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 282 | 10009 | Phô mát | Sữa và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 283 | 10009 | Phô mát | Sữa và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 2 |
| 284 | 10009 | Phô mát | Sữa và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 285 | 13005 | Muối | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 2 |
| 286 | 13005 | Muối | Gia vị, nước chấm | lát | 10.0 | ESTIMATED_GROUP | 2 |
| 287 | 13007 | Nghệ tươi | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 288 | 13008 | Ớt khô bột | Gia vị, nước chấm | tép | 5.0 | ESTIMATED_GROUP | 2 |
| 289 | 13024 | Hạt nêm / Bột nêm | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 2 |
| 290 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | con | 80.0 | ESTIMATED_GROUP | 2 |
| 291 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 292 | 13029 | Hành boa-rô | Rau, quả, củ dùng làm rau | lát | 10.0 | ESTIMATED_GROUP | 2 |
| 293 | 13031 | Rau thơm tổng hợp | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 294 | 13031 | Rau thơm tổng hợp | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 295 | 13031 | Rau thơm tổng hợp | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 2 |
| 296 | 13033 | Rượu nấu ăn / Rượu trắng | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 297 | 13037 | Sa tế / Ớt chưng | Gia vị, nước chấm | cái | 2.0 | ESTIMATED_GROUP | 2 |
| 298 | 1001 | Gạo nếp | Ngũ cốc và sản phẩm chế biến | lon | 250.0 | ESTIMATED_GROUP | 1 |
| 299 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 300 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 301 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 302 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 303 | 1006 | Kê | Ngũ cốc và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 304 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 305 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 306 | 1010 | Bánh đa nem | Ngũ cốc và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 307 | 1010 | Bánh đa nem | Ngũ cốc và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 308 | 1012 | Bánh mỳ | Ngũ cốc và sản phẩm chế biến | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 309 | 1014 | Bánh quẩy | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 310 | 1016 | Bột gạo nếp | Ngũ cốc và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 311 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 312 | 1024 | Nui / Mì ống | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 313 | 1024 | Nui / Mì ống | Ngũ cốc và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 314 | 2008 | Khoai lang | Khoai củ và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 315 | 2008 | Khoai lang | Khoai củ và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 316 | 2010 | Khoai môn | Khoai củ và sản phẩm chế biến | củ | 120.0 | ESTIMATED_GROUP | 1 |
| 317 | 2020 | Bột sắn | Khoai củ và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 318 | 3001 | Cùi dừa già | Hạt, quả giàu đạm, béo và sản phẩm chế biến | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 319 | 3002 | Cùi dừa non | Hạt, quả giàu đạm, béo và sản phẩm chế biến | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 320 | 3015 | Hạt điều | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 321 | 3017 | Lạc hạt | Hạt, quả giàu đạm, béo và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 322 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 323 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 324 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 325 | 4002 | Bí đao (bí xanh) | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 326 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | bắp | 200.0 | ESTIMATED_GROUP | 1 |
| 327 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | con | 80.0 | ESTIMATED_GROUP | 1 |
| 328 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 329 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 330 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 331 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 332 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 333 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 334 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 335 | 4009 | Cà tím | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 336 | 4014 | Cải soong | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 337 | 4014 | Cải soong | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 338 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | bắp | 200.0 | ESTIMATED_GROUP | 1 |
| 339 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 340 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 341 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 342 | 4020 | Củ cải đỏ | Rau, quả, củ dùng làm rau | củ | 120.0 | ESTIMATED_GROUP | 1 |
| 343 | 4021 | Củ cải trắng | Rau, quả, củ dùng làm rau | củ | 120.0 | ESTIMATED_GROUP | 1 |
| 344 | 4023 | Củ đậu | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 345 | 4026 | Dọc mùng | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 346 | 4026 | Dọc mùng | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 347 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 348 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 349 | 4033 | Đu đủ xanh | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 350 | 4034 | Gấc | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 351 | 4036 | Giá đậu xanh | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 352 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | bìa | 150.0 | ESTIMATED_GROUP | 1 |
| 353 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 354 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 355 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 356 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 357 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 358 | 4040 | Hạt sen tươi | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 359 | 4042 | Hẹ lá | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 360 | 4042 | Hẹ lá | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 361 | 4043 | Hoa chuối | Rau, quả, củ dùng làm rau | bắp | 200.0 | ESTIMATED_GROUP | 1 |
| 362 | 4048 | Lá mơ lông | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 363 | 4051 | Măng khô | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 364 | 4052 | Măng tây | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 365 | 4052 | Măng tây | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 366 | 4053 | Măng tre | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 367 | 4053 | Măng tre | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 368 | 4053 | Măng tre | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 369 | 4053 | Măng tre | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 370 | 4055 | Mướp đắng | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 371 | 4057 | Ngải cứu | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 372 | 4059 | Ngó sen | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 373 | 4059 | Ngó sen | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 374 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 375 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 376 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 377 | 4065 | Quả me chua | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 378 | 4069 | Rau diếp | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 379 | 4070 | Rau đay | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 380 | 4072 | Rau dền | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 381 | 4075 | Rau húng | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 382 | 4075 | Rau húng | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 383 | 4077 | Rau kinh giới | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 384 | 4080 | Rau mồng tơi | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 385 | 4083 | Rau muống | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 386 | 4085 | Rau ngổ | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 387 | 4086 | Rau ngót | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 388 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 389 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 390 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 391 | 4098 | Su su | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 392 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 393 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 394 | 4101 | Thìa là | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 395 | 4101 | Thìa là | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 396 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 397 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 398 | 4104 | Tỏi tây (cả lá) | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 399 | 4104 | Tỏi tây (cả lá) | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 400 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 401 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 402 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 403 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 404 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 405 | 4125 | Nấm rơm | Rau, quả, củ dùng làm rau | con | 80.0 | ESTIMATED_GROUP | 1 |
| 406 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 407 | 4129 | Rong biển / Rong sụn | Rau, quả, củ dùng làm rau | bìa | 150.0 | ESTIMATED_GROUP | 1 |
| 408 | 4131 | Kim chi | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 409 | 4133 | Bông atiso | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 410 | 5001 | Bưởi | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 411 | 5003 | Chanh | Quả chín | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 412 | 5007 | Chuối tiêu | Quả chín | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 413 | 5009 | Dâu tây | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 414 | 5014 | Dứa ta | Quả chín | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 415 | 5024 | Lựu | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 416 | 5034 | Na | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 417 | 5035 | Nhãn | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 418 | 5040 | Ổi | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 419 | 5043 | Quả cóc | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 420 | 5048 | Sầu riêng | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 421 | 5051 | Táo tây | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 422 | 5052 | Vải | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 423 | 5055 | Xoài chín | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 424 | 6001 | Bơ | Dầu, mỡ, bơ | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 425 | 6001 | Bơ | Dầu, mỡ, bơ | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 426 | 6001 | Bơ | Dầu, mỡ, bơ | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 427 | 6002 | Dầu thảo mộc (Lạc, vừng, cám) | Dầu, mỡ, bơ | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 428 | 6002 | Dầu thảo mộc (Lạc, vừng, cám) | Dầu, mỡ, bơ | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 429 | 6004 | Mỡ lợn nước | Dầu, mỡ, bơ | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 430 | 6012 | Dầu mè | Dầu, mỡ, bơ | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 431 | 7005 | Thịt bò, lưng, nạc | Thịt và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 432 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 433 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 434 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 435 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 436 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | lát | 120.0 | ESTIMATED_GROUP | 1 |
| 437 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 438 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 439 | 7019 | Thịt ngỗng | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 440 | 7023 | Thịt trâu | Thịt và sản phẩm chế biến | con | 80.0 | ESTIMATED_GROUP | 1 |
| 441 | 7023 | Thịt trâu | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 442 | 7028 | Thịt vịt | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 443 | 7041 | Gan lợn | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 444 | 7045 | Lưỡi lợn | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 445 | 7048 | Mề gà | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 446 | 7053 | Sườn lợn (bỏ xương) | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 447 | 7053 | Sườn lợn (bỏ xương) | Thịt và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 448 | 7054 | Tai lợn | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 449 | 7065 | Chả quế lợn | Thịt và sản phẩm chế biến | cái | 2.0 | ESTIMATED_GROUP | 1 |
| 450 | 7069 | Giò lụa | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 451 | 7069 | Giò lụa | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 452 | 7077 | Xúc xích | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 453 | 8009 | Cá đối | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 1 |
| 454 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 455 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 456 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 457 | 8019 | Cá ngừ | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 458 | 8026 | Cá thu | Thủy sản và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 459 | 8029 | Cá trắm cỏ | Thủy sản và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 460 | 8029 | Cá trắm cỏ | Thủy sản và sản phẩm chế biến | lát | 120.0 | ESTIMATED_GROUP | 1 |
| 461 | 8040 | Mực tươi | Thủy sản và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 462 | 8043 | Ốc nhồi | Thủy sản và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 463 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 464 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 465 | 8062 | Sứa biển | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 466 | 9001 | Trứng gà | Trứng và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 467 | 9002 | Lòng đỏ trứng gà | Trứng và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 468 | 9004 | Trứng vịt | Trứng và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 469 | 10001 | Sữa bò tươi | Sữa và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 470 | 10001 | Sữa bò tươi | Sữa và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 471 | 10001 | Sữa bò tươi | Sữa và sản phẩm chế biến | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 472 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 473 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 474 | 13003 | Gừng tươi | Gia vị, nước chấm | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 475 | 13004 | Hạt tiêu | Gia vị, nước chấm | con | 80.0 | ESTIMATED_GROUP | 1 |
| 476 | 13004 | Hạt tiêu | Gia vị, nước chấm | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 477 | 13004 | Hạt tiêu | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 1 |
| 478 | 13005 | Muối | Gia vị, nước chấm | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 479 | 13009 | Riềng | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 1 |
| 480 | 13009 | Riềng | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 481 | 13015 | Nước mắm loại I | Gia vị, nước chấm | bắp | 200.0 | ESTIMATED_GROUP | 1 |
| 482 | 13015 | Nước mắm loại I | Gia vị, nước chấm | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 483 | 13024 | Hạt nêm / Bột nêm | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 1 |
| 484 | 13025 | Bột canh / Muối tiêu gia vị | Gia vị, nước chấm | cái | 2.0 | ESTIMATED_GROUP | 1 |
| 485 | 13026 | Giấm ăn | Gia vị, nước chấm | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 486 | 13027 | Dầu hào | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 1 |
| 487 | 13028 | Tương cà | Gia vị, nước chấm | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 488 | 13032 | Kỷ tử | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 489 | 13033 | Rượu nấu ăn / Rượu trắng | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 1 |
| 490 | 13033 | Rượu nấu ăn / Rượu trắng | Gia vị, nước chấm | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 491 | 13035 | Nước sốt trộn / Sốt ướp | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 492 | 14004 | Coca cola | Nước giải khát, bia, rượu | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 493 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 494 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 495 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 496 | 14008 | Nước khoáng | Nước giải khát, bia, rượu | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 497 | 14008 | Nước khoáng | Nước giải khát, bia, rượu | quả | 60.0 | ESTIMATED_GROUP | 1 |
