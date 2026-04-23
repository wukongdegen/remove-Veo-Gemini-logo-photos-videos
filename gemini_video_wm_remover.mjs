#!/usr/bin/env node
/**
 * Gemini Video Watermark Remover
 * ================================
 * Dùng @pilio/gemini-watermark-remover (SDK chính thức) + FFmpeg pipe
 * để xóa watermark Gemini/Veo khỏi video/ảnh frame-by-frame.
 *
 * Cài đặt:
 *   npm install @pilio/gemini-watermark-remover sharp
 *   (ffmpeg phải được cài sẵn trong hệ thống)
 *
 * Dùng (single file):
 *   node gemini_video_wm_remover.mjs input.mp4
 *   node gemini_video_wm_remover.mjs input.mp4 -o output.mp4
 *   node gemini_video_wm_remover.mjs input.mp4 --preview
 *
 * Dùng (batch folder):
 *   node gemini_video_wm_remover.mjs          (đọc ./Input → ./Js Output)
 *   node gemini_video_wm_remover.mjs --watermark veo
 */

import { spawnSync, spawn } from 'child_process';
import { existsSync, statSync, writeFileSync, readFileSync, mkdirSync, readdirSync } from 'fs';
import { extname, basename, dirname, resolve, join } from 'path';
import { parseArgs } from 'util';

// ---------------------------------------------------------------------------
// CLI args
// ---------------------------------------------------------------------------

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    output:    { type: 'string',  short: 'o' },
    preview:   { type: 'boolean', default: false },
    crf:       { type: 'string',  default: '18' },
    watermark: { type: 'string',  default: 'gemini' }, // gemini | veo | auto
    help:      { type: 'boolean', short: 'h', default: false },
  },
  allowPositionals: true,
});

if (values.help) {
  console.log(`
Gemini/Veo Video Watermark Remover

Dùng (single file):
  node gemini_video_wm_remover.mjs <input> [options]

Dùng (batch folder):
  node gemini_video_wm_remover.mjs [options]
  → Đọc tất cả file từ ./Input và xuất vào ./Js Output

Options:
  -o, --output <file>        File output (chỉ dùng cho single file mode)
  --preview                  Chỉ xử lý frame đầu, lưu PNG để kiểm tra
  --crf <number>             Chất lượng H.264 (0-51, mặc định: 18)
  --watermark <loai>         gemini | veo | auto (mặc định: gemini)
  -h, --help                 Hiện help này

Ví dụ:
  node gemini_video_wm_remover.mjs video.mp4
  node gemini_video_wm_remover.mjs video.mp4 --watermark veo
  node gemini_video_wm_remover.mjs --watermark veo
  node gemini_video_wm_remover.mjs video.mp4 -o clean.mp4 --preview
`);
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Batch mode vs Single file mode
// ---------------------------------------------------------------------------

const BATCH_INPUT_DIR  = resolve('./Input');
const BATCH_OUTPUT_DIR = resolve('./Js Output');

const VIDEO_EXTS = ['.mp4', '.mov', '.avi', '.mkv', '.webm', '.flv', '.m4v'];
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const SUPPORTED_EXTS = [...VIDEO_EXTS, ...IMAGE_EXTS];

const isBatchMode = positionals.length === 0;

// Collect files to process
let filesToProcess = []; // [{inputPath, outputPath, isImage}]

if (isBatchMode) {
  if (!existsSync(BATCH_INPUT_DIR)) {
    console.error(`Lỗi: Không tìm thấy folder Input tại: ${BATCH_INPUT_DIR}`);
    console.error('Tạo folder "Input" và đặt file vào đó, hoặc truyền file trực tiếp.');
    process.exit(1);
  }

  mkdirSync(BATCH_OUTPUT_DIR, { recursive: true });

  const allFiles = readdirSync(BATCH_INPUT_DIR);
  const mediaFiles = allFiles.filter(f => SUPPORTED_EXTS.includes(extname(f).toLowerCase()));

  if (mediaFiles.length === 0) {
    console.error(`Không có file video/ảnh nào trong: ${BATCH_INPUT_DIR}`);
    process.exit(1);
  }

  for (const fname of mediaFiles) {
    const inputPath  = join(BATCH_INPUT_DIR, fname);
    const outputPath = join(BATCH_OUTPUT_DIR, fname);
    const isImage    = IMAGE_EXTS.includes(extname(fname).toLowerCase());
    filesToProcess.push({ inputPath, outputPath, isImage });
  }

  console.log(`[Batch] Tìm thấy ${filesToProcess.length} file trong "${BATCH_INPUT_DIR}"`);
  console.log(`[Batch] Output sẽ lưu vào: "${BATCH_OUTPUT_DIR}"`);
} else {
  const inputPath = resolve(positionals[0]);
  if (!existsSync(inputPath)) {
    console.error(`Lỗi: Không tìm thấy file: ${inputPath}`);
    process.exit(1);
  }

  const ext = extname(inputPath).toLowerCase();
  if (!SUPPORTED_EXTS.includes(ext)) {
    console.error(`Lỗi: Định dạng không hỗ trợ: ${ext}`);
    process.exit(1);
  }

  const outputPath = values.output
    ? resolve(values.output)
    : resolve(dirname(inputPath), basename(inputPath, ext) + '_no_wm' + ext);

  const isImage = IMAGE_EXTS.includes(ext);
  filesToProcess.push({ inputPath, outputPath, isImage });
}

const CRF = parseInt(values.crf, 10);

// ---------------------------------------------------------------------------
// Kiểm tra dependencies
// ---------------------------------------------------------------------------

function checkCmd(cmd) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  return r.status === 0;
}

