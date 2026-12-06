(() => {
  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY);
  const canvas = document.querySelector('#tree-canvas');
  const count = document.querySelector('#people-count');
  const status = document.querySelector('#tree-status');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

  async function loadTree() {
    try {
      const [peopleResult, relationshipsResult] = await Promise.all([
        db.from('people').select('*').order('birth_year', { ascending: true, nullsFirst: false }),
        db.from('relationships').select('person_id,parent_id')
      ]);
      if (peopleResult.error) throw peopleResult.error;
      if (relationshipsResult.error) throw relationshipsResult.error;

      const people = peopleResult.data || [];
      const relationships = relationshipsResult.data || [];
      count.textContent = `${people.length} человек`;
      const parents = new Map();
      relationships.forEach(rel => {
        if (!parents.has(rel.person_id)) parents.set(rel.person_id, []);
        parents.get(rel.person_id).push(rel.parent_id);
      });

      if (!people.length) {
        canvas.innerHTML = '<p class="muted">Дерево пока пустое. Добавь родственников через админ-панель.</p>';
        return;
      }

      const peopleById = new Map(people.map(person => [person.id, person]));
      const depthCache = new Map();
      function depthOf(personId, path = new Set()) {
        if (depthCache.has(personId)) return depthCache.get(personId);
        if (path.has(personId)) return 0;
        const nextPath = new Set(path);
        nextPath.add(personId);
        const knownParents = (parents.get(personId) || []).filter(id => peopleById.has(id));
        const depth = knownParents.length
          ? Math.min(12, Math.max(...knownParents.map(id => depthOf(id, nextPath))) + 1)
          : 0;
        depthCache.set(personId, depth);
        return depth;
      }

      const generations = new Map();
      people.forEach(person => {
        const generation = depthOf(person.id);
        if (!generations.has(generation)) generations.set(generation, []);
        generations.get(generation).push(person);
      });

      canvas.innerHTML = [...generations.keys()].sort((a,b) => a-b).map(generation => `
        <section class="generation">
          <div class="generation-label">${generation === 0 ? 'Старшее поколение' : `Поколение ${generation + 1}`}</div>
          <div class="generation-people">${generations.get(generation).map(person => `
            <button type="button" class="person-card ${person.branch === 'Brel' ? 'branch-brel' : ''}" data-id="${esc(person.id)}">
              <b>${esc([person.first_name, person.last_name].filter(Boolean).join(' '))}</b>
              <span>${person.birth_year || 'Год неизвестен'}${person.death_year ? ` — ${person.death_year}` : ''}</span>
              <small>${person.branch === 'Daineko' ? 'Дайнеко' : person.branch === 'Brel' ? 'Брель' : 'Другое'}</small>
            </button>`).join('')}
          </div>
        </section>`).join('');

      canvas.querySelectorAll('.person-card').forEach(button => {
        button.addEventListener('click', () => {
          const person = peopleById.get(button.dataset.id);
          const parentNames = (parents.get(person.id) || [])
            .map(id => peopleById.get(id))
            .filter(Boolean)
            .map(parent => [parent.first_name, parent.last_name].filter(Boolean).join(' '));
          document.querySelector('#details-content').innerHTML = `
            <p class="eyebrow">СЕМЕЙНЫЙ АРХИВ</p>
            <h2>${esc([person.first_name, person.last_name].filter(Boolean).join(' '))}</h2>
            <p>${person.birth_year || 'Год рождения неизвестен'}${person.death_year ? ` — ${person.death_year}` : ''}</p>
            <p>${esc(person.biography || 'Дополнительных сведений пока нет.')}</p>
            ${parentNames.length ? `<p><b>Родители:</b> ${parentNames.map(esc).join(', ')}</p>` : ''}`;
          document.querySelector('#details-dialog').showModal();
        });
      });
      if (status) status.textContent = 'Данные загружаются из общей базы семейного архива.';
    } catch (error) {
      console.error('Tree loading error:', error);
      count.textContent = 'Не удалось загрузить';
      canvas.innerHTML = '<p class="notice">Не удалось загрузить семейное дерево. Обнови страницу. Если ошибка повторится, пришли скриншот консоли браузера.</p>';
      if (status) status.textContent = `Ошибка загрузки: ${error.message || 'проверь настройки Supabase'}`;
    }
  }

  document.querySelector('#details-close')?.addEventListener('click', () => document.querySelector('#details-dialog').close());
  loadTree();
})();
