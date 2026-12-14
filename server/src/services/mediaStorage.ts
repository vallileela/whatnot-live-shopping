import crypto from 'node:crypto';
import fs from 'node:fs';

function cleanEnv(val: string | undefined): string {
  return (val || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    cleanEnv(process.env.CLOUDINARY_CLOUD_NAME) &&
      cleanEnv(process.env.CLOUDINARY_API_KEY) &&
      cleanEnv(process.env.CLOUDINARY_API_SECRET),
  );
}

export async function uploadFileToCloudinary(
  filePath: string,
  kind: 'image' | 'video',
): Promise<string> {
  const cloudName = cleanEnv(process.env.CLOUDINARY_CLOUD_NAME);
  const apiKey = cleanEnv(process.env.CLOUDINARY_API_KEY);
  const apiSecret = cleanEnv(process.env.CLOUDINARY_API_SECRET);
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary credentials not configured.');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'shopon';
  const toSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(toSign).digest('hex');

  const form = new FormData();
  const bytes = fs.readFileSync(filePath);
  form.append('file', new Blob([bytes]), filePath.split(/[\\/]/).pop() || 'upload');
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${kind}/upload`, {
    method: 'POST',
    body: form,
  });
  const data = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!res.ok || !data.secure_url) {
    throw new Error(data.error?.message || `Cloudinary upload failed (${res.status})`);
  }
  return data.secure_url;
}
