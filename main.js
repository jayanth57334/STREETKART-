import './style.css';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const $ = (s, root=document) => root.querySelector(s);
const app = $('#app');
const categories = [
  {name:'All shops',icon:'✳'}, {name:'Food',icon:'🍲'}, {name:'Fruits',icon:'🍎'},
  {name:'Vegetables',icon:'🥬'}, {name:'Clothing',icon:'👕'}, {name:'Other',icon:'✦'}
];
let session = null, profile = null, shops = [], selectedCategory = 'All shops';
let searchTerm = '', favourites = new Set(), recentSearches = JSON.parse(localStorage.getItem('streetkart-searches') || '[]');
let currentView = 'home', activeShop = null;
const escapeHTML = (s='') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const initials = s => (s||'SK').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const isConfigured = () => Boolean(supabase);

function toast(message, type='info') {
  const el = document.createElement('div'); el.className = `toast ${type}`; el.textContent = message;
  document.body.append(el); setTimeout(() => el.remove(), 3400);
}
function statusText() { return isConfigured() ? 'Connected to your neighbourhood' : 'Preview mode · connect Supabase to enable accounts and shared data'; }
function navItem(view, icon, label) { return `<button class="nav-link ${currentView===view?'active':''}" data-view="${view}"><span>${icon}</span>${label}</button>`; }

