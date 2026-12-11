import { parse as parseConnectionString } from 'pg-connection-string';
import { assertNonProductionDatabaseTarget, getSupabaseProjectReference } from './databaseTargetGuard.js';
import crypto from 'node:crypto';

const DEFAULT_BUCKET = 'ziyo-project-private';
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'application/pdf']);

function storageConfig() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    const error = new Error('Private project media storage is not configured on the backend.');
    error.code = 'SUPABASE_STORAGE_NOT_CONFIGURED';
    throw error;
  }
  const connection = process.env.DATABASE_URL ? parseConnectionString(process.env.DATABASE_URL) : null;
  const projectReference = getSupabaseProjectReference(process.env.DATABASE_URL);
  if (!projectReference) throw Object.assign(new Error('Private project storage refused an unverified Supabase project.'), { code: 'SUPABASE_PROJECT_IDENTITY_UNVERIFIED' });
  if (!(process.env.RENDER || process.env.RENDER_SERVICE_ID || process.env.NODE_ENV === 'production')) {
    try { assertNonProductionDatabaseTarget(); } catch {
      throw Object.assign(new Error('Private project storage refused an unverified nonproduction project.'), { code: 'SUPABASE_PROJECT_IDENTITY_UNVERIFIED' });
    }
  }
  const baseUrl = process.env.SUPABASE_URL || `https://${projectReference}.supabase.co`;
  let parsedUrl;
  try { parsedUrl = new URL(baseUrl); } catch {
    throw new Error('SUPABASE_URL is invalid.');
  }
  if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== `${projectReference}.supabase.co`) {
    const error = new Error('Supabase Storage URL does not match the configured backend database project.');
    error.code = 'SUPABASE_PROJECT_IDENTITY_UNVERIFIED';
    throw error;
  }
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || DEFAULT_BUCKET;
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error('SUPABASE_STORAGE_BUCKET is invalid.');
  return { baseUrl: parsedUrl.origin, key, bucket };
}

function requestHeaders(config, extra = {}) {
  return { apikey: config.key, authorization: `Bearer ${config.key}`, ...extra };
}

async function ensurePrivateBucket(config) {
  const response = await fetch(`${config.baseUrl}/storage/v1/bucket`, {
    method: 'POST',
    headers: requestHeaders(config, { 'content-type': 'application/json' }),
    body: JSON.stringify({
      id: config.bucket,
      name: config.bucket,
      public: false,
      file_size_limit: MAX_UPLOAD_BYTES,
      allowed_mime_types: [...ALLOWED_TYPES],
    }),
  });
  if (response.ok) return;
  if (response.status === 400 || response.status === 409) {
    const existing = await fetch(`${config.baseUrl}/storage/v1/bucket/${encodeURIComponent(config.bucket)}`, { headers: requestHeaders(config) });
    const bucket = existing.ok ? await existing.json() : null;
    const allowedTypes = Array.isArray(bucket?.allowed_mime_types) ? bucket.allowed_mime_types : [];
    const hasSafeLimit = Number.isFinite(Number(bucket?.file_size_limit))
      && Number(bucket.file_size_limit) > 0
      && Number(bucket.file_size_limit) <= MAX_UPLOAD_BYTES;
    const hasSafeTypes = allowedTypes.length > 0 && allowedTypes.every((type) => ALLOWED_TYPES.has(type));
    if (bucket?.public === false && hasSafeLimit && hasSafeTypes) return;
  }
  const error = new Error('The private project media bucket could not be verified or created.');
  error.code = 'SUPABASE_STORAGE_BUCKET_UNAVAILABLE';
  throw error;
}

function objectUrl(config, storagePath) {
  const encodedPath = String(storagePath).split('/').map(encodeURIComponent).join('/');
  return `${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}/${encodedPath}`;
}

export async function storeProjectMedia(storagePath, bytes, mimeType, { replace = false } = {}) {
  if (!(bytes instanceof Buffer) || bytes.length < 1 || bytes.length > MAX_UPLOAD_BYTES) throw new Error('Project media size is invalid.');
  if (!ALLOWED_TYPES.has(mimeType)) throw new Error('Project media type is not supported.');
  const config = storageConfig();
  await ensurePrivateBucket(config);
  const response = await fetch(objectUrl(config, storagePath), {
    method: 'POST',
    headers: requestHeaders(config, { 'content-type': mimeType, 'x-upsert': replace ? 'true' : 'false' }),
    body: bytes,
  });
  if (!response.ok) {
    const error = new Error('Project media could not be saved to private Supabase Storage.');
    error.code = 'SUPABASE_STORAGE_WRITE_FAILED';
    throw error;
  }
  return { storagePath, sizeBytes: bytes.length };
}

