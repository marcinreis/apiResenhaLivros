const $ = (selector) => document.querySelector(selector);
const state = {
  token: sessionStorage.getItem('margem.token'),
  user: readStoredUser(),
  reviews: [],
  selectedBook: null,
  selectedBookReviews: [],
  selectedBookSummary: null,
  editingReview: null,
  rating: 0,
  authMode: 'login',
  searchController: null,
};

function readStoredUser() {
  try { return JSON.parse(sessionStorage.getItem('margem.user') || 'null'); }
  catch { return null; }
}

function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined && text !== null) item.textContent = String(text);
  return item;
}

function safeImageUrl(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url, window.location.origin);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (parsed.protocol === 'http:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') parsed.protocol = 'https:';
    return parsed.href;
  } catch { return null; }
}

function cover(book) {
  const imageUrl = safeImageUrl(book?.capaUrl);
  if (!imageUrl) return node('div', 'book-cover-fallback', book?.titulo || 'Capa indisponível');
  const image = node('img', 'book-cover');
  image.src = imageUrl;
  image.alt = `Capa de ${book.titulo || 'livro'}`;
  image.loading = 'lazy';
  image.onerror = () => image.replaceWith(node('div', 'book-cover-fallback', book?.titulo || 'Capa indisponível'));
  return image;
}

function starIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M12 2.6 14.9 8.5l6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95L12 2.6Z');
  svg.append(path);
  return svg;
}

function ratingDisplay(value) {
  const row = node('span', 'rating');
  const rating = Number(value);
  row.setAttribute('aria-label', `Nota ${rating} de 5`);
  for (let i = 1; i <= 5; i++) {
    const star = starIcon();
    if (i > rating) star.classList.add('rating-empty');
    row.append(star);
  }
  return row;
}

function setStateMessage(selector, message, isError = false) {
  const element = $(selector);
  element.textContent = message;
  element.classList.toggle('error', isError);
  element.hidden = !message;
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.hidden = true; }, 4500);
}

async function api(path, options = {}) {
  const headers = { Accept: 'application/json', ...options.headers };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  let response;
  try { response = await fetch(`/api${path}`, { ...options, headers }); }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Não foi possível conectar à API. Verifique se o servidor está em execução.');
  }
  if (response.status === 204) return null;
  let data;
  try { data = await response.json(); }
  catch { throw new Error('A API retornou uma resposta inesperada.'); }
  if (!response.ok) {
    if (response.status === 401 && state.token && !path.startsWith('/auth/')) {
      clearSession();
      showToast('Sua sessão expirou. Entre novamente.');
    }
    throw new Error(data?.erro || `Erro ${response.status}`);
  }
  return data;
}

function saveSession(result) {
  state.token = result.token;
  state.user = result.usuario;
  sessionStorage.setItem('margem.token', result.token);
  sessionStorage.setItem('margem.user', JSON.stringify(result.usuario));
  updateAccount();
  renderReviews();
  if ($('#book-dialog').open) renderBookReviews();
}

function clearSession() {
  state.token = null;
  state.user = null;
  sessionStorage.removeItem('margem.token');
  sessionStorage.removeItem('margem.user');
  updateAccount();
  if (location.hash === '#minhas') location.hash = '#resenhas';
  renderReviews();
  if ($('#book-dialog').open) renderBookReviews();
}

function updateAccount() {
  $('#account-button').textContent = state.user ? state.user.usuario : 'Entrar';
  $('#account-button').setAttribute('aria-label', state.user ? `Conta de ${state.user.usuario}` : 'Entrar');
  $('#my-reviews-link').hidden = !state.user;
}

function setView() {
  let section = location.hash.replace('#', '');
  if (!['explorar', 'resenhas', 'minhas'].includes(section)) section = 'explorar';
  if (section === 'minhas' && !state.user) section = 'resenhas';
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const active = link.dataset.nav === section;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const mine = section === 'minhas';
  $('#reviews-title').textContent = mine ? 'Minhas resenhas' : 'Resenhas recentes';
  $('#reviews-eyebrow').textContent = mine ? 'Sua estante' : 'Da comunidade';
  renderReviews();
  if (section !== 'explorar') $('#reviews-section').scrollIntoView({ behavior: 'smooth' });
  else if (location.hash) $('#explorar-section').scrollIntoView({ behavior: 'smooth' });
}

