export interface ExtractedBatchFields {
  foodName?: string;
  certificateNumber?: string;
  quantity?: number;
  unit?: 'kg' | 'lít' | 'suất' | 'lô';
  expiryDate?: string;
  originLocation?: string;
}

export interface DocumentExtractResult {
  provider: 'GEMINI_API' | 'LOCAL_FALLBACK';
  confidence: number;
  extracted: ExtractedBatchFields;
  note: string;
}

function parseIsoDateCandidate(raw: string): string | undefined {
  const vnMatch = raw.match(/(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})/);
  if (vnMatch) {
    const day = vnMatch[1].padStart(2, '0');
    const month = vnMatch[2].padStart(2, '0');
    return `${vnMatch[3]}-${month}-${day}`;
  }
  const isoMatch = raw.match(/(20\d{2})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  return undefined;
}

function localFallbackExtract(rawText: string, fileName: string): DocumentExtractResult {
  const source = `${rawText} ${fileName}`;
  const extracted: ExtractedBatchFields = {};

  const certMatch = source.match(/\b([A-Z]{2,6}[-_][A-Z0-9]{2,6}[-_]20\d{2}[-_][A-Z0-9]{2,8}|VSATTP[-_][A-Z0-9-]+|VG[-_][A-Z0-9-]+|KD[-_][A-Z0-9-]+)\b/i);
  if (certMatch?.[1]) {
    extracted.certificateNumber = certMatch[1].toUpperCase();
  }

  const qtyMatch = source.match(/(\d+(?:[.,]\d{1,2})?)\s*(kg|lít|lit|suất|suat|lô|lo)\b/i);
  if (qtyMatch?.[1]) {
    const num = Number(qtyMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0) {
      extracted.quantity = num;
      const u = qtyMatch[2].toLowerCase();
      extracted.unit = u.startsWith('lít') || u === 'lit'
        ? 'lít'
        : u.startsWith('su')
          ? 'suất'
          : u.startsWith('lô') || u === 'lo'
            ? 'lô'
            : 'kg';
    }
  }

  const hsdSection = source.match(/(?:HSD|hạn\s*sử\s*dụng|exp)[:\s]*([^\n,;]{6,20})/i);
  const parsedExpiry = parseIsoDateCandidate(hsdSection?.[1] ?? source);
  if (parsedExpiry) {
    extracted.expiryDate = parsedExpiry;
  }

  const originMatch = source.match(/(?:nguồn\s*gốc|xuất\s*xứ|tại)[:\s]*([^\n,;]{4,80})/i);
  if (originMatch?.[1]) {
    extracted.originLocation = originMatch[1].trim();
  }

  const fieldCount = Object.keys(extracted).length;
  return {
    provider: 'LOCAL_FALLBACK',
    confidence: fieldCount >= 2 ? 78 : fieldCount === 1 ? 62 : 40,
    extracted,
    note:
      fieldCount > 0
        ? 'Đã bóc tách bằng bộ phân tích nội bộ (chưa cấu hình GEMINI_API_KEY). Vui lòng kiểm tra lại trước khi lưu lô.'
        : 'Chưa nhận diện được thông tin rõ ràng từ nội dung văn bản/tên tệp. Bạn có thể nhập tay hoặc cấu hình GEMINI_API_KEY ở backend.',
  };
}

export async function extractDocumentFields(input: {
  fileName: string;
  mimeType: string;
  base64Data?: string;
  rawText?: string;
}): Promise<DocumentExtractResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || !input.base64Data) {
    return localFallbackExtract(input.rawText ?? '', input.fileName);
  }

  try {
    let pureBase64 = input.base64Data.trim();
    let mime = input.mimeType || 'image/jpeg';
    const match = pureBase64.match(/^data:([a-z0-9/+.-]+);base64,(.+)$/i);
    if (match) {
      mime = match[1];
      pureBase64 = match[2];
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: 'Trích xuất thông tin hóa đơn/chứng từ thực phẩm thành JSON duy nhất với các khóa tùy chọn: foodName (string), certificateNumber (string), quantity (number), unit ("kg"|"lít"|"suất"|"lô"), expiryDate ("YYYY-MM-DD"), originLocation (string). Không giải thích thêm.',
              },
              {
                inlineData: {
                  mimeType: mime,
                  data: pureBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    });

    if (!response.ok) {
      return localFallbackExtract(input.rawText ?? '', input.fileName);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const jsonText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!jsonText) {
      return localFallbackExtract(input.rawText ?? '', input.fileName);
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const extracted: ExtractedBatchFields = {};
    if (typeof parsed.foodName === 'string' && parsed.foodName.trim()) {
      extracted.foodName = parsed.foodName.trim().slice(0, 180);
    }
    if (typeof parsed.certificateNumber === 'string' && parsed.certificateNumber.trim()) {
      extracted.certificateNumber = parsed.certificateNumber.trim().slice(0, 80);
    }
    if (typeof parsed.quantity === 'number' && Number.isFinite(parsed.quantity) && parsed.quantity > 0) {
      extracted.quantity = parsed.quantity;
    }
    if (
      parsed.unit === 'kg' ||
      parsed.unit === 'lít' ||
      parsed.unit === 'suất' ||
      parsed.unit === 'lô'
    ) {
      extracted.unit = parsed.unit;
    }
    if (typeof parsed.expiryDate === 'string') {
      const iso = parseIsoDateCandidate(parsed.expiryDate);
      if (iso) extracted.expiryDate = iso;
    }
    if (typeof parsed.originLocation === 'string' && parsed.originLocation.trim()) {
      extracted.originLocation = parsed.originLocation.trim().slice(0, 200);
    }

    return {
      provider: 'GEMINI_API',
      confidence: Object.keys(extracted).length >= 3 ? 91 : 75,
      extracted,
      note: 'Đã bóc tách dữ liệu tự động qua Gemini API. Vui lòng đối soát trước khi xác nhận lưu lô hàng.',
    };
  } catch {
    return localFallbackExtract(input.rawText ?? '', input.fileName);
  }
}
