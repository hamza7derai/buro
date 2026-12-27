import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, ChevronRight, EyeOff, ImagePlus, Package, Plus } from 'lucide-react';
import Sheet from '../components/caisse/Sheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import { useToast } from '../components/Toast';
import { useCategories } from '../hooks/useCategories';
import { useProducts } from '../hooks/useProducts';
import { flat } from '../lib/codes';
import { LEVELS, chainOf, childrenOf, emptyInto, moveProducts, placesFor, productsIn } from '../lib/categoryMoves';
import { categoryImage } from '../lib/categoryIcons';
import { shrinkImage } from '../lib/shrinkImage';
import { uploadProductImage } from '../lib/uploadImage';
import Dot from '../components/Dot';
import Loading from '../components/Loading';
import SortBooks, { bookShelves } from '../components/products/SortBooks';

const icon = 'press w-11 h-11 shrink-0 rounded-xl grid place-items-center text-[#0D47A1] disabled:opacity-25';
const big = 'press min-h-14 rounded-xl text-[18px] font-black disabled:opacity-50';
const articles = n => (n ? `${n} article${n > 1 ? 's' : ''}` : 'vide');

export default function Categories() {
  const { categories, addCategory, saveCategories, loading } = useCategories();
  const { products, updateMany } = useProducts();
  const toast = useToast();
  const [open, setOpen] = useState(() => new Set());
  const [sheet, setSheet] = useState(null); // { id } or { add: parentId }
  const [busy, setBusy] = useState(false);
  const toggle = id => setOpen(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  async function run(work, done) {
    setBusy(true);
    try { await work(); if (done) toast(done, 'success'); return true; }
    catch (err) { console.error(err); toast(navigator.onLine ? "Pas enregistré. Réessayez." : 'Pas de connexion. Réessayez une fois en ligne.', 'error'); return false; }
    finally { setBusy(false); }
  }
  function swap(cat, step) {
    const list = childrenOf(cat.parentId, categories);
    const i = list.findIndex(c => c.id === cat.id);
    [list[i], list[i + step]] = [list[i + step], list[i]];
    run(() => saveCategories(Object.fromEntries(list.map((c, order) => [c.id, { order }]))));
  }

  const row = (cat, depth, i, all) => {
    const kids = childrenOf(cat.id, categories);
    const shown = open.has(cat.id);
    const image = !depth && categoryImage(cat);
    return (
      <li key={cat.id} className={depth ? 'border-t border-[#E4EAF4]' : 'bg-white rounded-2xl overflow-hidden'}>
        <div className={`flex items-center gap-1 pr-2 ${depth ? 'min-h-[58px]' : 'min-h-[76px]'}`} style={{ paddingLeft: 8 + depth * 22 }}>
          <button onClick={() => toggle(cat.id)} disabled={depth === 2} aria-expanded={shown} aria-label={`${shown ? 'Fermer' : 'Ouvrir'} ${cat.name}`} className={`${icon} ${depth === 2 ? 'invisible' : ''}`}>{shown ? <ChevronDown size={24} /> : <ChevronRight size={24} />}</button>
          {!depth && <span className="w-12 h-12 shrink-0 mr-2 grid place-items-center text-[#0D47A1]">{image ? <img src={image} alt="" className="w-full h-full object-contain" /> : <Package size={28} />}</span>}
          <button onClick={() => setSheet({ id: cat.id })} className="press flex-1 min-w-0 py-2 text-left">
            <span className={`block leading-tight ${depth ? 'text-[17px] font-extrabold' : 'text-[19px] font-black'} ${cat.isVisible === false ? 'text-[#52617A] line-through' : ''}`}>{cat.name}</span>
            <span className="flex flex-wrap items-center gap-x-2 text-[15px] font-bold text-[#52617A]">{articles(productsIn(cat.id, categories, products).length)}{cat.isVisible === false && <span className="flex items-center gap-1 text-[#A33B00]"><EyeOff size={16} /> cachée</span>}</span>
          </button>
          <button disabled={busy || i === 0} onClick={() => swap(cat, -1)} aria-label={`Monter ${cat.name}`} className={icon}><ArrowUp size={22} /></button>
          <button disabled={busy || i === all.length - 1} onClick={() => swap(cat, 1)} aria-label={`Descendre ${cat.name}`} className={icon}><ArrowDown size={22} /></button>
        </div>
        {shown && depth < 2 && (
          <ul>
            {kids.map((c, k) => row(c, depth + 1, k, kids))}
            <li className="border-t border-[#E4EAF4]" style={{ paddingLeft: 8 + (depth + 1) * 22 }}><button onClick={() => setSheet({ add: cat.id })} className="press min-h-[52px] pl-3 text-[16px] font-extrabold text-[#0D47A1] flex items-center gap-2"><Plus size={20} /> {depth ? `Type dans ${cat.name}` : 'Sous-catégorie'}</button></li>
          </ul>
        )}
      </li>
    );
  };

  const mains = childrenOf(null, categories);
  const books = bookShelves(categories, products);
  const cat = sheet?.id && categories.find(c => c.id === sheet.id);
  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] px-3.5 py-4 md:px-8">
        <div className="max-w-[820px] mx-auto flex items-center gap-2">
          <Link to="/admin/produits" aria-label="Retour aux produits" className="press w-11 h-11 -ml-2 rounded-xl text-white grid place-items-center"><ArrowLeft size={24} /></Link>
          <h1 className="flex-1 text-white text-[26px] font-black leading-none">Catégories<Dot /></h1>
          <button onClick={() => setSheet({ add: '' })} className="press h-12 px-4 rounded-xl bg-[#FFC107] text-[16px] font-black flex items-center gap-2"><Plus size={21} /> Nouvelle</button>
        </div>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-[884px] mx-auto px-3.5 md:px-8 py-4 flex flex-col gap-3">
          <p className="text-[16px] font-bold text-[#52617A]">L'ordre ici est celui du site. Une catégorie sans article n'y apparaît pas.</p>
          {books?.todo > 0 && <button onClick={() => setSheet({ books: true })} className="press min-h-[68px] rounded-2xl bg-[#FFF1C2] px-5 py-3 flex items-center gap-3 text-left"><span className="flex-1"><b className="block text-[18px] font-black">Ranger les romans et histoires</b><span className="text-[15px] font-bold text-[#52617A]">Romans, romans scolaires, histoires pour enfants</span></span><ChevronRight size={24} className="text-[#0D47A1]" /></button>}
          {loading ? <p className="py-12 text-center text-[17px] font-bold text-[#52617A]"><Loading /></p> : <ul className="flex flex-col gap-2.5">{mains.map((c, i) => row(c, 0, i, mains))}</ul>}
        </div>
      </div>

      {sheet?.books && books && <SortBooks shelves={books} addCategory={addCategory} saveCategories={saveCategories} updateMany={updateMany} run={run} busy={busy} onClose={() => setSheet(null)} />}
      {sheet?.add !== undefined && sheet && <AddSheet parent={categories.find(c => c.id === sheet.add)} categories={categories} busy={busy} onClose={() => setSheet(null)} onAdd={async name => {
        const ok = await run(() => addCategory(name, sheet.add || null), `${name} ajoutée`);
        if (ok && sheet.add) setOpen(s => new Set(s).add(sheet.add));
        return ok;
      }} />}
      {cat && <EditSheet key={cat.id} cat={cat} categories={categories} products={products} busy={busy} onClose={() => setSheet(null)} run={run} updateMany={updateMany} saveCategories={saveCategories} />}
    </div>
  );
}