const needsFFmpeg = filesToProcess.some(f => !f.isImage);
if (needsFFmpeg && (!checkCmd('ffmpeg') || !checkCmd('ffprobe'))) {
  console.error('Lỗi: ffmpeg/ffprobe không tìm thấy. Cài tại https://ffmpeg.org/download.html');
  process.exit(1);
}

// Kiểm tra npm packages
try {
  await import('sharp');
  if (values.watermark !== 'veo') {
    await import('@pilio/gemini-watermark-remover/node');
  }
} catch (e) {
  console.error(`Thiếu package: ${e.message}`);
  console.error('Chạy: npm install @pilio/gemini-watermark-remover sharp');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Import SDK
// ---------------------------------------------------------------------------

const WATERMARK_MODE = ['gemini', 'veo', 'auto'].includes(values.watermark)
  ? values.watermark
  : 'gemini';

console.log(`[Mode] Watermark: ${WATERMARK_MODE}`);

const sharp = (await import('sharp')).default;

// Load Gemini SDK if needed
let removeGeminiWatermark = null;
if (WATERMARK_MODE !== 'veo') {
  const geminiSdk = await import('@pilio/gemini-watermark-remover/node');
  removeGeminiWatermark = geminiSdk.removeWatermarkFromBuffer;
}

// Load Veo remover if needed
let removeVeoWatermark = null;
if (WATERMARK_MODE !== 'gemini') {
  const veoMod = await import('./veo_watermark_remover.mjs');
  removeVeoWatermark = veoMod.removeVeoWatermarkFromBuffer;
}

// ---------------------------------------------------------------------------
// Lấy thông tin video
// ---------------------------------------------------------------------------

function getVideoInfo(filePath) {
  const r = spawnSync('ffprobe', [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_streams', '-show_format',
    filePath,
  ], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });

  if (r.status !== 0) throw new Error(`ffprobe lỗi: ${r.stderr}`);

  const info = JSON.parse(r.stdout);
  const vs = info.streams.find(s => s.codec_type === 'video');
  if (!vs) throw new Error('Không có video stream');

  const [n, d] = vs.r_frame_rate.split('/');
  const fps = parseFloat(n) / parseFloat(d);
  const duration = parseFloat(info.format.duration || 0);
  const totalFrames = vs.nb_frames && vs.nb_frames !== 'N/A'
    ? parseInt(vs.nb_frames, 10)
    : Math.round(duration * fps);

  return {
    width: parseInt(vs.width, 10),
    height: parseInt(vs.height, 10),
    fps,
    duration,
    totalFrames,
  };
}

// ---------------------------------------------------------------------------
// Decoder: FFmpeg → raw PNG frames qua stdout
// ---------------------------------------------------------------------------

