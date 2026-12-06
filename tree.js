(() => {
  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY);
  const canvas = document.querySelector('#tree-canvas');
  const count = document.querySelector('#people-count');
  const status = document.querySelector('#tree-status');

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[ch]));
  const fullName = person => [person.first_name, person.last_name].filter(Boolean).join(' ') || 'Без имени';
  const pairKey = (a, b) => [String(a), String(b)].sort().join('::');

  async function loadTree() {
    try {
      const [peopleResult, relationsResult] = await Promise.all([
        db.from('people').select('*').order('birth_year', {ascending:true, nullsFirst:false}),
        db.from('relationships').select('person_id,parent_id,relationship_type')
      ]);
      if (peopleResult.error) throw peopleResult.error;
      if (relationsResult.error) throw relationsResult.error;

      const people = peopleResult.data || [];
      const relations = relationsResult.data || [];
      const byId = new Map(people.map(person => [String(person.id), person]));
      count.textContent = `${people.length} человек`;

      if (!people.length) {
        canvas.innerHTML = '<p class="muted">Дерево пока пустое. Добавь родственников через админ-панель.</p>';
        return;
      }

      // Read the database relations as they are; do not modify or delete any records.
      const parents = new Map();
      const spouseKeys = new Set();
      for (const relation of relations) {
        const personId = String(relation.person_id);
        const relatedId = String(relation.parent_id);
        if (!byId.has(personId) || !byId.has(relatedId)) continue;

        if (relation.relationship_type === 'parent') {
          if (!parents.has(personId)) parents.set(personId, []);
          if (!parents.get(personId).includes(relatedId)) parents.get(personId).push(relatedId);
        } else if (relation.relationship_type === 'spouse' && personId !== relatedId) {
          spouseKeys.add(pairKey(personId, relatedId));
        }
      }

      // First form parental pairs from actual child->parent links. This is what
      // prevents a child from being arbitrarily attached to just one parent.
      const pairCandidates = new Map();
      for (const [childId, parentIds] of parents) {
        const valid = [...new Set(parentIds)].filter(id => byId.has(id));
        if (valid.length >= 2) {
          // The current editor supports two parents. If more are recorded,
          // keep the first two as the displayed parental pair.
          const a = valid[0], b = valid[1], key = pairKey(a, b);
          const candidate = pairCandidates.get(key) || {a, b, coParent:true, married:spouseKeys.has(key)};
          candidate.coParent = true;
          candidate.married = candidate.married || spouseKeys.has(key);
          pairCandidates.set(key, candidate);
        }
      }
      for (const key of spouseKeys) {
        if (!pairCandidates.has(key)) {
          const [a, b] = key.split('::');
          pairCandidates.set(key, {a, b, coParent:false, married:true});
        }
      }

      // One display unit per person. Parental pairs take priority over a
      // separate spouse-only pair so that the child remains between their
      // actual two parents in the common one-partner family model.
      const candidates = [...pairCandidates.values()].sort((a,b) =>
        Number(b.coParent) - Number(a.coParent) ||
        (fullName(byId.get(a.a))).localeCompare(fullName(byId.get(b.a)), 'ru')
      );
      const assigned = new Set();
      const units = [];
      for (const candidate of candidates) {
        if (assigned.has(candidate.a) || assigned.has(candidate.b)) continue;
        assigned.add(candidate.a); assigned.add(candidate.b);
        units.push({
          id: `pair:${pairKey(candidate.a,candidate.b)}`,
          members: [byId.get(candidate.a), byId.get(candidate.b)].sort((x,y) =>
            fullName(x).localeCompare(fullName(y), 'ru')),
          married: candidate.married,
          children: new Set(),
          parentUnits: new Set()
        });
      }
      for (const person of people) {
        const id = String(person.id);
        if (!assigned.has(id)) {
          assigned.add(id);
          units.push({id:`person:${id}`, members:[person], married:false, children:new Set(), parentUnits:new Set()});
        }
      }

      const unitByPerson = new Map();
      units.forEach(unit => unit.members.forEach(person => unitByPerson.set(String(person.id), unit)));

      // Connect each child's display unit to the unit containing both parents.
      // If the parents are not paired in the records, retain a stable primary
      // parent link rather than duplicating or randomly moving the child.
      const parentUnitsByChildUnit = new Map();
      for (const [childId, parentIds] of parents) {
        const childUnit = unitByPerson.get(childId);
        if (!childUnit) continue;
        const validParentUnits = [...new Set(parentIds
          .map(id => unitByPerson.get(id))
          .filter(unit => unit && unit !== childUnit))];
        if (!validParentUnits.length) continue;

        validParentUnits.sort((a,b) => a.id.localeCompare(b.id));
        const parentUnit = validParentUnits[0];
        parentUnit.children.add(childUnit);
        childUnit.parentUnits.add(parentUnit);
        parentUnitsByChildUnit.set(childUnit.id, parentUnit.id);
      }

      // Compute generation depth from the parent links, guarding against cycles.
      const depthCache = new Map();
      function depth(unit, trail = new Set()) {
        if (depthCache.has(unit.id)) return depthCache.get(unit.id);
        if (trail.has(unit.id)) return 0;
        const nextTrail = new Set(trail); nextTrail.add(unit.id);
        const parentList = [...unit.parentUnits];
        const value = parentList.length
          ? Math.min(30, Math.max(...parentList.map(parent => depth(parent, nextTrail))) + 1)
          : 0;
        depthCache.set(unit.id, value);
        return value;
      }
      units.forEach(unit => depth(unit));

      const compareUnits = (a,b) => {
        const aYear = Math.min(...a.members.map(p => Number(p.birth_year) || 99999));
        const bYear = Math.min(...b.members.map(p => Number(p.birth_year) || 99999));
        return aYear - bYear || fullName(a.members[0]).localeCompare(fullName(b.members[0]), 'ru');
      };
      const rendered = new Set();

      function personCard(person) {
        const branchClass = person.branch === 'Brel' ? 'branch-brel' : '';
        const branchName = person.branch === 'Daineko' ? 'Дайнеко' :
          person.branch === 'Brel' ? 'Брель' : 'Другое';
        const years = `${person.birth_year || 'Год неизвестен'}${person.death_year ? ' — ' + person.death_year : ''}`;
        return `<button type="button" class="person-card ${branchClass}" data-id="${esc(person.id)}">
          <b>${esc(fullName(person))}</b><span>${esc(years)}</span><small>${esc(branchName)}</small>
        </button>`;
      }

      function renderUnit(unit) {
        if (rendered.has(unit.id)) return '';
        rendered.add(unit.id);
        const members = unit.members.map(personCard).join(
          unit.members.length === 2
            ? `<span class="marriage-link" title="${unit.married ? 'Супруги' : 'Родители'}">${unit.married ? '♥' : '＋'}</span>`
            : ''
        );
        const children = [...unit.children].sort(compareUnits);
        const childrenMarkup = children.map(renderUnit).join('');
        return `<div class="family-unit" data-unit="${esc(unit.id)}">
          <div class="couple-row ${unit.members.length === 1 ? 'single-person' : ''}">${members}</div>
          ${childrenMarkup ? `<div class="family-stem"></div><div class="children-row">${childrenMarkup}</div>` : ''}
        </div>`;
      }

      const roots = units.filter(unit => unit.parentUnits.size === 0).sort(compareUnits);
      canvas.innerHTML = `<div class="family-tree-roots">${roots.map(renderUnit).join('')}</div>`;

      // Show disconnected/cyclic components too, without silently dropping anyone.
      for (const unit of units.sort(compareUnits)) {
        if (!rendered.has(unit.id)) canvas.insertAdjacentHTML('beforeend', renderUnit(unit));
      }

      canvas.querySelectorAll('.person-card').forEach(button => {
        button.addEventListener('click', () => {
          const person = byId.get(String(button.dataset.id));
          if (!person) return;
          const parentList = (parents.get(String(person.id)) || []).map(id => byId.get(id)).filter(Boolean);
          const spouseList = [...spouseKeys]
            .filter(key => key.split('::').includes(String(person.id)))
            .map(key => key.split('::').find(id => id !== String(person.id)))
            .map(id => byId.get(id)).filter(Boolean);
          document.querySelector('#details-content').innerHTML =
            `<p class="eyebrow">СЕМЕЙНЫЙ АРХИВ</p><h2>${esc(fullName(person))}</h2>` +
            `<p>${esc(person.birth_year || 'Год рождения неизвестен')}${person.death_year ? ' — ' + esc(person.death_year) : ''}</p>` +
            `<p>${esc(person.biography || 'Дополнительных сведений пока нет.')}</p>` +
            `${parentList.length ? `<p><b>Родители:</b> ${parentList.map(p => esc(fullName(p))).join(', ')}</p>` : ''}` +
            `${spouseList.length ? `<p><b>Супруг / супруга:</b> ${spouseList.map(p => esc(fullName(p))).join(', ')}</p>` : ''}`;
          document.querySelector('#details-dialog').showModal();
        });
      });

      if (status) {
        status.textContent = 'Поколения расположены сверху вниз. Дети с двумя указанными родителями объединены под общей родительской парой.';
      }
    } catch (error) {
      console.error('Tree loading error:', error);
      count.textContent = 'Не удалось загрузить';
      canvas.innerHTML = '<p class="notice">Не удалось загрузить семейное дерево. Обнови страницу.</p>';
      if (status) status.textContent = `Ошибка загрузки: ${error.message || 'проверь настройки Supabase'}`;
    }
  }

  document.querySelector('#details-close')?.addEventListener('click', () =>
    document.querySelector('#details-dialog').close()
  );
  loadTree();
})();