async function searchBooks(event) {
  event.preventDefault();
  const term = $('#search-input').value.trim();
  if (!term) return;
  if (state.searchController) state.searchController.abort();
  state.searchController = new AbortController();
  const controller = state.searchController;
  $('#search-results').replaceChildren();
  setStateMessage('#search-state', 'Buscando livros…');
  try {
    const books = await api(`/livros?busca=${encodeURIComponent(term)}`, { signal: controller.signal });
    if (controller !== state.searchController) return;
    if (!Array.isArray(books)) throw new Error('A lista de livros veio em um formato inesperado.');
    setStateMessage('#search-state', books.length ? `${books.length} ${books.length === 1 ? 'livro encontrado' : 'livros encontrados'}` : 'Nenhum livro encontrado. Tente outro título ou autor.');
    for (const book of books) $('#search-results').append(bookCard(book));
  } catch (error) {
    if (error.name !== 'AbortError') setStateMessage('#search-state', error.message, true);
  }
}

function bookCard(book) {
  const card = node('button', 'book-card');
  card.type = 'button';
  card.append(cover(book), node('h3', '', book.titulo), node('p', '', book.autores));
  card.addEventListener('click', () => openBook(book));
  return card;
}

async function loadReviews() {
  setStateMessage('#reviews-state', 'Carregando resenhas…');
  try {
    const reviews = await api('/resenhas');
    if (!Array.isArray(reviews)) throw new Error('A lista de resenhas veio em um formato inesperado.');
    state.reviews = reviews;
    renderReviews();
  } catch (error) {
    setStateMessage('#reviews-state', error.message, true);
  }
}

function dateLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

function plainText(value) {
  return new DOMParser().parseFromString(String(value), 'text/html').body.textContent || '';
}

function renderReviews() {
  const container = $('#reviews-list');
  container.replaceChildren();
  const mine = location.hash === '#minhas' && !!state.user;
  const reviews = mine ? state.reviews.filter((review) => review.usuario?.id === state.user.id) : state.reviews;
  const ordered = [...reviews].sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
  if (!ordered.length) {
    setStateMessage('#reviews-state', mine ? 'Você ainda não publicou nenhuma resenha.' : 'Ainda não há resenhas publicadas.');
    return;
  }
  setStateMessage('#reviews-state', '');
  for (const review of ordered) container.append(reviewRow(review));
}

function reviewRow(review, inBook = false) {
  const row = node('article', 'review-row');
  const book = review.livro || {};
  row.append(cover(book));
  const info = node('div', 'review-book-info');
  const title = node('button', 'review-book', book.titulo || 'Livro');
  title.type = 'button';
  title.addEventListener('click', () => openBook(book));
  info.append(title, node('p', 'review-author', book.autores || 'Autor desconhecido'));
  row.append(info);
  const body = node('div', 'review-body');
  const meta = node('div', 'review-meta');
  meta.append(ratingDisplay(review.nota), node('span', '', review.usuario?.usuario || 'Usuário'));
  const date = dateLabel(review.criadoEm);
  if (date) meta.append(node('span', '', date));
  body.append(meta, node('p', '', review.texto));
  row.append(body);
  const actions = node('div', 'review-actions');
  if (state.user && review.usuario?.id === state.user.id) {
    const edit = node('button', '', 'Editar');
    edit.type = 'button';
    edit.addEventListener('click', () => openReviewForm(review.livro, review));
    const remove = node('button', '', 'Excluir');
    remove.type = 'button';
    remove.addEventListener('click', () => deleteReview(review));
    actions.append(edit, remove);
  }
  row.append(actions);
  if (inBook) row.classList.add('in-book');
  return row;
}