export async function readProjectMedia(storagePath) {
  const config = storageConfig();
  const response = await fetch(objectUrl(config, storagePath), { headers: requestHeaders(config) });
  if (!response.ok) {
    const error = new Error('Project media could not be loaded from private Supabase Storage.');
    error.code = 'SUPABASE_STORAGE_READ_FAILED';
    throw error;
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function deleteProjectMedia(storagePath) {
  const config = storageConfig();
  const response = await fetch(`${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}`, {
    method: 'DELETE',
    headers: requestHeaders(config, { 'content-type': 'application/json' }),
    body: JSON.stringify({ prefixes: [storagePath] }),
  });
  if (!response.ok && response.status !== 404) {
    const error = new Error('Project media could not be removed from private Supabase Storage.');
    error.code = 'SUPABASE_STORAGE_DELETE_FAILED';
    throw error;
  }
}

function safeStorageId(value, label) {
  const id = String(value || '');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error(`${label} is invalid.`);
  return id;
}

function productStoragePath(businessId) {
  return `products/${safeStorageId(businessId, 'Business id')}`;
}

export async function listBusinessProductImages(businessId) {
  const config = storageConfig();
  const prefix = productStoragePath(businessId);
  const response = await fetch(`${config.baseUrl}/storage/v1/object/list/${encodeURIComponent(config.bucket)}`, {
    method: 'POST',
    headers: requestHeaders(config, { 'content-type': 'application/json' }),
    body: JSON.stringify({ prefix, limit: 1000, offset: 0, sortBy: { column: 'name', order: 'asc' } }),
  });
  if (!response.ok) throw Object.assign(new Error('Product images could not be listed from private storage.'), { code: 'PRODUCT_IMAGE_LIST_FAILED' });
  const files = await response.json();
  if (!Array.isArray(files)) throw new Error('Product image listing returned an invalid response.');
  return files.filter((file) => file && typeof file.name === 'string' && file.id).map((file) => {
    const match = file.name.match(/^(primary-)?([A-Za-z0-9_-]{1,128})-([0-9a-f-]{36})\.(jpg|png|webp)$/i);
    if (!match) return null;
    const mimeType = String(file.metadata?.mimetype || ({ jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[match[4].toLowerCase()]));
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return null;
    return { productId: match[2], fileName: file.name, mimeType, isPrimary: Boolean(match[1]), sizeBytes: Number(file.metadata?.size) || 0 };
  }).filter(Boolean).sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.fileName.localeCompare(b.fileName));
}

export async function storeBusinessProductImage(businessId, productId, bytes, mimeType, { primary = false } = {}) {
  const safeBusinessId = safeStorageId(businessId, 'Business id');
  const safeProductId = safeStorageId(productId, 'Product id');
  const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[mimeType];
  if (!extension || !(bytes instanceof Buffer) || bytes.length < 1 || bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error('Product image size or type is not supported.');
  }
  const fileName = `${primary ? 'primary-' : ''}${safeProductId}-${crypto.randomUUID()}.${extension}`;
  await storeProjectMedia(`${productStoragePath(safeBusinessId)}/${fileName}`, bytes, mimeType);
  if (primary) {
    const previousPrimary = (await listBusinessProductImages(safeBusinessId)).filter((image) => image.productId === safeProductId && image.isPrimary && image.fileName !== fileName);
    try { for (const image of previousPrimary) await deleteProjectMedia(`${productStoragePath(safeBusinessId)}/${image.fileName}`); }
    catch (error) { await deleteProjectMedia(`${productStoragePath(safeBusinessId)}/${fileName}`).catch(() => {}); throw error; }
  }
  return { productId: safeProductId, fileName, mimeType, sizeBytes: bytes.length };
}

export async function readBusinessProductImage(businessId, productId, fileName) {
  const safeBusinessId = safeStorageId(businessId, 'Business id');
  const safeProductId = safeStorageId(productId, 'Product id');
  const safeFileName = String(fileName || '');
  if (!new RegExp(`^(?:primary-)?${safeProductId}-[0-9a-f-]{36}\\.(?:jpg|png|webp)$`, 'i').test(safeFileName)) {
    throw new Error('Product image id is invalid.');
  }
  const bytes = await readProjectMedia(`${productStoragePath(safeBusinessId)}/${safeFileName}`);
  const extension = safeFileName.split('.').at(-1).toLowerCase();
  const mimeType = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[extension];
  return { productId: safeProductId, fileName: safeFileName, mimeType, sizeBytes: bytes.length, bytes };
}

export async function deleteBusinessProductImages(businessId, productId) {
  const safeBusinessId = safeStorageId(businessId, 'Business id');
  const safeProductId = safeStorageId(productId, 'Product id');
  const images = (await listBusinessProductImages(safeBusinessId)).filter((image) => image.productId === safeProductId);
  for (const image of images) await deleteProjectMedia(`${productStoragePath(safeBusinessId)}/${image.fileName}`);
  return images.length;
}

export async function deleteBusinessProductImage(businessId, productId, fileName) {
  const safeBusinessId = safeStorageId(businessId, 'Business id');
  const safeProductId = safeStorageId(productId, 'Product id');
  const safeFileName = String(fileName || '');
  if (!new RegExp(`^(?:primary-)?${safeProductId}-[0-9a-f-]{36}\\.(?:jpg|png|webp)$`, 'i').test(safeFileName)) return false;
  const images = await listBusinessProductImages(safeBusinessId);
  if (!images.some((entry) => entry.productId === safeProductId && entry.fileName === safeFileName)) return false;
  await deleteProjectMedia(`${productStoragePath(safeBusinessId)}/${safeFileName}`);
  return true;
}

const PRODUCT_VIDEO_MAX_BYTES = 8 * 1024 * 1024;
const PRODUCT_VIDEO_TYPES = new Set(['video/mp4']);

export async function listBusinessProductVideos(businessId) {
  const config = storageConfig();
  const prefix = productStoragePath(businessId);
  const response = await fetch(`${config.baseUrl}/storage/v1/object/list/${encodeURIComponent(config.bucket)}`, {
    method: 'POST',
    headers: requestHeaders(config, { 'content-type': 'application/json' }),
    body: JSON.stringify({ prefix, limit: 1000, offset: 0, sortBy: { column: 'name', order: 'asc' } }),
  });
  if (!response.ok) throw Object.assign(new Error('Product videos could not be listed from private storage.'), { code: 'PRODUCT_VIDEO_LIST_FAILED' });
  const files = await response.json();
  if (!Array.isArray(files)) throw new Error('Product video listing returned an invalid response.');
  return files.filter((file) => file && typeof file.name === 'string' && file.id).map((file) => {
    const match = file.name.match(/^([A-Za-z0-9_-]{1,128})-([0-9a-f-]{36})\.mp4$/i);
    if (!match) return null;
    const mimeType = String(file.metadata?.mimetype || 'video/mp4').toLowerCase();
    if (!PRODUCT_VIDEO_TYPES.has(mimeType)) return null;
    return { productId: match[1], fileName: file.name, mimeType, sizeBytes: Number(file.metadata?.size) || 0 };
  }).filter(Boolean);
}

export async function storeBusinessProductVideo(businessId, productId, bytes, mimeType) {
  const safeBusinessId = safeStorageId(businessId, 'Business id');
  const safeProductId = safeStorageId(productId, 'Product id');
  if (!PRODUCT_VIDEO_TYPES.has(mimeType) || !(bytes instanceof Buffer) || bytes.length < 12 || bytes.length > PRODUCT_VIDEO_MAX_BYTES) {
    throw new Error('Product video must be an MP4 file no larger than 8 MB.');
  }
  const fileName = `${safeProductId}-${crypto.randomUUID()}.mp4`;
  await storeProjectMedia(`${productStoragePath(safeBusinessId)}/${fileName}`, bytes, mimeType);
  return { productId: safeProductId, fileName, mimeType, sizeBytes: bytes.length };
}

export async function readBusinessProductVideo(businessId, productId, fileName) {
  const safeBusinessId = safeStorageId(businessId, 'Business id');
  const safeProductId = safeStorageId(productId, 'Product id');
  const safeFileName = String(fileName || '');
  if (!new RegExp(`^${safeProductId}-[0-9a-f-]{36}\\.mp4$`, 'i').test(safeFileName)) throw new Error('Product video id is invalid.');
  const videos = await listBusinessProductVideos(safeBusinessId);
  if (!videos.some((video) => video.productId === safeProductId && video.fileName === safeFileName)) return null;
  const bytes = await readProjectMedia(`${productStoragePath(safeBusinessId)}/${safeFileName}`);
  return { productId: safeProductId, fileName: safeFileName, mimeType: 'video/mp4', sizeBytes: bytes.length, bytes };
}

export async function deleteBusinessProductVideos(businessId, productId) {
  const safeBusinessId = safeStorageId(businessId, 'Business id');
  const safeProductId = safeStorageId(productId, 'Product id');
  const videos = (await listBusinessProductVideos(safeBusinessId)).filter((video) => video.productId === safeProductId);
  for (const video of videos) await deleteProjectMedia(`${productStoragePath(safeBusinessId)}/${video.fileName}`);
  return videos.length;
}

export async function deleteBusinessProductMedia(businessId) {
  const [images, videos] = await Promise.all([
    listBusinessProductImages(businessId),
    listBusinessProductVideos(businessId),
  ]);
  for (const object of [...images, ...videos]) {
    await deleteProjectMedia(`${productStoragePath(businessId)}/${object.fileName}`);
  }
  return { images: images.length, videos: videos.length };
}

export async function deleteBusinessProductVideo(businessId, productId, fileName) {
  const safeBusinessId = safeStorageId(businessId, 'Business id');
  const safeProductId = safeStorageId(productId, 'Product id');
  const safeFileName = String(fileName || '');
  if (!new RegExp(`^${safeProductId}-[0-9a-f-]{36}\\.mp4$`, 'i').test(safeFileName)) return false;
  const videos = await listBusinessProductVideos(safeBusinessId);
  if (!videos.some((video) => video.productId === safeProductId && video.fileName === safeFileName)) return false;
  await deleteProjectMedia(`${productStoragePath(safeBusinessId)}/${safeFileName}`);
  return true;
}

export function isAllowedProjectMediaType(mimeType) { return ALLOWED_TYPES.has(mimeType); }
