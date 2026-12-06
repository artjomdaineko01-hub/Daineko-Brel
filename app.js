(() => {
  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY);
  const $ = s => document.querySelector(s);
  const gallery = $('#gallery'), strip = $('#album-strip'), count = $('#photo-count');
  const title = $('#gallery-title'), viewer = $('#viewer'), viewerImg = $('#viewer-img');
  let photos = [], albums = [], visiblePhotos = [], currentIndex = 0, activeAlbum = 'all';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function renderAlbums() {
    const folders = albums.map(album => {
      const cover = photos.find(p => p.album_id === album.id);
      const n = photos.filter(p => p.album_id === album.id).length;
      return `<button class="album-tile ${activeAlbum === album.id ? 'selected' : ''}" data-album="${esc(album.id)}" type="button">
        ${cover ? `<img loading="lazy" src="${esc(cover.image_url)}" alt="">` : '<span class="album-empty-icon">▱</span>'}
        <span class="album-tile-shade"></span><span class="album-tile-name">${esc(album.name)}</span><small>${n} фото</small></button>`;
    }).join('');
    strip.innerHTML = folders || '<p class="muted">Пока нет папок. Альбомы можно создать в админ-панели.</p>';
    strip.querySelectorAll('[data-album]').forEach(button => button.addEventListener('click', () => {
      activeAlbum = button.dataset.album; render();
    }));
  }

  function render() {
    const album = albums.find(a => a.id === activeAlbum);
    visiblePhotos = photos.filter(p => activeAlbum === 'all' || (activeAlbum === 'loose' ? !p.album_id : p.album_id === activeAlbum));
    title.textContent = album ? album.name : activeAlbum === 'loose' ? 'Без папки' : 'Все фотографии';
    count.textContent = `${visiblePhotos.length} фотографий`;
    $('#show-all').hidden = activeAlbum === 'all';
    gallery.innerHTML = visiblePhotos.length ? visiblePhotos.map((p, i) =>
      `<button class="gallery-photo" type="button" data-index="${i}" aria-label="Открыть фотографию ${i+1}"><img loading="lazy" src="${esc(p.image_url)}" alt="Семейная фотография"></button>`
    ).join('') : '<p class="empty">В этом альбоме пока нет фотографий.</p>';
    gallery.querySelectorAll('[data-index]').forEach(button => button.addEventListener('click', () => openViewer(Number(button.dataset.index))));
    renderAlbums();
  }

  function openViewer(index) {
    if (!visiblePhotos.length) return;
    currentIndex = (index + visiblePhotos.length) % visiblePhotos.length;
    viewerImg.src = visiblePhotos[currentIndex].image_url;
    $('#viewer-counter').textContent = `${currentIndex + 1} / ${visiblePhotos.length}`;
    viewer.showModal();
  }
  function stepViewer(delta) { openViewer(currentIndex + delta); }

  async function load() {
    const [photoResult, albumResult] = await Promise.all([
      db.from('photos').select('id,image_url,album_id,created_at').order('created_at', {ascending:false}),
      db.from('photo_albums').select('id,name,created_at').order('created_at', {ascending:true})
    ]);
    if (photoResult.error || albumResult.error) {
      const error = photoResult.error || albumResult.error;
      gallery.innerHTML = '<p class="notice">Не удалось загрузить фотоархив. Проверь, выполнен ли SQL-файл photo-albums-migration.sql в Supabase.</p>';
      count.textContent = 'Ошибка загрузки'; console.error(error); return;
    }
    photos = photoResult.data || []; albums = albumResult.data || []; render();
  }

  $('#show-all').addEventListener('click', () => { activeAlbum = 'all'; render(); });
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
