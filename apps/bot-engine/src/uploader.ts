import * as Minio from 'minio';
import * as fs from 'fs';
import * as path from 'path';

const minioClient = new Minio.Client({
    endPoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT || '9000'),
    useSSL: false,
    accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
});

const BUCKET_NAME = process.env.MINIO_BUCKET || 'recordings';

async function ensureBucket(): Promise<void> {
    const exists = await minioClient.bucketExists(BUCKET_NAME);
    if (!exists) {
        await minioClient.makeBucket(BUCKET_NAME);
        console.log(`[Uploader] Created bucket: ${BUCKET_NAME}`);
    }
}

export async function uploadToMinio(filePath: string, recordingId: string): Promise<string> {
    await ensureBucket();

    const fileName = path.basename(filePath);
    const objectName = `${recordingId}/${fileName}`;

    console.log(`[Uploader] Uploading ${filePath} to ${BUCKET_NAME}/${objectName}`);

    const fileStream = fs.createReadStream(filePath);
    const stats = fs.statSync(filePath);

    await minioClient.putObject(BUCKET_NAME, objectName, fileStream, stats.size, {
        'Content-Type': 'audio/mpeg',
    });

    // Generate presigned URL (valid for 7 days)
    const presignedUrl = await minioClient.presignedGetObject(BUCKET_NAME, objectName, 7 * 24 * 60 * 60);

    console.log(`[Uploader] Upload complete: ${presignedUrl}`);

    // Clean up local file
    fs.unlinkSync(filePath);

    return presignedUrl;
}

export async function getPresignedUrl(objectName: string): Promise<string> {
    return minioClient.presignedGetObject(BUCKET_NAME, objectName, 7 * 24 * 60 * 60);
}
