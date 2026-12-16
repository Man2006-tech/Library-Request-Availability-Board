import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ProfilePhoto } from '../models/ProfilePhoto.js';
import { validateProfile } from '../validators/profile.js';
import { ownProfile } from '../services/profile.js';
import { ApiError, conflict, notFound } from '../services/errors.js';

export const get = (req, res) => res.json({ data: ownProfile(req.user) });

export async function update(req, res) {
  const set = validateProfile(req.body);
  const id = req.user._id;

  // changing the sign-in email needs the current password
  if (set.email !== req.user.email) {
    const account = await User.findById(id).select('+passwordHash');
    const password = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    if (!password || !(await bcrypt.compare(password, account.passwordHash))) {
      throw new ApiError(422, 'validation_failed', 'Please correct the highlighted fields.',
        { currentPassword: 'Enter your current password to change your email.' });
    }
  }
  const fields = {};
  if (await User.exists({ email: set.email, _id: { $ne: id } })) fields.email = 'That email is already registered.';
  if (await User.exists({ studentId: set.studentId, _id: { $ne: id } })) fields.studentId = 'That student ID is already registered.';
  if (Object.keys(fields).length) throw conflict('That email or student ID is already in use.', fields);

  const user = await User.findByIdAndUpdate(id, { $set: set }, { returnDocument: 'after', runValidators: true });
  res.json({ data: ownProfile(user) });
}

export async function getPhoto(req, res) {
  const photo = await ProfilePhoto.findOne({ user: req.user._id });
  if (!photo) throw notFound('Profile picture');
  res.set({ 'Content-Type': photo.contentType, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-cache' });
  res.send(Buffer.from(photo.data));
}

export async function savePhoto(req, res) {
  await ProfilePhoto.findOneAndUpdate({ user: req.user._id },
    { contentType: req.file.detectedType, data: req.file.buffer }, { upsert: true, runValidators: true });
  const user = await User.findByIdAndUpdate(req.user._id, { photoUpdatedAt: new Date() }, { returnDocument: 'after' });
  res.status(201).json({ data: ownProfile(user) });
}

export async function removePhoto(req, res) {
  await ProfilePhoto.deleteOne({ user: req.user._id });
  const user = await User.findByIdAndUpdate(req.user._id, { photoUpdatedAt: null }, { returnDocument: 'after' });
  res.json({ data: ownProfile(user) });
}