function openDecoder(filePath) {
  return spawn('ffmpeg', [
    '-i', filePath,
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-',
  ], { stdio: ['ignore', 'pipe', 'ignore'] });
}

// ---------------------------------------------------------------------------
// Encoder: raw PNG frames qua stdin → video output
// ---------------------------------------------------------------------------

function openEncoder(filePath, inputForAudio, width, height, fps, crf) {
  return spawn('ffmpeg', [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-r', String(fps),
    '-i', 'pipe:0',
    '-i', inputForAudio,
    '-map', '0:v:0',
    '-map', '1:a?',
    '-c:v', 'libx264',
    '-crf', String(crf),
    '-preset', 'fast',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'copy',
    '-movflags', '+faststart',
    filePath,
  ], { stdio: ['pipe', 'ignore', 'ignore'] });
}

// ---------------------------------------------------------------------------
// PNG frame splitter
// ---------------------------------------------------------------------------

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const IEND_CHUNK   = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82]);

async function* splitPngStream(readable) {
  let buf = Buffer.alloc(0);

  for await (const chunk of readable) {
    buf = Buffer.concat([buf, chunk]);

    let start = 0;
    while (true) {
      const sigIdx = buf.indexOf(PNG_SIGNATURE, start);
      if (sigIdx === -1) break;

      const iendIdx = buf.indexOf(IEND_CHUNK, sigIdx + 8);
      if (iendIdx === -1) break;

      const end = iendIdx + IEND_CHUNK.length;
      yield buf.slice(sigIdx, end);
      start = end;
    }

    const lastSig = buf.lastIndexOf(PNG_SIGNATURE);
    buf = lastSig > 0 ? buf.slice(lastSig) : buf.slice(start);
  }
}

// ---------------------------------------------------------------------------
// Xử lý từng frame
// ---------------------------------------------------------------------------

function makeDecoder() {
  return async (buf) => {
    const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return {
      data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
      width: info.width,
      height: info.height,
    };
  };
}

function makeEncoder() {
  return async (imgData) => {
    const rawBuf = Buffer.from(imgData.data.buffer, imgData.data.byteOffset, imgData.data.byteLength);
    return sharp(rawBuf, { raw: { width: imgData.width, height: imgData.height, channels: 4 } })
      .png().toBuffer();
  };
}

const decodeImageData = makeDecoder();
const encodeImageData = makeEncoder();

async function processFrame(pngBuffer) {
  const sharedOpts = {
    mimeType: 'image/png',
    decodeImageData,
    encodeImageData,
  };

  if (WATERMARK_MODE === 'veo') {
    const result = await removeVeoWatermark(pngBuffer, sharedOpts);
    return result.buffer ?? pngBuffer;
  }

  if (WATERMARK_MODE === 'gemini') {
    const result = await removeGeminiWatermark(pngBuffer, sharedOpts);
    return result.buffer ?? pngBuffer;
  }

  // auto: Gemini then Veo
  const geminiResult = await removeGeminiWatermark(pngBuffer, sharedOpts);
  const intermediateBuf = geminiResult.buffer ?? pngBuffer;
  const veoResult = await removeVeoWatermark(intermediateBuf, sharedOpts);
  return veoResult.buffer ?? intermediateBuf;
}

// ---------------------------------------------------------------------------
// Preview mode
// ---------------------------------------------------------------------------

async function runPreview(inputPath, outputPath) {
  console.log('[Preview] Xử lý frame đầu tiên...');
  const decoder = openDecoder(inputPath);
  const frames = splitPngStream(decoder.stdout);

  let firstFrame;
  for await (const frame of frames) {
    firstFrame = frame;
    break;
  }
  decoder.kill();

  if (!firstFrame) {
    console.error('Không đọc được frame đầu.');
    process.exit(1);
  }

  const processed = await processFrame(firstFrame);

  const origMeta = await sharp(firstFrame).metadata();
  const combined = await sharp({
    create: {
      width: origMeta.width * 2,
      height: origMeta.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 1 },
    },
  })
    .composite([
      { input: firstFrame,  left: 0,               top: 0 },
      { input: processed,   left: origMeta.width,  top: 0 },
    ])
    .png()
    .toBuffer();

  const previewPath = outputPath.replace(/\.mp4$/i, '') + '.preview.png';
  writeFileSync(previewPath, combined);
  console.log(`Preview saved: ${previewPath}`);
  console.log('Trái = gốc | Phải = đã xóa watermark');
}

