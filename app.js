const starterPhotos = [
  // Добавьте фотографии в папку photos и записи в photos.json.
];
const gallery = document.querySelector('#gallery');
const search = document.querySelector('#search');
const filter = document.querySelector('#filter');
let uploads = JSON.parse(localStorage.getItem('db-gallery') || '[]');
let archivePhotos = [];
async function loadPhotos(){
  try { const r = await fetch('photos.json'); if(r.ok) archivePhotos = await r.json(); } catch(e) {}
  render();
}
function render(){
  const q = search.value.trim().toLowerCase(), f = filter.value;
  const items = [...archivePhotos, ...uploads].filter(p => {
    const matches = (p.title+' '+(p.person||'')+' '+(p.year||'')).toLowerCase().includes(q);
    const branch = f==='all' || p.branch===f || (f==='other' && (!p.branch || p.branch==='other'));
    return matches && branch;
  });
  document.querySelector('#photo-count').textContent = `${items.length} фотографий`;
  gallery.innerHTML = '';
  if(!items.length){gallery.innerHTML='<div class="empty">В архиве пока нет фотографий.<br>Нажмите «Добавить фото» или добавьте файлы в папку <code>photos</code> проекта.</div>';return;}
  items.forEach(p=>{
    const card=document.createElement('article');card.className='photo-card';
    const img=document.createElement('img');img.src=p.src;img.alt=p.title||'Семейная фотография';img.loading='lazy';
    const info=document.createElement('div');info.className='photo-info';
    const title=document.createElement('b');title.textContent=p.title||'Без названия';
    const sub=document.createElement('small');sub.textContent=[p.person,p.year,p.branch==='Daineko'?'Дайнеко':p.branch==='Brel'?'Брель':''].filter(Boolean).join(' · ');
    info.append(title,sub);card.append(img,info);card.onclick=()=>{document.querySelector('#viewer-img').src=p.src;document.querySelector('#viewer-caption').textContent=[p.title,p.person,p.year].filter(Boolean).join(' · ');document.querySelector('#viewer').showModal();};gallery.append(card);
  });
}
search.addEventListener('input',render);filter.addEventListener('change',render);
document.querySelector('#upload').addEventListener('change',async e=>{
  const files=[...e.target.files];
  for(const file of files){const src=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(file);});uploads.push({src,title:file.name.replace(/\.[^.]+$/,''),branch:'other',year:''});}
  try{localStorage.setItem('db-gallery',JSON.stringify(uploads));}catch(err){alert('Не удалось сохранить: фотографии слишком большие. Для постоянного хранения добавьте их в папку photos проекта.');}
  render();e.target.value='';
});
document.querySelector('#viewer .close').onclick=()=>document.querySelector('#viewer').close();
loadPhotos();
