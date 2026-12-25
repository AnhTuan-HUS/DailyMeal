# Bảng Quy Đổi Đơn Vị Nguyên Liệu Sang Gram

- **Tổng số cặp `(ingredient_id, unit)` (ngoài `g`):** 596
- **Tổng số lượt xuất hiện trong `recipe_ingredient`:** 8391
- **Tỷ lệ lượt dùng được chuẩn hóa riêng (`VDD` / `USDA` / `EXACT` / `ESTIMATED_ITEM`):** 7367/8391 (87.8%)

## Quy ước nguồn (`source_type`)
- `VDD` (11 cặp): Theo tài liệu Đơn vị chuyển đổi thực phẩm của Viện Dinh dưỡng Quốc gia.
- `USDA` (43 cặp): Theo dữ liệu khẩu phần USDA FoodData Central.
- `EXACT` (2 cặp): Quy đổi định lượng chuẩn đóng gói.
- `ESTIMATED_ITEM` (105 cặp): Ước lượng theo nguyên liệu cụ thể (chuẩn chợ Việt Nam).
- `ESTIMATED_GROUP` (427 cặp): Ước lượng fallback theo `(nhóm thực phẩm, đơn vị)`.

## Bảng chi tiết

| STT | ID | Nguyên liệu | Nhóm thực phẩm | Đơn vị | Gram / 1 đơn vị | Nguồn | Số lượt dùng |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: |
| 1 | 13015 | Nước mắm loại I | Gia vị, nước chấm | ml | 1.2 | USDA | 546 |
| 2 | 6002 | Dầu thảo mộc (Lạc, vừng, cám) | Dầu, mỡ, bơ | ml | 0.92 | USDA | 354 |
| 3 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | quả | 100.0 | USDA | 347 |
| 4 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | tép | 5.0 | USDA | 342 |
| 5 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | củ | 15.0 | ESTIMATED_ITEM | 327 |
| 6 | 13022 | Xì dầu | Gia vị, nước chấm | ml | 1.15 | USDA | 286 |
| 7 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | củ | 150.0 | USDA | 281 |
| 8 | 13027 | Dầu hào | Gia vị, nước chấm | ml | 1.2 | USDA | 266 |
| 9 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | quả | 80.0 | VDD | 264 |
| 10 | 14008 | Nước khoáng | Nước giải khát, bia, rượu | ml | 1.0 | EXACT | 264 |
| 11 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | củ | 100.0 | USDA | 247 |
| 12 | 9001 | Trứng gà | Trứng và sản phẩm chế biến | quả | 47.0 | VDD | 209 |
| 13 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | cái | 120.0 | ESTIMATED_ITEM | 187 |
| 14 | 5003 | Chanh | Quả chín | quả | 35.0 | ESTIMATED_ITEM | 185 |
| 15 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | củ | 35.0 | USDA | 143 |
| 16 | 13021 | Tương ớt | Gia vị, nước chấm | ml | 1.15 | USDA | 117 |
| 17 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | con | 1200.0 | ESTIMATED_ITEM | 114 |
| 18 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | quả | 150.0 | USDA | 113 |
| 19 | 12026 | Mật ong | Đồ ngọt (đường, bánh, mứt, kẹo) | ml | 1.42 | USDA | 95 |
| 20 | 6012 | Dầu mè | Dầu, mỡ, bơ | ml | 0.92 | USDA | 94 |
| 21 | 13026 | Giấm ăn | Gia vị, nước chấm | ml | 1.01 | USDA | 73 |
| 22 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_ITEM | 72 |
| 23 | 13003 | Gừng tươi | Gia vị, nước chấm | củ | 40.0 | ESTIMATED_ITEM | 67 |
| 24 | 13003 | Gừng tươi | Gia vị, nước chấm | nhánh | 15.0 | ESTIMATED_ITEM | 66 |
| 25 | 13033 | Rượu nấu ăn / Rượu trắng | Gia vị, nước chấm | ml | 0.98 | ESTIMATED_ITEM | 65 |
| 26 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | cây | 15.0 | USDA | 57 |
| 27 | 13028 | Tương cà | Gia vị, nước chấm | ml | 1.15 | USDA | 57 |
| 28 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_ITEM | 55 |
| 29 | 6014 | Dầu oliu | Dầu, mỡ, bơ | ml | 0.92 | USDA | 53 |
| 30 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | ml | 0.8 | USDA | 52 |
| 31 | 5055 | Xoài chín | Quả chín | quả | 250.0 | ESTIMATED_ITEM | 52 |
| 32 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | con | 250.0 | ESTIMATED_ITEM | 49 |
| 33 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | ml | 1.0 | ESTIMATED_GROUP | 49 |
| 34 | 5003 | Chanh | Quả chín | ml | 1.03 | USDA | 46 |
| 35 | 9007 | Trứng chim cút | Trứng và sản phẩm chế biến | quả | 13.5 | VDD | 46 |
| 36 | 2014 | Khoai tây | Khoai củ và sản phẩm chế biến | củ | 100.0 | VDD | 45 |
| 37 | 13004 | Hạt tiêu | Gia vị, nước chấm | cái | 2.0 | ESTIMATED_ITEM | 43 |
| 38 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_ITEM | 41 |
| 39 | 7054 | Tai lợn | Thịt và sản phẩm chế biến | cái | 300.0 | ESTIMATED_ITEM | 41 |
| 40 | 13036 | Bột chiên giòn / Bột chiên xù | Ngũ cốc và sản phẩm chế biến | gói | 150.0 | ESTIMATED_ITEM | 41 |
| 41 | 5014 | Dứa ta | Quả chín | quả | 600.0 | ESTIMATED_ITEM | 38 |
| 42 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | ml | 0.85 | USDA | 38 |
| 43 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | củ | 20.0 | ESTIMATED_ITEM | 37 |
| 44 | 10001 | Sữa bò tươi | Sữa và sản phẩm chế biến | ml | 1.03 | USDA | 36 |
| 45 | 8029 | Cá trắm cỏ | Thủy sản và sản phẩm chế biến | con | 800.0 | ESTIMATED_ITEM | 33 |
| 46 | 13035 | Nước sốt trộn / Sốt ướp | Gia vị, nước chấm | ml | 1.1 | ESTIMATED_ITEM | 33 |
| 47 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | miếng | 30.0 | ESTIMATED_ITEM | 31 |
| 48 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_ITEM | 31 |
| 49 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | quả | 117.0 | VDD | 30 |
| 50 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | ml | 1.0 | USDA | 28 |
| 51 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | miếng | 40.0 | ESTIMATED_ITEM | 26 |
| 52 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | cái | 5.0 | ESTIMATED_ITEM | 25 |
| 53 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | nhánh | 5.0 | ESTIMATED_ITEM | 25 |
| 54 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | nhánh | 15.0 | ESTIMATED_ITEM | 25 |
| 55 | 13021 | Tương ớt | Gia vị, nước chấm | quả | 10.0 | ESTIMATED_ITEM | 25 |
| 56 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | cái | 15.0 | USDA | 23 |
| 57 | 5051 | Táo tây | Quả chín | quả | 80.0 | VDD | 22 |
| 58 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | bìa | 150.0 | ESTIMATED_ITEM | 20 |
| 59 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 20 |
| 60 | 4051 | Măng khô | Rau, quả, củ dùng làm rau | cái | 30.0 | ESTIMATED_ITEM | 20 |
| 61 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | cái | 400.0 | USDA | 20 |
| 62 | 8012 | Cá khô (chim, thu, nục, đé) | Thủy sản và sản phẩm chế biến | con | 80.0 | ESTIMATED_ITEM | 20 |
| 63 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | bắp | 250.0 | ESTIMATED_ITEM | 19 |
| 64 | 13003 | Gừng tươi | Gia vị, nước chấm | lát | 5.0 | ESTIMATED_ITEM | 19 |
| 65 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | miếng | 26.0 | VDD | 18 |
| 66 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | củ | 150.0 | ESTIMATED_ITEM | 18 |
| 67 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | nhánh | 5.0 | ESTIMATED_ITEM | 18 |
| 68 | 13008 | Ớt khô bột | Gia vị, nước chấm | quả | 5.0 | ESTIMATED_ITEM | 18 |
| 69 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | gói | 100.0 | ESTIMATED_ITEM | 18 |
| 70 | 9004 | Trứng vịt | Trứng và sản phẩm chế biến | quả | 65.0 | USDA | 17 |
| 71 | 13031 | Rau thơm tổng hợp (Húng quế, tía tô...) | Rau, quả, củ dùng làm rau | cái | 10.0 | ESTIMATED_ITEM | 17 |
| 72 | 14001 | Bia (cồn: 4,5 g) | Nước giải khát, bia, rượu | lon | 330.0 | EXACT | 17 |
| 73 | 1010 | Bánh đa nem | Ngũ cốc và sản phẩm chế biến | cái | 10.0 | ESTIMATED_ITEM | 16 |
| 74 | 4002 | Bí đao (bí xanh) | Rau, quả, củ dùng làm rau | quả | 500.0 | ESTIMATED_ITEM | 16 |
| 75 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | tép | 10.0 | ESTIMATED_ITEM | 16 |
| 76 | 13001 | Cary bột | Gia vị, nước chấm | gói | 10.0 | ESTIMATED_ITEM | 16 |
| 77 | 13003 | Gừng tươi | Gia vị, nước chấm | cái | 25.0 | ESTIMATED_ITEM | 16 |
| 78 | 13003 | Gừng tươi | Gia vị, nước chấm | tép | 10.0 | ESTIMATED_ITEM | 16 |
| 79 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | bìa | 150.0 | ESTIMATED_GROUP | 15 |
| 80 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 15 |
| 81 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | tép | 10.0 | ESTIMATED_ITEM | 15 |
| 82 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_ITEM | 15 |
| 83 | 4090 | Rau xà lách | Rau, quả, củ dùng làm rau | cây | 150.0 | ESTIMATED_ITEM | 15 |
| 84 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | quả | 300.0 | ESTIMATED_ITEM | 15 |
| 85 | 14012 | Rượu trắng (cồn 39 g) | Nước giải khát, bia, rượu | ml | 0.95 | USDA | 15 |
| 86 | 4090 | Rau xà lách | Rau, quả, củ dùng làm rau | cái | 150.0 | ESTIMATED_ITEM | 14 |
| 87 | 4095 | Sấu xanh | Rau, quả, củ dùng làm rau | quả | 15.0 | ESTIMATED_ITEM | 14 |
| 88 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_ITEM | 14 |
| 89 | 1020 | Bún | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 13 |
| 90 | 4043 | Hoa chuối | Rau, quả, củ dùng làm rau | cái | 300.0 | ESTIMATED_ITEM | 13 |
| 91 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | con | 25.0 | ESTIMATED_ITEM | 13 |
| 92 | 3001 | Cùi dừa già | Hạt, quả giàu đạm, béo và sản phẩm chế biến | quả | 300.0 | ESTIMATED_ITEM | 12 |
| 93 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 150.0 | ESTIMATED_ITEM | 12 |
| 94 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | cái | 200.0 | ESTIMATED_ITEM | 12 |
| 95 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | cái | 80.0 | ESTIMATED_ITEM | 12 |
| 96 | 4033 | Đu đủ xanh | Rau, quả, củ dùng làm rau | quả | 600.0 | ESTIMATED_ITEM | 12 |
| 97 | 4054 | Mướp | Rau, quả, củ dùng làm rau | quả | 200.0 | ESTIMATED_ITEM | 12 |
| 98 | 6004 | Mỡ lợn nước | Dầu, mỡ, bơ | ml | 0.92 | USDA | 12 |
| 99 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 12 |
| 100 | 8062 | Sứa biển | Thủy sản và sản phẩm chế biến | gói | 250.0 | ESTIMATED_ITEM | 12 |
| 101 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | lon | 250.0 | ESTIMATED_ITEM | 11 |
| 102 | 3001 | Cùi dừa già | Hạt, quả giàu đạm, béo và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 11 |
| 103 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | quả | 100.0 | USDA | 11 |
| 104 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | cây | 80.0 | ESTIMATED_ITEM | 11 |
| 105 | 4045 | Khế | Rau, quả, củ dùng làm rau | quả | 80.0 | ESTIMATED_ITEM | 11 |
| 106 | 4055 | Mướp đắng | Rau, quả, củ dùng làm rau | quả | 150.0 | ESTIMATED_ITEM | 11 |
| 107 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | cây | 8.0 | ESTIMATED_ITEM | 11 |
| 108 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_ITEM | 11 |
| 109 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | cái | 15.0 | USDA | 11 |
| 110 | 5002 | Cam | Quả chín | quả | 150.0 | USDA | 11 |
| 111 | 5003 | Chanh | Quả chín | tép | 5.0 | ESTIMATED_ITEM | 11 |
| 112 | 9001 | Trứng gà | Trứng và sản phẩm chế biến | cái | 47.0 | VDD | 11 |
| 113 | 13003 | Gừng tươi | Gia vị, nước chấm | miếng | 15.0 | ESTIMATED_ITEM | 11 |
| 114 | 13024 | Hạt nêm / Bột nêm | Gia vị, nước chấm | cái | 5.0 | ESTIMATED_ITEM | 11 |
| 115 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | quả | 100.0 | ESTIMATED_GROUP | 11 |
| 116 | 13030 | Hoa hồi / Vị thảo mộc | Gia vị, nước chấm | cái | 2.0 | ESTIMATED_ITEM | 11 |
| 117 | 4009 | Cà tím | Rau, quả, củ dùng làm rau | quả | 150.0 | ESTIMATED_ITEM | 10 |
| 118 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | bó | 300.0 | ESTIMATED_ITEM | 10 |
| 119 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 10 |
| 120 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | củ | 12.0 | ESTIMATED_ITEM | 10 |
| 121 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | miếng | 80.0 | ESTIMATED_ITEM | 10 |
| 122 | 8020 | Cá nục | Thủy sản và sản phẩm chế biến | con | 120.0 | ESTIMATED_ITEM | 10 |
| 123 | 9002 | Lòng đỏ trứng gà | Trứng và sản phẩm chế biến | quả | 18.0 | VDD | 10 |
| 124 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | gói | 80.0 | ESTIMATED_ITEM | 9 |
| 125 | 4001 | Bầu | Rau, quả, củ dùng làm rau | quả | 600.0 | ESTIMATED_ITEM | 9 |
| 126 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | cây | 80.0 | ESTIMATED_ITEM | 9 |
| 127 | 5017 | Đu đủ chín | Quả chín | quả | 600.0 | ESTIMATED_ITEM | 9 |
| 128 | 8026 | Cá thu | Thủy sản và sản phẩm chế biến | lát | 120.0 | ESTIMATED_ITEM | 9 |
| 129 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 9 |
| 130 | 13035 | Nước sốt trộn / Sốt ướp | Gia vị, nước chấm | gói | 50.0 | ESTIMATED_ITEM | 9 |
| 131 | 1012 | Bánh mỳ | Ngũ cốc và sản phẩm chế biến | cái | 80.0 | ESTIMATED_ITEM | 8 |
| 132 | 3020 | Vừng (đen, trắng) | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 8 |
| 133 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | nhánh | 25.0 | ESTIMATED_ITEM | 8 |
| 134 | 4096 | Su hào | Rau, quả, củ dùng làm rau | củ | 250.0 | ESTIMATED_ITEM | 8 |
| 135 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | cây | 400.0 | USDA | 8 |
| 136 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | gói | 150.0 | ESTIMATED_ITEM | 8 |
| 137 | 4129 | Rong biển / Rong sụn | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 8 |
| 138 | 5014 | Dứa ta | Quả chín | cái | 600.0 | ESTIMATED_ITEM | 8 |
| 139 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | lát | 100.0 | ESTIMATED_ITEM | 8 |
| 140 | 13004 | Hạt tiêu | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 8 |
| 141 | 13024 | Hạt nêm / Bột nêm | Gia vị, nước chấm | ml | 1.0 | ESTIMATED_ITEM | 8 |
| 142 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 7 |
| 143 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 7 |
| 144 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | quả | 800.0 | ESTIMATED_ITEM | 7 |
| 145 | 4019 | Chuối xanh | Rau, quả, củ dùng làm rau | quả | 80.0 | VDD | 7 |
| 146 | 4098 | Su su | Rau, quả, củ dùng làm rau | quả | 250.0 | ESTIMATED_ITEM | 7 |
| 147 | 4101 | Thìa là | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_ITEM | 7 |
| 148 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_ITEM | 7 |
| 149 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | cây | 8.0 | ESTIMATED_ITEM | 7 |
| 150 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | cái | 35.0 | USDA | 7 |
| 151 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 7 |
| 152 | 5034 | Na | Quả chín | ml | 1.0 | ESTIMATED_GROUP | 7 |
| 153 | 5043 | Quả cóc | Quả chín | quả | 40.0 | ESTIMATED_ITEM | 7 |
| 154 | 6001 | Bơ | Dầu, mỡ, bơ | quả | 200.0 | ESTIMATED_ITEM | 7 |
| 155 | 13005 | Muối | Gia vị, nước chấm | ml | 1.2 | USDA | 7 |
| 156 | 13023 | Sốt mayonnaise | Gia vị, nước chấm | ml | 0.95 | USDA | 7 |
| 157 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 6 |
| 158 | 2008 | Khoai lang | Khoai củ và sản phẩm chế biến | củ | 150.0 | ESTIMATED_ITEM | 6 |
| 159 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 6 |
| 160 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 6 |
| 161 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 6 |
| 162 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | cây | 40.0 | ESTIMATED_ITEM | 6 |
| 163 | 4065 | Quả me chua | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 6 |
| 164 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 6 |
| 165 | 7005 | Thịt bò, lưng, nạc | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 6 |
| 166 | 7005 | Thịt bò, lưng, nạc | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 6 |
| 167 | 7032 | Chân giò lợn (bỏ xương) | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 6 |
| 168 | 7071 | Lạp xường | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 6 |
| 169 | 7077 | Xúc xích | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 6 |
| 170 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 6 |
| 171 | 9012 | Lòng đỏ trứng muối | Trứng và sản phẩm chế biến | quả | 18.0 | ESTIMATED_GROUP | 6 |
| 172 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | tép | 5.0 | ESTIMATED_GROUP | 6 |
| 173 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 5 |
| 174 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 5 |
| 175 | 4013 | Cải cúc | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 5 |
| 176 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 5 |
| 177 | 4065 | Quả me chua | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 5 |
| 178 | 4072 | Rau dền | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 5 |
| 179 | 4101 | Thìa là | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 5 |
| 180 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 5 |
| 181 | 4127 | Nấm đùi gà | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 5 |
| 182 | 4127 | Nấm đùi gà | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 5 |
| 183 | 5007 | Chuối tiêu | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 5 |
| 184 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 5 |
| 185 | 7028 | Thịt vịt | Thịt và sản phẩm chế biến | con | 1200.0 | ESTIMATED_GROUP | 5 |
| 186 | 13007 | Nghệ tươi | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 5 |
| 187 | 13028 | Tương cà | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 5 |
| 188 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | bó | 250.0 | ESTIMATED_GROUP | 5 |
| 189 | 13038 | Tương đen / Tương ngọt | Gia vị, nước chấm | ml | 1.2 | USDA | 5 |
| 190 | 14001 | Bia (cồn: 4,5 g) | Nước giải khát, bia, rượu | ml | 1.01 | USDA | 5 |
| 191 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | bắp | 117.0 | VDD | 4 |
| 192 | 2004 | Củ sắn | Khoai củ và sản phẩm chế biến | củ | 120.0 | ESTIMATED_GROUP | 4 |
| 193 | 2015 | Miến dong | Khoai củ và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 4 |
| 194 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 195 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 4 |
| 196 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 4 |
| 197 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 4 |
| 198 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 4 |
| 199 | 4046 | Lá lốt | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 4 |
| 200 | 4080 | Rau mồng tơi | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 4 |
| 201 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 4 |
| 202 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 4 |
| 203 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 4 |
| 204 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 4 |
| 205 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 4 |
| 206 | 4129 | Rong biển / Rong sụn | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 207 | 4132 | Khoai mỡ | Khoai củ và sản phẩm chế biến | củ | 120.0 | ESTIMATED_GROUP | 4 |
| 208 | 5001 | Bưởi | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 4 |
| 209 | 5014 | Dứa ta | Quả chín | ml | 1.0 | ESTIMATED_GROUP | 4 |
| 210 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 4 |
| 211 | 7053 | Sườn lợn (bỏ xương) | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 212 | 7082 | Lòng gà (cả bộ) | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 4 |
| 213 | 8020 | Cá nục | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 4 |
| 214 | 8024 | Cá rô phi | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 4 |
| 215 | 8026 | Cá thu | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 4 |
| 216 | 8040 | Mực tươi | Thủy sản và sản phẩm chế biến | con | 30.0 | ESTIMATED_GROUP | 4 |
| 217 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 4 |
| 218 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | củ | 50.0 | ESTIMATED_GROUP | 4 |
| 219 | 13005 | Muối | Gia vị, nước chấm | gói | 50.0 | ESTIMATED_GROUP | 4 |
| 220 | 13019 | Tương ngô | Gia vị, nước chấm | ml | 1.15 | ESTIMATED_ITEM | 4 |
| 221 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 222 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 4 |
| 223 | 13030 | Hoa hồi / Vị thảo mộc | Gia vị, nước chấm | miếng | 50.0 | ESTIMATED_GROUP | 4 |
| 224 | 13031 | Rau thơm tổng hợp (Húng quế, tía tô...) | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 4 |
| 225 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 3 |
| 226 | 1012 | Bánh mỳ | Ngũ cốc và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 3 |
| 227 | 1013 | Bánh phở | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 228 | 2015 | Miến dong | Khoai củ và sản phẩm chế biến | bó | 250.0 | ESTIMATED_GROUP | 3 |
| 229 | 2020 | Bột sắn | Khoai củ và sản phẩm chế biến | ml | 0.55 | ESTIMATED_ITEM | 3 |
| 230 | 3012 | Hạt dẻ tươi | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 231 | 3017 | Lạc hạt | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 232 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 3 |
| 233 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 3 |
| 234 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 235 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 3 |
| 236 | 4042 | Hẹ lá | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 3 |
| 237 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | lát | 10.0 | ESTIMATED_GROUP | 3 |
| 238 | 4072 | Rau dền | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 3 |
| 239 | 4075 | Rau húng | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 3 |
| 240 | 4076 | Rau khoai lang | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 3 |
| 241 | 4077 | Rau kinh giới | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 3 |
| 242 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 3 |
| 243 | 4098 | Su su | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 3 |
| 244 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 3 |
| 245 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 3 |
| 246 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 247 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 3 |
| 248 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 3 |
| 249 | 4131 | Kim chi | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 3 |
| 250 | 5003 | Chanh | Quả chín | lát | 10.0 | ESTIMATED_GROUP | 3 |
| 251 | 5003 | Chanh | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 3 |
| 252 | 6001 | Bơ | Dầu, mỡ, bơ | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 253 | 7071 | Lạp xường | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 254 | 8003 | Cá chép | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 3 |
| 255 | 8062 | Sứa biển | Thủy sản và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 256 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | hộp | 150.0 | ESTIMATED_GROUP | 3 |
| 257 | 13001 | Cary bột | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 258 | 13004 | Hạt tiêu | Gia vị, nước chấm | ml | 0.5 | ESTIMATED_ITEM | 3 |
| 259 | 13005 | Muối | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 3 |
| 260 | 13009 | Riềng | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 261 | 13015 | Nước mắm loại I | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 3 |
| 262 | 13026 | Giấm ăn | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 3 |
| 263 | 13026 | Giấm ăn | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 3 |
| 264 | 13030 | Hoa hồi / Vị thảo mộc | Gia vị, nước chấm | ml | 1.0 | ESTIMATED_GROUP | 3 |
| 265 | 13031 | Rau thơm tổng hợp (Húng quế, tía tô...) | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 3 |
| 266 | 13031 | Rau thơm tổng hợp (Húng quế, tía tô...) | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 3 |
| 267 | 13037 | Sa tế / Ớt chưng | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 3 |
| 268 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | củ | 50.0 | ESTIMATED_GROUP | 2 |
| 269 | 1010 | Bánh đa nem | Ngũ cốc và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 270 | 1013 | Bánh phở | Ngũ cốc và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 271 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 272 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 2 |
| 273 | 2013 | Khoai sọ | Khoai củ và sản phẩm chế biến | củ | 120.0 | ESTIMATED_GROUP | 2 |
| 274 | 3017 | Lạc hạt | Hạt, quả giàu đạm, béo và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 2 |
| 275 | 3020 | Vừng (đen, trắng) | Hạt, quả giàu đạm, béo và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 2 |
| 276 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 277 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 278 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | lon | 330.0 | ESTIMATED_GROUP | 2 |
| 279 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 280 | 4001 | Bầu | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 281 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 282 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 2 |
| 283 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 2 |
| 284 | 4006 | Cà pháo | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 285 | 4017 | Cần ta | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 286 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 287 | 4029 | Đậu cô ve | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 288 | 4036 | Giá đậu xanh | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 289 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 2 |
| 290 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 291 | 4052 | Măng tây | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 292 | 4065 | Quả me chua | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 293 | 4077 | Rau kinh giới | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 294 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 295 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 2 |
| 296 | 4081 | Rau mùi | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 297 | 4082 | Rau mùi tàu | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 2 |
| 298 | 4082 | Rau mùi tàu | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 299 | 4083 | Rau muống | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 300 | 4085 | Rau ngổ | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 301 | 4090 | Rau xà lách | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 302 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 303 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 304 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 2 |
| 305 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 2 |
| 306 | 4128 | Rau càng cua | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 2 |
| 307 | 4130 | Rau mầm | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 2 |
| 308 | 4133 | Bông atiso | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 309 | 5003 | Chanh | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 310 | 5007 | Chuối tiêu | Quả chín | bắp | 200.0 | ESTIMATED_GROUP | 2 |
| 311 | 5007 | Chuối tiêu | Quả chín | cái | 2.0 | ESTIMATED_GROUP | 2 |
| 312 | 5014 | Dứa ta | Quả chín | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 313 | 5014 | Dứa ta | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 314 | 5016 | Đào | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 315 | 5040 | Ổi | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 316 | 5047 | Quýt | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 317 | 5051 | Táo tây | Quả chín | ml | 1.0 | ESTIMATED_GROUP | 2 |
| 318 | 5052 | Vải | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 2 |
| 319 | 5055 | Xoài chín | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 320 | 6001 | Bơ | Dầu, mỡ, bơ | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 321 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 2 |
| 322 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 323 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 324 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 325 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 2 |
| 326 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | lát | 120.0 | ESTIMATED_GROUP | 2 |
| 327 | 7053 | Sườn lợn (bỏ xương) | Thịt và sản phẩm chế biến | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 328 | 8001 | Cá bống | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 2 |
| 329 | 8019 | Cá ngừ | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 2 |
| 330 | 8029 | Cá trắm cỏ | Thủy sản và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 331 | 8030 | Cá trê | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 2 |
| 332 | 8048 | Sò | Thủy sản và sản phẩm chế biến | củ | 50.0 | ESTIMATED_GROUP | 2 |
| 333 | 9003 | Lòng trắng trứng gà | Trứng và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 334 | 9003 | Lòng trắng trứng gà | Trứng và sản phẩm chế biến | quả | 55.0 | ESTIMATED_GROUP | 2 |
| 335 | 9007 | Trứng chim cút | Trứng và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 336 | 10009 | Phô mát | Sữa và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 2 |
| 337 | 10009 | Phô mát | Sữa và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 2 |
| 338 | 10009 | Phô mát | Sữa và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 2 |
| 339 | 10009 | Phô mát | Sữa và sản phẩm chế biến | ml | 1.03 | ESTIMATED_GROUP | 2 |
| 340 | 12027 | Mật mía | Đồ ngọt (đường, bánh, mứt, kẹo) | ml | 1.4 | USDA | 2 |
| 341 | 13001 | Cary bột | Gia vị, nước chấm | ml | 0.5 | ESTIMATED_ITEM | 2 |
| 342 | 13005 | Muối | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 2 |
| 343 | 13005 | Muối | Gia vị, nước chấm | lát | 10.0 | ESTIMATED_GROUP | 2 |
| 344 | 13007 | Nghệ tươi | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 345 | 13008 | Ớt khô bột | Gia vị, nước chấm | tép | 5.0 | ESTIMATED_GROUP | 2 |
| 346 | 13020 | Tương nếp | Gia vị, nước chấm | ml | 1.15 | ESTIMATED_ITEM | 2 |
| 347 | 13024 | Hạt nêm / Bột nêm | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 2 |
| 348 | 13025 | Bột ngọt (Mì chính) | Gia vị, nước chấm | ml | 1.0 | ESTIMATED_ITEM | 2 |
| 349 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | con | 80.0 | ESTIMATED_GROUP | 2 |
| 350 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 351 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | lát | 10.0 | ESTIMATED_GROUP | 2 |
| 352 | 13031 | Rau thơm tổng hợp (Húng quế, tía tô...) | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 2 |
| 353 | 13031 | Rau thơm tổng hợp (Húng quế, tía tô...) | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 2 |
| 354 | 13031 | Rau thơm tổng hợp (Húng quế, tía tô...) | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 2 |
| 355 | 13033 | Rượu nấu ăn / Rượu trắng | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 2 |
| 356 | 13034 | Mù tạt | Gia vị, nước chấm | ml | 1.05 | USDA | 2 |
| 357 | 13037 | Sa tế / Ớt chưng | Gia vị, nước chấm | cái | 2.0 | ESTIMATED_GROUP | 2 |
| 358 | 14005 | Nước cam tươi | Nước giải khát, bia, rượu | ml | 1.04 | USDA | 2 |
| 359 | 1001 | Gạo nếp | Ngũ cốc và sản phẩm chế biến | lon | 250.0 | ESTIMATED_GROUP | 1 |
| 360 | 1001 | Gạo nếp | Ngũ cốc và sản phẩm chế biến | ml | 0.8 | USDA | 1 |
| 361 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 362 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 363 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 364 | 1003 | Gạo tẻ | Ngũ cốc và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 365 | 1006 | Kê | Ngũ cốc và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 366 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 367 | 1007 | Ngô bắp tươi | Ngũ cốc và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 368 | 1010 | Bánh đa nem | Ngũ cốc và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 369 | 1010 | Bánh đa nem | Ngũ cốc và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 370 | 1012 | Bánh mỳ | Ngũ cốc và sản phẩm chế biến | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 371 | 1013 | Bánh phở | Ngũ cốc và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 372 | 1014 | Bánh quẩy | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 373 | 1016 | Bột gạo nếp | Ngũ cốc và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 374 | 1022 | Mỳ sợi | Ngũ cốc và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 375 | 1024 | Nui / Mì ống | Ngũ cốc và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 376 | 1024 | Nui / Mì ống | Ngũ cốc và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 377 | 1024 | Nui / Mì ống | Ngũ cốc và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 378 | 2008 | Khoai lang | Khoai củ và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 379 | 2008 | Khoai lang | Khoai củ và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 380 | 2010 | Khoai môn | Khoai củ và sản phẩm chế biến | củ | 120.0 | ESTIMATED_GROUP | 1 |
| 381 | 2020 | Bột sắn | Khoai củ và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 382 | 3001 | Cùi dừa già | Hạt, quả giàu đạm, béo và sản phẩm chế biến | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 383 | 3002 | Cùi dừa non | Hạt, quả giàu đạm, béo và sản phẩm chế biến | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 384 | 3007 | Đậu tương (đậu nành) | Hạt, quả giàu đạm, béo và sản phẩm chế biến | ml | 1.15 | ESTIMATED_GROUP | 1 |
| 385 | 3015 | Hạt điều | Hạt, quả giàu đạm, béo và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 386 | 3017 | Lạc hạt | Hạt, quả giàu đạm, béo và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 387 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 388 | 3023 | Bột đậu xanh | Hạt, quả giàu đạm, béo và sản phẩm chế biến | ml | 0.55 | ESTIMATED_ITEM | 1 |
| 389 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 390 | 3025 | Đậu phụ | Hạt, quả giàu đạm, béo và sản phẩm chế biến | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 391 | 4002 | Bí đao (bí xanh) | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 392 | 4003 | Bí ngô | Rau, quả, củ dùng làm rau | bắp | 200.0 | ESTIMATED_GROUP | 1 |
| 393 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | con | 80.0 | ESTIMATED_GROUP | 1 |
| 394 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 395 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 396 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 397 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 398 | 4005 | Cà chua | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 399 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 400 | 4007 | Cà rốt (củ đỏ, vàng) | Rau, quả, củ dùng làm rau | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 401 | 4009 | Cà tím | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 402 | 4014 | Cải soong | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 403 | 4014 | Cải soong | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 404 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | bắp | 200.0 | ESTIMATED_GROUP | 1 |
| 405 | 4015 | Cải thìa (cải trắng) | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 406 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 407 | 4016 | Cải xanh | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 408 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 409 | 4018 | Cần tây | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 410 | 4020 | Củ cải đỏ | Rau, quả, củ dùng làm rau | củ | 120.0 | ESTIMATED_GROUP | 1 |
| 411 | 4021 | Củ cải trắng | Rau, quả, củ dùng làm rau | củ | 120.0 | ESTIMATED_GROUP | 1 |
| 412 | 4023 | Củ đậu | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 413 | 4026 | Dọc mùng | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 414 | 4026 | Dọc mùng | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 415 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 416 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 417 | 4027 | Dưa chuột | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 418 | 4033 | Đu đủ xanh | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 419 | 4034 | Gấc | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 420 | 4036 | Giá đậu xanh | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 421 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | bìa | 150.0 | ESTIMATED_GROUP | 1 |
| 422 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 423 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 424 | 4037 | Hành củ tươi | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 425 | 4038 | Hành lá (hành hoa) | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 426 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 427 | 4039 | Hành tây | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 428 | 4040 | Hạt sen tươi | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 429 | 4042 | Hẹ lá | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 430 | 4042 | Hẹ lá | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 431 | 4043 | Hoa chuối | Rau, quả, củ dùng làm rau | bắp | 200.0 | ESTIMATED_GROUP | 1 |
| 432 | 4048 | Lá mơ lông | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 433 | 4051 | Măng khô | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 434 | 4051 | Măng khô | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 435 | 4052 | Măng tây | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 436 | 4052 | Măng tây | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 437 | 4053 | Măng tre | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 438 | 4053 | Măng tre | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 439 | 4053 | Măng tre | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 440 | 4053 | Măng tre | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 441 | 4055 | Mướp đắng | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 442 | 4057 | Ngải cứu | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 443 | 4059 | Ngó sen | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 444 | 4059 | Ngó sen | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 445 | 4059 | Ngó sen | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 446 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 447 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 448 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 449 | 4062 | Ớt ngọt | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 450 | 4065 | Quả me chua | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 451 | 4069 | Rau diếp | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 452 | 4070 | Rau đay | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 453 | 4072 | Rau dền | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 454 | 4075 | Rau húng | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 455 | 4075 | Rau húng | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 456 | 4077 | Rau kinh giới | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 457 | 4080 | Rau mồng tơi | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 458 | 4083 | Rau muống | Rau, quả, củ dùng làm rau | cái | 8.0 | ESTIMATED_GROUP | 1 |
| 459 | 4083 | Rau muống | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 460 | 4085 | Rau ngổ | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 461 | 4086 | Rau ngót | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 462 | 4088 | Rau răm | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 463 | 4090 | Rau xà lách | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 464 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 465 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 466 | 4094 | Rau thơm | Rau, quả, củ dùng làm rau | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 467 | 4098 | Su su | Rau, quả, củ dùng làm rau | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 468 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 469 | 4099 | Súp lơ trắng | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 470 | 4101 | Thìa là | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 471 | 4101 | Thìa là | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 472 | 4102 | Tía tô | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 473 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 474 | 4103 | Tỏi ta | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 475 | 4104 | Tỏi tây (cả lá) | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 476 | 4104 | Tỏi tây (cả lá) | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 477 | 4112 | Dưa cải bẹ | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 478 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 479 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 480 | 4123 | Nấm hương tươi | Rau, quả, củ dùng làm rau | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 481 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 482 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | ml | 0.92 | ESTIMATED_GROUP | 1 |
| 483 | 4124 | Nấm mỡ (nấm tây) | Rau, quả, củ dùng làm rau | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 484 | 4125 | Nấm rơm | Rau, quả, củ dùng làm rau | con | 80.0 | ESTIMATED_GROUP | 1 |
| 485 | 4126 | Sả tươi | Rau, quả, củ dùng làm rau | bó | 250.0 | ESTIMATED_GROUP | 1 |
| 486 | 4127 | Nấm đùi gà | Rau, quả, củ dùng làm rau | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 487 | 4129 | Rong biển / Rong sụn | Rau, quả, củ dùng làm rau | bìa | 150.0 | ESTIMATED_GROUP | 1 |
| 488 | 4131 | Kim chi | Rau, quả, củ dùng làm rau | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 489 | 4133 | Bông atiso | Rau, quả, củ dùng làm rau | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 490 | 5001 | Bưởi | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 491 | 5002 | Cam | Quả chín | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 492 | 5003 | Chanh | Quả chín | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 493 | 5007 | Chuối tiêu | Quả chín | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 494 | 5009 | Dâu tây | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 495 | 5014 | Dứa ta | Quả chín | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 496 | 5023 | Lê | Quả chín | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 497 | 5024 | Lựu | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 498 | 5034 | Na | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 499 | 5035 | Nhãn | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 500 | 5040 | Ổi | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 501 | 5043 | Quả cóc | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 502 | 5048 | Sầu riêng | Quả chín | quả | 100.0 | ESTIMATED_GROUP | 1 |
| 503 | 5051 | Táo tây | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 504 | 5052 | Vải | Quả chín | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 505 | 5055 | Xoài chín | Quả chín | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 506 | 6001 | Bơ | Dầu, mỡ, bơ | củ | 50.0 | ESTIMATED_GROUP | 1 |
| 507 | 6001 | Bơ | Dầu, mỡ, bơ | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 508 | 6001 | Bơ | Dầu, mỡ, bơ | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 509 | 6001 | Bơ | Dầu, mỡ, bơ | ml | 0.91 | USDA | 1 |
| 510 | 6002 | Dầu thảo mộc (Lạc, vừng, cám) | Dầu, mỡ, bơ | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 511 | 6002 | Dầu thảo mộc (Lạc, vừng, cám) | Dầu, mỡ, bơ | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 512 | 6004 | Mỡ lợn nước | Dầu, mỡ, bơ | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 513 | 6009 | Dầu dừa | Dầu, mỡ, bơ | ml | 0.92 | USDA | 1 |
| 514 | 6012 | Dầu mè | Dầu, mỡ, bơ | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 515 | 7005 | Thịt bò, lưng, nạc | Thịt và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 516 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 517 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 518 | 7013 | Thịt gà ta | Thịt và sản phẩm chế biến | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 519 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 520 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | lát | 120.0 | ESTIMATED_GROUP | 1 |
| 521 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 522 | 7018 | Thịt lợn nửa nạc, nửa mỡ | Thịt và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 523 | 7019 | Thịt ngỗng | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 524 | 7023 | Thịt trâu | Thịt và sản phẩm chế biến | con | 80.0 | ESTIMATED_GROUP | 1 |
| 525 | 7023 | Thịt trâu | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 526 | 7028 | Thịt vịt | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 527 | 7041 | Gan lợn | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 528 | 7045 | Lưỡi lợn | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 529 | 7048 | Mề gà | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 530 | 7053 | Sườn lợn (bỏ xương) | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 531 | 7053 | Sườn lợn (bỏ xương) | Thịt và sản phẩm chế biến | lát | 10.0 | ESTIMATED_GROUP | 1 |
| 532 | 7054 | Tai lợn | Thịt và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 533 | 7054 | Tai lợn | Thịt và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 534 | 7065 | Chả quế lợn | Thịt và sản phẩm chế biến | cái | 2.0 | ESTIMATED_GROUP | 1 |
| 535 | 7069 | Giò lụa | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 536 | 7069 | Giò lụa | Thịt và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 537 | 7077 | Xúc xích | Thịt và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 538 | 8009 | Cá đối | Thủy sản và sản phẩm chế biến | con | 150.0 | ESTIMATED_GROUP | 1 |
| 539 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 540 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 541 | 8018 | Cá nạc | Thủy sản và sản phẩm chế biến | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 542 | 8019 | Cá ngừ | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 543 | 8026 | Cá thu | Thủy sản và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 544 | 8029 | Cá trắm cỏ | Thủy sản và sản phẩm chế biến | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 545 | 8029 | Cá trắm cỏ | Thủy sản và sản phẩm chế biến | lát | 120.0 | ESTIMATED_GROUP | 1 |
| 546 | 8040 | Mực tươi | Thủy sản và sản phẩm chế biến | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 547 | 8043 | Ốc nhồi | Thủy sản và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 548 | 8048 | Sò | Thủy sản và sản phẩm chế biến | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 549 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 550 | 8051 | Tôm biển | Thủy sản và sản phẩm chế biến | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 551 | 8062 | Sứa biển | Thủy sản và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 552 | 9001 | Trứng gà | Trứng và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 553 | 9002 | Lòng đỏ trứng gà | Trứng và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 554 | 9004 | Trứng vịt | Trứng và sản phẩm chế biến | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 555 | 10001 | Sữa bò tươi | Sữa và sản phẩm chế biến | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 556 | 10001 | Sữa bò tươi | Sữa và sản phẩm chế biến | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 557 | 10001 | Sữa bò tươi | Sữa và sản phẩm chế biến | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 558 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 559 | 12014 | Đường kính | Đồ ngọt (đường, bánh, mứt, kẹo) | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 560 | 13003 | Gừng tươi | Gia vị, nước chấm | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 561 | 13004 | Hạt tiêu | Gia vị, nước chấm | con | 80.0 | ESTIMATED_GROUP | 1 |
| 562 | 13004 | Hạt tiêu | Gia vị, nước chấm | gói | 50.0 | ESTIMATED_GROUP | 1 |
| 563 | 13004 | Hạt tiêu | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 1 |
| 564 | 13005 | Muối | Gia vị, nước chấm | cây | 20.0 | ESTIMATED_GROUP | 1 |
| 565 | 13008 | Ớt khô bột | Gia vị, nước chấm | ml | 0.5 | ESTIMATED_ITEM | 1 |
| 566 | 13009 | Riềng | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 1 |
| 567 | 13009 | Riềng | Gia vị, nước chấm | ml | 1.0 | ESTIMATED_GROUP | 1 |
| 568 | 13009 | Riềng | Gia vị, nước chấm | nhánh | 10.0 | ESTIMATED_GROUP | 1 |
| 569 | 13015 | Nước mắm loại I | Gia vị, nước chấm | bắp | 200.0 | ESTIMATED_GROUP | 1 |
| 570 | 13015 | Nước mắm loại I | Gia vị, nước chấm | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 571 | 13024 | Hạt nêm / Bột nêm | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 1 |
| 572 | 13025 | Bột ngọt (Mì chính) | Gia vị, nước chấm | cái | 2.0 | ESTIMATED_GROUP | 1 |
| 573 | 13026 | Giấm ăn | Gia vị, nước chấm | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 574 | 13027 | Dầu hào | Gia vị, nước chấm | quả | 15.0 | ESTIMATED_GROUP | 1 |
| 575 | 13028 | Tương cà | Gia vị, nước chấm | tép | 5.0 | ESTIMATED_GROUP | 1 |
| 576 | 13032 | Kỷ tử | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 577 | 13033 | Rượu nấu ăn / Rượu trắng | Gia vị, nước chấm | củ | 25.0 | ESTIMATED_GROUP | 1 |
| 578 | 13033 | Rượu nấu ăn / Rượu trắng | Gia vị, nước chấm | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 579 | 13035 | Nước sốt trộn / Sốt ướp | Gia vị, nước chấm | cái | 40.0 | ESTIMATED_GROUP | 1 |
| 580 | 13036 | Bột chiên giòn / Bột chiên xù | Ngũ cốc và sản phẩm chế biến | ml | 0.55 | ESTIMATED_ITEM | 1 |
| 581 | 13037 | Sa tế / Ớt chưng | Gia vị, nước chấm | ml | 0.95 | ESTIMATED_ITEM | 1 |
| 582 | 14004 | Coca cola | Nước giải khát, bia, rượu | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 583 | 14004 | Coca cola | Nước giải khát, bia, rượu | ml | 1.04 | USDA | 1 |
| 584 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | hộp | 150.0 | ESTIMATED_GROUP | 1 |
| 585 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 586 | 14006 | Nước dừa non tươi | Nước giải khát, bia, rượu | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 587 | 14008 | Nước khoáng | Nước giải khát, bia, rượu | lon | 330.0 | ESTIMATED_GROUP | 1 |
| 588 | 14008 | Nước khoáng | Nước giải khát, bia, rượu | quả | 60.0 | ESTIMATED_GROUP | 1 |
| 589 | 7017 | Thịt lợn nạc | Thịt và sản phẩm chế biến | con | 200.0 | ESTIMATED_GROUP | 1 |
| 590 | 8018 | Cá mòi | Thủy sản và sản phẩm chế biến | lon | 155.0 | EXACT | 1 |
| 591 | 12014 | Nước ngọt có ga | Đồ ngọt (đường, bánh, mứt, kẹo) | lon | 330.0 | EXACT | 1 |
| 592 | 13029 | Gia vị tổng hợp | Gia vị, nước chấm | lon | 330.0 | ESTIMATED_GROUP | 3 |
| 593 | 13024 | Hạt nêm (Bột nêm) | Gia vị, nước chấm | gói | 10.0 | ESTIMATED_ITEM | 1 |
| 594 | 4020 | Củ dền | Rau, quả, củ dùng làm rau | cái | 50.0 | ESTIMATED_GROUP | 1 |
| 595 | 13005 | Muối | Gia vị, nước chấm | miếng | 50.0 | ESTIMATED_GROUP | 1 |
| 596 | 13026 | Giấm gạo (Dấm) | Gia vị, nước chấm | miếng | 50.0 | ESTIMATED_GROUP | 1 |
