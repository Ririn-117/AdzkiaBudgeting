import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { env } from '../config/env.js';

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function createDiskStorage(subFolder) {
  return multer.diskStorage({
    destination(_req, _file, cb) {
      const target = path.join(env.uploadDir, subFolder);
      ensureDir(target);
      cb(null, target);
    },
    filename(_req, file, cb) {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safeName}`);
    },
  });
}

export const uploadPdf = multer({
  storage: createDiskStorage('documents'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      return cb(null, true);
    }
    cb(Object.assign(new Error('Hanya berkas PDF yang diterima (maks. 10 MB).'), { status: 400 }));
  },
});

// Deteksi format Excel dari magic bytes: .xlsx = ZIP (PK), .xls = OLE2 (D0 CF 11 E0).
// Mencegah file teks/format lain yang hanya mengganti ekstensi .xlsx diterima.
export function isExcelBuffer(buf) {
  if (!buf || buf.length < 4) return false;
  if (buf[0] === 0x50 && buf[1] === 0x4b) return true; // PK zip
  return buf.length >= 8 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
}

export const uploadExcel = multer({
  storage: createDiskStorage('imports'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (/\.(xlsx|xls|pdf)$/i.test(file.originalname)) {
      return cb(null, true);
    }
    cb(Object.assign(new Error('Format berkas harus Excel (.xlsx, .xls) atau PDF (.pdf) (maks. 10 MB).'), { status: 400 }));
  },
});

export const uploadEvidence = multer({
  storage: createDiskStorage('lpj'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (/\.(pdf|png|jpe?g)$/i.test(file.originalname)) {
      return cb(null, true);
    }
    cb(Object.assign(new Error('Berkas bukti harus berupa PDF, PNG, atau JPG (maks. 10 MB).'), { status: 400 }));
  },
});

export const uploadImage = multer({
  storage: createDiskStorage('profiles'),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (file.mimetype.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.originalname)) {
      return cb(null, true);
    }
    cb(Object.assign(new Error('Berkas harus berupa gambar (PNG/JPG/WEBP, maks. 2 MB).'), { status: 400 }));
  },
});

export const uploadLpjEvidence = multer({
  storage: createDiskStorage('lpj'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (/\.(pdf|png|jpe?g|webp)$/i.test(file.originalname) && ['application/pdf','image/png','image/jpeg','image/webp'].includes(file.mimetype)) {
      return cb(null, true);
    }
    cb(Object.assign(new Error('Berkas bukti harus berupa PDF, PNG, JPG, atau WebP (maks. 10 MB).'), { status: 400 }));
  },
});

