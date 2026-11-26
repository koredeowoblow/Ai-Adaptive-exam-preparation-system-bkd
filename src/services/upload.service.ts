import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface UploadResult {
  url: string;
  publicId?: string;
  width?: number;
  height?: number;
  provider: 'cloudinary' | 'local';
}

const MIME_EXT_MAP: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
};

function validateImageContent(buffer: Buffer, mimetype: string): void {
  if (mimetype === 'image/svg+xml') {
    const text = buffer.toString('utf8');
    if (
      /<script\b/i.test(text) ||
      /\bon\w+\s*=/i.test(text) ||
      /javascript:/i.test(text) ||
      /<foreignObject\b/i.test(text)
    ) {
      throw new Error('SVG contains forbidden executable elements or event handlers');
    }
    return;
  }

  if (buffer.length < 4) {
    throw new Error('Invalid image file: buffer too small');
  }

  const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isGif = buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46;
  const isWebp =
    buffer.length >= 12 &&
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50;

  if (mimetype === 'image/png' && !isPng) {
    throw new Error('Mismatched file content: expected PNG binary signature');
  }
  if ((mimetype === 'image/jpeg' || mimetype === 'image/jpg') && !isJpeg) {
    throw new Error('Mismatched file content: expected JPEG binary signature');
  }
  if (mimetype === 'image/gif' && !isGif) {
    throw new Error('Mismatched file content: expected GIF binary signature');
  }
  if (mimetype === 'image/webp' && !isWebp) {
    throw new Error('Mismatched file content: expected WebP binary signature');
  }
}

class UploadService {
  private isCloudinaryConfigured = false;

  constructor() {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const cloudinaryUrl = process.env.CLOUDINARY_URL;

    if (cloudinaryUrl || (cloudName && apiKey && apiSecret)) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
      this.isCloudinaryConfigured = true;
      console.log('[UploadService] Cloudinary configured and enabled.');
    } else {
      console.log('[UploadService] Cloudinary credentials not detected; falling back to local static storage.');
    }
  }

  /**
   * Uploads an image diagram directly to Cloudinary via memory stream (zero server disk clutter),
   * or falls back to local disk storage if Cloudinary credentials are not present.
   */
  async uploadDiagram(file: Express.Multer.File): Promise<UploadResult> {
    if (!file || !file.buffer) {
      throw new Error('No image file buffer provided for upload');
    }

    // Validate magic bytes and prevent SVG XSS
    validateImageContent(file.buffer, file.mimetype);

    // 1. If Cloudinary is configured, stream buffer directly to Cloudinary CDN
    if (this.isCloudinaryConfigured) {
      return new Promise<UploadResult>((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: 'exam_diagrams',
            resource_type: 'image',
            transformation: [{ quality: 'auto', fetch_format: 'auto' }],
          },
          (error, result) => {
            if (error || !result) {
              return reject(error || new Error('Cloudinary upload returned empty result'));
            }
            resolve({
              url: result.secure_url,
              publicId: result.public_id,
              width: result.width,
              height: result.height,
              provider: 'cloudinary',
            });
          }
        );

        uploadStream.end(file.buffer);
      });
    }

    // 2. Local fallback storage (for offline development and unit tests)
    const uploadsDir = path.join(process.cwd(), 'uploads', 'diagrams');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Derive safe extension strictly from validated MIME type (prevents web shells like .php/.html)
    const ext = MIME_EXT_MAP[file.mimetype] || '.png';
    const uniqueName = `diagram-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const filePath = path.join(uploadsDir, uniqueName);

    await fs.promises.writeFile(filePath, file.buffer);

    return {
      url: `/uploads/diagrams/${uniqueName}`,
      provider: 'local',
    };
  }
}

export const uploadService = new UploadService();
