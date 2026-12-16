const day = (date) => (date ? date.toISOString().slice(0, 10) : '');

/** Fields that count towards completion. Sensitive optional fields are never required. */
const CHECKS = [
  ['Profile picture', (u) => u.photoUpdatedAt],
  ['Phone number', (u) => u.profile?.phone],
  ['City', (u) => u.profile?.city],
  ['Area / locality', (u) => u.profile?.area],
  ['University', (u) => u.academic?.university],
  ['School / faculty', (u) => u.academic?.school],
  ['Department', (u) => u.academic?.department],
  ['Degree / program', (u) => u.academic?.program],
  ['Current semester', (u) => u.academic?.semester],
  ['Academic year', (u) => u.academic?.academicYear],
  ['Section', (u) => u.academic?.section],
  ['Short biography', (u) => u.profile?.bio],
  ['Academic interests', (u) => u.profile?.interests?.length]
];

export function completion(user) {
  const missing = CHECKS.filter(([, has]) => !has(user)).map(([label]) => label);
  return { percent: Math.round(((CHECKS.length - missing.length) / CHECKS.length) * 100), missing };
}

/** The owner's own, complete profile. */
export function ownProfile(user) {
  const u = user.toObject ? user.toObject() : user;
  const p = u.profile || {};
  const a = u.academic || {};
  return {
    name: u.name,
    email: u.email,
    studentId: u.studentId || '',
    role: u.role,
    photoVersion: u.photoUpdatedAt ? u.photoUpdatedAt.getTime() : null,
    memberSince: u.createdAt,
    profile: {
      phone: p.phone || '', dateOfBirth: day(p.dateOfBirth), gender: p.gender || '', city: p.city || '',
      area: p.area || '', address: p.address || '', bio: p.bio || '', interests: p.interests || [], skills: p.skills || []
    },
    academic: {
      university: a.university || '', school: a.school || '', department: a.department || '', program: a.program || '',
      semester: a.semester ?? null, academicYear: a.academicYear || '', section: a.section || '',
      registrationNumber: a.registrationNumber || '', courses: a.courses || [], graduationYear: a.graduationYear ?? null
    },
    completion: completion(u)
  };
}