function render() {
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <a class="brand" href="#" data-view="home"><span class="brand-mark">S<span>✳</span></span><span>STREET<span class="brand-light">KART</span><small>LOCAL FINDS. REAL PEOPLE.</small></span></a>
        <div class="side-label">DISCOVER</div>
        ${navItem('home','⌂','Home')}${navItem('favourites','♡','Favourites')}
        <div class="side-label space-top">YOUR SPACE</div>
        ${navItem('profile','◎','My profile')}${navItem('vendor','＋','List your shop')}
        ${session?navItem('admin','▦','Admin panel'):''}
        <div class="sidebar-bottom"><div class="local-card"><span class="local-pin">⌖</span><div><b>Shopping local?</b><small>Support the shops around you.</small></div></div><div class="user-mini">${session?`<span class="avatar">${initials(profile?.full_name || session.user.email)}</span><div><b>${escapeHTML(profile?.full_name || 'Your account')}</b><small>${escapeHTML(profile?.role || 'customer')}</small></div><button class="icon-btn" id="logoutBtn" title="Sign out">↗</button>`:`<button class="btn btn-dark full" id="openAuth">Sign in / Join</button>`}</div></div>
      </aside>
      <main class="main-area">
        <header class="topbar"><button class="mobile-brand" data-view="home">STREET<span>KART</span></button><div class="crumb">BENGALURU <span>／</span> BAGALAGUNTE</div><div class="top-actions"><span class="status-dot"></span><span class="status-copy">${statusText()}</span><button class="language-btn" id="languageBtn">文 EN</button><button class="avatar top-avatar" id="topProfile">${session?initials(profile?.full_name || session.user.email):'SK'}</button></div></header>
        <div id="viewRoot">${renderView()}</div>
      </main>
    </div>
    <div id="modalRoot"></div>
    <nav class="mobile-nav">${navItem('home','⌂','Home')}${navItem('favourites','♡','Saved')}${navItem('vendor','＋','List shop')}${navItem('profile','◎','Profile')}</nav>`;
  bindGlobal(); bindView();
}

function renderView() {
  if (currentView==='favourites') return renderFavourites();
  if (currentView==='profile') return renderProfile();
  if (currentView==='vendor') return renderVendor();
  if (currentView==='admin') return renderAdmin();
  return renderHome();
}
function renderHome() {
  const filtered = shops.filter(s => {
    if (s.status !== 'approved' && profile?.role !== 'admin') return false;
    const matchesCategory = selectedCategory==='All shops' || s.category===selectedCategory;
    const q = searchTerm.toLowerCase();
    const matchesSearch = !q || [s.shop_name,s.owner_name,s.products,s.address,s.category].some(x => (x||'').toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });
  return `<section class="hero-wrap"><div class="hero-copy"><div class="eyebrow"><span class="eyebrow-dot"></span> YOUR NEIGHBOURHOOD MARKETPLACE</div><h1>Good things are<br/>just <em>around the corner.</em></h1><p>Find the people, places and little shops that make Bagalagunte feel like home.</p><div class="hero-search"><span>⌕</span><input id="searchInput" value="${escapeHTML(searchTerm)}" placeholder="Search shops, products or people…"/><button class="search-submit" id="searchBtn">Find shops <span>↗</span></button></div><div class="hero-foot"><span>⌖ BAGALAGUNTE, BENGALURU</span><span>MADE FOR THE NEIGHBOURHOOD</span></div></div><div class="hero-art"><div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div><div class="art-card card-top-art"><span>✳</span><small>SHOP LOCAL</small><b>Little shops.<br/>Big stories.</b></div><div class="art-card card-bottom-art"><span>⌖</span><div><b>Right around you</b><small>Discover your street</small></div></div><div class="art-sticker">LOCAL<br/>IS LOVE <span>♥</span></div></div></section>
    <section class="content-section"><div class="section-heading"><div><div class="eyebrow muted-eyebrow">THE NEIGHBOURHOOD DIRECTORY</div><h2>Explore local shops<span class="heading-period">.</span></h2><p>Find your next favourite place, one street at a time.</p></div><button class="text-link" data-view="vendor">Own a shop? List it <span>↗</span></button></div>
    <div class="category-row">${categories.map(c=>`<button class="category-chip ${selectedCategory===c.name?'selected':''}" data-category="${c.name}"><span>${c.icon}</span>${c.name}</button>`).join('')}</div>
    <div class="result-line"><span>${filtered.length} ${filtered.length===1?'PLACE':'PLACES'} TO DISCOVER</span><span>CURATED BY THE COMMUNITY</span></div>
    <div class="shop-grid">${filtered.length?filtered.map(shopCard).join(''):`<div class="empty-state"><div class="empty-icon">⌕</div><h3>${shops.length?'No shops match that search':'Your neighbourhood starts here.'}</h3><p>${shops.length?'Try another keyword or category.':'No approved shops have been listed yet. Be the first local business to join STREETKART.'}</p><button class="btn btn-primary" data-view="vendor">＋ List a shop</button></div>`}</div>
    ${recentSearches.length?`<div class="recent-row"><span>RECENT SEARCHES</span>${recentSearches.slice(0,5).map(q=>`<button class="recent-chip" data-recent="${escapeHTML(q)}">↺ ${escapeHTML(q)}</button>`).join('')}<button class="clear-recent" id="clearRecent">Clear</button></div>`:''}</section>`;
}
function shopCard(s) {
  const saved = favourites.has(s.id);
  return `<article class="shop-card"><button class="save-btn ${saved?'saved':''}" data-favourite="${s.id}" aria-label="Save shop">${saved?'♥':'♡'}</button><button class="shop-card-main" data-shop="${s.id}"><div class="shop-image">${s.shop_photo_url?`<img src="${escapeHTML(s.shop_photo_url)}" alt="${escapeHTML(s.shop_name)}"/>`:`<div class="image-placeholder">${escapeHTML(initials(s.shop_name))}<span>✳</span></div>`}<span class="shop-category">${escapeHTML(s.category||'Local shop')}</span></div><div class="shop-card-body"><div class="shop-title-row"><h3>${escapeHTML(s.shop_name)}</h3><span class="rating">★ ${s.average_rating?Number(s.average_rating).toFixed(1):'New'}</span></div><p class="shop-owner">BY ${escapeHTML(s.owner_name||'LOCAL OWNER')}</p><p class="shop-products">${escapeHTML(s.products||'Neighbourhood essentials')}</p><div class="shop-card-foot"><span>⌖ ${escapeHTML(s.address||'Bagalagunte')}</span><span class="arrow-round">↗</span></div></div></button></article>`;
}
function renderFavourites() {
  const saved = shops.filter(s=>favourites.has(s.id));
  return `<section class="page-section"><div class="eyebrow muted-eyebrow">YOUR SHORTLIST</div><h1 class="page-title">Places you love<span>.</span></h1><p class="page-subtitle">Your saved neighbourhood favourites, all in one place.</p><div class="shop-grid">${saved.length?saved.map(shopCard).join(''):`<div class="empty-state"><div class="empty-icon">♡</div><h3>No favourites yet</h3><p>Tap the heart on a shop to keep it close.</p><button class="btn btn-primary" data-view="home">Explore shops</button></div>`}</div></section>`;
}
function renderProfile() {
  if(!session) return `<section class="page-section"><div class="eyebrow muted-eyebrow">YOUR STREETKART ACCOUNT</div><h1 class="page-title">Your space<span>.</span></h1><div class="empty-state"><div class="empty-icon">◎</div><h3>Sign in to see your profile</h3><p>Keep your favourite shops and manage your account.</p><button class="btn btn-primary" id="openAuth">Sign in / Create account</button></div></section>`;
  return `<section class="page-section"><div class="eyebrow muted-eyebrow">ACCOUNT SETTINGS</div><h1 class="page-title">Your profile<span>.</span></h1><div class="profile-panel"><div class="profile-avatar">${initials(profile?.full_name||session.user.email)}</div><div class="profile-info"><h2>${escapeHTML(profile?.full_name||'STREETKART member')}</h2><p>${escapeHTML(session.user.email)}</p><span class="role-pill">${escapeHTML(profile?.role||'customer')}</span></div></div><form class="form-card" id="profileForm"><h3>Personal details</h3><label>Full name<input name="full_name" required maxlength="90" value="${escapeHTML(profile?.full_name||'')}"/></label><label>Phone number<input name="phone" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" value="${escapeHTML(profile?.phone||'')}" placeholder="10-digit mobile number"/></label><label>Address<textarea name="address" rows="2">${escapeHTML(profile?.address||'')}</textarea></label><button class="btn btn-primary" type="submit">Save profile</button></form></section>`;
}
function renderVendor() {
  return `<section class="page-section"><div class="eyebrow muted-eyebrow">GROW WITH YOUR COMMUNITY</div><h1 class="page-title">Put your shop<br/>on the <em>map.</em></h1><p class="page-subtitle">Help neighbours discover your business. Your listing will be reviewed before it appears publicly.</p>${!session?`<div class="notice-card"><b>One quick step before you start</b><p>Create a customer account or sign in. You can register your shop after signing in.</p><button class="btn btn-primary" id="openAuth">Sign in / Join</button></div>`:`<form class="form-card wide-form" id="shopForm"><div class="form-grid"><label>Shop name *<input name="shop_name" required maxlength="100" placeholder="e.g. Lakshmi Stores"/></label><label>Owner name *<input name="owner_name" required maxlength="90" value="${escapeHTML(profile?.full_name||'')}" placeholder="Your name"/></label><label>Category *<select name="category" required>${categories.slice(1).map(c=>`<option>${c.name}</option>`).join('')}</select></label><label>Products / services *<input name="products" required maxlength="180" placeholder="What do you sell?"/></label><label>Contact number *<input name="phone" required inputmode="numeric" pattern="[0-9]{10}" maxlength="10" value="${escapeHTML(profile?.phone||'')}" placeholder="10-digit number"/></label><label>Shop address *<input name="address" required maxlength="220" placeholder="Street, landmark, Bagalagunte"/></label><label>Opening time<input name="opening_time" type="time"/></label><label>Closing time<input name="closing_time" type="time"/></label><label class="full-field">Google Maps share link<input name="map_url" type="url" placeholder="https://maps.app.goo.gl/..."/><small>Open Google Maps → select your shop → Share → Copy link.</small></label><label class="full-field">About your shop<textarea name="description" rows="3" maxlength="900" placeholder="Tell neighbours what makes your shop special…"></textarea></label><label>Shop photo<input name="shop_photo" type="file" accept="image/png,image/jpeg,image/webp"/></label><label>Owner photo<input name="owner_photo" type="file" accept="image/png,image/jpeg,image/webp"/></label></div><p class="form-note">Images up to 3 MB each. Listings are submitted for review.</p><button class="btn btn-primary" type="submit">Submit shop for review ↗</button></form>`}</section>`;
}
function renderAdmin() {
  if(profile?.role!=='admin') return `<section class="page-section"><h1 class="page-title">Admin access required.</h1><p class="page-subtitle">This area is only available to approved administrators.</p></section>`;
  const pending=shops.filter(s=>s.status==='pending');
  return `<section class="page-section"><div class="eyebrow muted-eyebrow">COMMUNITY MANAGEMENT</div><h1 class="page-title">Admin desk<span>.</span></h1><p class="page-subtitle">Review shop submissions before publishing them.</p><div class="admin-list">${pending.length?pending.map(s=>`<div class="admin-row"><div><b>${escapeHTML(s.shop_name)}</b><p>${escapeHTML(s.owner_name)} · ${escapeHTML(s.category)}</p></div><div class="admin-actions"><button class="btn btn-primary" data-approve="${s.id}">Approve</button><button class="btn btn-quiet" data-reject="${s.id}">Reject</button></div></div>`).join(''):'<div class="empty-state"><h3>All caught up</h3><p>No pending shop listings.</p></div>'}</div></section>`;
}

