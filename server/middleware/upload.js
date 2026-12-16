import multer from 'multer';
import { MAX_PHOTO_BYTES } from '../config/constants.js';
import { ApiError } from '../services/errors.js';

const parser = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0 } }).single('photo');

/** Decide the type from the file's first bytes, never from its name or header. */
export function detectImage(buffer) {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export function photoUpload(req, res, next) {
  parser(req, res, (err) => {
    if (err) {
      return next(new ApiError(422, 'invalid_file',
        err.code === 'LIMIT_FILE_SIZE' ? 'The picture must be 2 MB or smaller.' : 'Upload one image file in the "photo" field.'));
    }
    const type = req.file && detectImage(req.file.buffer);
    if (!type) return next(new ApiError(422, 'invalid_file', 'Choose a JPG, PNG or WEBP image.'));
    req.file.detectedType = type;
    next();
  });
}
