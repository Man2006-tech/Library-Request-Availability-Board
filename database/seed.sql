-- =====================================================================
-- Seed data: the Assignment 1 sample records, now stored in the database.
-- Running this file again resets the demo data (children are deleted first).
--
-- Demo accounts (invented, for demonstration only):
--   Students   : demo.student@example.edu, aisha@example.edu, bilal@example.edu,
--                sara@example.edu            password  Student@123
--   Librarian  : staff@example.edu           password  Library@123
-- Passwords are stored as password_hash() (bcrypt) values, never as plain text.
--
-- Due dates are relative to "now" so the demo always looks current
-- ('+5 hours' converts UTC to Asia/Karachi before the date is taken;
--  18:59 UTC = 23:59 Karachi, i.e. the end of the due day).
-- =====================================================================

DELETE FROM login_attempts;
DELETE FROM hold_queue;
DELETE FROM loans;
DELETE FROM requests;
DELETE FROM books;
DELETE FROM users;
DELETE FROM sqlite_sequence;

-- ---------------------------------------------------------------- users
INSERT INTO users (id, name, student_id, email, password_hash, role) VALUES
 (1, 'Demo Student',  'CS-10001', 'demo.student@example.edu', '$2y$10$V1XleeaNOEgyMDSMSYPxkOFNdJAkja/vGPEgnAkEb.zRlazyCW5qe', 'student'),
 (2, 'Aisha Khan',    'CS-10002', 'aisha@example.edu',        '$2y$10$sZ2iZXbYdqTWXadQSmchPuhPup05RcXx4ysQ8eH/0AYKGsDpUUfPm', 'student'),
 (3, 'Bilal Ahmed',   'EE-10003', 'bilal@example.edu',        '$2y$10$qFiuQHxPPLRstoEM4URJB.pEfu8pug0VKoO3poD5e8EfFsamag96G', 'student'),
 (4, 'Sara Malik',    'SE-10004', 'sara@example.edu',         '$2y$10$XxBqP37/kqncPODgMAsScOpKGqW2NtJFjdrFsVH9SB2mMNcoPM2sy', 'student'),
 (5, 'Library Staff', NULL,       'staff@example.edu',        '$2y$10$pTZxd2dyCFBjig/Po6HRAe30r7YjqCFoF41XNzq.AdRFJ3aylH4ru', 'librarian');

-- ---------------------------------------------------------------- books (B101 - B110)
INSERT INTO books (id, code, title, author, category, status) VALUES
 (1,  'B101', 'Clean Code',                                'Robert C. Martin',     'Software Engineering',    'available'),
 (2,  'B102', 'JavaScript Basics',                         'David Flanagan',       'Programming',             'borrowed'),
 (3,  'B103', 'Database Systems',                          'Ramez Elmasri',        'Databases',               'available'),
 (4,  'B104', 'Operating Systems',                         'Abraham Silberschatz', 'Systems',                 'borrowed'),
 (5,  'B105', 'Web Development',                           'Jon Duckett',          'Web Development',         'reserved'),
 (6,  'B106', 'Computer Networks',                         'Andrew Tanenbaum',     'Networking',              'available'),
 (7,  'B107', 'Introduction to Algorithms',                'Thomas Cormen',        'Algorithms',              'borrowed'),
 (8,  'B108', 'Discrete Mathematics',                      'Kenneth Rosen',        'Mathematics',             'borrowed'),
 (9,  'B109', 'Software Engineering',                      'Ian Sommerville',      'Software Engineering',    'available'),
 (10, 'B110', 'Artificial Intelligence: A Modern Approach','Stuart Russell',       'Artificial Intelligence', 'reserved');

-- ---------------------------------------------------------------- active loans
INSERT INTO loans (book_id, user_id, borrowed_at, due_at, renewals) VALUES
 (2, 2, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-8 days'),  strftime('%Y-%m-%dT18:59:00Z', 'now', '+5 hours', '+6 days'), 0),   -- B102 Aisha, due in 6 days
 (4, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-11 days'), strftime('%Y-%m-%dT18:59:00Z', 'now', '+5 hours', '+3 days'), 0),   -- B104 Demo Student, due in 3 days
 (7, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-30 days'), strftime('%Y-%m-%dT18:59:00Z', 'now', '+5 hours', '-2 days'), 1),   -- B107 Demo Student, 2 days OVERDUE
 (8, 4, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-5 days'),  strftime('%Y-%m-%dT18:59:00Z', 'now', '+5 hours', '+9 days'), 0);   -- B108 Sara, due in 9 days

-- ---------------------------------------------------------------- pending requests (R001, R002)
INSERT INTO requests (id, book_id, user_id, status, pickup_date, note, created_at) VALUES
 (1, 5,  3, 'pending', strftime('%Y-%m-%d', 'now', '+5 hours', '+1 days'), 'Needed for the web design course.', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 days')),
 (2, 10, 4, 'pending', strftime('%Y-%m-%d', 'now', '+5 hours', '+2 days'), '',                                  strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));

-- ---------------------------------------------------------------- hold queues (FIFO: lowest id first)
INSERT INTO hold_queue (book_id, user_id, joined_at) VALUES
 (2, 3, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-3 days')),   -- B102: Bilal
 (5, 4, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-2 days')),   -- B105: Sara
 (8, 2, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-2 days')),   -- B108: Aisha (position 1)
 (8, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 days'));   -- B108: Demo Student (position 2)