async function openBook(book) {
  if (!book?.id) return;
  state.selectedBook = book;
  state.selectedBookReviews = [];
  state.selectedBookSummary = null;
  const dialog = $('#book-dialog');
  if (!dialog.open) dialog.showModal();
  $('#book-content').replaceChildren(node('p', 'empty-note', 'Carregando livro e resenhas…'));
  const id = encodeURIComponent(book.id);
  const [bookResult, reviewsResult] = await Promise.allSettled([
    api(`/livros/${id}`), api(`/livros/${id}/resenhas`),
  ]);
  if (!dialog.open || state.selectedBook?.id !== book.id) return;
  if (bookResult.status === 'fulfilled') state.selectedBook = bookResult.value;
  if (reviewsResult.status === 'fulfilled') {
    state.selectedBookReviews = reviewsResult.value.resenhas || [];
    state.selectedBookSummary = reviewsResult.value;
  }
  renderBookDetail(state.selectedBookSummary,
    reviewsResult.status === 'rejected' ? reviewsResult.reason.message : null);
}

function renderBookDetail(summary, reviewsError) {
  const book = state.selectedBook;
  const root = $('#book-content');
  root.replaceChildren();
  const detail = node('div', 'book-detail');
  detail.append(cover(book));
  const content = node('div');
  content.append(node('h2', '', book.titulo || 'Livro'), node('p', 'book-detail-author', book.autores || 'Autor desconhecido'));
  if (book.isbn) content.append(node('p', 'book-isbn', `ISBN ${book.isbn}`));
  if (book.sinopse) content.append(node('p', 'book-synopsis', plainText(book.sinopse)));
  const actions = node('div', 'book-detail-actions');
  const write = node('button', 'primary-button', 'Escrever resenha');
  write.type = 'button';
  write.addEventListener('click', () => {
    if (!state.user) { $('#book-dialog').close(); openAuth('login'); showToast('Entre para publicar uma resenha.'); return; }
    const own = state.selectedBookReviews.find((review) => review.usuario?.id === state.user.id);
    if (own) { showToast('Você já publicou uma resenha para este livro.'); openReviewForm(book, own); }
    else openReviewForm(book);
  });
  actions.append(write);
  content.append(actions);
  detail.append(content);
  root.append(detail);
  const reviews = node('section', 'book-reviews');
  const head = node('div', 'book-reviews-head');
  head.append(node('h3', '', 'Resenhas'));
  if (summary?.mediaNotas !== null && summary?.mediaNotas !== undefined) head.append(node('span', '', `Média ${summary.mediaNotas} / 5 · ${summary.totalResenhas} ${summary.totalResenhas === 1 ? 'resenha' : 'resenhas'}`));
  reviews.append(head);
  if (reviewsError) reviews.append(node('p', 'empty-note', reviewsError));
  else if (!state.selectedBookReviews.length) reviews.append(node('p', 'empty-note', 'Este livro ainda não tem resenhas.'));
  else {
    const list = node('div', 'review-list');
    for (const review of state.selectedBookReviews) list.append(reviewRow(review, true));
    reviews.append(list);
  }
  root.append(reviews);
}

function renderBookReviews() {
  if ($('#book-dialog').open && state.selectedBook) renderBookDetail(state.selectedBookSummary, null);
}

function openAuth(mode = 'login') {
  state.authMode = mode;
  const register = mode === 'register';
  $('#auth-title').textContent = register ? 'Criar conta' : 'Entrar';
  $('#auth-intro').textContent = register ? 'Crie uma conta para publicar suas resenhas.' : 'Entre para publicar e editar suas resenhas.';
  $('#auth-submit').textContent = register ? 'Criar conta' : 'Entrar';
  $('#auth-switch').textContent = register ? 'Já tenho conta' : 'Criar conta';
  $('#auth-password').autocomplete = register ? 'new-password' : 'current-password';
  $('#auth-error').hidden = true;
  $('#auth-form').reset();
  if (!$('#auth-dialog').open) $('#auth-dialog').showModal();
  $('#auth-user').focus();
}

async function submitAuth(event) {
  event.preventDefault();
  const user = $('#auth-user').value.trim();
  const password = $('#auth-password').value;
  const errorEl = $('#auth-error');
  errorEl.hidden = true;
  const submit = $('#auth-submit');
  submit.disabled = true;
  try {
    if (state.authMode === 'register') await api('/auth/registrar', { method: 'POST', body: JSON.stringify({ usuario: user, senha: password }) });
    const result = await api('/auth/login', { method: 'POST', body: JSON.stringify({ usuario: user, senha: password }) });
    saveSession(result);
    $('#auth-dialog').close();
    showToast(state.authMode === 'register' ? 'Conta criada. Você entrou.' : 'Você entrou.');
  } catch (error) { errorEl.textContent = error.message; errorEl.hidden = false; }
  finally { submit.disabled = false; }
}

