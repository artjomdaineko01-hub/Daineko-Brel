(() => {
  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY);
  const canvas = document.querySelector('#tree-canvas');
  const viewport = document.querySelector('#tree-viewport');
  const count = document.querySelector('#people-count');
  const status = document.querySelector('#tree-status');
  const CARD_W = 190, CARD_H = 118, X_GAP = 270, Y_GAP = 210, PAD = 90;

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[ch]));
  const fullName = person => [person.first_name, person.last_name].filter(Boolean).join(' ') || 'Без имени';
  const pairKey = (a,b) => [String(a),String(b)].sort().join('::');

  function buildLayout(people, relations) {
    const byId = new Map(people.map(p => [String(p.id), p]));
    const parents = new Map(people.map(p => [String(p.id), new Set()]));
    const children = new Map(people.map(p => [String(p.id), new Set()]));
    const spousePairs = new Map();
    for (const r of relations) {
      const a = String(r.person_id), b = String(r.parent_id);
      if (!byId.has(a) || !byId.has(b) || a === b) continue;
      if (r.relationship_type === 'parent') {
        parents.get(a).add(b);
        children.get(b).add(a);
      } else if (r.relationship_type === 'spouse') {
        spousePairs.set(pairKey(a,b), [a,b]);
      }
    }

    // Spouses belong to the same generation even if only one of them has
    // recorded parents. Collapse spouse links into generation groups, then
    // calculate each group's generation from every known parent branch.
    const root = new Map(people.map(p=>[String(p.id),String(p.id)]));
    const find = id => { let r=id; while(root.get(r)!==r) r=root.get(r); let cur=id; while(root.get(cur)!==r){const next=root.get(cur);root.set(cur,r);cur=next;} return r; };
    for (const [a,b] of spousePairs.values()) root.set(find(a),find(b));
    const groupParents = new Map();
    for (const person of people) {
      const id=String(person.id), group=find(id);
      if(!groupParents.has(group)) groupParents.set(group,new Set());
      for(const parentId of parents.get(id)||[]) {
        const parentGroup=find(parentId);
        if(parentGroup!==group) groupParents.get(group).add(parentGroup);
      }
    }
    const groupDepthMemo = new Map();
    function getGroupDepth(group, trail = new Set()) {
      if(groupDepthMemo.has(group)) return groupDepthMemo.get(group);
      if(trail.has(group)) return 0;
      const next=new Set(trail);next.add(group);
      const ps=[...(groupParents.get(group)||[])].filter(pid=>!next.has(pid));
      const d=ps.length?Math.min(40,Math.max(...ps.map(pid=>getGroupDepth(pid,next)))+1):0;
      groupDepthMemo.set(group,d);return d;
    }
    const nodes = people.map(person => ({
      id:String(person.id), person, depth:getGroupDepth(find(String(person.id))), x:0, y:0
    }));
    const nodeById = new Map(nodes.map(n => [n.id,n]));
    const maxDepth = Math.max(0, ...nodes.map(n => n.depth));
    const layers = Array.from({length:maxDepth+1}, () => []);
    nodes.forEach(n => layers[n.depth].push(n));
    const naturalSort = (a,b) => {
      const ay = Number(a.person.birth_year) || 99999;
      const by = Number(b.person.birth_year) || 99999;
      return ay-by || fullName(a.person).localeCompare(fullName(b.person),'ru');
    };
    layers.forEach(layer => layer.sort(naturalSort));

    // Barycentric sweeps keep connected family branches adjacent while allowing
    // each generation to become as wide as the number of people requires.
    for (let pass=0; pass<6; pass++) {
      for (let d=1; d<layers.length; d++) {
        const previous = new Map(layers[d-1].map((n,i) => [n.id,i]));
        layers[d].sort((a,b) => {
          const oldOrder = new Map(layers[d].map((n,i)=>[n.id,i]));
          const score = n => {
            const ids = [...(parents.get(n.id)||[])].filter(id => previous.has(id));
            return ids.length ? ids.reduce((s,id)=>s+previous.get(id),0)/ids.length : oldOrder.get(n.id);
          };
          return score(a)-score(b) || naturalSort(a,b);
        });
      }
      for (let d=layers.length-2; d>=0; d--) {
        const next = new Map(layers[d+1].map((n,i) => [n.id,i]));
        layers[d].sort((a,b) => {
          const oldOrder = new Map(layers[d].map((n,i)=>[n.id,i]));
          const score = n => {
            const ids = [...(children.get(n.id)||[])].filter(id => next.has(id));
            return ids.length ? ids.reduce((s,id)=>s+next.get(id),0)/ids.length : oldOrder.get(n.id);
          };
          return score(a)-score(b) || naturalSort(a,b);
        });
      }
    }

    // Initial positions: each row is independent, so neither branch can be
    // forced below the other simply because it was processed later.
    layers.forEach(layer => layer.forEach((n,i) => n.x = i * X_GAP));

    // Repeatedly align children to the midpoint of their actual parent set,
    // then resolve card collisions. The rows naturally expand in both axes.
    for (let pass=0; pass<35; pass++) {
      for (let d=1; d<layers.length; d++) {
        alignChildrenToParents(layers[d],parents,nodeById,spousePairs);
        alignSpouses(layers[d],spousePairs,nodeById,parents);
        spreadLayer(layers[d]);
      }
      for (let d=layers.length-2; d>=0; d--) {
        for (const n of layers[d]) {
          const cs = [...(children.get(n.id)||[])].map(id=>nodeById.get(id)).filter(Boolean);
          if (cs.length) {
            const target = cs.reduce((s,c)=>s+c.x,0)/cs.length;
            n.x += (target-n.x)*0.10;
          }
        }
        alignSpouses(layers[d],spousePairs,nodeById,parents);
        spreadLayer(layers[d]);
      }
    }
    // Finish with a top-down alignment so children are centered on the final
    // parent positions after the last upward relaxation pass.
    for (let d=1; d<layers.length; d++) {
      alignChildrenToParents(layers[d],parents,nodeById,spousePairs);
      alignSpouses(layers[d],spousePairs,nodeById,parents);
      spreadLayer(layers[d]);
    }

    // Normalize all rows into positive canvas coordinates.
    const minX = Math.min(...nodes.map(n=>n.x));
    nodes.forEach(n => { n.x = n.x - minX + PAD; n.y = PAD + n.depth*Y_GAP; });
    const width = Math.max(900, ...nodes.map(n=>n.x+CARD_W+PAD));
    const height = Math.max(500, PAD*2 + maxDepth*Y_GAP + CARD_H);
    return {nodes,nodeById,parents,children,spousePairs,width,height,maxDepth};
  }

  function alignChildrenToParents(layer, parents, nodeById) {
    const groups=new Map();
    for(const n of layer) {
      const ids=[...(parents.get(n.id)||[])].filter(id=>nodeById.has(id)).sort();
      if(!ids.length) continue;
      const key=ids.join('|');
      if(!groups.has(key)) groups.set(key,{ids,nodes:[]});
      groups.get(key).nodes.push(n);
    }
    for(const group of groups.values()) {
      const ps=group.ids.map(id=>nodeById.get(id)).filter(Boolean);
      if(!ps.length) continue;
      const center=ps.reduce((sum,p)=>sum+p.x,0)/ps.length;
      group.nodes.sort((a,b)=>{
        const ay=Number(a.person.birth_year)||99999, by=Number(b.person.birth_year)||99999;
        return ay-by || fullName(a.person).localeCompare(fullName(b.person),'ru');
      });
      group.nodes.forEach((n,i)=>{n.x=center+(i-(group.nodes.length-1)/2)*X_GAP;});
    }
  }

  function alignSpouses(layer, spousePairs, nodeById, parents) {
    const layerIds=new Set(layer.map(n=>n.id));
    for(const [a,b] of spousePairs.values()) {
      if(!layerIds.has(a)||!layerIds.has(b)) continue;
      const na=nodeById.get(a), nb=nodeById.get(b);
      if(!na||!nb) continue;
      const aHasParents=(parents.get(a)||new Set()).size>0;
      const bHasParents=(parents.get(b)||new Set()).size>0;
      if(aHasParents && !bHasParents) nb.x=na.x+X_GAP;
      else if(bHasParents && !aHasParents) na.x=nb.x+X_GAP;
      else if(!aHasParents && !bHasParents) {
        const center=(na.x+nb.x)/2, half=X_GAP/2;
        if(na.x<=nb.x){na.x=center-half;nb.x=center+half;}
        else{nb.x=center-half;na.x=center+half;}
      }
      // When both spouses have recorded parents, each stays centered under
      // their own parents; the spouse connector links their cards without
      // overriding either person's parent alignment.
    }
  }

  function spreadLayer(layer) {
    const sorted = [...layer].sort((a,b)=>a.x-b.x || a.id.localeCompare(b.id));
    for (let i=1;i<sorted.length;i++) {
      const min = sorted[i-1].x + X_GAP;
      if (sorted[i].x < min) sorted[i].x = min;
    }
  }

  function render(layout) {
    const {nodes,nodeById,parents,spousePairs,width,height,maxDepth} = layout;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.style.minWidth = '0';
    canvas.style.minHeight = '0';

    const edges = [];
    // Every recorded parent relationship gets its own connector.
    for (const child of nodes) {
      for (const parentId of parents.get(child.id) || []) {
        const parent = nodeById.get(parentId);
        if (!parent) continue;
        const x1=parent.x+CARD_W/2, y1=parent.y+CARD_H;
        const x2=child.x+CARD_W/2, y2=child.y;
        const midY=(y1+y2)/2;
        edges.push(`<path class="kin-edge" d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}"/>`);
      }
    }
    // Spouse links are visual links, not node merges: a person is never hidden
    // or duplicated when there are several relationships.
    for (const [a,b] of spousePairs.values()) {
      const na=nodeById.get(a), nb=nodeById.get(b);
      if (!na || !nb || na.depth!==nb.depth) continue;
      const left=Math.min(na.x,nb.x), right=Math.max(na.x,nb.x);
      const y=na.y+CARD_H/2;
      edges.push(`<path class="spouse-edge" d="M ${left+CARD_W} ${y} L ${right} ${y}"/>`);
    }
    const svg=`<svg class="tree-links" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${edges.join('')}</svg>`;
    const cards=nodes.map(n=>{
      const p=n.person;
      const branchClass=p.branch==='Brel'?'branch-brel':(p.branch==='Daineko'?'branch-daineko':'');
      const branchName=p.branch==='Daineko'?'Дайнеко':p.branch==='Brel'?'Брель':'Другое';
      const years=`${p.birth_year||'Год неизвестен'}${p.death_year?' — '+p.death_year:''}`;
      return `<button type="button" class="person-card graph-person ${branchClass}" data-id="${esc(n.id)}" style="left:${n.x}px;top:${n.y}px">
        <b>${esc(fullName(p))}</b><span>${esc(years)}</span><small>${esc(branchName)}</small>
      </button>`;
    }).join('');
    const labels=Array.from({length:maxDepth+1},(_,d)=>`<div class="generation-tag" style="top:${PAD+d*Y_GAP-28}px">${d===0?'Старшее поколение':`Поколение ${d+1}`}</div>`).join('');
    canvas.innerHTML=svg+labels+cards;
  }

  async function loadTree() {
    try {
      const [peopleResult, relationsResult] = await Promise.all([
        db.from('people').select('*').order('birth_year',{ascending:true,nullsFirst:false}),
        db.from('relationships').select('person_id,parent_id,relationship_type')
      ]);
      if (peopleResult.error) throw peopleResult.error;
      if (relationsResult.error) throw relationsResult.error;
      const people=peopleResult.data||[], relations=relationsResult.data||[];
      count.textContent=`${people.length} человек`;
      if (!people.length) {
        canvas.style.width='100%';canvas.style.height='100%';
        canvas.innerHTML='<p class="muted">Дерево пока пустое. Добавь родственников через админ-панель.</p>';
        return;
      }
      const layout=buildLayout(people,relations);
      render(layout);
      canvas.querySelectorAll('.person-card').forEach(button=>button.addEventListener('click',()=>{
        const person=layout.nodeById.get(String(button.dataset.id)).person;
        const ps=[...(layout.parents.get(String(person.id))||[])].map(id=>layout.nodeById.get(id)?.person).filter(Boolean);
        const spouses=[...layout.spousePairs.values()].filter(pair=>pair.includes(String(person.id)))
          .map(pair=>pair.find(id=>id!==String(person.id))).map(id=>layout.nodeById.get(id)?.person).filter(Boolean);
        document.querySelector('#details-content').innerHTML=
          `<p class="eyebrow">СЕМЕЙНЫЙ АРХИВ</p><h2>${esc(fullName(person))}</h2>`+
          `<p>${esc(person.birth_year||'Год рождения неизвестен')}${person.death_year?' — '+esc(person.death_year):''}</p>`+
          `<p>${esc(person.biography||'Дополнительных сведений пока нет.')}</p>`+
          `${ps.length?`<p><b>Родители:</b> ${ps.map(p=>esc(fullName(p))).join(', ')}</p>`:''}`+
          `${spouses.length?`<p><b>Супруг / супруга:</b> ${spouses.map(p=>esc(fullName(p))).join(', ')}</p>`:''}`;
        document.querySelector('#details-dialog').showModal();
      }));
      if (status) status.textContent='Каждый человек показан один раз. Все связи родитель—ребёнок отображаются отдельно; дерево можно прокручивать по горизонтали и вертикали.';
    } catch(error) {
      console.error('Tree loading error:',error);
      count.textContent='Не удалось загрузить';
      canvas.innerHTML='<p class="notice">Не удалось загрузить семейное дерево. Обнови страницу.</p>';
      if(status) status.textContent=`Ошибка загрузки: ${error.message||'проверь настройки Supabase'}`;
    }
  }
  document.querySelector('#details-close')?.addEventListener('click',()=>document.querySelector('#details-dialog').close());
  loadTree();
})();
