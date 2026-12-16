/** Shows the cover image, or a generated cover in the library colours. */
export default function BookCover({ book }) {
  if (book.coverUrl) return <img className="cover" src={book.coverUrl} alt={`Cover of ${book.title}`} loading="lazy" referrerPolicy="no-referrer" />;
  const tone = [...book.code].reduce((n, c) => n + c.charCodeAt(0), 0) % 3;
  return (
    <div className={`cover cover-${tone}`} aria-hidden="true">
      <span className="cover-title">{book.title}</span>
      <span className="cover-author">{book.author}</span>
    </div>
  );
}