function paintRatingButtons() {
  const group = $('#rating-buttons');
  $('.rating-field legend').textContent = `Nota: ${state.rating} de 5`;
  group.replaceChildren();
  for (let value = 0; value <= 5; value++) {
    const button = node('button', value > 0 && value <= state.rating ? 'selected' : '');
    button.type = 'button';
    button.setAttribute('aria-label', `Nota ${value} de 5`);
    button.setAttribute('aria-pressed', String(value === state.rating));
    button.title = `Nota ${value} de 5`;
    if (value === 0) button.textContent = '0';
    else button.append(starIcon());
    button.addEventListener('click', () => { state.rating = value; paintRatingButtons(); });
    group.append(button);
  }
}

function openReviewForm(book, review = null) {
  if (!state.user) { openAuth('login'); return; }
  state.selectedBook = book;
  state.editingReview = review;
  state.rating = review?.nota ?? 0;
  $('#review-form-title').textContent = review ? 'Editar resenha' : 'Escrever resenha';
  $('#review-book-name').textContent = book?.titulo || 'Livro';
  $('#review-submit').textContent = review ? 'Salvar alterações' : 'Publicar resenha';
  $('#review-text').value = review?.texto || '';
  $('#review-error').hidden = true;
  updateCharacterCount();
  paintRatingButtons();
  if ($('#book-dialog').open) $('#book-dialog').close();
  $('#review-dialog').showModal();
  $('#review-text').focus();
}

function updateCharacterCount() { $('#character-count').textContent = `${$('#review-text').value.length} / 2000`; }

async function submitReview(event) {
  event.preventDefault();
  const text = $('#review-text').value;
  const errorEl = $('#review-error');
  errorEl.hidden = true;
  if (text.trim().length < 10 || text.length > 2000) {
    errorEl.textContent = 'A resenha deve ter entre 10 e 2000 caracteres.';
    errorEl.hidden = false;
    return;
  }
  const editing = state.editingReview;
  const book = state.selectedBook;
  const submit = $('#review-submit');
  submit.disabled = true;
  try {
    const path = editing ? `/resenhas/${encodeURIComponent(editing.id)}` : `/livros/${encodeURIComponent(book.id)}/resenhas`;
    await api(path, { method: editing ? 'PUT' : 'POST', body: JSON.stringify({ nota: state.rating, texto: text }) });
    $('#review-dialog').close();
    showToast(editing ? 'Resenha atualizada.' : 'Resenha publicada.');
    await loadReviews();
    await openBook(book);
  } catch (error) { errorEl.textContent = error.message; errorEl.hidden = false; }
  finally { submit.disabled = false; }
}

async function deleteReview(review) {
  if (!window.confirm(`Excluir sua resenha de “${review.livro.titulo}”?`)) return;
  try {
    await api(`/resenhas/${encodeURIComponent(review.id)}`, { method: 'DELETE' });
    showToast('Resenha excluída.');
    await loadReviews();
    if ($('#book-dialog').open && state.selectedBook?.id === review.livro.id) await openBook(review.livro);
  } catch (error) { showToast(error.message); }
}

document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => $(`#${button.dataset.close}`).close()));
document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
}));
$('#search-form').addEventListener('submit', searchBooks);
$('#refresh-button').addEventListener('click', loadReviews);
$('#account-button').addEventListener('click', () => {
  if (!state.user) { openAuth('login'); return; }
  if (window.confirm(`Sair da conta ${state.user.usuario}?`)) { clearSession(); showToast('Você saiu.'); }
});
$('#auth-switch').addEventListener('click', () => openAuth(state.authMode === 'login' ? 'register' : 'login'));
$('#auth-form').addEventListener('submit', submitAuth);
$('#review-form').addEventListener('submit', submitReview);
$('#review-text').addEventListener('input', updateCharacterCount);
window.addEventListener('hashchange', setView);
updateAccount();
setView();
loadReviews();
