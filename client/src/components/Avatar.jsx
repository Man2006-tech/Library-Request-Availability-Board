import { photoUrl } from '../services/api.js';
import { initials } from '../utils/format.js';

/** The student's picture, or a default avatar made from their initials. */
export default function Avatar({ user, size = 40, src }) {
  const image = src || (user?.photoVersion ? photoUrl(user.photoVersion) : null);
  const style = { width: size, height: size, fontSize: size * 0.38 };
  return image
    ? <img className="avatar" src={image} alt={`${user?.name || 'Student'} profile`} style={style} />
    : <span className="avatar avatar-default" style={style} aria-hidden="true">{initials(user?.name)}</span>;
}
