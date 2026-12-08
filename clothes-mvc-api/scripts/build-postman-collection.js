const fs = require('node:fs');
const path = require('node:path');

// Request examples only. No requests run, no fixture data is inserted by this script.
const groups = [
  [
    "Loại sản phẩm",
    [
      [
        "Danh sách",
        "GET",
        "/categories?q=&page=1&limit=20"
      ],
      [
        "Cây danh mục",
        "GET",
        "/categories/tree"
      ],
      [
        "Chi tiết",
        "GET",
        "/categories/{{categoryId}}"
      ],
      [
        "Thêm",
        "POST",
        "/categories",
        {
          "TenDanhMuc": "Áo",
          "MaDanhMucCha": null
        }
      ],
      [
        "Sửa",
        "PATCH",
        "/categories/{{categoryId}}",
        {
          "TenDanhMuc": "Áo sơ mi",
          "MaDanhMucCha": null
        }
      ],
      [
        "Ẩn / hiện",
        "PATCH",
        "/categories/{{categoryId}}/visibility",
        {
          "DangHienThi": false
        }
      ],
      [
        "Xóa nếu chưa liên kết",
        "DELETE",
        "/categories/{{categoryId}}"
      ]
    ]
  ],
  [
    "Kích cỡ",
    [
      [
        "Danh sách",
        "GET",
        "/sizes"
      ],
      [
        "Chi tiết",
        "GET",
        "/sizes/{{sizeId}}"
      ],
      [
        "Thêm",
        "POST",
        "/sizes",
        {
          "TenKichCo": "M",
          "ThuTu": 0
        }
      ],
      [
        "Sửa",
        "PATCH",
        "/sizes/{{sizeId}}",
        {
          "TenKichCo": "M",
          "ThuTu": 1
        }
      ],
      [
        "Sắp xếp",
        "PATCH",
        "/sizes/order",
        {
          "items": [
            {
              "MaKichCo": "{{sizeId}}",
              "ThuTu": 0
            }
          ]
        }
      ],
      [
        "Xóa nếu chưa liên kết",
        "DELETE",
        "/sizes/{{sizeId}}"
      ]
    ]
  ],
  [
    "Màu sắc",
    [
      [
        "Danh sách",
        "GET",
        "/colors"
      ],
      [
        "Chi tiết",
        "GET",
        "/colors/{{colorId}}"
      ],
      [
        "Thêm",
        "POST",
        "/colors",
        {
          "TenMau": "Đen",
          "MaHex": "#000000"
        }
      ],
      [
        "Sửa",
        "PATCH",
        "/colors/{{colorId}}",
        {
          "TenMau": "Đen",
          "MaHex": null
        }
      ],
      [
        "Xóa nếu chưa liên kết",
        "DELETE",
        "/colors/{{colorId}}"
      ]
    ]
  ],
  [
    "Sản phẩm",
    [
      [
        "Danh sách",
        "GET",
        "/products?page=1&limit=20"
      ],
      [
        "Chi tiết",
        "GET",
        "/products/{{productId}}"
      ],
      [
        "Thêm kèm ảnh (chọn file thật)",
        "POST",
        "/products",
        null,
        [
          [
            "MaDanhMuc",
            "text",
            "{{categoryId}}"
          ],
          [
            "MaHang",
            "text",
            "AO001"
          ],
          [
            "TenSanPham",
            "text",
            "Áo sơ mi"
          ],
          [
            "images",
            "file",
            ""
          ]
        ]
      ],
      [
        "Sửa",
        "PATCH",
        "/products/{{productId}}",
        {
          "TenSanPham": "Áo sơ mi tay dài",
          "MoTa": null
        }
      ],
      [
        "Trạng thái",
        "PATCH",
        "/products/{{productId}}/status",
        {
          "TrangThai": "NGUNG_BAN"
        }
      ],
      [
        "Xóa sản phẩm cùng ảnh nếu không có biến thể",
        "DELETE",
        "/products/{{productId}}"
      ]
    ]
  ],
  [
    "Ảnh",
    [
      [
        "Danh sách / chọn ảnh",
        "GET",
        "/products/{{productId}}/images?selectable=true"
      ],
      [
        "Chi tiết và số biến thể dùng",
        "GET",
        "/products/{{productId}}/images/{{imageId}}"
      ],
      [
        "Thêm ảnh (chọn file thật)",
        "POST",
        "/products/{{productId}}/images",
        null,
        [
          [
            "images",
            "file",
            ""
          ]
        ]
      ],
      [
        "Thay file (chọn file thật và xác nhận khi cần)",
        "PATCH",
        "/products/{{productId}}/images/{{imageId}}/file",
        null,
        [
          [
            "image",
            "file",
            ""
          ],
          [
            "XacNhanAnhHuong",
            "text",
            "true"
          ]
        ]
      ],
      [
        "Ngừng sử dụng",
        "PATCH",
        "/products/{{productId}}/images/{{imageId}}/status",
        {
          "DangSuDung": false
        }
      ],
      [
        "Xóa ảnh",
        "DELETE",
        "/products/{{productId}}/images/{{imageId}}"
      ]
    ]
  ],
  [
    "Biến thể",
    [
      [
        "Danh sách",
        "GET",
        "/products/{{productId}}/variants"
      ],
      [
        "Chi tiết",
        "GET",
        "/products/{{productId}}/variants/{{variantId}}"
      ],
      [
        "Thêm bằng ảnh có sẵn",
        "POST",
        "/products/{{productId}}/variants",
        {
          "MaMau": "{{colorId}}",
          "MaKichCo": "{{sizeId}}",
          "MaAnhSanPham": "{{imageId}}",
          "SKU": "AO001-DEN-M",
          "GiaBan": "350000"
        }
      ],
      [
        "Sửa",
        "PATCH",
        "/products/{{productId}}/variants/{{variantId}}",
        {
          "GiaBan": "400000",
          "PhienBan": "{{version}}"
        }
      ],
      [
        "Đổi ảnh",
        "PATCH",
        "/products/{{productId}}/variants/{{variantId}}/image",
        {
          "MaAnhSanPham": "{{imageId}}",
          "PhienBan": "{{version}}"
        }
      ],
      [
        "Trạng thái",
        "PATCH",
        "/products/{{productId}}/variants/{{variantId}}/status",
        {
          "DangBan": false,
          "PhienBan": "{{version}}"
        }
      ],
      [
        "Ngưỡng tồn",
        "PATCH",
        "/products/{{productId}}/variants/{{variantId}}/threshold",
        {
          "NguongCanhBao": 5,
          "PhienBan": "{{version}}"
        }
      ],
      [
        "Xóa (tồn kho 0, không có tham chiếu)",
        "DELETE",
        "/products/{{productId}}/variants/{{variantId}}?PhienBan={{version}}"
      ]
    ]
  ]
];
const collection = {
  info: {
    name: 'Clothes MVC - Admin product management',
    description: 'API /api/admin. Chọn file thật cho multipart, thay ID và version bằng response hiện tại. Chưa có auth. Không chạy toàn collection trên dữ liệu thật; các request ghi/xóa là ví dụ độc lập.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
  },
  variable: [
    { key: 'baseUrl', value: 'http://127.0.0.1:8082' },
    ...['categoryId', 'sizeId', 'colorId', 'productId', 'imageId', 'variantId'].map(key => ({ key, value: '1' })),
    { key: 'version', value: '0' }
  ],
  item: [
    { name: 'Health', request: { method: 'GET', url: '{{baseUrl}}/api/health' } },
    ...groups.map(([name, rows]) => ({
      name,
      item: rows.map(([name, method, route, body, multipart]) => ({
        name,
        request: {
          method,
          url: '{{baseUrl}}/api/admin' + route,
          header: body ? [{ key: 'Content-Type', value: 'application/json' }] : [],
          ...(body ? { body: { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } } : {}),
          ...(multipart ? { body: { mode: 'formdata', formdata: multipart.map(([key, type, value]) => ({ key, type, ...(type === 'file' ? { src: value } : { value }) })) } } : {})
        }
      }))
    }))
  ]
};
fs.writeFileSync(path.resolve(__dirname, '../postman/Clothes-MVC-API.postman_collection.json'), JSON.stringify(collection, null, 2) + '\n');
console.log('Generated 39 request examples; no HTTP requests executed.');