function bindGlobal() {
  app.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.view)));
  $('#openAuth')?.addEventListener('click',openAuthModal);
  $('#logoutBtn')?.addEventListener('click',signOut);
  $('#topProfile')?.addEventListener('click',()=>go('profile'));
  $('#languageBtn')?.addEventListener('click',()=>toast('More languages can be added in the next release.'));
}
function bindView() {
  $('#searchInput')?.addEventListener('input',e=>{searchTerm=e.target.value; const filtered=shops.filter(s=>(s.status==='approved'||profile?.role==='admin')&&(selectedCategory==='All shops'||s.category===selectedCategory)&&[s.shop_name,s.owner_name,s.products,s.address,s.category].some(x=>(x||'').toLowerCase().includes(searchTerm.toLowerCase()))); const grid=$('.shop-grid'); if(grid){grid.innerHTML=filtered.length?filtered.map(shopCard).join(''):`<div class="empty-state"><h3>No shops match that search</h3><p>Try another keyword or category.</p></div>`; grid.querySelectorAll('[data-shop]').forEach(b=>b.addEventListener('click',()=>openShop(b.dataset.shop)));grid.querySelectorAll('[data-favourite]').forEach(b=>b.addEventListener('click',()=>toggleFavourite(b.dataset.favourite)));} const count=$('.result-line span');if(count)count.textContent=`${filtered.length} ${filtered.length===1?'PLACE':'PLACES'} TO DISCOVER`;});
  $('#searchBtn')?.addEventListener('click',()=>saveSearch(searchTerm));
  $('#searchInput')?.addEventListener('keydown',e=>{if(e.key==='Enter')saveSearch(searchTerm)});
  $('#clearRecent')?.addEventListener('click',()=>{recentSearches=[];localStorage.removeItem('streetkart-searches');render()});
  app.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{selectedCategory=b.dataset.category;render()}));
  app.querySelectorAll('[data-recent]').forEach(b=>b.addEventListener('click',()=>{searchTerm=b.dataset.recent;go('home')}));
  app.querySelectorAll('[data-shop]').forEach(b=>b.addEventListener('click',()=>openShop(b.dataset.shop)));
  app.querySelectorAll('[data-favourite]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();toggleFavourite(b.dataset.favourite)}));
  $('#profileForm')?.addEventListener('submit',saveProfile);
  $('#shopForm')?.addEventListener('submit',submitShop);
  app.querySelectorAll('[data-approve]').forEach(b=>b.addEventListener('click',()=>moderateShop(b.dataset.approve,'approved')));
  app.querySelectorAll('[data-reject]').forEach(b=>b.addEventListener('click',()=>moderateShop(b.dataset.reject,'rejected')));
}
function go(view) { currentView=view; render(); window.scrollTo({top:0,behavior:'smooth'}); }
function saveSearch(q) { const clean=q.trim(); if(clean){recentSearches=[clean,...recentSearches.filter(x=>x.toLowerCase()!==clean.toLowerCase())].slice(0,8);localStorage.setItem('streetkart-searches',JSON.stringify(recentSearches));} render(); }

