const KEY='db-family-tree';
let people=JSON.parse(localStorage.getItem(KEY)||'[]'), scale=1, selectedId=null;
const canvas=document.querySelector('#tree-canvas'), viewport=document.querySelector('#tree-viewport');
const dialog=document.querySelector('#person-dialog'), details=document.querySelector('#details-dialog');
const $=s=>document.querySelector(s);
function save(){localStorage.setItem(KEY,JSON.stringify(people));render();}
function year(v){return v?String(v):'—';}
function render(){
  $('#people-count').textContent=`${people.length} ${people.length===1?'человек':'человек'}`;
  canvas.innerHTML='';
  if(!people.length){canvas.innerHTML='<div class="empty">Семейное дерево пока пустое.<br>Добавьте первого родственника, затем указывайте его родителей в карточке следующего поколения.</div>';return;}
  // Раскладываем поколения по уровням на основе выбранных родителей.
  const byId=new Map(people.map(p=>[p.id,p]));
  const depthMemo=new Map();
  function depth(p,stack=new Set()){if(depthMemo.has(p.id))return depthMemo.get(p.id);if(stack.has(p.id))return 0;stack.add(p.id);const parents=(p.parents||[]).map(id=>byId.get(id)).filter(Boolean);const d=parents.length?Math.max(...parents.map(x=>depth(x,stack)))+1:0;stack.delete(p.id);depthMemo.set(p.id,d);return d;}
  const levels=new Map();
  people.forEach(p=>{const d=depth(p);if(!levels.has(d))levels.set(d,[]);levels.get(d).push(p);});
  [...levels.keys()].sort((a,b)=>a-b).forEach(d=>{
    const row=document.createElement('div');row.className='tree-level';
    levels.get(d).forEach(p=>{
      const card=document.createElement('article');card.className='person-card';card.tabIndex=0;
      const name=document.createElement('b');name.textContent=p.name;
      const dates=document.createElement('small');dates.textContent=`${year(p.born)} — ${p.died||'н.в.'}`;
      const branch=document.createElement('div');branch.className='branch';branch.textContent=p.branch==='Daineko'?'ВЕТКА ДАЙНЕКО':p.branch==='Brel'?'ВЕТКА БРЕЛЬ':'СЕМЬЯ';
      card.append(name,dates,branch);card.onclick=()=>showDetails(p.id);row.append(card);
    });canvas.append(row);
  });
  canvas.style.transform=`scale(${scale})`;canvas.style.transformOrigin='top left';
  $('#people-count').textContent=`${people.length} ${people.length===1?'человек':'человек'}`;
}
function openForm(p){
  $('#person-form').reset();$('#person-id').value=p?.id||'';$('#form-title').textContent=p?'Редактировать человека':'Новый человек';
  $('#person-name').value=p?.name||'';$('#person-born').value=p?.born||'';$('#person-died').value=p?.died||'';$('#person-branch').value=p?.branch||'Daineko';$('#person-notes').value=p?.notes||'';
  const select=$('#person-parents');select.innerHTML='';
  people.filter(x=>x.id!==p?.id).forEach(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.name+(x.born?' ('+x.born+')':'');o.selected=(p?.parents||[]).includes(x.id);select.append(o);});
  $('#delete-person').style.visibility=p?'visible':'hidden';dialog.showModal();
}
$('#add-person').onclick=()=>openForm();$('#form-close').onclick=()=>dialog.close();$('#cancel').onclick=()=>dialog.close();
$('#person-form').onsubmit=e=>{e.preventDefault();const id=$('#person-id').value||crypto.randomUUID();const parents=[...$('#person-parents').selectedOptions].map(o=>o.value).slice(0,2);const p={id,name:$('#person-name').value.trim(),born:$('#person-born').value.trim(),died:$('#person-died').value.trim(),branch:$('#person-branch').value,notes:$('#person-notes').value.trim(),parents};const i=people.findIndex(x=>x.id===id);if(i>=0)people[i]=p;else people.push(p);dialog.close();save();};
$('#delete-person').onclick=()=>{const id=$('#person-id').value;if(id&&confirm('Удалить этого человека?')){people=people.filter(p=>p.id!==id).map(p=>({...p,parents:(p.parents||[]).filter(x=>x!==id)}));dialog.close();save();}};
function showDetails(id){selectedId=id;const p=people.find(x=>x.id===id);if(!p)return;const parents=(p.parents||[]).map(x=>people.find(y=>y.id===x)?.name).filter(Boolean);$('#details-content').innerHTML='';const h=document.createElement('h2');h.textContent=p.name;const meta=document.createElement('p');meta.textContent=`${p.born||'Год рождения неизвестен'}${p.died?' — '+p.died:''} · ${p.branch==='Daineko'?'Дайнеко':p.branch==='Brel'?'Брель':'Другая ветвь'}`;const par=document.createElement('p');par.textContent=parents.length?'Родители: '+parents.join(', '):'Родители не указаны';const notes=document.createElement('p');notes.textContent=p.notes||'Дополнительных заметок пока нет.';$('#details-content').append(h,meta,par,notes);details.showModal();}
$('#details-close').onclick=()=>details.close();$('#edit-person').onclick=()=>{const p=people.find(x=>x.id===selectedId);details.close();openForm(p);};
$('#zoom-in').onclick=()=>{scale=Math.min(1.8,scale+.1);render();};$('#zoom-out').onclick=()=>{scale=Math.max(.5,scale-.1);render();};$('#zoom-reset').onclick=()=>{scale=1;render();};
$('#export').onclick=()=>{const blob=new Blob([JSON.stringify(people,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='daineko-brel-family.json';a.click();URL.revokeObjectURL(a.href);};
$('#import').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const data=JSON.parse(await f.text());if(!Array.isArray(data))throw Error();if(confirm('Заменить текущее дерево импортированными данными?')){people=data;save();}}catch(err){alert('Не удалось прочитать файл. Проверьте формат JSON.');}e.target.value='';};
render();
