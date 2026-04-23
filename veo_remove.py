#!/usr/bin/env python3
"""
Veo Watermark Remover
Tự động tính tọa độ delogo theo kích thước video thật.

Dùng (single file):
    python veo_remove.py input.mp4
    python veo_remove.py input.mp4 -o output.mp4
    python veo_remove.py input.mp4 --crf 23

Dùng (batch folder):
    python veo_remove.py
    → Đọc tất cả video từ ./Input và xuất vào ./py Output
"""

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

# Fix Unicode output trên Windows console
if sys.stdout.encoding and sys.stdout.encoding.lower() != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if sys.stderr.encoding and sys.stderr.encoding.lower() != 'utf-8':
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

RIGHT_MARGIN  = 3    # px từ mép phải tới cạnh phải của logo (đo thực tế)
BOTTOM_MARGIN = 8    # px từ mép dưới tới cạnh dưới của logo
LOGO_W = 84
LOGO_H = 45

VIDEO_EXTS = {'.mp4', '.mov', '.avi', '.mkv', '.webm', '.flv', '.m4v'}

BATCH_INPUT_DIR  = Path('./Input')
BATCH_OUTPUT_DIR = Path('./py Output')


def get_video_size(input_path):
    cmd = [
        "ffprobe", "-v", "quiet",
        "-print_format", "json",
        "-show_streams", str(input_path)
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(f"Lỗi ffprobe: {r.stderr}")
        sys.exit(1)
    info = json.loads(r.stdout)
    vs = next((s for s in info["streams"] if s["codec_type"] == "video"), None)
    if not vs:
        print("Không tìm thấy video stream.")
        sys.exit(1)
    return int(vs["width"]), int(vs["height"])


def process_video(input_path: Path, output_path: Path, crf: int, show: bool) -> bool:
    """Xử lý 1 video. Trả về True nếu thành công."""
    if not input_path.exists():
        print(f"Lỗi: Không tìm thấy file: {input_path}")
        return False

    w, h = get_video_size(input_path)
    print(f"Video: {w}x{h}")

    # Scale logo size theo tỷ lệ so với chuẩn 1280x720
    scale_x = w / 1280
    scale_y = h / 720
    logo_w = round(LOGO_W * scale_x)
    logo_h = round(LOGO_H * scale_y)
    margin_r = round(RIGHT_MARGIN * scale_x)
    margin_b = round(BOTTOM_MARGIN * scale_y)

    x = w - margin_r - logo_w
    y = h - margin_b - logo_h
    print(f"Delogo: x={x}, y={y}, w={logo_w}, h={logo_h}")

    show_flag = ":show=1" if show else ""
    vf = f"delogo=x={x}:y={y}:w={logo_w}:h={logo_h}{show_flag}"

    cmd = [
        "ffmpeg", "-y",
        "-i", str(input_path),
        "-vf", vf,
        "-c:v", "libx264",
        "-crf", str(crf),
        "-preset", "fast",
        "-c:a", "copy",
        str(output_path)
    ]

    print(f"Output: {output_path}")
    print("Đang xử lý...\n")
    result = subprocess.run(cmd)

    if result.returncode == 0:
        size_mb = output_path.stat().st_size / 1024 / 1024
        print(f"\nHoàn thành! {output_path} ({size_mb:.1f} MB)")
        return True
    else:
        print("\nLỗi khi xử lý video.")
        return False


def main():
    parser = argparse.ArgumentParser(
        description="Xóa watermark Veo khỏi video",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Dùng (single file):
  python veo_remove.py input.mp4
  python veo_remove.py input.mp4 -o output.mp4

Dùng (batch folder):
  python veo_remove.py
  → Đọc tất cả video từ ./Input, xuất ra ./py Output
"""
    )
    parser.add_argument("input", nargs="?", help="File video đầu vào (bỏ trống để dùng batch mode)")
    parser.add_argument("-o", "--output", help="File output (chỉ dùng cho single file mode)")
    parser.add_argument("--crf", type=int, default=18, help="Chất lượng H.264 (mặc định: 18)")
    parser.add_argument("--show", action="store_true", help="Hiện vùng delogo màu xanh để kiểm tra")
    args = parser.parse_args()

    # ─── Batch mode ───────────────────────────────────────────────────────────
    if args.input is None:
        if not BATCH_INPUT_DIR.exists():
            print(f"Lỗi: Không tìm thấy folder Input tại: {BATCH_INPUT_DIR.resolve()}")
            print('Tạo folder "Input" và đặt video vào đó, hoặc truyền file trực tiếp.')
            sys.exit(1)

        BATCH_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

        video_files = sorted(
            f for f in BATCH_INPUT_DIR.iterdir()
            if f.is_file() and f.suffix.lower() in VIDEO_EXTS
        )

        if not video_files:
            print(f"Không có file video nào trong: {BATCH_INPUT_DIR.resolve()}")
            sys.exit(1)

        print(f"[Batch] Tìm thấy {len(video_files)} video trong '{BATCH_INPUT_DIR.resolve()}'")
        print(f"[Batch] Output sẽ lưu vào: '{BATCH_OUTPUT_DIR.resolve()}'")
        print()

        success = 0
        for i, vid in enumerate(video_files, 1):
            out = BATCH_OUTPUT_DIR / vid.name
            print(f"{'─' * 60}")
            print(f"[{i}/{len(video_files)}] {vid.name}")
            print("─" * 60)
            ok = process_video(vid, out, args.crf, args.show)
            if ok:
                success += 1
            print()

        print("═" * 60)
        print(f"[Batch] Hoàn thành {success}/{len(video_files)} video.")
        print(f"[Batch] Output folder: {BATCH_OUTPUT_DIR.resolve()}")
        return

    # ─── Single file mode ─────────────────────────────────────────────────────
    input_path = Path(args.input)
    output_path = Path(args.output) if args.output else Path(input_path.stem + "_no_wm.mp4")

    process_video(input_path, output_path, args.crf, args.show)


if __name__ == "__main__":
    main()