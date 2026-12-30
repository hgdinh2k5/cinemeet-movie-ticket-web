import 'dotenv/config';
import mongoose from 'mongoose';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Only repair the known seed record whose title does not match its poster.
// Keep its ID so existing showtimes, favorites and tickets remain linked.
const oldTitle = 'Chị Dâu';
const posterFingerprint = /\/8cdWjvZQUExUUTzyp4t6EDMubfO_tk2idq\.webp(?:\?.*)?$/;
const oldDescription = 'Câu chuyện kịch tính xoay quanh những mâu thuẫn gia đình và bí mật ẩn giấu trong ngày giỗ lớn.';
const newDescription = 'Deadpool và Wolverine cùng bước vào một chuyến phiêu lưu đầy hành động và những màn đối đáp hài hước.';

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  const collection = mongoose.connection.collection('movies');
  const records = await collection.find({ title: oldTitle, images: posterFingerprint }).toArray();
  if (records.length > 1) throw new Error('Ambiguous seed record');
  if (!process.argv.includes('--apply')) {
    console.log(JSON.stringify({ matchingRecords: records.length, correctedTitle: 'Deadpool & Wolverine', applied: false }));
  } else if (!records.length) {
    console.log(JSON.stringify({ matchingRecords: 0, modifiedRecords: 0 }));
  } else {
    const record = records[0];
    const backupDir = fileURLToPath(new URL('../../../.git/local-backups/', import.meta.url));
    await mkdir(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(backupDir, `movie-title-${stamp}.json`);
    const changes = { title: 'Deadpool & Wolverine', englishTitle: 'Deadpool & Wolverine' };
    if (record.description === oldDescription) changes.description = newDescription;
    await writeFile(backupFile, JSON.stringify({ collection: 'movies', record, changes }, null, 2), { flag: 'wx' });
    const result = await collection.updateOne({ _id: record._id, title: oldTitle, images: record.images, englishTitle: record.englishTitle, description: record.description }, { $set: changes });
    if (result.matchedCount !== 1) throw new Error('Record changed while repairing');
    console.log(JSON.stringify({ matchedRecords: result.matchedCount, modifiedRecords: result.modifiedCount, correctedTitle: changes.title, backupCreated: true }));
  }
} catch {
  console.error('Không thể sửa bản ghi phim. Chưa xác nhận thay đổi; kiểm tra kết nối và bản ghi trước khi chạy lại.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
