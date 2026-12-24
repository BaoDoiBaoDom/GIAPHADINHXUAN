import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 10_000_000; // ~7.5MB binary image

const OCR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: 'Tóm tắt ngắn gọn nội dung trang gia phả vừa đọc được.',
    },
    members: {
      type: 'array',
      description: 'Danh sách các thành viên đọc được từ ảnh gia phả hoặc danh sách viết tay.',
      items: {
        type: 'object',
        properties: {
          fullName: { type: 'string', description: 'Họ và tên đầy đủ của thành viên.' },
          otherName: { type: 'string', description: 'Tên tự, tên húy, tên hiệu hoặc tên gọi khác (nếu có).' },
          gender: { type: 'string', enum: ['male', 'female'], description: 'Giới tính (male hoặc female).' },
          generation: { type: 'integer', description: 'Số đời trong gia phả (mặc định 1 nếu không rõ).' },
          branch: { type: 'string', description: 'Chi / nhánh (mặc định Họ Đinh Xuân).' },
          birthYear: { type: 'integer', description: 'Năm sinh Dương lịch (nếu có, 0 nếu không rõ).' },
          deathYear: { type: 'integer', description: 'Năm mất Dương lịch (nếu có, 0 nếu không rõ).' },
          lunarMemorialDate: { type: 'string', description: 'Ngày giỗ Âm lịch dạng dd/mm (nếu có).' },
          isLiving: { type: 'boolean', description: 'true nếu còn sống hoặc chưa ghi ngày mất, false nếu đã mất.' },
          fatherName: { type: 'string', description: 'Tên cha (nếu đề cập).' },
          motherName: { type: 'string', description: 'Tên mẹ (nếu đề cập).' },
          spouseName: { type: 'string', description: 'Tên vợ hoặc chồng (nếu đề cập).' },
          burialPlace: { type: 'string', description: 'Nơi an táng / mộ phần (nếu đề cập).' },
          hometown: { type: 'string', description: 'Quê quán hoặc nơi sinh sống (nếu đề cập).' },
          notes: { type: 'string', description: 'Ghi chú tiểu sử bổ sung từ văn bản gốc.' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['fullName', 'gender', 'generation', 'isLiving'],
      },
    },
  },
  required: ['summary', 'members'],
};

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) return null;
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      ocrConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/ocr-genealogy', async (req, res) => {
    try {
      const { imageBase64, mimeType, hintText } = (req.body ?? {}) as {
        imageBase64?: string;
        mimeType?: string;
        hintText?: string;
      };

      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        return res.status(400).json({ error: 'Vui lòng tải lên hình ảnh trang gia phả cần số hóa.' });
      }
      if (imageBase64.length > MAX_BASE64_LENGTH) {
        return res.status(413).json({ error: 'Ảnh quá lớn. Vui lòng chọn ảnh dưới 7MB.' });
      }
      const cleanMime = typeof mimeType === 'string' ? mimeType.toLowerCase().trim() : 'image/jpeg';
      if (!ALLOWED_IMAGE_MIMES.has(cleanMime)) {
        return res.status(400).json({ error: 'Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WebP.' });
      }

      const ai = createGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Máy chủ chưa cấu hình khóa AI OCR. Anh/chị có thể sử dụng chế độ dán danh sách văn bản để phân tích ngay.',
        });
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
      const extraHint = typeof hintText === 'string' ? hintText.trim().slice(0, 400) : '';

      const prompt = [
        'Bạn là chuyên gia số hóa gia phả Việt Nam (đặc biệt dòng họ Đinh Xuân).',
        'Hãy đọc kỹ hình ảnh trang gia phả cũ / sổ tay / danh sách thành viên viết tay hoặc đánh máy này và trích xuất từng thành viên thành JSON theo đúng schema.',
        'Nguyên tắc bắt buộc:',
        '- Giữ nguyên chính xác dấu tiếng Việt của họ tên, tên tự, địa danh, nơi an táng.',
        '- KHÔNG bịa thêm người không có trong ảnh. Nếu không rõ năm sinh/mất thì để 0 hoặc bỏ trống.',
        '- Tự suy luận giới tính hợp lý theo họ tên (ví dụ "Thị", "Bà", "Cô", "Vợ" -> female; "Ông", "Chồng", "Nam" -> male).',
        '- Nếu có ngày giỗ Âm lịch (vd: 20/7 AL), ghi dạng "20/07" vào lunarMemorialDate và đặt isLiving = false.',
        extraHint ? `Gợi ý ngữ cảnh từ Ban Quản trị: ${extraHint}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'image',
            mime_type: cleanMime === 'image/jpg' ? 'image/jpeg' : cleanMime,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        system_instruction:
          'Luôn trả về JSON thuần hợp lệ theo đúng schema yêu cầu. Không thêm nhận xét ngoài JSON.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: OCR_RESPONSE_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim() || '{"summary":"","members":[]}';
      const parsed = JSON.parse(rawText) as {
        summary?: string;
        members?: Array<Record<string, unknown>>;
      };

      const members = Array.isArray(parsed.members)
        ? parsed.members
            .filter((m) => typeof m?.fullName === 'string' && m.fullName.trim().length >= 2)
            .slice(0, 120)
            .map((m, idx) => ({
              tempId: `AI_OCR_${Date.now()}_${idx + 1}`,
              selected: true,
              fullName: String(m.fullName).trim().slice(0, 120),
              otherName: typeof m.otherName === 'string' ? m.otherName.trim().slice(0, 120) : undefined,
              gender: m.gender === 'female' ? 'female' : 'male',
              generation:
                typeof m.generation === 'number' && m.generation >= 1 && m.generation <= 30
                  ? Math.round(m.generation)
                  : 1,
              branch:
                typeof m.branch === 'string' && m.branch.trim()
                  ? m.branch.trim().slice(0, 80)
                  : 'Họ Đinh Xuân',
              birthYear:
                typeof m.birthYear === 'number' && m.birthYear >= 1400 && m.birthYear <= 2100
                  ? Math.round(m.birthYear)
                  : undefined,
              deathYear:
                typeof m.deathYear === 'number' && m.deathYear >= 1400 && m.deathYear <= 2100
                  ? Math.round(m.deathYear)
                  : undefined,
              lunarMemorialDate:
                typeof m.lunarMemorialDate === 'string' && m.lunarMemorialDate.trim()
                  ? m.lunarMemorialDate.trim().slice(0, 40)
                  : undefined,
              isLiving: Boolean(m.isLiving),
              fatherName: typeof m.fatherName === 'string' ? m.fatherName.trim().slice(0, 120) : undefined,
              motherName: typeof m.motherName === 'string' ? m.motherName.trim().slice(0, 120) : undefined,
              spouseName: typeof m.spouseName === 'string' ? m.spouseName.trim().slice(0, 120) : undefined,
              burialPlace:
                typeof m.burialPlace === 'string' ? m.burialPlace.trim().slice(0, 160) : undefined,
              hometown: typeof m.hometown === 'string' ? m.hometown.trim().slice(0, 160) : undefined,
              notes: typeof m.notes === 'string' ? m.notes.trim().slice(0, 500) : undefined,
              confidence:
                m.confidence === 'high' || m.confidence === 'low' ? m.confidence : 'medium',
            }))
        : [];

      return res.json({
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : `Đã nhận diện ${members.length} thành viên từ hình ảnh gia phả.`,
        members,
      });
    } catch (error) {
      console.error('[api/ocr-genealogy] error:', error);
      const message =
        error instanceof Error && error.message.includes('429')
          ? 'Hệ thống AI tạm quá tải. Vui lòng thử lại sau ít phút.'
          : 'Không thể phân tích hình ảnh gia phả lúc này. Vui lòng kiểm tra ảnh rõ nét hơn hoặc dùng chế độ dán văn bản.';
      return res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    // Serve a zero-WebSocket /@vite/client stub in dev middlewareMode so Vite 8
    // still injects CSS via updateStyle/removeStyle without opening a failing HMR WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Đinh Xuân Tộc Phả v5.4] Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