const sameName = (name, parentId, cats, except) => childrenOf(parentId, cats).some(c => c.id !== except && flat(c.name).trim() === flat(name).trim());

// Stays open, to type several in a row.
function AddSheet({ parent, categories, busy, onClose, onAdd }) {
  const [name, setName] = useState('');
  const [added, setAdded] = useState([]);
  const depth = parent ? chainOf(parent.id, categories).length : 0;
  const twin = name.trim() && sameName(name, parent?.id || null, categories);
  return (
    <Sheet title={parent ? `${LEVELS[depth]} dans ${parent.name}` : 'Nouvelle catégorie'} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={async e => { e.preventDefault(); const n = name.trim(); if (n && !twin && !busy && await onAdd(n)) { setAdded(a => [...a, n]); setName(''); } }}>
        <label className={labelCls}>Nom<input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder={['Sacs & Accessoires', 'Cahiers', 'Grands carreaux'][depth]} autoComplete="off" className={fieldCls} /></label>
        {twin && <p className="text-[16px] font-extrabold text-[#B3261E]">Ce nom existe déjà ici.</p>}
        {added.length > 0 && <p className="text-[16px] font-extrabold text-[#1B6B3A]">Ajouté : {added.join(', ')}</p>}
        <button disabled={busy || !name.trim() || !!twin} className={`${big} bg-[#FFC107]`}>Ajouter</button>
      </form>
    </Sheet>
  );
}