function openAuthModal() {
  $('#modalRoot').innerHTML=`<div class="modal-backdrop" id="authBackdrop"><div class="modal auth-modal"><button class="modal-close" id="closeModal">×</button><div class="eyebrow muted-eyebrow">WELCOME TO YOUR STREET</div><h2>Good to see you<span>.</span></h2><p class="modal-intro">Sign in or create an account to save shops and join the community.</p><div class="auth-tabs"><button class="active" data-auth-tab="signin">Sign in</button><button data-auth-tab="signup">Create account</button></div><form id="authForm"><label>Full name <input name="full_name" placeholder="Your name" autocomplete="name"/></label><label>Email address<input name="email" type="email" required autocomplete="email" placeholder="you@example.com"/></label><label>Password<input name="password" type="password" minlength="6" required autocomplete="current-password" placeholder="At least 6 characters"/></label><label class="signup-only">Phone number<input name="phone" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" placeholder="10-digit mobile number"/></label><label class="signup-only">Account type<select name="role"><option value="customer">Customer</option><option value="vendor">Vendor</option></select></label><button class="btn btn-primary full" type="submit">Continue ↗</button><p class="form-note" id="authHint">New here? Create an account to get started.</p></form></div></div>`;
  let mode='signin';
  const backdrop=$('#authBackdrop');
  $('#closeModal').onclick=()=>$('#modalRoot').innerHTML=''; backdrop.addEventListener('click',e=>{if(e.target===backdrop)$('#modalRoot').innerHTML=''});
  const update=()=>{backdrop.querySelectorAll('[data-auth-tab]').forEach(b=>b.classList.toggle('active',b.dataset.authTab===mode));backdrop.querySelectorAll('.signup-only').forEach(x=>x.style.display=mode==='signup'?'grid':'none');backdrop.querySelector('label:first-child').style.display=mode==='signup'?'grid':'none';$('#authHint').textContent=mode==='signup'?'Your account starts as a customer. You can list a shop after signing in.':'New here? Create an account to get started.';backdrop.querySelector('#authForm button').textContent=mode==='signup'?'Create my account ↗':'Sign in ↗'};
  backdrop.querySelectorAll('[data-auth-tab]').forEach(b=>b.onclick=()=>{mode=b.dataset.authTab;update()}); update();
  $('#authForm').onsubmit=async e=>{e.preventDefault();if(!supabase){toast('Add your Supabase URL and publishable key to .env.local first.','error');return;}const f=new FormData(e.currentTarget),email=f.get('email'),password=f.get('password');try{if(mode==='signup'){const {error}=await supabase.auth.signUp({email,password,options:{data:{full_name:f.get('full_name'),phone:f.get('phone'),role:f.get('role')||'customer'}}});if(error)throw error;toast('Account created. Check your email if confirmation is enabled.','success');$('#modalRoot').innerHTML='';}else{const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;$('#modalRoot').innerHTML='';toast('Welcome back!','success');}}catch(err){toast(err.message||'Authentication failed.','error')}};
}