// ---------------------------------------------------------------------------
// Video pipeline
// ---------------------------------------------------------------------------

async function runPipeline(inputPath, outputPath) {
  console.log(`[1/4] Đọc thông tin: ${inputPath}`);
  const info = getVideoInfo(inputPath);
  console.log(`      ${info.width}x${info.height} @ ${info.fps.toFixed(2)}fps — ${info.totalFrames} frames — ${info.duration.toFixed(1)}s`);

  console.log('[2/4] Khởi động FFmpeg decoder + encoder...');
  const decoder = openDecoder(inputPath);
  const encoder = openEncoder(outputPath, inputPath, info.width, info.height, info.fps, CRF);

  let processed = 0;
  const startTime = Date.now();

  function printProgress() {
    const pct = info.totalFrames > 0 ? Math.min(100, Math.round(processed / info.totalFrames * 100)) : 0;
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const fps = processed > 0 ? (processed / ((Date.now() - startTime) / 1000)).toFixed(1) : '0';
    const bar = '█'.repeat(Math.floor(pct / 5)) + '░'.repeat(20 - Math.floor(pct / 5));
    process.stdout.write(`\r[3/4] [${bar}] ${pct}% — ${processed}/${info.totalFrames} frames — ${fps} fps — ${elapsed}s`);
  }

  const progressInterval = setInterval(printProgress, 500);

  console.log('[3/4] Đang xử lý...');
  try {
    for await (const pngBuf of splitPngStream(decoder.stdout)) {
      const resultBuf = await processFrame(pngBuf);
      encoder.stdin.write(resultBuf);
      processed++;
    }
  } finally {
    clearInterval(progressInterval);
    printProgress();
    process.stdout.write('\n');
    encoder.stdin.end();
  }

  await new Promise(resolve => encoder.on('close', resolve));

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const sizeMB = (statSync(outputPath).size / 1024 / 1024).toFixed(1);

  console.log(`[4/4] Hoàn thành! ${processed} frames trong ${elapsed}s`);
  console.log(`      Output: ${outputPath} (${sizeMB} MB)`);
}

// ---------------------------------------------------------------------------
// Image pipeline
// ---------------------------------------------------------------------------

async function runImagePipeline(inputPath, outputPath) {
  console.log(`[1/2] Đọc ảnh tĩnh: ${inputPath}`);
  const startTime = Date.now();

  const buf = readFileSync(inputPath);
  console.log('[2/2] Đang xử lý...');

  const processedBuf = await processFrame(buf);

  const outExt = extname(outputPath).toLowerCase();
  if (outExt !== '.png') {
    const finalBuf = await sharp(processedBuf).toFormat(outExt.replace('.', '')).toBuffer();
    writeFileSync(outputPath, finalBuf);
  } else {
    writeFileSync(outputPath, processedBuf);
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const sizeMB = (statSync(outputPath).size / 1024 / 1024).toFixed(1);

  console.log(`Hoàn thành trong ${elapsed}s`);
  console.log(`Output: ${outputPath} (${sizeMB} MB)`);
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

const total = filesToProcess.length;
let current = 0;

for (const { inputPath, outputPath, isImage } of filesToProcess) {
  current++;
  if (total > 1) {
    console.log(`\n${'─'.repeat(60)}`);
    console.log(`[${current}/${total}] ${basename(inputPath)}`);
    console.log('─'.repeat(60));
  }

  try {
    if (isImage) {
      await runImagePipeline(inputPath, outputPath);
    } else if (values.preview && !isBatchMode) {
      await runPreview(inputPath, outputPath);
    } else {
      await runPipeline(inputPath, outputPath);
    }
  } catch (err) {
    console.error(`\nLỗi khi xử lý ${basename(inputPath)}: ${err.message}`);
    if (!isBatchMode) process.exit(1);
    // Batch mode: tiếp tục file tiếp theo
  }
}

if (total > 1) {
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`[Batch] Hoàn thành ${current}/${total} file.`);
  console.log(`[Batch] Output folder: ${BATCH_OUTPUT_DIR}`);
}
