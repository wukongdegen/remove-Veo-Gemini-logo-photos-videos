# Veo Watermark Remover

Công cụ xóa watermark **"Veo"** (chữ trắng mờ góc phải-dưới) khỏi video và ảnh được tạo bởi [Google Veo](https://deepmind.google/technologies/veo/).

Ví dụ:
<img width="3612" height="1182" alt="image" src="https://github.com/user-attachments/assets/fe86eab6-277b-4641-8586-e6fe29f0ed88" />

Hỗ trợ hai phương thức:
- **Node.js** (reverse-alpha blending) — xử lý frame-by-frame, giữ nguyên chất lượng
- **Python** (FFmpeg delogo filter) — nhanh, nhẹ, không cần cài thêm package

---

## 📋 Yêu cầu

### Chung
- [FFmpeg](https://ffmpeg.org/download.html) (phải có trong PATH)

### Node.js tool
- Node.js ≥ 18
- npm packages:
  ```bash
  npm install
  ```

### Python tool
- Python ≥ 3.10

---

## 🚀 Cách dùng

### Node.js — `gemini_video_wm_remover.mjs`

#### Chế độ Batch (khuyến nghị)
Đặt tất cả video/ảnh vào folder `Input`, kết quả xuất ra folder `Js Output`:

```bash
node gemini_video_wm_remover.mjs --watermark veo
```

#### Chế độ Single file
```bash
# Xóa watermark Veo
node gemini_video_wm_remover.mjs video.mp4 --watermark veo

# Xóa watermark Gemini
node gemini_video_wm_remover.mjs video.mp4

# Xóa cả hai (auto)
node gemini_video_wm_remover.mjs video.mp4 --watermark auto

# Chỉ định file output
node gemini_video_wm_remover.mjs video.mp4 -o output_clean.mp4 --watermark veo

# Preview frame đầu (kiểm tra trước khi xử lý cả video)
node gemini_video_wm_remover.mjs video.mp4 --watermark veo --preview

# Điều chỉnh chất lượng nén H.264 (0=tốt nhất, 51=tệ nhất, mặc định 18)
node gemini_video_wm_remover.mjs video.mp4 --watermark veo --crf 23
```

#### Options
| Option | Mô tả | Mặc định |
|--------|-------|---------|
| `--watermark` | `gemini` \| `veo` \| `auto` | `gemini` |
| `-o, --output` | File output (single file mode) | `<input>_no_wm.mp4` |
| `--crf` | Chất lượng H.264 (0-51) | `18` |
| `--preview` | Xuất PNG so sánh before/after | — |
| `-h, --help` | Hiện hướng dẫn | — |

---

### Python — `veo_remove.py`

Sử dụng FFmpeg `delogo` filter — nhanh hơn, không cần GPU.

#### Chế độ Batch (khuyến nghị)
Đặt tất cả video vào folder `Input`, kết quả xuất ra folder `py Output`:

```bash
python veo_remove.py
```

#### Chế độ Single file
```bash
# Xóa watermark
python veo_remove.py video.mp4

# Chỉ định file output
python veo_remove.py video.mp4 -o output_clean.mp4

# Hiện vùng delogo màu xanh để kiểm tra tọa độ
python veo_remove.py video.mp4 --show

# Điều chỉnh chất lượng nén
python veo_remove.py video.mp4 --crf 23
```

#### Options
| Option | Mô tả | Mặc định |
|--------|-------|---------|
| `-o, --output` | File output (single file mode) | `<input>_no_wm.mp4` |
| `--crf` | Chất lượng H.264 (0-51) | `18` |
| `--show` | Hiện vùng delogo màu xanh | — |

---

## 📁 Cấu trúc thư mục

```
veo-watermark-remover/
├── gemini_video_wm_remover.mjs   # Node.js CLI (video + ảnh)
├── veo_watermark_remover.mjs     # Module xử lý alpha-blend Veo
├── veo_remove.py                 # Python CLI (video)
├── package.json
├── Input/                        # Đặt file đầu vào vào đây
├── Js Output/                    # Output của Node.js tool
└── py Output/                    # Output của Python tool
```

---

## ⚖️ So sánh hai tool

| | Node.js | Python |
|---|---|---|
| **Chất lượng** | ⭐⭐⭐ Tốt nhất (reverse-alpha blend) | ⭐⭐ Tốt (delogo filter) |
| **Tốc độ** | ~14 fps | Rất nhanh (hardware decode) |
| **Hỗ trợ ảnh** | ✅ PNG, JPG, WebP | ❌ Chỉ video |
| **Gemini WM** | ✅ | ❌ |
| **Veo WM** | ✅ | ✅ |
| **Cài đặt** | `npm install` | Chỉ cần Python + FFmpeg |

---

## 🔧 Cài đặt

```bash
# Clone repo
git clone https://github.com/YOUR_USERNAME/veo-watermark-remover.git
cd veo-watermark-remover

# Cài Node.js dependencies
npm install

# Tạo thư mục Input (nếu chưa có)
mkdir Input
mkdir "Js Output"
mkdir "py Output"
```

---

## 📝 Ghi chú kỹ thuật

- **Alpha map**: Được trích xuất từ frame thực tế ở độ phân giải 1280×720
- **Scale tự động**: Cả hai tool đều tự động scale tọa độ watermark theo resolution video (hỗ trợ 720p, 1080p, 4K...)
- **Định dạng hỗ trợ** (Node.js): `.mp4`, `.mov`, `.avi`, `.mkv`, `.webm`, `.flv`, `.m4v`, `.png`, `.jpg`, `.jpeg`, `.webp`
- **Định dạng hỗ trợ** (Python): `.mp4`, `.mov`, `.avi`, `.mkv`, `.webm`, `.flv`, `.m4v`

---

