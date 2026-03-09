import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { s3, BUCKET } from '../config/storage';
import fs from 'fs';
import path from 'path';

export async function uploadFile(localPath: string, storageKey: string): Promise<void> {
  const body = fs.createReadStream(localPath);
  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: storageKey,
    Body: body,
  }));
}

export async function uploadBuffer(buffer: Buffer, storageKey: string, contentType = 'application/octet-stream'): Promise<void> {
  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: storageKey,
    Body: buffer,
    ContentType: contentType,
  }));
}

export async function getPresignedUrl(storageKey: string, expiresInSeconds = 604800): Promise<string> {
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: storageKey });
  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds });
}

export async function deleteFile(storageKey: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: storageKey }));
}

export function detectArtifactType(filename: string): 'SCREENSHOT' | 'VIDEO' | 'TRACE' | 'LOG' {
  const ext = path.extname(filename).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return 'SCREENSHOT';
  if (['.webm', '.mp4'].includes(ext)) return 'VIDEO';
  if (ext === '.zip' || filename.includes('trace')) return 'TRACE';
  return 'LOG';
}
