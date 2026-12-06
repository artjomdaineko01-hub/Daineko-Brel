(() => {
  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY);
  const $ = s => document.querySelector(s);
  const gallery = $('#gallery'), count = $('#photo-count');
  const viewer = $('#viewer'), viewerImg = $('#viewer-img');
  let photos = [], currentIndex = 0;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function render() {
    count.textContent = `${photos.length} фотографий`;
    gallery.innerHTML = photos.length ? photos.map((p, i) =>
      `<button class="gallery-photo" type="button" data-index="${i}" aria-label="Открыть фотографию ${i+1}"><img loading="lazy" src="${esc(p.image_url)}" alt="Семейная фотография"></button>`
    ).join('') : '<p class="empty">В архиве пока нет фотографий.</p>';
    gallery.querySelectorAll('[data-index]').forEach(button => button.addEventListener('click', () => openViewer(Number(button.dataset.index))));
  }

  function openViewer(index) {
    if (!photos.length) return;
    currentIndex = (index + photos.length) % photos.length;
    viewerImg.src = photos[currentIndex].image_url;
    $('#viewer-counter').textContent = `${currentIndex + 1} / ${photos.length}`;
    viewer.showModal();
  }
  function stepViewer(delta) { openViewer(currentIndex + delta); }

  async function load() {
    const { data, error } = await db.from('photos').select('id,image_url,created_at').order('created_at', {ascending:false});
    if (error) {
      gallery.innerHTML = '<p class="notice">Не удалось загрузить фотографии. Проверь подключение к Supabase.</p>';
      count.textContent = 'Ошибка загрузки'; console.error(error); return;
    }
    photos = data || [];
    render();
  }

  $('#viewer .viewer-close').addEventListener('click', () => viewer.close());
  $('#viewer .viewer-prev').addEventListener('click', () => stepViewer(-1));
  $('#viewer .viewer-next').addEventListener('click', () => stepViewer(1));
  viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
  document.addEventListener('keydown', e => {
    if (!viewer.open) return;
    if (e.key === 'ArrowLeft') stepViewer(-1);
    if (e.key === 'ArrowRight') stepViewer(1);
  });
  load();
})();
