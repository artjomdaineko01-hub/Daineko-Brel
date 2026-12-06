(() => {
  const db=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_PUBLISHABLE_KEY),$=s=>document.querySelector(s);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let people=[],photos=[];
  const status=m=>$('#admin-status').textContent=m;
  function clear(){['#pid','#first','#last','#born','#died','#bio'].forEach(s=>$(s).value='');$('#branch').value='Daineko';[...$('#parents').options].forEach(o=>o.selected=false);}
  async function refresh(){
    const [p,r]=await Promise.all([
      db.from('people').select('*').order('first_name'),
      db.from('photos').select('id,image_url,created_at').order('created_at',{ascending:false})
    ]);
    if(p.error||r.error){status('Ошибка чтения данных: '+(p.error?.message||r.error?.message));return;}
    people=p.data||[];photos=r.data||[];
    $('#parents').innerHTML=people.map(x=>`<option value="${x.id}">${esc(x.first_name+' '+(x.last_name||''))}</option>`).join('');
    $('#people-list').innerHTML=people.map(x=>`<div class="admin-row"><span><b>${esc(x.first_name+' '+(x.last_name||''))}</b> <small>${x.birth_year||'—'}${x.death_year?'–'+x.death_year:''}</small></span><span><button class="button button-outline edit-person" data-id="${x.id}">Изменить</button> <button class="button button-outline delete-person" data-id="${x.id}">Удалить</button></span></div>`).join('')||'<p class="muted">Пока никого нет.</p>';
    $('#photo-list').innerHTML=photos.map(p=>`<div class="admin-photo-item"><img src="${esc(p.image_url)}" alt=""><button class="button button-outline delete-photo" data-id="${p.id}">Удалить</button></div>`).join('')||'<p class="muted">Фотографий пока нет.</p>';
  }
  async function showSession(){const {data:{session}}=await db.auth.getSession();if(!session){$('#login-panel').hidden=false;$('#dashboard').hidden=true;return;}const {data,error}=await db.from('admins').select('user_id').eq('user_id',session.user.id).maybeSingle();if(error||!data){await db.auth.signOut();$('#login-error').textContent='У этой учётной записи нет прав администратора.';$('#login-panel').hidden=false;$('#dashboard').hidden=true;return;}$('#login-panel').hidden=true;$('#dashboard').hidden=false;await refresh();}
  $('#login-form').addEventListener('submit',async e=>{e.preventDefault();$('#login-error').textContent='Входим…';const {error}=await db.auth.signInWithPassword({email:$('#email').value,password:$('#password').value});if(error){$('#login-error').textContent='Не удалось войти: '+error.message;return;}$('#login-error').textContent='';await showSession();});
  $('#logout').addEventListener('click',async()=>{await db.auth.signOut();await showSession();});$('#clear-person').addEventListener('click',clear);
  $('#person-form').addEventListener('submit',async e=>{e.preventDefault();status('Сохраняем…');const id=$('#pid').value,payload={first_name:$('#first').value.trim(),last_name:$('#last').value.trim()||null,birth_year:$('#born').value?Number($('#born').value):null,death_year:$('#died').value?Number($('#died').value):null,branch:$('#branch').value,biography:$('#bio').value.trim()||null};let result=id?await db.from('people').update(payload).eq('id',id).select().single():await db.from('people').insert(payload).select().single();if(result.error){status('Ошибка: '+result.error.message);return;}const person=result.data,chosen=[...$('#parents').selectedOptions].map(o=>o.value).filter(x=>x!==person.id);const del=await db.from('relationships').delete().eq('person_id',person.id).eq('relationship_type','parent');if(del.error){status('Человек сохранён, но связи не обновились: '+del.error.message);return;}if(chosen.length){const ins=await db.from('relationships').insert(chosen.map(parent_id=>({person_id:person.id,parent_id,relationship_type:'parent'})));if(ins.error){status('Человек сохранён, но не удалось добавить родителей: '+ins.error.message);return;}}clear();status('Изменения сохранены.');await refresh();});
  $('#people-list').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const p=people.find(x=>x.id===b.dataset.id);if(b.classList.contains('edit-person')){if(!p)return;$('#pid').value=p.id;$('#first').value=p.first_name||'';$('#last').value=p.last_name||'';$('#born').value=p.birth_year||'';$('#died').value=p.death_year||'';$('#branch').value=p.branch||'other';$('#bio').value=p.biography||'';const {data}=await db.from('relationships').select('parent_id').eq('person_id',p.id).eq('relationship_type','parent');const ids=(data||[]).map(x=>x.parent_id);[...$('#parents').options].forEach(o=>o.selected=ids.includes(o.value));window.scrollTo({top:$('#person-form').getBoundingClientRect().top+scrollY-30,behavior:'smooth'});}if(b.classList.contains('delete-person')&&confirm('Удалить этого человека? Связи с ним тоже будут удалены.')){const {error}=await db.from('people').delete().eq('id',p.id);status(error?'Ошибка: '+error.message:'Человек удалён.');await refresh();}});
  $('#photo-form').addEventListener('submit',async e=>{
    e.preventDefault();const files=[...$('#photo-files').files];
    if(!files.length){status('Выбери хотя бы одну фотографию.');return;}
    for(let i=0;i<files.length;i++){if(!files[i].type.startsWith('image/')){status(`Файл ${i+1} не является изображением.`);return;}}
    let done=0;
    for(const file of files){
      status(`Загружаем фотографии: ${done+1} из ${files.length}…`);
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),path=`${Date.now()}-${crypto.randomUUID()}-${safe}`;
      const up=await db.storage.from('family-photos').upload(path,file,{contentType:file.type,upsert:false});
      if(up.error){status('Ошибка загрузки: '+up.error.message);return;}
      const {data:url}=db.storage.from('family-photos').getPublicUrl(path);
      const ins=await db.from('photos').insert({title:file.name,description:null,branch:'other',person_id:null,image_url:url.publicUrl});
      if(ins.error){status('Файл загружен, но запись не создана: '+ins.error.message);return;}done++;
    }
    $('#photo-form').reset();status(`Готово: добавлено ${done} фотографий.`);await refresh();
  });
  $('#photo-list').addEventListener('click',async e=>{const b=e.target.closest('.delete-photo');if(!b||!confirm('Удалить фотографию из архива?'))return;const p=photos.find(x=>x.id===b.dataset.id);const {error}=await db.from('photos').delete().eq('id',b.dataset.id);if(error){status('Ошибка: '+error.message);return;}if(p?.image_url){const marker='/storage/v1/object/public/family-photos/';const i=p.image_url.indexOf(marker);if(i>=0){const path=decodeURIComponent(p.image_url.slice(i+marker.length));const rm=await db.storage.from('family-photos').remove([path]);if(rm.error)console.warn('Storage cleanup:',rm.error.message);}}status('Фотография удалена.');await refresh();});
  db.auth.onAuthStateChange(()=>{});showSession();
})();
