/* =====================================================================
   Library Request & Availability Board
   Assignment 1 (client-side UI)  ->  Assignment 2 (PHP + Fetch)
   Idea #14: catalog search, hold queue, due dates, renewals,
             librarian processing.

   Vanilla JavaScript only. In Assignment 2 the data lives in a database
   behind real PHP JSON endpoints (api/*.php). This file talks to them with
   fetch() + async/await. The server decides everything that matters
   (sign-in, roles, queue order, renewal rules, validation); the browser
   only displays results and gives quick feedback.
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     1. CONSTANTS (variables)
        The library rules are sent by the server (api/auth.php) and
        replace these defaults as soon as the page has loaded.
  ------------------------------------------------------------------ */
  const API_BASE = 'api/';
  const PREF_KEY = 'lrab.prefs.v1';          // non-sensitive preference only (filters)
  const OLD_STATE_KEY = 'lrab.state.v1';     // Assignment 1 stored everything here; now removed
  const DAY_MS = 86400000;
  const SEARCH_DEBOUNCE = 300;               // wait after typing before searching (ms)

  let LOAN_DAYS = 14;
  let RENEW_DAYS = 7;
  let MAX_RENEWALS = 2;
  let MAX_ACTIVE = 3;
  let CATEGORIES = [
    'Algorithms', 'Artificial Intelligence', 'Databases', 'Mathematics',
    'Networking', 'Programming', 'Software Engineering', 'Systems', 'Web Development'
  ];
  const STATUS_LABEL = { available: 'Available', borrowed: 'Borrowed', reserved: 'Reserved' };

  /* An error that carries the HTTP status code (and field errors) from the server. */
  class ApiError extends Error {
    constructor(status, message, extra = {}) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = extra.code || '';
      this.fields = extra.fields || {};
    }
  }

  /* ------------------------------------------------------------------
     2. SMALL HELPERS (dates, DOM)
  ------------------------------------------------------------------ */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function startOfDay(value) {
    const d = new Date(value);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  function dayDiff(iso) {
    return Math.round((startOfDay(iso) - startOfDay(new Date())) / DAY_MS);
  }
  function isOverdue(iso) { return new Date(iso) < new Date(); }
  function addDays(iso, days) {
    const d = new Date(iso);
    d.setDate(d.getDate() + days);
    return d.toISOString();
  }
  function formatDate(value) {
    // "2026-11-27" (date only) is shown as that calendar day in every time zone
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
    const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function relativeDue(iso) {
    const diff = dayDiff(iso);
    if (isOverdue(iso)) return diff < 0 ? `${-diff} day${diff === -1 ? '' : 's'} overdue` : 'overdue';
    if (diff === 0) return 'due today';
    if (diff === 1) return 'due tomorrow';
    return `${diff} days left`;
  }
  function toInputDate(value) {
    const d = new Date(value);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
  }

  /* Tiny hyperscript helper: builds DOM safely (textContent, never innerHTML).
     This is the browser-side output encoding: user text can never become HTML. */
  function h(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return node;
  }

  /* ------------------------------------------------------------------
     3. STATE (a cache of what the server last told us - NOT the source
        of truth). The database is the source of truth.
  ------------------------------------------------------------------ */
  const store = {
    user: null,          // { id, name, email, studentId, role } from the PHP session
    csrf: '',            // CSRF token for state-changing requests
    demoReset: true,
    stats: null,
    loans: [],           // student: my active loans
    queues: [],          // hold queues
    myRequests: [],      // student: my request history
    requestable: [],     // student: books I can request or queue for
    pending: [],         // librarian: pending requests
    processed: [],       // librarian: recently processed requests
    inventory: [],       // librarian: catalogue records
    activeLoans: []      // librarian: all active loans
  };

  const isStudent = () => Boolean(store.user && store.user.role === 'student');
  const isLibrarian = () => Boolean(store.user && store.user.role === 'librarian');
  const currentUser = () => store.user;

  /* Non-sensitive preference kept in the browser: the last category/availability filter. */
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (err) { return {}; }
  }
  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        category: $('#categoryFilter').value,
        availability: $('#availabilityFilter').value
      }));
    } catch (err) { /* storage unavailable: ignore */ }
  }

  /* ------------------------------------------------------------------
     4. FETCH CLIENT (real HTTP requests to the PHP API)
  ------------------------------------------------------------------ */
  const httpLog = [];
  let inFlight = 0;

  function setNetworkStatus() {
    $('#netStatus').hidden = inFlight === 0;
    document.body.setAttribute('aria-busy', inFlight > 0 ? 'true' : 'false');
  }

  function logHttp(method, path, status, ms) {
    httpLog.unshift({ method, path, status, ms });
    if (httpLog.length > 8) httpLog.pop();
    renderHttpLog();
  }

  function friendlyHttpMessage(status) {
    if (status === 404 || status === 405) {
      return 'The PHP API was not found. Start the app with the PHP server (see the README) instead of opening the file or a static server.';
    }
    if (status === 401) return 'Please sign in to continue.';
    if (status === 403) return 'You are not allowed to do that.';
    if (status >= 500) return 'Something went wrong on the server. Please try again.';
    return `The server returned an unexpected response (HTTP ${status}).`;
  }

  /* One function for every call:  const data = await request('GET', 'books', { query: {...} }) */
  async function request(method, endpoint, { query, body } = {}, allowRetry = true) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    const qs = params.toString();
    const path = `${API_BASE}${endpoint}.php` + (qs ? '?' + qs : '');

    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') headers['X-CSRF-Token'] = store.csrf || '';

    const started = performance.now();
    inFlight++;
    setNetworkStatus();

    let response = null;
    let payload = null;
    try {
      response = await fetch(path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const text = await response.text();
      try { payload = text ? JSON.parse(text) : null; } catch (parseError) { payload = null; }
    } catch (networkError) {
      inFlight--;
      setNetworkStatus();
      logHttp(method, path, 0, Math.round(performance.now() - started));
      throw new ApiError(0, 'Cannot reach the server. Check that the PHP server is running and try again.');
    }

    inFlight--;
    setNetworkStatus();
    logHttp(method, path, response.status, Math.round(performance.now() - started));

    if (response.ok && payload && payload.data !== undefined) return payload.data;

    const info = payload && payload.error ? payload.error : null;

    // Token missing/expired: fetch a fresh one and try once more.
    if (info && info.code === 'csrf_invalid' && allowRetry) {
      await loadSession();
      return request(method, endpoint, { query, body }, false);
    }

    const message = info && info.message ? info.message : friendlyHttpMessage(response.status);
    const error = new ApiError(response.status, message, { code: info ? info.code : '', fields: info ? info.fields : {} });

    // Session ended (timeout/sign-out elsewhere): ask the user to sign in again.
    if (response.status === 401 && endpoint !== 'auth') handleSessionEnded();
    throw error;
  }

  /* The API: one small function per endpoint (see api/*.php). */
  const api = {
    session: () => request('GET', 'auth'),
    login: (email, password) => request('POST', 'auth', { body: { email, password } }),
    signup: (data) => request('POST', 'signup', { body: data }),
    logout: () => request('DELETE', 'auth'),
    stats: () => request('GET', 'dashboard'),

    /* GET api/books.php?q=&category=&status=   (Search API) */
    searchBooks: ({ q = '', category = '', availability = '' } = {}) =>
      request('GET', 'books', { query: { q: q.trim(), category, status: availability } }),
    requestableBooks: () => request('GET', 'books', { query: { requestable: '1' } }),
    allBooks: () => request('GET', 'books'),

    myLoans: () => request('GET', 'loans'),
    queues: () => request('GET', 'queue'),
    requests: (status, limit) => request('GET', 'requests', { query: { status, limit } }),

    requestBook: (bookId, { pickup = '', note = '' } = {}) =>
      request('POST', 'requests', { body: { bookId, pickup, note } }),
    cancelRequest: (id) => request('DELETE', 'requests', { query: { id } }),
    joinQueue: (bookId) => request('POST', 'queue', { body: { bookId } }),
    leaveQueue: (bookId) => request('DELETE', 'queue', { query: { bookId } }),
    removeFromQueue: (bookId, userId) => request('DELETE', 'queue', { query: { bookId, userId } }),
    renew: (loanId) => request('POST', 'loans', { body: { action: 'renew', loanId } }),
    returnBook: (loanId) => request('POST', 'loans', { body: { action: 'return', loanId } }),

    approve: (requestId) => request('POST', 'librarian', { body: { action: 'approve', requestId } }),
    reject: (requestId, reason) => request('POST', 'librarian', { body: { action: 'reject', requestId, reason } }),
    resetDemo: () => request('POST', 'librarian', { body: { action: 'reset' } }),

    addBook: (data) => request('POST', 'books', { body: data }),
    updateBook: (id, data) => request('PUT', 'books', { query: { id }, body: data }),
    deleteBook: (id) => request('DELETE', 'books', { query: { id } }),
    saveProfile: (data) => request('PUT', 'profile', { body: data })
  };

  /* ------------------------------------------------------------------
     5. SESSION (real sign-in handled by PHP)
  ------------------------------------------------------------------ */
  function applySession(data) {
    store.user = data.user || null;
    store.csrf = data.csrfToken || '';
    store.demoReset = data.demoReset !== false;
    if (data.rules) {
      LOAN_DAYS = data.rules.loanDays;
      RENEW_DAYS = data.rules.renewDays;
      MAX_RENEWALS = data.rules.maxRenewals;
      MAX_ACTIVE = data.rules.maxActive;
      if (Array.isArray(data.rules.categories)) CATEGORIES = data.rules.categories;
      fillCategories();
      $$('[data-const="loan"]').forEach((el) => { el.textContent = LOAN_DAYS; });
      $$('[data-const="renew"]').forEach((el) => { el.textContent = MAX_RENEWALS; });
    }
  }
  async function loadSession() {
    const data = await api.session();
    applySession(data);
    return data;
  }

  function handleSessionEnded() {
    if (!store.user) return;
    store.user = null;
    applyRole();
    openLogin({ mandatory: true, message: 'Your session has ended. Please sign in again.' });
  }

  async function afterLogin() {
    applyRole();
    removeServerBanner();
    renderProfile();
    route();
    await Promise.all([refreshAll(), runSearch()]);
  }

  async function signOut(button) {
    button.disabled = true;
    try { await api.logout(); } catch (err) { /* even if it fails, reload to a clean state */ }
    location.replace(location.pathname);      // clears everything held in memory
  }

  /* ------------------------------------------------------------------
     6. UI FEEDBACK: toast, validation, action wrapper, states
  ------------------------------------------------------------------ */
  let toastTimer = null;
  function toast(message, kind = 'info') {
    const box = $('#toast');
    box.textContent = message;
    box.className = 'toast ' + kind;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 4500);
  }

  function validateField(field) {
    const errorBox = document.getElementById(field.id + '-error');
    if (!errorBox) return true;
    // Extra rules the browser does not apply on its own (whitespace-only, minlength on scripted values)
    field.setCustomValidity('');
    const isPassword = Boolean(field.dataset && field.dataset.password);
    const isText = !isPassword && (field.tagName === 'TEXTAREA' || ['text', 'search'].includes(field.type));
    if (isText) {
      const trimmed = field.value.trim();
      if (field.required && trimmed === '') field.setCustomValidity('required');
      else if (field.minLength > 0 && trimmed !== '' && trimmed.length < field.minLength) field.setCustomValidity('short');
    } else if (field.id === 'signupConfirm' && field.value !== '') {
      const pw = $('#signupPassword');
      if (pw && field.value !== pw.value) field.setCustomValidity('mismatch');
    }
    const valid = field.checkValidity();
    errorBox.textContent = valid ? '' : friendlyMessage(field);
    if (valid) field.removeAttribute('aria-invalid'); else field.setAttribute('aria-invalid', 'true');
    return valid;
  }
  function friendlyMessage(field) {
    const v = field.validity;
    if (v.customError) {
      if (field.validationMessage === 'mismatch') return 'Passwords do not match.';
      return field.validationMessage === 'short'
        ? `Please enter at least ${field.minLength} characters.`
        : 'This field is required.';
    }
    if (v.valueMissing) return 'This field is required.';
    if (v.tooShort) return `Please enter at least ${field.minLength} characters.`;
    if (v.typeMismatch && field.type === 'email') return 'Please enter a valid email address, e.g. name@university.edu.';
    if (v.patternMismatch) return field.title || 'Please match the requested format.';
    if (v.rangeUnderflow) return 'That date is in the past.';
    if (v.rangeOverflow) return 'Please choose a date within the next 7 days.';
    if (v.badInput) return 'Please enter a valid value.';
    return field.validationMessage;
  }
  function validateForm(form) {
    let firstInvalid = null;
    $$('input, select, textarea', form).forEach((field) => {
      if (!validateField(field) && !firstInvalid) firstInvalid = field;
    });
    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }
  function liveValidate(form) {
    form.addEventListener('input', (e) => {
      if (e.target.getAttribute('aria-invalid') === 'true') validateField(e.target);
    });
    form.addEventListener('change', (e) => {
      if (e.target.getAttribute('aria-invalid') === 'true') validateField(e.target);
    });
  }

  /* Show validation errors that came back from the SERVER (HTTP 422) next to the fields.
     fieldMap: { serverFieldName: 'inputId' } */
  function showFieldErrors(fieldMap, fields) {
    let first = null;
    for (const [name, message] of Object.entries(fields || {})) {
      const id = fieldMap[name];
      const input = id ? document.getElementById(id) : null;
      const box = id ? document.getElementById(id + '-error') : null;
      if (!input || !box) continue;
      box.textContent = message;
      input.setAttribute('aria-invalid', 'true');
      if (!first) first = input;
    }
    if (first) first.focus();
  }

  const REQUEST_FIELDS = { bookId: 'reqBook', pickup: 'reqPickup', note: 'reqNote' };
  const PROFILE_FIELDS = { name: 'profName', studentId: 'profId', email: 'profEmail' };
  const SIGNUP_FIELDS = {
    name: 'signupName',
    studentId: 'signupStudentId',
    email: 'signupEmail',
    password: 'signupPassword',
    confirmPassword: 'signupConfirm'
  };
  const BOOK_FIELDS = { title: 'bookTitle', author: 'bookAuthor', category: 'bookCategory' };
  const REJECT_FIELDS = { reason: 'rejectReason' };

  /* Loading / error / empty building blocks */
  function loadingBlock(text = 'Loading…') {
    return h('p', { class: 'empty-inline state-loading', role: 'status' },
      h('span', { class: 'spinner', 'aria-hidden': 'true' }), text);
  }
  function errorBlock(error, retry) {
    return h('div', { class: 'empty-inline state-error', role: 'alert' },
      h('p', null, error.message || 'Something went wrong.'),
      retry ? h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: retry }, 'Try again') : null);
  }

  /* Runs an API call from a button: disables it, shows the result, reloads data.
     Buttons inside static forms are restored afterwards; card/table buttons are
     rebuilt by the render functions. */
  async function act(button, task, successMessage, { fieldMap } = {}) {
    const original = button ? button.textContent : '';
    const staticButton = Boolean(button && button.closest('form'));
    if (button) { button.disabled = true; button.textContent = 'Working…'; }
    const restore = () => {
      if (button && button.isConnected) { button.disabled = false; button.textContent = original; }
    };
    try {
      const result = await task();
      toast(typeof successMessage === 'function' ? successMessage(result) : successMessage, 'success');
      await Promise.all([refreshAll(), runSearch({ quiet: true })]);
      if (staticButton) restore();
      return result;
    } catch (err) {
      if (err.status !== 401) toast(err.message || 'Something went wrong.', 'error');
      if (fieldMap && err.fields) showFieldErrors(fieldMap, err.fields);
      restore();
      // The data may have changed under us (someone else took the book, etc.): reload it.
      if (err.status === 404 || err.status === 409) {
        refreshAll();
        runSearch({ quiet: true });
      }
      return null;
    }
  }

  /* ------------------------------------------------------------------
     7. DATA LOADING (each section loads from the API and shows
        loading / error states)
  ------------------------------------------------------------------ */
  async function loadInto(wrapSelector, fetcher, assign, render) {
    const wrap = wrapSelector ? $(wrapSelector) : null;
    if (wrap && !wrap.children.length) wrap.replaceChildren(loadingBlock());
    try {
      assign(await fetcher());
      render();
    } catch (err) {
      if (err.status === 401) return;
      if (wrap) wrap.replaceChildren(errorBlock(err, () => loadInto(wrapSelector, fetcher, assign, render)));
    }
  }

  async function refreshAll() {
    if (!store.user) return;
    const jobs = [
      loadInto(null, api.stats, (d) => { store.stats = d.stats; }, renderDashboard)
    ];
    if (isStudent()) {
      jobs.push(
        loadInto('#borrowedWrap', api.myLoans, (d) => { store.loans = d.loans; }, renderBorrowed),
        loadInto('#queueWrap', api.queues, (d) => { store.queues = d.queues; }, renderQueues),
        loadInto('#historyWrap', () => api.requests('all', 50), (d) => { store.myRequests = d.requests; }, renderHistory),
        loadInto(null, api.requestableBooks, (d) => { store.requestable = d.books; }, renderRequestForm)
      );
    } else {
      jobs.push(
        loadInto('#pendingWrap', () => api.requests('pending', 100), (d) => { store.pending = d.requests; }, renderPending),
        loadInto('#processedWrap', () => api.requests('processed', 6), (d) => { store.processed = d.requests; }, renderProcessed),
        loadInto('#activeLoansWrap', api.myLoans, (d) => { store.activeLoans = d.loans; }, renderActiveLoans),
        loadInto('#libQueueWrap', api.queues, (d) => { store.queues = d.queues; }, renderLibQueues),
        loadInto('#inventoryWrap', api.allBooks, (d) => { store.inventory = d.books; }, renderInventory)
      );
    }
    await Promise.all(jobs);
  }

  /* ------------------------------------------------------------------
     8. RENDERING
  ------------------------------------------------------------------ */
  function statusBadge(status) {
    return h('span', { class: 'badge badge-' + status }, STATUS_LABEL[status] || status);
  }
  function requestBadge(status) {
    return h('span', { class: 'badge badge-' + status }, status.charAt(0).toUpperCase() + status.slice(1));
  }
  function emptyInline(text) { return h('p', { class: 'empty-inline' }, text); }
  function td(label, ...kids) { return h('td', { 'data-label': label }, h('div', { class: 'cell' }, ...kids)); }
  function table(captionText, headings, rows) {
    return h('table', null,
      h('caption', { class: 'visually-hidden' }, captionText),
      h('thead', null, h('tr', null, headings.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', null, rows));
  }

  /* ---- Dashboard ---- */
  function renderDashboard() {
    const s = store.stats;
    if (!s) return;
    $('#stat-total').textContent = s.total;
    $('#stat-available').textContent = s.available;
    $('#stat-borrowed').textContent = s.borrowed;
    $('#stat-reserved').textContent = s.reserved;
    $('#stat-pending').textContent = s.pending;
    $('#stat-waiting').textContent = s.waiting;
    ['available', 'borrowed', 'reserved'].forEach((key) => {
      $('#seg-' + key).style.width = s.total ? (s[key] / s.total * 100) + '%' : '0%';
    });
    $('#availBar').setAttribute('aria-label',
      `Availability: ${s.available} available, ${s.borrowed} borrowed, ${s.reserved} reserved out of ${s.total} books`);
  }

  /* ---- Catalogue cards ---- */
  function bookInfo(book) {
    const lines = [];
    if (book.status === 'available') {
      lines.push(h('p', null, 'Ready to request.'));
    } else if (book.status === 'borrowed') {
      if (book.mine) {
        lines.push(h('p', null, h('strong', null, 'You have this book.')));
      }
      lines.push(h('p', null, 'Due back: ', h('strong', null, formatDate(book.dueAt)), ` (${relativeDue(book.dueAt)})`));
    } else {
      lines.push(h('p', null, book.reservedForMe
        ? 'Reserved for you - awaiting librarian approval.'
        : 'Held for another student - awaiting librarian approval.'));
    }
    if (book.queueLength > 0) {
      lines.push(h('p', null, `${book.queueLength} student${book.queueLength === 1 ? '' : 's'} waiting.`,
        book.myQueuePosition ? h('strong', null, ` Your position: #${book.myQueuePosition}.`) : null));
    }
    return h('div', { class: 'book-info' }, lines);
  }

  function bookActions(book) {
    if (isLibrarian()) {
      return [h('p', { class: 'card-note' }, 'Librarian view. Switch to the Student role to place requests.')];
    }
    if (book.mine) {
      const reason = book.renewBlockReason;
      return [
        reason
          ? h('p', { class: 'card-note' }, 'Cannot renew: ' + reason)
          : h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: (e) => doRenew(e.currentTarget, book) }, 'Renew +' + RENEW_DAYS + ' days'),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: (e) => doReturn(e.currentTarget, book) }, 'Return book')
      ];
    }
    if (book.reservedForMe) {
      return [h('p', { class: 'card-note' }, 'Your request is pending approval. See My Requests.')];
    }
    if (book.status === 'available') {
      return [h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: (e) => doRequest(e.currentTarget, book) }, 'Request this book')];
    }
    if (book.myQueuePosition > 0) {
      return [h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: (e) => doLeaveQueue(e.currentTarget, book) }, 'Leave hold queue')];
    }
    return [h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: (e) => doJoinQueue(e.currentTarget, book) }, 'Join hold queue')];
  }

  function bookCard(book) {
    return h('li', { class: 'book-card status-' + book.status },
      h('div', { class: 'book-top' }, h('span', { class: 'tag' }, book.category), statusBadge(book.status)),
      h('h2', { class: 'book-title' }, book.title),
      h('p', { class: 'book-author' }, 'by ' + book.author),
      h('p', { class: 'book-id' }, 'ID: ' + book.code),
      bookInfo(book),
      h('div', { class: 'card-actions' }, bookActions(book)));
  }

  function renderBooks(books, total) {
    const grid = $('#bookGrid');
    grid.replaceChildren(...books.map(bookCard));
    const empty = books.length === 0;
    $('#emptyState').hidden = !empty;
    $('#resultsStatus').textContent = empty
      ? 'No books found.'
      : `Showing ${books.length} of ${total} book${total === 1 ? '' : 's'}.`;
  }

  /* ---- Search (debounced, guards against out-of-order responses) ---- */
  let searchSeq = 0;
  let debounceTimer = null;

  function readFilters() {
    return {
      q: $('#searchInput').value,
      category: $('#categoryFilter').value,
      availability: $('#availabilityFilter').value
    };
  }
  async function runSearch({ quiet = false } = {}) {
    if (!store.user) return;
    const input = $('#searchInput');
    if (!validateField(input)) return;                 // invalid input: do not search
    const seq = ++searchSeq;
    const grid = $('#bookGrid');
    if (!quiet) {
      grid.setAttribute('aria-busy', 'true');
      $('#resultsStatus').textContent = 'Searching…';
    }
    try {
      const data = await api.searchBooks(readFilters());
      if (seq !== searchSeq) return;                   // a newer search started: ignore this one
      renderBooks(data.books, data.total);
    } catch (err) {
      if (seq === searchSeq) {
        $('#resultsStatus').textContent = 'Search failed. Please try again.';
        if (err.fields && err.fields.q) {
          $('#searchInput-error').textContent = err.fields.q;
          input.setAttribute('aria-invalid', 'true');
        } else if (err.status !== 401) {
          toast(err.message, 'error');
        }
      }
    } finally {
      if (seq === searchSeq) grid.setAttribute('aria-busy', 'false');
    }
  }
  function clearFilters() {
    $('#searchForm').reset();            // fires the form's "reset" event (handled in init)
  }

  /* ---- My Requests (student) ---- */
  function renderBorrowed() {
    const loans = store.loans;
    const wrap = $('#borrowedWrap');
    if (loans.length === 0) {
      wrap.replaceChildren(emptyInline('You have no borrowed books right now. Browse the catalogue to request one.'));
      return;
    }
    const rows = loans.map((loan) => {
      const reason = loan.renewBlockReason;
      const book = { title: loan.title, loanId: loan.id };
      return h('tr', null,
        td('Book', h('strong', null, loan.title), h('br'), h('span', { class: 'muted small' }, loan.code + ' · ' + loan.author)),
        td('Due date', formatDate(loan.dueAt)),
        td('Status', h('span', { class: 'badge ' + (loan.overdue ? 'badge-overdue' : 'badge-approved') }, relativeDue(loan.dueAt))),
        td('Renewals', `${loan.renewals} / ${loan.maxRenewals}`),
        td('Actions', h('div', { class: 'actions' },
          reason
            ? h('span', { class: 'muted small' }, reason)
            : h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: (e) => doRenew(e.currentTarget, book) }, 'Renew +' + RENEW_DAYS + ' days'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: (e) => doReturn(e.currentTarget, book) }, 'Return'))));
    });
    wrap.replaceChildren(table('My borrowed books', ['Book', 'Due date', 'Status', 'Renewals', 'Actions'], rows));
  }

  function renderQueues() {
    const wrap = $('#queueWrap');
    const queued = [...store.queues];
    if (queued.length === 0) {
      wrap.replaceChildren(emptyInline('There are no hold queues right now.'));
      return;
    }
    queued.sort((a, b) => (b.myPosition > 0) - (a.myPosition > 0) || a.title.localeCompare(b.title));
    const items = queued.map((queue) => {
      const myPos = queue.myPosition;
      let eta = 'Awaiting librarian decision on the current request.';
      if (queue.status === 'borrowed') {
        const readyBy = addDays(queue.dueAt, (Math.max(myPos, 1) - 1) * LOAN_DAYS);
        eta = myPos
          ? `Estimated ready after ${formatDate(readyBy)} (if returned on time).`
          : `Current loan due back ${formatDate(queue.dueAt)}.`;
      }
      const book = { id: queue.bookId, title: queue.title };
      return h('li', { class: 'queue-item' + (myPos ? ' mine' : '') },
        h('div', { class: 'queue-head' },
          h('h3', null, queue.title),
          statusBadge(queue.status)),
        h('p', { class: 'muted small' }, `${queue.code} · ${queue.queueLength} waiting · ${eta}`),
        h('ol', { class: 'queue-people', 'aria-label': 'Queue order, first to last' },
          queue.entries.map((entry) => h('li', { class: entry.isMe ? 'you' : null },
            entry.isMe ? `You (position #${entry.position})` : 'Another student'))),
        myPos
          ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: (e) => doLeaveQueue(e.currentTarget, book) }, 'Leave this queue')
          : null);
    });
    wrap.replaceChildren(h('ul', { class: 'queue-list' }, items));
  }

  function renderHistory() {
    const mine = store.myRequests;
    const wrap = $('#historyWrap');
    if (mine.length === 0) {
      wrap.replaceChildren(emptyInline('You have not made any requests yet.'));
      return;
    }
    const rows = mine.map((req) =>
      h('tr', null,
        td('Request', req.code),
        td('Book', req.bookTitle),
        td('Date', formatDate(req.createdAt)),
        td('Status', requestBadge(req.status), req.reason ? h('div', { class: 'muted small' }, 'Reason: ' + req.reason) : null),
        td('Action', req.status === 'pending'
          ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: (e) => doCancel(e.currentTarget, req) }, 'Cancel')
          : '–')));
    wrap.replaceChildren(table('My requests', ['Request', 'Book', 'Date', 'Status', 'Action'], rows));
  }

  function renderRequestForm() {
    const select = $('#reqBook');
    const previous = select.value;
    const options = [h('option', { value: '' }, 'Choose a book')];
    store.requestable.forEach((b) => {
      const label = b.status === 'available' ? 'available' : `${b.status} - join hold queue`;
      options.push(h('option', { value: String(b.id) }, `${b.title} (${label})`));
    });
    select.replaceChildren(...options);
    if ([...select.options].some((o) => o.value === previous)) select.value = previous;
  }

  function renderProfile() {
    const me = currentUser();
    if (!me) return;
    $('#whoName').textContent = me.name;
    if (isStudent() && !$('#profileForm').contains(document.activeElement)) {
      $('#profName').value = me.name;
      $('#profId').value = me.studentId;
      $('#profEmail').value = me.email;
    }
  }

  /* ---- Librarian panel ---- */
  let editingBookId = null;

  function renderPending() {
    const pending = store.pending;
    $('#pendingCount').textContent = pending.length;
    const wrap = $('#pendingWrap');
    if (pending.length === 0) {
      wrap.replaceChildren(emptyInline('No pending requests. Nice work!'));
      return;
    }
    const rows = pending.map((req) =>
      h('tr', null,
        td('Request', req.code),
        td('Book', h('strong', null, req.bookTitle), h('br'), h('span', { class: 'muted small' }, req.bookCode)),
        td('Student', `${req.studentName}${req.studentId ? ' (' + req.studentId + ')' : ''}`),
        td('Requested', formatDate(req.createdAt)),
        td('Pick-up / note', (req.pickup ? 'Pick-up ' + formatDate(req.pickup) : 'No date') + (req.note ? ' – ' + req.note : '')),
        td('Actions', h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'btn btn-ok btn-sm', onclick: (e) => doApprove(e.currentTarget, req) }, 'Approve'),
          h('button', { type: 'button', class: 'btn btn-danger btn-sm', onclick: () => openRejectDialog(req) }, 'Reject')))));
    wrap.replaceChildren(table('Pending requests', ['Request', 'Book', 'Student', 'Requested', 'Pick-up / note', 'Actions'], rows));
  }

  function renderProcessed() {
    const done = store.processed;
    const wrap = $('#processedWrap');
    if (done.length === 0) {
      wrap.replaceChildren(emptyInline('Nothing processed yet in this session.'));
      return;
    }
    const rows = done.map((req) =>
      h('tr', null,
        td('Request', req.code),
        td('Book', req.bookTitle),
        td('Student', req.studentName),
        td('Outcome', requestBadge(req.status), req.reason ? h('div', { class: 'muted small' }, req.reason) : null),
        td('Processed', formatDate(req.resolvedAt))));
    wrap.replaceChildren(table('Recently processed requests', ['Request', 'Book', 'Student', 'Outcome', 'Processed'], rows));
  }

  function renderInventory() {
    const books = [...store.inventory].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    const rows = books.map((book) =>
      h('tr', null,
        td('ID', book.code),
        td('Title', h('strong', null, book.title), h('br'), h('span', { class: 'muted small' }, book.author + ' · ' + book.category)),
        td('Status', statusBadge(book.status)),
        td('Actions', h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => startEdit(book) }, 'Edit'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: (e) => doDelete(e.currentTarget, book) }, 'Delete')))));
    $('#inventoryWrap').replaceChildren(table('Catalogue records', ['ID', 'Title', 'Status', 'Actions'], rows));
  }

  /* Assignment 2 additions for librarians: process returns, manage hold queues */
  function renderActiveLoans() {
    const wrap = $('#activeLoansWrap');
    if (store.activeLoans.length === 0) {
      wrap.replaceChildren(emptyInline('No books are on loan right now.'));
      return;
    }
    const rows = store.activeLoans.map((loan) =>
      h('tr', null,
        td('Book', h('strong', null, loan.title), h('br'), h('span', { class: 'muted small' }, loan.code)),
        td('Student', `${loan.studentName}${loan.studentId ? ' (' + loan.studentId + ')' : ''}`),
        td('Due date', formatDate(loan.dueAt)),
        td('Status', h('span', { class: 'badge ' + (loan.overdue ? 'badge-overdue' : 'badge-approved') }, relativeDue(loan.dueAt))),
        td('Actions', h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: (e) => doReturn(e.currentTarget, { title: loan.title, loanId: loan.id }) }, 'Process return')))));
    wrap.replaceChildren(table('Active loans', ['Book', 'Student', 'Due date', 'Status', 'Actions'], rows));
  }

  function renderLibQueues() {
    const wrap = $('#libQueueWrap');
    if (store.queues.length === 0) {
      wrap.replaceChildren(emptyInline('There are no hold queues right now.'));
      return;
    }
    const items = store.queues.map((queue) =>
      h('li', { class: 'queue-item' },
        h('div', { class: 'queue-head' }, h('h3', null, queue.title), statusBadge(queue.status)),
        h('p', { class: 'muted small' }, `${queue.code} · ${queue.queueLength} waiting`),
        h('ol', { class: 'queue-people', 'aria-label': 'Queue order, first to last' },
          queue.entries.map((entry) => h('li', null,
            `${entry.name}${entry.studentId ? ' (' + entry.studentId + ')' : ''} `,
            h('button', {
              type: 'button', class: 'btn btn-ghost btn-sm',
              onclick: (e) => doRemoveFromQueue(e.currentTarget, queue, entry)
            }, 'Remove'))))));
    wrap.replaceChildren(h('ul', { class: 'queue-list' }, items));
  }

  function startEdit(book) {
    editingBookId = book.id;
    $('#bookTitle').value = book.title;
    $('#bookAuthor').value = book.author;
    $('#bookCategory').value = book.category;
    $('#bookform-title').textContent = 'Edit book ' + book.code;
    $('#bookSubmit').textContent = 'Save changes';
    $('#bookCancel').hidden = false;
    $$('#bookForm .error').forEach((e) => { e.textContent = ''; });
    $$('#bookForm [aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid'));
    $('#bookTitle').focus();
    $('#bookForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function stopEdit() {
    editingBookId = null;
    $('#bookForm').reset();
    $('#bookform-title').textContent = 'Add a book';
    $('#bookSubmit').textContent = 'Add book';
    $('#bookCancel').hidden = true;
    $$('#bookForm .error').forEach((e) => { e.textContent = ''; });
    $$('#bookForm [aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid'));
  }

  /* ---- HTTP log (now shows the REAL requests sent to the PHP server) ---- */
  function renderHttpLog() {
    const list = $('#httpLog');
    list.replaceChildren(...httpLog.map((entry) =>
      h('li', null,
        h('span', { class: 'm' }, entry.method),
        h('span', { class: 'p' }, entry.path),
        h('span', { class: entry.status > 0 && entry.status < 400 ? 's-ok' : 's-err' }, String(entry.status)),
        h('span', { class: 't' }, entry.ms + ' ms'))));
    $('#httpLogEmpty').hidden = httpLog.length > 0;
  }

  function fillCategories() {
    ['#categoryFilter', '#bookCategory'].forEach((selector) => {
      const select = $(selector);
      const keep = select.value;
      while (select.options.length > 1) select.remove(1);
      CATEGORIES.forEach((c) => select.append(h('option', { value: c }, c)));
      if (CATEGORIES.includes(keep)) select.value = keep;
    });
  }

  /* ---- Server-down banner (shown when the PHP API cannot be reached) ---- */
  function showServerBanner(error) {
    removeServerBanner();
    const banner = h('div', { class: 'container', id: 'serverBanner' },
      h('div', { class: 'empty', role: 'alert' },
        h('h2', null, 'Cannot load the library data'),
        h('p', null, error.message),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: startSession }, 'Try again')));
    $('#main').prepend(banner);
  }
  function removeServerBanner() {
    const banner = $('#serverBanner');
    if (banner) banner.remove();
  }

  /* ------------------------------------------------------------------
     9. ACTIONS (event handlers -> real API calls)
  ------------------------------------------------------------------ */
  const doRequest = (btn, book) => act(btn, () => api.requestBook(book.id, {}),
    () => `Request sent for "${book.title}". A librarian will review it.`);
  const doJoinQueue = (btn, book) => act(btn, () => api.joinQueue(book.id),
    (r) => `You joined the queue for "${book.title}" at position #${r.position}.`);
  const doLeaveQueue = (btn, book) => act(btn, () => api.leaveQueue(book.id),
    () => `You left the queue for "${book.title}".`);
  const doRenew = (btn, book) => act(btn, () => api.renew(book.loanId),
    (r) => `Renewed. "${book.title}" is now due ${formatDate(r.loan.dueAt)}.`);
  const doReturn = (btn, book) => act(btn, () => api.returnBook(book.loanId),
    () => `"${book.title}" returned. Thank you!`);
  const doCancel = (btn, req) => act(btn, () => api.cancelRequest(req.id),
    () => `Request ${req.code} cancelled.`);
  const doApprove = (btn, req) => act(btn, () => api.approve(req.id),
    (r) => `Approved. "${r.book.title}" is due ${formatDate(r.book.dueAt)}.`);
  const doRemoveFromQueue = (btn, queue, entry) => act(btn, () => api.removeFromQueue(queue.bookId, entry.userId),
    () => `${entry.name} was removed from the queue for "${queue.title}".`);
  const doDelete = (btn, book) => {
    if (!window.confirm(`Delete "${book.title}" (${book.code})? This cannot be undone.`)) return;
    if (editingBookId === book.id) stopEdit();
    act(btn, () => api.deleteBook(book.id), () => `"${book.title}" was deleted.`);
  };

  /* Reject dialog */
  let rejectTarget = null;
  function openRejectDialog(req) {
    const dialog = $('#rejectDialog');
    rejectTarget = req;
    $('#rejectSummary').textContent = `${req.code}: "${req.bookTitle}" requested by ${req.studentName}.`;
    $('#rejectReason').value = '';
    $('#rejectReason-error').textContent = '';
    $('#rejectReason').removeAttribute('aria-invalid');
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    $('#rejectReason').focus();
  }
  function closeRejectDialog() {
    const dialog = $('#rejectDialog');
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
    rejectTarget = null;
  }

  /* ------------------------------------------------------------------
     10. SIGN-IN & SIGN-UP DIALOG (built here so index.html stays as in Assignment 1)
  ------------------------------------------------------------------ */
  let loginMandatory = true;
  let authMode = 'signin';

  function fieldRow(id, label, inputProps, hintText = '') {
    return h('div', { class: 'field' },
      h('label', { for: id }, label + ' ', h('span', { class: 'req', 'aria-hidden': 'true' }, '*')),
      h('input', Object.assign({ id, required: true, 'aria-describedby': hintText ? `${id}-hint ${id}-error` : `${id}-error` }, inputProps)),
      hintText ? h('span', { id: id + '-hint', class: 'hint' }, hintText) : null,
      h('span', { id: id + '-error', class: 'error', 'aria-live': 'polite' }));
  }

  function passwordFieldRow(id, label, inputProps, hintText = '') {
    const input = h('input', Object.assign({
      id,
      type: 'password',
      required: true,
      'data-password': '1',
      'aria-describedby': hintText ? `${id}-hint ${id}-error` : `${id}-error`
    }, inputProps));
    const toggle = h('button', {
      type: 'button',
      class: 'btn btn-ghost btn-sm pw-toggle',
      'aria-pressed': 'false',
      'aria-label': `Show ${label.toLowerCase()}`,
      onclick: () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        toggle.textContent = show ? 'Hide' : 'Show';
        toggle.setAttribute('aria-pressed', String(show));
        toggle.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} ${label.toLowerCase()}`);
      }
    }, 'Show');
    return h('div', { class: 'field' },
      h('label', { for: id }, label + ' ', h('span', { class: 'req', 'aria-hidden': 'true' }, '*')),
      h('div', { class: 'password-wrap' }, input, toggle),
      hintText ? h('span', { id: id + '-hint', class: 'hint' }, hintText) : null,
      h('span', { id: id + '-error', class: 'error', 'aria-live': 'polite' }));
  }

  function resetPasswordToggles(dialog) {
    $$('.pw-toggle', dialog).forEach((btn) => {
      const wrap = btn.closest('.password-wrap');
      const input = wrap ? $('input', wrap) : null;
      const label = wrap ? wrap.previousElementSibling : null;
      const name = label ? label.textContent.replace(/\s*\*\s*$/, '').trim().toLowerCase() : 'password';
      if (input) input.type = 'password';
      btn.textContent = 'Show';
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', `Show ${name}`);
    });
  }

  function clearAuthErrors(dialog) {
    $('#loginError').textContent = '';
    $$('.error', dialog).forEach((el) => { if (el.id !== 'loginError') el.textContent = ''; });
    $$('[aria-invalid]', dialog).forEach((el) => el.removeAttribute('aria-invalid'));
  }

  function setAuthMode(mode, { focus = true } = {}) {
    const dialog = $('#loginDialog');
    authMode = mode === 'signup' ? 'signup' : 'signin';
    const isSignUp = authMode === 'signup';
    $('#loginForm').hidden = isSignUp;
    $('#signupForm').hidden = !isSignUp;
    $('#tabSignIn').setAttribute('aria-selected', String(!isSignUp));
    $('#tabSignUp').setAttribute('aria-selected', String(isSignUp));
    $('#loginTitle').textContent = isSignUp ? 'Create student account' : 'Sign in';
    if (isSignUp) {
      $('#loginIntro').textContent = 'Register a student account to browse, request books, and join hold queues.';
    } else if (!$('#authTabs').hidden) {
      $('#loginIntro').textContent = 'Use your library account to continue.';
    }
    clearAuthErrors(dialog);
    if (focus) {
      const target = isSignUp ? $('#signupName') : $('#loginEmail');
      if (target) target.focus();
    }
  }

  function buildLoginDialog() {
    const dialog = h('dialog', { id: 'loginDialog', 'aria-labelledby': 'loginTitle' },
      h('div', { id: 'authTabs', class: 'auth-tabs', role: 'tablist', 'aria-label': 'Account access' },
        h('button', {
          type: 'button', id: 'tabSignIn', class: 'auth-tab', role: 'tab', 'aria-selected': 'true',
          onclick: () => setAuthMode('signin')
        }, 'Sign in'),
        h('button', {
          type: 'button', id: 'tabSignUp', class: 'auth-tab', role: 'tab', 'aria-selected': 'false',
          onclick: () => setAuthMode('signup')
        }, 'Create account')),
      h('h2', { id: 'loginTitle' }, 'Sign in'),
      h('p', { class: 'muted', id: 'loginIntro' }, 'Use your library account to continue.'),
      h('p', { class: 'error', id: 'loginError', role: 'alert' }),
      h('form', { id: 'loginForm', novalidate: true },
        fieldRow('loginEmail', 'Email', { name: 'email', type: 'email', autocomplete: 'username', maxlength: '120' }),
        passwordFieldRow('loginPassword', 'Password', { name: 'password', autocomplete: 'current-password', maxlength: '200' }),
        h('p', { class: 'hint' }, 'Demo accounts are listed in the README.'),
        h('div', { class: 'form-actions' },
          h('button', { type: 'submit', class: 'btn btn-primary', id: 'loginSubmit' }, 'Sign in'),
          h('button', { type: 'button', class: 'btn btn-ghost', id: 'loginCancel' }, 'Cancel'))),
      h('form', { id: 'signupForm', novalidate: true, hidden: true },
        fieldRow('signupName', 'Full name', { name: 'name', type: 'text', autocomplete: 'name', minlength: '3', maxlength: '50' }),
        fieldRow('signupStudentId', 'Student ID', {
          name: 'studentId', type: 'text', autocomplete: 'off',
          pattern: '[A-Za-z]{2,6}-[0-9]{3,6}',
          title: 'Letters, a hyphen, then digits - for example CS-12345'
        }, 'Format: letters-digits, e.g. CS-12345'),
        fieldRow('signupEmail', 'University email', { name: 'email', type: 'email', autocomplete: 'email', maxlength: '120' }),
        passwordFieldRow('signupPassword', 'Password', { name: 'password', autocomplete: 'new-password', minlength: '8', maxlength: '200' }, 'At least 8 characters.'),
        passwordFieldRow('signupConfirm', 'Confirm password', { name: 'confirmPassword', autocomplete: 'new-password', minlength: '8', maxlength: '200' }),
        h('div', { class: 'form-actions' },
          h('button', { type: 'submit', class: 'btn btn-primary', id: 'signupSubmit' }, 'Create account'),
          h('button', { type: 'button', class: 'btn btn-ghost', id: 'signupCancel' }, 'Cancel'))));
    document.body.append(dialog);

    // Escape closes a dialog by default; a required sign-in must not be dismissable.
    dialog.addEventListener('cancel', (e) => { if (loginMandatory) e.preventDefault(); });

    const loginForm = $('#loginForm');
    liveValidate(loginForm);
    $('#loginCancel').addEventListener('click', closeLogin);
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      $('#loginError').textContent = '';
      if (!validateForm(loginForm)) return;
      const button = $('#loginSubmit');
      button.disabled = true;
      button.textContent = 'Signing in…';
      try {
        const data = await api.login($('#loginEmail').value.trim(), $('#loginPassword').value);
        applySession(data);
        loginForm.reset();
        resetPasswordToggles(dialog);
        closeLogin();
        toast(`Signed in as ${store.user.name}.`, 'success');
        await afterLogin();
      } catch (err) {
        $('#loginError').textContent = err.message;
        showFieldErrors({ email: 'loginEmail', password: 'loginPassword' }, err.fields);
        $('#loginPassword').value = '';
      } finally {
        button.disabled = false;
        button.textContent = 'Sign in';
      }
    });

    const signupForm = $('#signupForm');
    liveValidate(signupForm);
    $('#signupPassword').addEventListener('input', () => {
      const confirm = $('#signupConfirm');
      if (confirm.value !== '' || confirm.getAttribute('aria-invalid') === 'true') validateField(confirm);
    });
    $('#signupCancel').addEventListener('click', closeLogin);
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      $('#loginError').textContent = '';
      if (!validateForm(signupForm)) return;
      const button = $('#signupSubmit');
      button.disabled = true;
      button.textContent = 'Creating account…';
      try {
        const data = await api.signup({
          name: $('#signupName').value.trim(),
          studentId: $('#signupStudentId').value.trim(),
          email: $('#signupEmail').value.trim(),
          password: $('#signupPassword').value,
          confirmPassword: $('#signupConfirm').value
        });
        applySession(data);
        signupForm.reset();
        resetPasswordToggles(dialog);
        closeLogin();
        toast(`Account created. Welcome, ${store.user.name}!`, 'success');
        await afterLogin();
      } catch (err) {
        $('#loginError').textContent = err.message;
        showFieldErrors(SIGNUP_FIELDS, err.fields);
      } finally {
        button.disabled = false;
        button.textContent = 'Create account';
      }
    });
  }

  function openLogin({ mandatory = true, role = '', message = '', mode = 'signin' } = {}) {
    const dialog = $('#loginDialog');
    loginMandatory = mandatory;
    const librarianOnly = role === 'librarian';
    $('#authTabs').hidden = librarianOnly;
    setAuthMode(librarianOnly ? 'signin' : mode, { focus: false });
    $('#loginTitle').textContent = role ? `Sign in as ${role}` : (authMode === 'signup' ? 'Create student account' : 'Sign in');
    $('#loginIntro').textContent = message || (authMode === 'signup'
      ? 'Register a student account to browse, request books, and join hold queues.'
      : 'Use your library account to continue.');
    $('#loginCancel').hidden = mandatory;
    $('#signupCancel').hidden = mandatory;
    resetPasswordToggles(dialog);
    clearAuthErrors(dialog);
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    }
    (authMode === 'signup' ? $('#signupName') : $('#loginEmail')).focus();
  }
  function closeLogin() {
    const dialog = $('#loginDialog');
    loginMandatory = false;
    resetPasswordToggles(dialog);
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
    applyRole();
  }

  /* ------------------------------------------------------------------
     11. ROLES (real roles come from the PHP session) + ROUTING
  ------------------------------------------------------------------ */
  function applyRole() {
    const role = store.user ? store.user.role : null;
    $('#roleSelect').value = role || 'student';
    $$('[data-role-only]').forEach((el) => { el.hidden = el.dataset.roleOnly !== role; });
    const out = $('#signOut');
    if (out) {
      out.hidden = !role;
      if (store.user) out.setAttribute('aria-label', `Sign out ${store.user.name}`);
    }
  }

  const ROUTES = ['home', 'browse', 'requests', 'librarian'];
  const ROUTE_ROLE = { requests: 'student', librarian: 'librarian' };
  let firstRoute = true;

  function route() {
    let name = (location.hash || '#home').slice(1);
    if (!ROUTES.includes(name)) name = 'home';
    const needed = ROUTE_ROLE[name];
    const role = store.user ? store.user.role : null;
    if (needed && needed !== role) {
      if (store.user) toast(`That page is only available to the ${needed} role.`, 'error');
      name = 'home';
      history.replaceState(null, '', '#home');
    }
    ROUTES.forEach((r) => { $('#view-' + r).hidden = r !== name; });
    $$('[data-route]').forEach((a) => {
      if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const titles = { home: 'Home', browse: 'Browse Books', requests: 'My Requests', librarian: 'Librarian' };
    document.title = `${titles[name]} - Library Request & Availability Board`;
    closeMenu();
    if (!firstRoute) { window.scrollTo(0, 0); $('#main').focus(); }
    firstRoute = false;
  }

  function closeMenu() {
    $('#primaryNav').classList.remove('open');
    $('#navToggle').setAttribute('aria-expanded', 'false');
  }

  /* Extra librarian panels (returns + hold queues), added without touching index.html */
  function buildLibrarianPanels() {
    const container = $('#view-librarian .container');
    const formsBlock = $('#view-librarian .two-col-forms');
    const loans = h('section', { class: 'panel', 'aria-labelledby': 'activeLoans-title' },
      h('h2', { id: 'activeLoans-title' }, 'Active loans'),
      h('p', { class: 'muted small' }, 'Books currently on loan. Process a return here; the first student in the hold queue is then served automatically.'),
      h('div', { class: 'table-wrap', id: 'activeLoansWrap' }));
    const queues = h('section', { class: 'panel', 'aria-labelledby': 'libQueue-title' },
      h('h2', { id: 'libQueue-title' }, 'Hold queues'),
      h('p', { class: 'muted small' }, 'First in, first out. Remove a student from a queue if they no longer need the book.'),
      h('div', { id: 'libQueueWrap' }));
    container.insertBefore(loans, formsBlock);
    container.insertBefore(queues, formsBlock);
  }

  function buildSignOutButton() {
    const button = h('button', {
      type: 'button', id: 'signOut', class: 'btn btn-ghost-light btn-sm', hidden: true,
      onclick: (e) => signOut(e.currentTarget)
    }, 'Sign out');
    $('.role-switch').append(button);
  }

  /* ------------------------------------------------------------------
     12. INITIALISATION + EVENT WIRING
  ------------------------------------------------------------------ */
  async function startSession() {
    try {
      await loadSession();
    } catch (err) {
      showServerBanner(err);
      return;
    }
    removeServerBanner();
    if (store.user) await afterLogin();
    else openLogin({ mandatory: true });
  }

  function init() {
    // Assignment 1 kept all data in localStorage; the database replaces it.
    try { localStorage.removeItem(OLD_STATE_KEY); } catch (err) { /* ignore */ }

    fillCategories();
    const prefs = loadPrefs();
    if (CATEGORIES.includes(prefs.category)) $('#categoryFilter').value = prefs.category;
    if (['available', 'borrowed', 'reserved'].includes(prefs.availability)) $('#availabilityFilter').value = prefs.availability;

    $('#reqPickup').min = toInputDate(new Date());
    $('#reqPickup').max = toInputDate(addDays(new Date().toISOString(), 7));
    $('#reqPickup').value = toInputDate(addDays(new Date().toISOString(), 1));

    buildLoginDialog();
    buildSignOutButton();
    buildLibrarianPanels();

    // navigation
    $('#navToggle').addEventListener('click', () => {
      const open = $('#primaryNav').classList.toggle('open');
      $('#navToggle').setAttribute('aria-expanded', String(open));
    });
    window.addEventListener('hashchange', route);

    // Role dropdown: switching roles means signing in as a different account.
    // (The role itself always comes from the server session, not from this dropdown.)
    $('#roleSelect').addEventListener('change', (e) => {
      const wanted = e.target.value === 'librarian' ? 'librarian' : 'student';
      e.target.value = store.user ? store.user.role : 'student';
      if (store.user && wanted === store.user.role) return;
      openLogin({ mandatory: false, role: wanted, message: `Please sign in with a ${wanted} account.` });
    });

    // search
    const searchForm = $('#searchForm');
    searchForm.addEventListener('submit', (e) => { e.preventDefault(); runSearch(); });
    $('#searchInput').addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(runSearch, SEARCH_DEBOUNCE);
    });
    $('#categoryFilter').addEventListener('change', () => { savePrefs(); runSearch(); });
    $('#availabilityFilter').addEventListener('change', () => { savePrefs(); runSearch(); });
    searchForm.addEventListener('reset', () => {
      // wait one tick so the browser has restored the default field values
      setTimeout(() => {
        $('#searchInput-error').textContent = '';
        $('#searchInput').removeAttribute('aria-invalid');
        savePrefs();
        runSearch();
      }, 0);
    });
    $('#emptyClear').addEventListener('click', clearFilters);

    // request form
    const requestForm = $('#requestForm');
    liveValidate(requestForm);
    $('#reqNote').addEventListener('input', (e) => { $('#reqNoteCount').textContent = e.target.value.length; });
    requestForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateForm(requestForm)) return;
      const book = store.requestable.find((b) => String(b.id) === $('#reqBook').value);
      if (!book) { toast('Please choose a book.', 'error'); return; }
      const submit = $('button[type="submit"]', requestForm);
      const pickup = $('#reqPickup').value;
      const note = $('#reqNote').value.trim();
      const done = book.status === 'available'
        ? await act(submit, () => api.requestBook(book.id, { pickup, note }), () => `Request sent for "${book.title}".`, { fieldMap: REQUEST_FIELDS })
        : await act(submit, () => api.joinQueue(book.id), (r) => `You joined the queue for "${book.title}" at position #${r.position}.`, { fieldMap: REQUEST_FIELDS });
      if (done) {
        requestForm.reset();
        $('#reqPickup').value = toInputDate(addDays(new Date().toISOString(), 1));
        $('#reqNoteCount').textContent = '0';
      }
    });

    // profile form
    const profileForm = $('#profileForm');
    liveValidate(profileForm);
    profileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateForm(profileForm)) return;
      const data = { name: $('#profName').value, studentId: $('#profId').value, email: $('#profEmail').value };
      const saved = await act($('button[type="submit"]', profileForm), () => api.saveProfile(data), 'Your details were saved.', { fieldMap: PROFILE_FIELDS });
      if (saved) { store.user = saved.user; renderProfile(); }
    });

    // book form (librarian create / update)
    const bookForm = $('#bookForm');
    liveValidate(bookForm);
    bookForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateForm(bookForm)) return;
      const data = { title: $('#bookTitle').value, author: $('#bookAuthor').value, category: $('#bookCategory').value };
      const submit = $('#bookSubmit');
      const editing = editingBookId;
      const result = editing
        ? await act(submit, () => api.updateBook(editing, data), (r) => `Updated ${r.book.code}.`, { fieldMap: BOOK_FIELDS })
        : await act(submit, () => api.addBook(data), (r) => `Added "${r.book.title}" as ${r.book.code}.`, { fieldMap: BOOK_FIELDS });
      if (result) stopEdit();
    });
    $('#bookCancel').addEventListener('click', stopEdit);

    // reject dialog
    const rejectForm = $('#rejectForm');
    liveValidate(rejectForm);
    rejectForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateForm(rejectForm) || !rejectTarget) return;
      const req = rejectTarget;
      const reason = $('#rejectReason').value;
      const button = $('#rejectConfirm');
      const ok = await act(button, () => api.reject(req.id, reason), () => `Request ${req.code} rejected.`, { fieldMap: REJECT_FIELDS });
      if (ok) closeRejectDialog();
    });
    $('#rejectCancel').addEventListener('click', closeRejectDialog);

    // reset sample data (the server only allows this for a librarian)
    $('#resetData').addEventListener('click', async () => {
      if (!window.confirm('Reset all sample data and your changes?')) return;
      try {
        await api.resetDemo();
        httpLog.length = 0;
        renderHttpLog();
        stopEdit();
        await loadSession();
        applyRole();
        renderProfile();
        await Promise.all([refreshAll(), runSearch()]);
        toast('Sample data was reset.', 'success');
      } catch (err) {
        if (err.status !== 401) toast(err.message, 'error');
      }
    });

    applyRole();
    renderHttpLog();
    route();
    startSession();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