function EditSheet({ cat, categories, products, busy, onClose, run, updateMany, saveCategories }) {
  const [name, setName] = useState(cat.name);
  const [place, setPlace] = useState(cat.parentId || '');
  const [deleting, setDeleting] = useState(false);
  const [target, setTarget] = useState(cat.parentId || '');
  const depth = chainOf(cat.id, categories).length - 1;
  const kids = childrenOf(cat.id, categories);
  const mine = productsIn(cat.id, categories, products);
  const label = c => chainOf(c.id, categories).map(x => x.name).join(' › ');
  const byPlace = list => list.map(c => [c.id, label(c)]).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  const moved = place !== (cat.parentId || '');
  const renamed = name.trim() && name.trim() !== cat.name;
  const twin = (moved || renamed) && sameName(name, place || null, categories, cat.id);
  const what = LEVELS[depth].toLowerCase();

  // Products first: if the connection drops in between, doing it again finishes it.
  async function save() {
    const changes = moveProducts(cat, place || null, categories, products);
    const last = Math.max(-1, ...childrenOf(place, categories).map(c => c.order || 0));
    const ok = await run(async () => {
      if (changes.length) await updateMany(changes);
      await saveCategories({ [cat.id]: { name: name.trim(), ...(moved && { parentId: place || null, order: last + 1 }) } });
    }, moved ? 'Déplacée' : 'Nom changé');
    if (ok) onClose();
  }
  async function remove() {
    const ok = await run(async () => {
      if (mine.length) await updateMany(emptyInto(cat, target, categories, products));
      await saveCategories({ [cat.id]: null });
    }, `${cat.name} supprimée`);
    if (ok) onClose();
  }
  async function picture(file) {
    if (!file) return;
    await run(async () => { const image = await uploadProductImage(`categorie-${cat.id}`, await shrinkImage(file, 480, true)); await saveCategories({ [cat.id]: { image } }); }, 'Image changée');
  }

  if (deleting) {
    return (
      <Sheet title={`Supprimer ${cat.name} ?`} onClose={onClose}>
        {kids.length > 0 ? <p className="text-[17px] font-bold">Il y a encore {kids.map(k => k.name).join(', ')} dedans. Déplacez-les ou supprimez-les d'abord.</p> : <>
          {mine.length > 0 && <label className={labelCls}>{mine.length === 1 ? 'Son article va' : `Ses ${mine.length} articles vont`} dans<select value={target} onChange={e => setTarget(e.target.value)} className={fieldCls}><option value="">Choisir</option>{byPlace(categories.filter(c => c.id !== cat.id)).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>}
          <button disabled={busy || (mine.length > 0 && !target)} onClick={remove} className={`${big} bg-[#B3261E] text-white`}>{busy ? 'Un instant...' : 'Supprimer'}</button>
        </>}
        <button onClick={() => setDeleting(false)} className={`${big} bg-[#EAF0FA]`}>Retour</button>
      </Sheet>
    );
  }
  return (
    <Sheet title={cat.name} onClose={onClose}>
      {depth === 0 && (
        <label className="press relative flex items-center gap-4 rounded-2xl bg-[#EAF0FA] p-3 cursor-pointer focus-within:ring-2 focus-within:ring-[#0D47A1]">
          <span className="w-20 h-20 grid place-items-center text-[#0D47A1]">{categoryImage(cat) ? <img src={categoryImage(cat)} alt="" className="w-full h-full object-contain" /> : <ImagePlus size={32} />}</span>
          <span className="text-[17px] font-extrabold text-[#0D47A1]">{busy ? 'Un instant...' : 'Changer l\'image'}</span>
          <input type="file" accept="image/*" aria-label="Image de la catégorie" disabled={busy} onChange={e => { picture(e.target.files[0]); e.target.value = ''; }} className="absolute inset-0 opacity-0 cursor-pointer" />
        </label>
      )}
      <label className={labelCls}>Nom<input value={name} onChange={e => setName(e.target.value)} autoComplete="off" className={fieldCls} /></label>
      <label className={labelCls}>Rangée dans<select value={place} onChange={e => setPlace(e.target.value)} className={fieldCls}><option value="">Aucune, c'est une catégorie principale</option>{byPlace(placesFor(cat, categories)).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
      {moved && mine.length > 0 && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">{mine.length === 1 ? 'Son article la suit.' : `Ses ${mine.length} articles la suivent.`}</p>}
      {twin && <p className="text-[16px] font-extrabold text-[#B3261E]">Ce nom existe déjà à cet endroit.</p>}
      {(moved || renamed) && <button disabled={busy || !!twin || !name.trim()} onClick={save} className={`${big} bg-[#FFC107]`}>{busy ? 'Un instant...' : 'Enregistrer'}</button>}
      <label className="min-h-14 flex items-center gap-3 rounded-xl bg-[#EAF0FA] px-4 py-2.5 cursor-pointer">
        <input type="checkbox" checked={cat.isVisible !== false} disabled={busy} onChange={e => run(() => saveCategories({ [cat.id]: { isVisible: e.target.checked } }))} className="w-6 h-6 accent-[#0D47A1]" />
        <span><b className="block text-[17px] font-extrabold">Visible sur le site</b><span className="text-[15px] font-bold text-[#52617A]">Cachée, ses articles restent trouvables par la recherche.</span></span>
      </label>
      <button onClick={() => setDeleting(true)} className="press self-start min-h-11 text-[16px] font-extrabold text-[#B3261E] underline">Supprimer cette {what === 'type' ? 'ligne' : what}</button>
    </Sheet>
  );
}