async function openShop(id) {
  const s=shops.find(x=>x.id===id); if(!s)return; activeShop=s;
  let reviews=[]; if(supabase){const {data}=await supabase.from('reviews').select('id,rating,comment,created_at').eq('shop_id',id).order('created_at',{ascending:false}).limit(8);reviews=data||[];}
  $('#modalRoot').innerHTML=`<div class="modal-backdrop" id="shopBackdrop"><div class="modal shop-modal"><button class="modal-close" id="closeShop">×</button><div class="detail-cover">${s.shop_photo_url?`<img src="${escapeHTML(s.shop_photo_url)}" alt="${escapeHTML(s.shop_name)}"/>`:`<div class="image-placeholder large">${escapeHTML(initials(s.shop_name))}<span>✳</span></div>`}</div><div class="detail-content"><span class="shop-category inline-category">${escapeHTML(s.category)}</span><h2>${escapeHTML(s.shop_name)}</h2><p class="detail-owner">A NEIGHBOURHOOD SHOP BY ${escapeHTML((s.owner_name||'LOCAL OWNER').toUpperCase())}</p><p class="detail-description">${escapeHTML(s.description||'A local business in your neighbourhood.')}</p><div class="detail-facts"><div><small>PRODUCTS / SERVICES</small><b>${escapeHTML(s.products||'—')}</b></div><div><small>OPENING HOURS</small><b>${escapeHTML(s.opening_time||'—')} – ${escapeHTML(s.closing_time||'—')}</b></div><div><small>ADDRESS</small><b>${escapeHTML(s.address||'—')}</b></div><div><small>RATING</small><b>★ ${s.average_rating?Number(s.average_rating).toFixed(1):'No ratings yet'}</b></div></div><div class="detail-actions">${s.phone?`<a class="btn btn-primary" href="tel:${escapeHTML(s.phone)}">Call shop ↗</a>`:''}${s.map_url?`<a class="btn btn-outline" href="${escapeHTML(s.map_url)}" target="_blank" rel="noopener">Open map ↗</a>`:''}<button class="btn btn-quiet" id="modalSave">${favourites.has(id)?'♥ Saved':'♡ Save shop'}</button></div><div class="review-section"><h3>Neighbourhood reviews</h3>${session?`<form id="reviewForm" class="review-form"><select name="rating" required><option value="">Your rating</option>${[5,4,3,2,1].map(n=>`<option value="${n}">${n} stars</option>`).join('')}</select><input name="comment" maxlength="500" placeholder="Share a helpful experience…"/><button class="btn btn-primary" type="submit">Post</button></form>`:'<p class="form-note">Sign in to leave a review.</p>'}${reviews.length?reviews.map(r=>`<div class="review-item"><b>${escapeHTML('Neighbour')} <span>★ ${r.rating}/5</span></b><p>${escapeHTML(r.comment||'Rated this shop.')}</p></div>`).join(''):'<p class="form-note">No reviews yet. Be the first to share a helpful review.</p>'}</div></div></div></div>`;
  $('#closeShop').onclick=()=>$('#modalRoot').innerHTML='';$('#shopBackdrop').addEventListener('click',e=>{if(e.target.id==='shopBackdrop')$('#modalRoot').innerHTML=''});
  $('#modalSave').onclick=()=>toggleFavourite(id,true);
  $('#reviewForm')?.addEventListener('submit',submitReview);
}
async function toggleFavourite(id, fromModal=false) {
  if(!session){toast('Sign in to save your favourite shops.');openAuthModal();return;}
  if(!supabase){toast('Connect Supabase to sync favourites.','error');return;}
  try{if(favourites.has(id)){const {error}=await supabase.from('favourites').delete().eq('shop_id',id).eq('user_id',session.user.id);if(error)throw error;favourites.delete(id);}else{const {error}=await supabase.from('favourites').insert({shop_id:id,user_id:session.user.id});if(error)throw error;favourites.add(id);}if(fromModal)$('#modalSave').textContent=favourites.has(id)?'♥ Saved':'♡ Save shop';else render();}catch(e){toast(e.message,'error')}
}
async function submitReview(e) {e.preventDefault();if(!supabase||!activeShop)return;const f=new FormData(e.currentTarget);try{const {error}=await supabase.from('reviews').insert({shop_id:activeShop.id,user_id:session.user.id,rating:Number(f.get('rating')),comment:f.get('comment')});if(error)throw error;toast('Thanks for supporting a local shop!','success');openShop(activeShop.id);}catch(err){toast(err.message,'error')}}
async function saveProfile(e) {e.preventDefault();const f=new FormData(e.currentTarget);try{const {error}=await supabase.from('profiles').update({full_name:f.get('full_name'),phone:f.get('phone'),address:f.get('address')}).eq('id',session.user.id);if(error)throw error;await loadProfile();toast('Profile updated.','success');render();}catch(err){toast(err.message,'error')}}
async function submitShop(e) {e.preventDefault();if(!supabase){toast('Connect Supabase before submitting a shop.','error');return;}const f=new FormData(e.currentTarget),button=e.currentTarget.querySelector('button[type=submit]');button.disabled=true;button.textContent='Uploading and submitting…';try{let shop_photo_url=null,owner_photo_url=null;for(const [field,label] of [['shop_photo','shop'],['owner_photo','owner']]){const file=f.get(field);if(file&&file.size){if(file.size>3*1024*1024)throw new Error('Each photo must be smaller than 3 MB.');const path=`${session.user.id}/${crypto.randomUUID()}-${label}.${file.name.split('.').pop()}`;const {error}=await supabase.storage.from('shop-photos').upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;const {data}=supabase.storage.from('shop-photos').getPublicUrl(path);if(label==='shop')shop_photo_url=data.publicUrl;else owner_photo_url=data.publicUrl;}}
const payload={owner_id:session.user.id,shop_name:f.get('shop_name'),owner_name:f.get('owner_name'),category:f.get('category'),products:f.get('products'),phone:f.get('phone'),address:f.get('address'),opening_time:f.get('opening_time')||null,closing_time:f.get('closing_time')||null,map_url:f.get('map_url')||null,description:f.get('description')||null,shop_photo_url,owner_photo_url,status:'pending'};const {error}=await supabase.from('shops').insert(payload);if(error)throw error;toast('Shop submitted! It will appear after admin approval.','success');go('home');}catch(err){toast(err.message||'Could not submit shop.','error')}finally{button.disabled=false;button.textContent='Submit shop for review ↗'}}
function renderAdminPending(pending){return `<section class="page-section"><div class="eyebrow muted-eyebrow">COMMUNITY MANAGEMENT</div><h1 class="page-title">Admin desk<span>.</span></h1><p class="page-subtitle">Review shop submissions before publishing them.</p><div class="admin-list">${pending.length?pending.map(s=>`<div class="admin-row"><div><b>${escapeHTML(s.shop_name)}</b><p>${escapeHTML(s.owner_name)} · ${escapeHTML(s.category)}</p></div><div class="admin-actions"><button class="btn btn-primary" data-approve="${s.id}">Approve</button><button class="btn btn-quiet" data-reject="${s.id}">Reject</button></div></div>`).join(''):'<div class="empty-state"><h3>All caught up</h3><p>No pending shop listings.</p></div>'}</div></section>`;}
async function moderateShop(id,status){try{const {error}=await supabase.from('shops').update({status}).eq('id',id);if(error)throw error;await loadShops();render();toast(`Shop ${status}.`,'success')}catch(e){toast(e.message,'error')}}
async function signOut(){if(supabase)await supabase.auth.signOut();session=null;profile=null;favourites.clear();render();toast('Signed out.')}
async function loadProfile(){if(!session||!supabase)return;const {data,error}=await supabase.from('profiles').select('*').eq('id',session.user.id).maybeSingle();if(error)throw error;profile=data;}
async function loadShops(){if(!supabase)return;
  // Let Row Level Security decide which rows the current user may see:
  // public visitors see approved shops, vendors see their own submissions, and admins see all shops.
  const {data,error}=await supabase.from('shops').select('*').order('created_at',{ascending:false});
  if(error)throw error;
  const ids=(data||[]).map(s=>s.id);let reviews=[];
  if(ids.length){const {data:rdata,error:rerror}=await supabase.from('reviews').select('shop_id,rating').in('shop_id',ids);if(rerror)throw rerror;reviews=rdata||[];}
  shops=(data||[]).map(s=>{const ratings=reviews.filter(r=>r.shop_id===s.id).map(r=>r.rating);return {...s,average_rating:ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null};});
}
async function loadFavourites(){if(!session||!supabase)return;const {data,error}=await supabase.from('favourites').select('shop_id').eq('user_id',session.user.id);if(error)throw error;favourites=new Set((data||[]).map(x=>x.shop_id));}
async function refreshData(){if(!supabase)return;try{await loadShops();if(session){await loadProfile();await loadFavourites();}render();}catch(e){console.error(e);toast('Could not load data. Check your Supabase setup and policies.','error')}}

async function init(){
  render();
  if(!supabase){shops=[];render();return;}
  const {data:{session:initialSession}}=await supabase.auth.getSession();session=initialSession;
  await refreshData();
  supabase.auth.onAuthStateChange(async(_event,newSession)=>{session=newSession;await refreshData();});
  supabase.channel('streetkart-shops').on('postgres_changes',{event:'*',schema:'public',table:'shops'},()=>refreshData()).subscribe();
}
init();
