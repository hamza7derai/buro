import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useProducts } from '../hooks/useProducts';
import { useCategories } from '../hooks/useCategories';
import { TVA_RATES } from '../lib/invoices';
import { digits, similarNames, toNumber } from '../lib/productSmart';
import { shrinkImage } from '../lib/shrinkImage';
import { formatPrice } from '../lib/pricing';
import { useToast } from '../components/Toast';
import { uploadProductImage } from '../lib/uploadImage';
import ScanButton from '../components/ScanButton';
import PriceFields from '../components/products/PriceFields';
import ShelfFields from '../components/products/ShelfFields';
import { labelCls } from '../components/caisse/styles';
import { insideSum, movePromo } from '../lib/compose';
import PackFields, { kindOfPack } from '../components/products/PackFields';
import SeriesLinks from '../components/products/SeriesLinks';
import BrandDropdown from '../components/BrandDropdown';
import { db } from '../firebase';
import { doc, getDoc, collection, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ArrowLeft, Plus, X, Check } from 'lucide-react';
import Sheet from '../components/caisse/Sheet';
import { BOOK_LANGUAGES, isBookCategoryName, genreKey } from '../lib/bookMeta';
import { isRomans, ROMAN_GENRES } from '../lib/romans';
import { useBookGenres } from '../hooks/useBookGenres';
import { Section, Field, Toggle, Pill, ChipInput, Dropzone, ProductPicker, inputCls } from '../components/FormUI';
import Loading from '../components/Loading';

const PRODUCT_DRAFT_KEY = 'younasser_product_draft';

const BADGES = [
  { v: null, l: 'Aucun' },
  { v: 'nouveau', l: 'Nouveau' },
  { v: 'vedette', l: 'Vedette' },
];
const COLORS = { Bleu: '#1d4ed8', Rouge: '#dc2626', Noir: '#111827', Vert: '#16a34a', Jaune: '#facc15', Rose: '#ec4899', Orange: '#f97316', Violet: '#7c3aed', Marron: '#78350f', Gris: '#9ca3af', Blanc: '#ffffff', 'Bleu ciel': '#7dd3fc', Beige: '#e7d8b8' };
const num = v => toNumber(v) || 0;
const comma = n => (n || n === 0 ? String(n).replace('.', ',') : '');
const VARIANT_TYPE_PRESETS = ['Couleur', 'Taille'];

function emptyForm() {
  return {
    name: '', shortDescription: '', barcode: '', codes: [], sku: '',
    type: 'standard',
    mainImage: '', gallery: [],
    categoryId: '', subcategoryId: '', typeId: '', tags: [], brand: '',
    basePriceSell: '', basePriceCost: '', listPrice: '', discount: '', basePriceWholesale: '', tvaRate: 0,
    promo: { enabled: false, promoPrice: '', startDate: '', endDate: '' },
    totalStock: '', lowStockThreshold: 3,
    bulkOffersEnabled: false, bulkOffers: [],
    hasVariants: false, variantTypes: [], variantOptions: {}, variantOptionColors: {},
    manuelInfo: { level: '', grade: '', subject: '', edition: '', year: '' },
    bookInfo: { author: '', publisher: '', genres: [], language: '', pages: '', isbn: '', series: '', part: '', pick: '' },
    badge: null, isFeatured: false, isVisible: true,
    relatedProductIds: [], frequentlyBoughtWith: [], setParts: [], madeOf: [], priceFollows: false, pieces: [], packKind: '',
  };
}

function buildCombos(variantTypes, variantOptions) {
  if (!variantTypes.length) return [];
  const optionArrays = variantTypes.map(t => variantOptions[t] || []);
  if (optionArrays.some(arr => arr.length === 0)) return [];
  let combos = [{}];
  variantTypes.forEach((type, idx) => {
    const next = [];
    combos.forEach(combo => {
      optionArrays[idx].forEach(val => next.push({ ...combo, [type]: val }));
    });
    combos = next;
  });
  return combos.map(options => ({ options, key: variantTypes.map(t => options[t]).join(' / ') }));
}

// A percentage that follows a price, and the price that follows it.
function PercentInput({ value, onChange, label, className }) {
  const [text, setText] = useState(null); // while typing
  return <input inputMode="decimal" aria-label={label} value={text ?? (value > 0 ? comma(Math.round(value * 10) / 10) : '')} className={className}
    onChange={e => { const v = digits(e.target.value); setText(v); if (num(v) <= 100) onChange(num(v)); }} onBlur={() => setText(null)} />;
}

export default function ProductForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { isAdmin } = useAuth();
  const { products, createProductFull, updateProductFull, saveVariants, getCost, getSupplierPrice, costsLoaded, countProduct, findCode, moveStock } = useProducts();
  const { mainCategories, getCategory } = useCategories();

  const productIdRef = useRef(id || doc(collection(db, 'products')).id);
  const productId = productIdRef.current;

  const duplicateFrom = !isEditing ? location.state?.duplicateFrom : null;
  const isDuplicating = !!duplicateFrom;
  const nameInputRef = useRef(null);
  const costsFilledRef = useRef(false);
  const removedStockRef = useRef(new Map());
  const legacyCostRef = useRef(undefined);
  const loadedRef = useRef(null); // the product as it was when the form opened

  const [form, setForm] = useState(() => {
    const f = emptyForm();
    if (!isEditing && location.state?.prefillBarcode) f.barcode = location.state.prefillBarcode;
    if (!isEditing && location.state?.prefill) Object.assign(f, location.state.prefill);
    if (duplicateFrom) {
      const d = duplicateFrom;
      f.name = d.name + ' (copie)';
      f.barcode = '';
      f.sku = '';
      f.shortDescription = d.shortDescription || d.description || '';
      f.type = d.isManuel ? 'manuel' : 'standard';
      f.mainImage = d.mainImage || '';
      f.gallery = d.gallery || [];
      f.categoryId = d.categoryPath?.[0] || '';
      f.subcategoryId = d.categoryPath?.[1] || '';
      f.typeId = d.categoryPath?.[2] || '';
      f.tags = d.tags || [];
      f.brand = d.brand || '';
      f.basePriceSell = d.basePriceSell ?? '';
      f.basePriceCost = isAdmin ? (getCost(d) || '') : '';
      f.basePriceWholesale = d.basePriceWholesale ?? '';
      f.tvaRate = d.tvaRate || 0;
      f.promo = d.promo ? { ...d.promo } : { enabled: false, promoPrice: '', startDate: '', endDate: '' };
      f.totalStock = 0;
      f.lowStockThreshold = d.lowStockThreshold ?? 3;
      f.bulkOffersEnabled = d.bulkOffersEnabled || false;
      f.bulkOffers = (d.bulkOffers || []).map(l => ({ name: l.name || '', quantity: l.quantity ?? '', price: l.price ?? '', image: l.image || '', code: '' }));
      f.hasVariants = d.hasVariants || false;
      f.variantTypes = d.variantTypes || [];
      f.variantOptions = d.variantOptions ? { ...d.variantOptions } : {};
      f.variantOptionColors = d.variantOptionColors ? { ...d.variantOptionColors } : {};
      f.manuelInfo = d.manuelInfo ? { ...d.manuelInfo } : { level: '', grade: '', subject: '', edition: '', year: '' };
      const dupGenres = Array.isArray(d.bookInfo?.genres) && d.bookInfo.genres.length
        ? d.bookInfo.genres
        : d.bookInfo?.genre ? [genreKey(d.bookInfo.genre)].filter(Boolean) : [];
      f.bookInfo = d.bookInfo
        ? { author: d.bookInfo.author || '', publisher: d.bookInfo.publisher || '', genres: dupGenres, language: d.bookInfo.language || '', pages: d.bookInfo.pages ?? '', isbn: d.bookInfo.isbn || '', series: d.bookInfo.series || '', part: '', pick: '' }
        : { author: '', publisher: '', genres: [], language: '', pages: '', isbn: '', series: '', part: '', pick: '' };
      f.badge = d.badge || null;
      f.isFeatured = d.isFeatured || false;
      f.isVisible = d.isVisible !== false;
      f.relatedProductIds = d.relatedProductIds || [];
      f.setParts = d.setParts || [];
      f.madeOf = d.madeOf || [];
      f.priceFollows = !!d.priceFollows;
      f.pieces = (d.pieces || []).map(x => ({ ...x, code: '' })); // a code belongs to one product
      f.packKind = kindOfPack(d);
      f.frequentlyBoughtWith = d.frequentlyBoughtWith || [];
    }
    return f;
  });
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);

  const [variantRows, setVariantRows] = useState({});
  const [stockIsRight, setStockIsRight] = useState(false); // quantities by color, never counted
  const originalVariantIds = useRef({}); // key -> firestore doc id, for diffing on save

  const [mainUploading, setMainUploading] = useState(false);
  const [mainProgress, setMainProgress] = useState(0);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [galleryProgress, setGalleryProgress] = useState(0);

  const { genres: bookGenres, addGenre: addBookGenre } = useBookGenres();
  const [genreSearch, setGenreSearch] = useState('');
  const [showGenreDropdown, setShowGenreDropdown] = useState(false);
  const genreDropdownRef = useRef(null);

  const [newVariantTypeName, setNewVariantTypeName] = useState('');
  const [showCustomVariantType, setShowCustomVariantType] = useState(false);

  // ─── Draft auto-save (new products only — editing writes straight to Firebase) ───
  const [pendingDraft, setPendingDraft] = useState(null);
  const [draftSavedFlash, setDraftSavedFlash] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const pendingDraftRef = useRef(null);
  const formRef = useRef(form);
  const variantRowsRef = useRef(variantRows);
  const flashTimeoutRef = useRef(null);
  const draftOffRef = useRef(false);

  useEffect(() => { formRef.current = form; }, [form]);
  // A pack that follows its articles: their total of now, and the same % of promotion.
  const sum = useMemo(() => (form.packKind === 'made' && form.priceFollows ? insideSum(form, new Map(products.map(p => [p.id, p]))) : 0), [form, products]);
  const followed = sum > 0;
  useEffect(() => {
    if (!sum || loading) return;
    setForm(f => {
      const before = num(f.basePriceSell);
      if (Math.abs(before - sum) < 0.005) return f;
      const promo = f.promo.enabled && num(f.promo.promoPrice) > 0 ? { ...f.promo, promoPrice: comma(movePromo(num(f.promo.promoPrice), before, sum)) } : f.promo;
      return { ...f, basePriceSell: comma(sum), promo };
    });
  }, [sum, loading]);
  useEffect(() => { variantRowsRef.current = variantRows; }, [variantRows]);
  useEffect(() => { pendingDraftRef.current = pendingDraft; }, [pendingDraft]);

  // Check for an unsaved draft once, when first opening a brand-new (non-duplicate) form
  useEffect(() => {
    if (isEditing || isDuplicating) return;
    try {
      const raw = localStorage.getItem(PRODUCT_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.form) setPendingDraft(parsed);
      }
    } catch { /* corrupt draft, ignore */ }
  }, []);

  function writeDraft() {
    if (isEditing || draftOffRef.current || pendingDraftRef.current) return;
    try {
      localStorage.setItem(PRODUCT_DRAFT_KEY, JSON.stringify({ form: formRef.current, variantRows: variantRowsRef.current }));
      setDraftSavedFlash(true);
      if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
      flashTimeoutRef.current = setTimeout(() => setDraftSavedFlash(false), 2000);
    } catch { /* storage full/unavailable, ignore */ }
  }

  // Debounced save on every field change
  useEffect(() => {
    if (isEditing || pendingDraft) return;
    const t = setTimeout(writeDraft, 2000);
    return () => clearTimeout(t);
  }, [form, variantRows, isEditing, pendingDraft]);

  // Backup save every 5s regardless of change frequency
  useEffect(() => {
    if (isEditing) return;
    const interval = setInterval(writeDraft, 5000);
    return () => clearInterval(interval);
  }, [isEditing]);

  function handleResumeDraft() {
    if (pendingDraft?.form) setForm({ ...emptyForm(), ...pendingDraft.form });
    if (pendingDraft?.variantRows) setVariantRows(pendingDraft.variantRows);
    setPendingDraft(null);
  }

  function handleDiscardDraft() {
    localStorage.removeItem(PRODUCT_DRAFT_KEY);
    setPendingDraft(null);
  }

  function handleCancelClick() {
    if (!isEditing && localStorage.getItem(PRODUCT_DRAFT_KEY)) {
      setShowCancelConfirm(true);
    } else {
      navigate('/admin/produits');
    }
  }

  // Load existing product + variants when editing
  useEffect(() => {
    if (!isEditing) return;
    (async () => {
      const snap = await getDoc(doc(db, 'products', id));
      if (!snap.exists()) { toast('Produit introuvable', 'error'); navigate('/admin/produits'); return; }
      const data = snap.data();
      legacyCostRef.current = data.basePriceCost;
      loadedRef.current = data;
      setForm(f => ({
        ...f,
        name: data.name || '', shortDescription: data.shortDescription || '',
        barcode: data.barcode || '', codes: [...new Set([...(data.codes || []), (data.sku || '').trim()].filter(c => c && c !== data.barcode))], sku: '',
        type: data.isManuel || data.type === 'manuel' ? 'manuel' : 'standard',
        mainImage: data.mainImage || '', gallery: data.gallery || [],
        categoryId: data.categoryPath?.[0] || '', subcategoryId: data.categoryPath?.[1] || '', typeId: data.categoryPath?.[2] || '',
        tags: data.tags || [], brand: data.brand || '',
        basePriceSell: comma(data.basePriceSell || ''), basePriceCost: '', basePriceWholesale: data.basePriceWholesale ?? '', tvaRate: data.tvaRate || 0,
        promo: data.promo || { enabled: false, promoPrice: '', startDate: '', endDate: '' },
        totalStock: data.countedAt ? data.totalStock ?? 0 : '', lowStockThreshold: data.lowStockThreshold ?? 3,
        bulkOffersEnabled: data.bulkOffersEnabled || false,
        bulkOffers: (data.bulkOffers || []).map(l => ({
          name: l.name || '', quantity: l.quantity ?? '', price: l.price ?? '', image: l.image || '', code: l.code || '',
        })),
        hasVariants: data.hasVariants || false, variantTypes: data.variantTypes || [],
        variantOptions: data.variantOptions || {}, variantOptionColors: data.variantOptionColors || {},
        manuelInfo: data.manuelInfo || { level: '', grade: '', subject: '', edition: '', year: '' },
        bookInfo: (() => {
          const bi = data.bookInfo || {};
          const genres = Array.isArray(bi.genres) && bi.genres.length
            ? bi.genres
            : bi.genre ? [genreKey(bi.genre)].filter(Boolean) : [];
          return { author: bi.author || '', publisher: bi.publisher || '', genres, language: bi.language || '', pages: bi.pages ?? '', isbn: bi.isbn || '', series: bi.series || '', part: bi.part || '', pick: bi.pick || '' };
        })(),
        badge: data.badge || null, isFeatured: data.isFeatured || false, isVisible: data.isVisible !== false,
        setParts: data.setParts || [], madeOf: data.madeOf || [], priceFollows: !!data.priceFollows, pieces: data.pieces || [], packKind: kindOfPack(data), relatedProductIds: data.relatedProductIds || [], frequentlyBoughtWith: data.frequentlyBoughtWith || [],
      }));

      const varSnap = await getDocs(collection(db, 'products', id, 'variants'));
      const rows = {};
      const idsByKey = {};
      varSnap.docs.forEach(d => {
        const v = d.data();
        const types = data.variantTypes || [];
        const key = types.map(t => v.options?.[t]).join(' / ');
        rows[key] = {
          id: d.id, options: v.options || {}, label: v.label || key,
          image: v.image || '', priceSell: v.priceSell ?? '', priceCost: '', legacyCost: v.priceCost,
          stock: v.stock ?? '', loadedStock: v.stock ?? 0, barcode: v.barcode || '',
        };
        idsByKey[key] = d.id;
      });
      setVariantRows(rows);
      originalVariantIds.current = idsByKey;
      removedStockRef.current = new Map(varSnap.docs.map(d => [d.id, d.data().stock || 0]));
      setLoading(false);
    })();
  }, [id]);

  // Buy prices are loaded apart from the product (admin only): fill them in once
  // both have arrived.
  useEffect(() => {
    if (!isEditing || !isAdmin || !costsLoaded || loading || costsFilledRef.current) return;
    costsFilledRef.current = true;
    const legacy = { id, basePriceCost: legacyCostRef.current };
    const from = getSupplierPrice(legacy);
    setForm(f => ({ ...f, basePriceCost: comma(getCost(legacy) || ''), listPrice: comma(from.listPrice || ''), discount: comma(from.discount || '') }));
    setVariantRows(rows => Object.fromEntries(Object.entries(rows).map(([key, r]) => [
      key, { ...r, priceCost: r.id ? (getCost(legacy, { id: r.id, priceCost: r.legacyCost }) || '') : r.priceCost },
    ])));
  }, [isEditing, isAdmin, costsLoaded, loading, id, getCost, getSupplierPrice]);

  // Auto-select "(copie)" in the name field when duplicating so the user can type immediately
  useEffect(() => {
    if (!isDuplicating || !nameInputRef.current) return;
    const input = nameInputRef.current;
    const copieStart = input.value.lastIndexOf(' (copie)');
    if (copieStart !== -1) {
      input.focus();
      input.setSelectionRange(copieStart, input.value.length);
    }
  }, []);

  // When duplicating a product that has variants, load original variant rows but clear barcodes/stock
  useEffect(() => {
    if (!isDuplicating || !duplicateFrom?.hasVariants) return;
    (async () => {
      const varSnap = await getDocs(collection(db, 'products', duplicateFrom.id, 'variants'));
      const rows = {};
      varSnap.docs.forEach(d => {
        const v = d.data();
        const types = duplicateFrom.variantTypes || [];
        const key = types.map(t => v.options?.[t]).join(' / ');
        rows[key] = {
          options: v.options || {},
          label: v.label || key,
          image: v.image || '',
          priceSell: v.priceSell ?? '',
          priceCost: isAdmin ? (getCost(duplicateFrom, { id: d.id, ...v }) || '') : '',
          stock: 0,
          barcode: '',
        };
      });
      setVariantRows(rows);
    })();
  }, []);

  // Opened from the short form on one part.
  useEffect(() => {
    if (!loading && location.state?.section) document.getElementById(location.state.section)?.scrollIntoView({ block: 'start' });
  }, [loading, location.state?.section]);

  const combos = useMemo(() => buildCombos(form.variantTypes, form.variantOptions), [form.variantTypes, form.variantOptions]);

  useEffect(() => {
    if (!form.hasVariants) return;
    setVariantRows(prev => {
      const next = {};
      combos.forEach(c => {
        next[c.key] = prev[c.key] || {
          options: c.options, label: c.key,
          image: '', priceSell: form.basePriceSell || '', priceCost: form.basePriceCost || '',
          stock: '', barcode: '',
        };
      });
      return next;
    });
  }, [combos, form.hasVariants]);

  useEffect(() => {
    if (!showGenreDropdown) return;
    function handleClickOutside(e) {
      if (genreDropdownRef.current && !genreDropdownRef.current.contains(e.target)) {
        setShowGenreDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showGenreDropdown]);

  function set(field, value) { setForm(f => ({ ...f, [field]: value })); }
  function setNested(field, sub, value) { setForm(f => ({ ...f, [field]: { ...f[field], [sub]: value } })); }

  // ─── Images ───
  async function handleMainImage(file) {
    setMainUploading(true);
    setMainProgress(0);
    try {
      const url = await uploadProductImage(productId, await shrinkImage(file), setMainProgress);
      set('mainImage', url);
    } catch (err) {
      console.error(err);
      toast('Erreur lors du téléchargement de l\'image', 'error');
    } finally {
      setMainUploading(false);
    }
  }

  async function handleGalleryImage(file) {
    if (form.gallery.length >= 6) return;
    setGalleryUploading(true);
    setGalleryProgress(0);
    try {
      const url = await uploadProductImage(productId, await shrinkImage(file), setGalleryProgress);
      setForm(f => ({ ...f, gallery: [...f.gallery, url] }));
    } catch (err) {
      console.error(err);
      toast('Erreur lors du téléchargement de l\'image', 'error');
    } finally {
      setGalleryUploading(false);
    }
  }

  function removeGalleryImage(idx) {
    setForm(f => ({ ...f, gallery: f.gallery.filter((_, i) => i !== idx) }));
  }

  // ─── Genre multi-select ───
  function addGenreChip(frName) {
    if (!form.bookInfo.genres.includes(frName)) {
      setNested('bookInfo', 'genres', [...form.bookInfo.genres, frName]);
    }
    setGenreSearch('');
    setShowGenreDropdown(false);
  }

  async function handleCreateAndAddGenre() {
    const name = genreSearch.trim();
    if (!name) return;
    await addBookGenre({ fr: name, ar: '' });
    addGenreChip(name);
  }

  // ─── Variant types/options ───
  function toggleVariantType(type) {
    setForm(f => {
      const active = f.variantTypes.includes(type);
      return {
        ...f,
        variantTypes: active ? f.variantTypes.filter(t => t !== type) : [...f.variantTypes, type],
      };
    });
  }

  function addCustomVariantType() {
    const name = newVariantTypeName.trim();
    if (!name || form.variantTypes.includes(name)) return;
    setForm(f => ({ ...f, variantTypes: [...f.variantTypes, name] }));
    setNewVariantTypeName(''); setShowCustomVariantType(false);
  }

  function addVariantOption(type, value) {
    setForm(f => ({
      ...f,
      variantOptions: { ...f.variantOptions, [type]: [...(f.variantOptions[type] || []), value] },
    }));
  }

  function removeVariantOption(type, idx) {
    setForm(f => ({
      ...f,
      variantOptions: { ...f.variantOptions, [type]: f.variantOptions[type].filter((_, i) => i !== idx) },
    }));
  }

  function setVariantOptionColor(value, color) {
    setForm(f => ({ ...f, variantOptionColors: { ...f.variantOptionColors, [value]: color } }));
  }

  function updateVariantRow(key, field, value) {
    setVariantRows(prev => ({ ...prev, [key]: { ...prev[key], [field]: value } }));
  }

  async function handleVariantImage(key, file) {
    try {
      const url = await uploadProductImage(productId, await shrinkImage(file), () => {});
      updateVariantRow(key, 'image', url);
    } catch (err) {
      console.error(err);
      toast('Erreur lors du téléchargement', 'error');
    }
  }

  // ─── Vente en gros (lots) ───
  function addBulkOffer() {
    setForm(f => ({ ...f, bulkOffers: [...f.bulkOffers, { name: '', quantity: '', price: '', image: '', code: '' }] }));
  }

  function updateBulkOffer(idx, field, value) {
    setForm(f => ({ ...f, bulkOffers: f.bulkOffers.map((l, i) => i === idx ? { ...l, [field]: value } : l) }));
  }

  function removeBulkOffer(idx) {
    setForm(f => ({ ...f, bulkOffers: f.bulkOffers.filter((_, i) => i !== idx) }));
  }

  async function handleBulkOfferImage(idx, file) {
    try {
      const url = await uploadProductImage(productId, await shrinkImage(file), () => {});
      updateBulkOffer(idx, 'image', url);
    } catch (err) {
      console.error(err);
      toast('Erreur lors du téléchargement', 'error');
    }
  }

  // The quantity is only touched when it was edited here: sales made while the
  // form was open must not be overwritten by the number it was opened with.
  async function saveStockChange() {
    if (form.packKind === 'made') return;
    const before = loadedRef.current || {};
    const note = 'Fiche produit';
    if (!form.hasVariants) {
      const typed = String(form.totalStock).trim();
      if (typed === '' || (before.countedAt && parseInt(typed) === before.totalStock)) return;
      await countProduct({ id: productId, name: form.name.trim() }, { total: parseInt(typed) || 0 }, { type: 'correction', note });
      return;
    }
    if (before.stockByVariant === false) return;
    // Never counted, or had no colors until now: the old total means nothing, the
    // quantities typed for each color are the real ones.
    const rows = combos.map(c => variantRows[c.key] || {});
    const typed = rows.some(r => (r.id ? (parseInt(r.stock) || 0) !== (r.loadedStock || 0) : String(r.stock ?? '').trim() !== ''));
    if ((!before.countedAt || !before.hasVariants) && (typed || stockIsRight)) {
      const total = rows.reduce((n, r) => n + (parseInt(r.stock) || 0), 0);
      await countProduct({ id: productId, name: form.name.trim(), hasVariants: true }, { total, byColor: true }, { type: 'correction', note });
      return;
    }
    const kept = new Set(combos.map(c => variantRows[c.key]?.id).filter(Boolean));
    let delta = 0;
    combos.forEach(c => {
      const r = variantRows[c.key] || {};
      delta += (parseInt(r.stock) || 0) - (r.id ? (r.loadedStock || 0) : 0);
    });
    removedStockRef.current.forEach((stock, id) => { if (!kept.has(id)) delta -= stock; });
    if (!delta) return;
    const batch = writeBatch(db);
    moveStock(batch, [{ productId, delta }], { type: 'correction', note });
    await batch.commit();
  }

  // ─── Save ───
  async function handleSave() {
    if (!form.name.trim()) { toast('Nom du produit requis', 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer un produit', 'error'); return; }
    if (!num(form.basePriceSell) && loadedRef.current?.basePriceSell > 0) { toast('Mettez un prix de vente', 'error'); return; }
    const lots = form.bulkOffersEnabled ? form.bulkOffers.filter(l => l.name.trim() || l.quantity || l.price || l.code) : [];
    if (lots.some(l => !(parseInt(l.quantity) > 0) || !num(l.price))) { toast('Vente en gros : mettez la quantité et le prix', 'error'); return; }
    if (form.promo.enabled && !(num(form.promo.promoPrice) > 0 && num(form.promo.promoPrice) < num(form.basePriceSell))) { toast('Le prix promo doit être plus bas que le prix de vente', 'error'); return; }
    if (form.hasVariants && !combos.length) { toast('Ajoutez au moins une couleur ou une taille', 'error'); return; }
    // Two products answering to one code would make the caisse sell the wrong one.
    const lotCodes = lots.map(l => (l.code || '').trim()).filter(Boolean);
    const colorCodes = form.hasVariants ? combos.map(c => (variantRows[c.key]?.barcode || '').trim()).filter(Boolean) : [];
    const made = form.packKind === 'made' ? form.madeOf : [];
    const pieces = form.packKind === 'pieces' ? form.pieces.map(x => ({ name: x.name.trim(), code: x.code.trim() })).filter(x => x.name || x.code) : [];
    if (form.packKind === 'made' && !made.length) { toast('Pack : choisissez ce qu\'il contient', 'error'); return; }
    if (form.packKind === 'pieces' && (pieces.length < 2 || pieces.some(x => !x.name || !x.code))) { toast('Pack : mettez le nom et le code de chaque livre', 'error'); return; }
    if (made.length && form.hasVariants) { toast('Un pack ne peut pas avoir de couleurs ou de tailles', 'error'); return; }
    const newCodes = [form.barcode.trim(), ...form.codes, ...lotCodes, ...pieces.map(x => x.code)].filter(Boolean);
    if (new Set(newCodes.map(c => c.toLowerCase())).size !== newCodes.length) {
      toast('Un code est écrit deux fois', 'error');
      return;
    }
    // Colors may share one code, also with the product itself.
    for (const code of [...newCodes, ...colorCodes]) {
      const used = findCode(code);
      if (used && used.product.id !== productId) {
        toast(`Le code ${code} est déjà utilisé par ${used.product.name}`, 'error');
        return;
      }
    }
    if (!isEditing || form.name.trim() !== loadedRef.current?.name) {
      const twin = similarNames(form.name, products, productId).find(s => s.same)?.product;
      if (twin && !window.confirm(`« ${twin.name} » existe déjà. Enregistrer quand même ?`)) return;
    }
    // Saving without them would replace the real buy prices with empty ones.
    if (isAdmin && (!costsLoaded || (isEditing && !costsFilledRef.current))) {
      toast("Prix d'achat indisponibles. Vérifiez la connexion et réessayez.", 'error');
      return;
    }
    const cost = isAdmin ? { basePriceCost: num(form.basePriceCost), listPrice: num(form.listPrice), discount: num(form.discount) } : null;
    setSaving(true);
    try {
      const isManuelType = form.type === 'manuel';
      const selectedCatName = mainCategories.find(c => c.id === form.categoryId)?.name || '';
      const isBookCat = isBookCategoryName(selectedCatName);

      const payload = {
        name: form.name.trim(),
        slug: form.name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
        barcode: form.barcode.trim(),
        codes: form.codes,
        sku: form.sku.trim(),
        description: form.shortDescription.trim(),
        shortDescription: form.shortDescription.trim(),
        mainImage: form.mainImage,
        gallery: form.gallery,
        categoryId: isManuelType ? null : (form.categoryId || null),
        categoryPath: isManuelType ? ['Manuels scolaires'] : [form.categoryId, form.subcategoryId, form.subcategoryId && form.typeId].filter(Boolean),
        subcategory: isManuelType ? '' : (form.subcategoryId || ''),
        famille: isManuelType ? 'Manuels scolaires' : '',
        tags: form.tags,
        brand: form.brand.trim(),
        type: form.type,
        isManuel: isManuelType,
        isPack: false,
        manuelInfo: isManuelType ? form.manuelInfo : null,
        isBook: isBookCat && !!(form.bookInfo.author || form.bookInfo.publisher || form.bookInfo.genres?.length || form.bookInfo.series || form.bookInfo.pick),
        bookInfo: isBookCat ? {
          author: form.bookInfo.author.trim(),
          publisher: form.bookInfo.publisher.trim(),
          genres: form.bookInfo.genres || [],
          language: form.bookInfo.language || '',
          pages: parseInt(form.bookInfo.pages) || null,
          isbn: form.bookInfo.isbn.trim(),
          series: (form.bookInfo.series || '').trim(),
          part: parseInt(form.bookInfo.part) || null,
          pick: (form.bookInfo.pick || '').trim(),
        } : null,
        basePriceSell: num(form.basePriceSell),
        basePriceWholesale: num(form.basePriceWholesale),
        tvaRate: Number(form.tvaRate) || 0,
        promo: {
          enabled: form.promo.enabled,
          promoPrice: num(form.promo.promoPrice),
          startDate: form.promo.startDate || null,
          endDate: form.promo.endDate || null,
        },
        variantPricingEnabled: form.hasVariants,
        hasVariants: form.hasVariants,
        variantTypes: form.hasVariants ? form.variantTypes : [],
        variantOptions: form.hasVariants ? form.variantOptions : {},
        variantOptionColors: form.hasVariants ? form.variantOptionColors : {},
        lowStockThreshold: parseInt(form.lowStockThreshold) || 3,
        bulkOffersEnabled: form.bulkOffersEnabled,
        bulkOffers: form.bulkOffersEnabled
          ? lots.map(l => {
                const quantity = parseInt(l.quantity) || 0;
                const price = num(l.price);
                const unitPrice = quantity > 0 ? Math.round((price / quantity) * 100) / 100 : 0;
                const baseSell = num(form.basePriceSell);
                const savingsPercent = baseSell > 0 ? Math.max(0, Math.round((1 - unitPrice / baseSell) * 100)) : 0;
                return { name: l.name.trim() || `Lot de ${quantity}`, quantity, price, unitPrice, savingsPercent, image: l.image || '', code: (l.code || '').trim() };
              })
          : [],
        status: 'active',
        isVisible: form.isVisible,
        isFeatured: form.isFeatured,
        badge: form.badge,
        relatedProductIds: form.relatedProductIds,
        setParts: form.packKind === 'set' ? form.setParts : [],
        madeOf: made,
        priceFollows: made.length > 0 && !!form.priceFollows,
        pieces,
        frequentlyBoughtWith: form.frequentlyBoughtWith,
      };

      if (isEditing) {
        await updateProductFull(productId, payload, cost);
      } else {
        const entered = form.hasVariants
          ? combos.map(c => variantRows[c.key]?.stock)
          : [form.totalStock];
        const total = entered.reduce((s, n) => s + (parseInt(n) || 0), 0);
        const counted = entered.some(n => n !== '' && n !== undefined && n !== null);
        await createProductFull(productId, {
          ...payload,
          totalStock: made.length ? 0 : total,
          ...(form.hasVariants && { stockByVariant: true }),
          ...(counted && !made.length && { countedAt: serverTimestamp() }),
        }, cost);
      }

      if (form.hasVariants) {
        const rowsToSave = combos.map(c => ({ ...variantRows[c.key], options: c.options, label: c.key }));
        const keptKeys = new Set(combos.map(c => c.key));
        const idsToDelete = Object.entries(originalVariantIds.current)
          .filter(([key]) => !keptKeys.has(key))
          .map(([, vid]) => vid);
        await saveVariants(productId, rowsToSave.map(r => ({
          ...r,
          // Left empty (added before the price was typed): same as the product.
          priceSell: num(r.priceSell) || num(form.basePriceSell),
          priceCost: num(r.priceCost) || num(form.basePriceCost),
          stock: parseInt(r.stock) || 0,
          stockDelta: r.id ? (parseInt(r.stock) || 0) - (r.loadedStock || 0) : 0,
          minStock: parseInt(form.lowStockThreshold) || 3,
        })), idsToDelete, isAdmin);
      } else if (isEditing) {
        const idsToDelete = Object.values(originalVariantIds.current);
        if (idsToDelete.length) await saveVariants(productId, [], idsToDelete, isAdmin);
      }

      if (isEditing) await saveStockChange();

      if (!isEditing) localStorage.removeItem(PRODUCT_DRAFT_KEY);
      toast(`${form.name} ${isEditing ? 'mis à jour' : 'ajouté'}`);
      navigate('/admin/produits');
    } catch (err) {
      console.error(err);
      toast('Erreur lors de la sauvegarde', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="h-full flex items-center justify-center bg-[#F3F6FB] text-[17px] font-bold text-[#52617A]"><Loading /></div>;
  }

  const sharedStock = isEditing && loadedRef.current?.stockByVariant === false;
  const isBookCategory = isBookCategoryName(mainCategories.find(c => c.id === form.categoryId)?.name);
  const filteredBookGenres = bookGenres.filter(g =>
    !form.bookInfo.genres.includes(g.fr) &&
    (!genreSearch.trim() || g.fr.toLowerCase().includes(genreSearch.toLowerCase()))
  );

  const isRoman = isRomans(getCategory(form.subcategoryId));
  const seriesNames = [...new Set(products.map(p => p.bookInfo?.series).filter(Boolean))];

  const section = location.state?.section;
  const base = num(form.basePriceSell);
  const place = { manuel: form.type === 'manuel', categoryId: form.categoryId, subcategoryId: form.subcategoryId, typeId: form.typeId, ...form.manuelInfo };
  const priceOf = { price: form.basePriceSell, list: form.listPrice, discount: form.discount, cost: form.basePriceCost };
  const colorType = form.variantTypes.find(t => /coul/i.test(t));
  const small = `${inputCls} !px-3`;
  const everywhere = (field, value) => setVariantRows(rows => Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, { ...r, [field]: value }])));

  return (
    <div className="h-full w-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] px-3.5 py-3 md:px-8">
        <div className="max-w-[760px] mx-auto flex items-center gap-2">
          <button type="button" onClick={handleCancelClick} aria-label="Retour" className="press w-11 h-11 -ml-2 rounded-xl text-white grid place-items-center"><ArrowLeft size={24} /></button>
          <h1 className="flex-1 min-w-0 truncate text-white text-[22px] font-black"><bdi>{isEditing ? form.name || 'Produit' : isDuplicating ? 'Copie' : 'Nouveau produit'}</bdi></h1>
        </div>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-[760px] mx-auto px-3.5 md:px-8 py-3.5 flex flex-col gap-3">
        {pendingDraft && (
          <div className="bg-[#FFF1C2] rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2 text-[16px] font-extrabold">
            <span className="flex-1 min-w-[180px]">Un produit commencé n'a pas été enregistré{pendingDraft.form?.name ? <> : <bdi>{pendingDraft.form.name}</bdi></> : ''}</span>
            <button type="button" onClick={handleDiscardDraft} className="press h-11 px-4 rounded-xl bg-white">Effacer</button>
            <button type="button" onClick={handleResumeDraft} className="press h-11 px-4 rounded-xl bg-[#0D47A1] text-white">Reprendre</button>
          </div>
        )}

        <Section>
          <label className={labelCls}>Nom<input ref={nameInputRef} dir="auto" value={form.name} onChange={e => set('name', e.target.value)} className={inputCls} placeholder="Cahier 96 pages grands carreaux" autoFocus={!section && !isEditing} autoComplete="off" /></label>
          <label className={labelCls}>Code-barres<span className="flex items-center gap-2"><input value={form.barcode} onChange={e => set('barcode', e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} placeholder="Scanner ou taper" autoComplete="off" className={inputCls} /><ScanButton onCode={v => set('barcode', v)} /></span></label>
          <Field label="Codes courts, à taper à la caisse" hint="Le code-barres et le code court marchent pareil. Un seul suffit.">
            <ChipInput values={form.codes} onAdd={v => set('codes', form.codes.some(c => c.toLowerCase() === v.toLowerCase()) ? form.codes : [...form.codes, v])} onRemove={i => set('codes', form.codes.filter((_, j) => j !== i))} label="Code court" placeholder="Ex. cca5, puis Entrée" />
          </Field>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            <Dropzone src={form.mainImage} onFile={handleMainImage} uploading={mainUploading} progress={mainProgress} onRemove={() => set('mainImage', '')} />
            {form.gallery.map((src, i) => <Dropzone key={i} src={src} onRemove={() => removeGalleryImage(i)} />)}
            {form.mainImage && form.gallery.length < 6 && <Dropzone src="" onFile={handleGalleryImage} uploading={galleryUploading} progress={galleryProgress} />}
          </div>
          <Toggle checked={form.isVisible} onChange={v => set('isVisible', v)} label="Visible sur le site" />
        </Section>

        <Section title="Prix">
          {followed && <p className="bg-[#F3F6FB] rounded-2xl p-4 text-[16px] font-extrabold">{formatPrice(base)}<span className="block text-[14px] font-bold text-[#52617A]">Le total des articles du pack. Pour le vendre moins cher, mettez une promotion.</span></p>}
          <PriceFields value={priceOf} noPrice={followed} admin={isAdmin && form.packKind !== 'made'} ready={costsLoaded} onChange={v => setForm(f => ({ ...f, basePriceSell: v.price, listPrice: v.list, discount: v.discount, basePriceCost: v.cost }))}>
            <label className={labelCls}>TVA (factures)<select value={form.tvaRate} onChange={e => set('tvaRate', Number(e.target.value))} className={inputCls}>{TVA_RATES.map(r => <option key={r} value={r}>{r} %</option>)}</select></label>
          </PriceFields>
        </Section>

        <Section title="Catégorie" id="marque">
          <ShelfFields value={place} products={products} onChange={v => setForm(f => ({ ...f, type: v.manuel ? 'manuel' : 'standard', categoryId: v.categoryId, subcategoryId: v.subcategoryId, typeId: v.typeId, manuelInfo: { ...f.manuelInfo, level: v.level, grade: v.grade, subject: v.subject, edition: v.edition } }))} />
          {place.manuel
            ? <label className={labelCls}>Année scolaire<input value={form.manuelInfo.year} onChange={e => setNested('manuelInfo', 'year', e.target.value)} className={inputCls} placeholder="2026-2027" /></label>
            : <Field label="Marque"><BrandDropdown value={form.brand} onChange={v => set('brand', v)} placeholder="Chercher ou ajouter" /></Field>}
          <Field label="Tags, d'autres mots pour le trouver"><ChipInput values={form.tags} onAdd={v => set('tags', form.tags.includes(v) ? form.tags : [...form.tags, v])} onRemove={i => set('tags', form.tags.filter((_, j) => j !== i))} label="Tag" placeholder="Ex. bic, rentrée, دفتر" /></Field>
        </Section>

        <Section title="Pack" id="pack" startOpen={section === 'pack' || !!form.packKind} summary="Plusieurs articles vendus ensemble">
          <PackFields form={form} set={set} products={products} productId={productId} getCost={isAdmin ? getCost : null} />
        </Section>

        {!form.hasVariants && form.packKind !== 'made' && (
          <Section title="Stock">
            <div className="grid grid-cols-2 gap-3">
              <label className={labelCls}>Quantité<input inputMode="numeric" value={form.totalStock} onChange={e => set('totalStock', e.target.value.replace(/[^\d-]/g, '').slice(0, 6))} placeholder="Pas comptée" className={inputCls} /></label>
              <label className={labelCls}>Prévenir à partir de<input inputMode="numeric" value={form.lowStockThreshold} onChange={e => set('lowStockThreshold', e.target.value.replace(/\D/g, '').slice(0, 4))} className={inputCls} /></label>
            </div>
          </Section>
        )}

        <Section title="Vente en gros" id="gros" startOpen={section === 'gros'} summary={form.bulkOffersEnabled && form.bulkOffers.length ? form.bulkOffers.map(l => `${l.name || `Lot de ${l.quantity}`} ${formatPrice(num(l.price))}`).join(', ') : 'Boîte de 50, paquet de 10...'}>
          {form.bulkOffersEnabled && form.bulkOffers.map((lot, idx) => {
            const quantity = parseInt(lot.quantity) || 0;
            const unit = quantity > 0 ? num(lot.price) / quantity : 0;
            return (
              <div key={idx} className="bg-[#F3F6FB] rounded-2xl p-3.5 flex flex-col gap-3">
                <div className="flex items-end gap-2">
                  <label className={`${labelCls} flex-1 min-w-0`}>Nom<input value={lot.name} onChange={e => updateBulkOffer(idx, 'name', e.target.value)} placeholder={quantity ? `Lot de ${quantity}` : 'Boîte de 50'} className={small} /></label>
                  <button type="button" onClick={() => removeBulkOffer(idx)} aria-label="Enlever ce lot" className="press w-[52px] h-[52px] shrink-0 rounded-xl bg-white text-[#B3261E] grid place-items-center"><X size={20} /></button>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <label className={labelCls}>Quantité<input inputMode="numeric" value={lot.quantity} onChange={e => updateBulkOffer(idx, 'quantity', e.target.value.replace(/\D/g, '').slice(0, 5))} className={small} /></label>
                  <label className={labelCls}>Prix (DH)<input inputMode="decimal" value={comma(lot.price)} onChange={e => updateBulkOffer(idx, 'price', digits(e.target.value))} className={small} /></label>
                  <label className={labelCls}>Remise %<PercentInput label={`Remise lot ${idx + 1}`} value={base > 0 && unit > 0 ? (1 - unit / base) * 100 : 0} onChange={n => { if (quantity && base) updateBulkOffer(idx, 'price', comma(Math.round(quantity * base * (100 - n)) / 100)); }} className={small} /></label>
                </div>
                <div className="flex items-end gap-2.5">
                  <label className={`${labelCls} flex-1 min-w-0`}>Code de la boîte<span className="flex items-center gap-2"><input value={lot.code || ''} onChange={e => updateBulkOffer(idx, 'code', e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} placeholder="Facultatif" autoCapitalize="off" autoComplete="off" className={small} /><ScanButton onCode={v => updateBulkOffer(idx, 'code', v)} /></span></label>
                  <div className="w-[84px] shrink-0"><Dropzone src={lot.image} onFile={f => handleBulkOfferImage(idx, f)} onRemove={() => updateBulkOffer(idx, 'image', '')} /></div>
                </div>
                {unit > 0 && <p className={`text-[16px] font-extrabold ${base > 0 && unit > base ? 'text-[#B3261E]' : 'text-[#52617A]'}`}>{formatPrice(unit)} la pièce{base > 0 && unit > base ? ', plus cher que le prix normal' : ''}</p>}
              </div>
            );
          })}
          <button type="button" onClick={() => { if (!form.bulkOffersEnabled) set('bulkOffersEnabled', true); if (form.bulkOffersEnabled || !form.bulkOffers.length) addBulkOffer(); }} className="press h-[52px] rounded-xl border border-[#C9D5E8] text-[16px] font-extrabold flex items-center justify-center gap-2"><Plus size={20} /> {form.bulkOffersEnabled || !form.bulkOffers.length ? 'Ajouter une boîte ou un lot' : 'Remettre les lots'}</button>
        </Section>

        <Section title="Couleurs et tailles" id="couleurs" startOpen={section === 'couleurs'} summary={form.hasVariants && combos.length ? combos.map(c => c.key).join(', ') : 'Aucune'}>
          <Toggle checked={form.hasVariants} onChange={v => setForm(f => ({ ...f, hasVariants: v, variantTypes: v && !f.variantTypes.length ? ['Couleur'] : f.variantTypes }))} label="Ce produit existe en plusieurs couleurs ou tailles" />
          {form.hasVariants && (
            <>
              <div className="flex flex-wrap gap-2 items-center">
                {VARIANT_TYPE_PRESETS.map(t => <Pill key={t} active={form.variantTypes.includes(t)} onClick={() => toggleVariantType(t)}>{t}</Pill>)}
                {form.variantTypes.filter(t => !VARIANT_TYPE_PRESETS.includes(t)).map(t => <Pill key={t} active onClick={() => toggleVariantType(t)}>{t}</Pill>)}
                {showCustomVariantType
                  ? <input autoFocus value={newVariantTypeName} onChange={e => setNewVariantTypeName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomVariantType(); } }} onBlur={addCustomVariantType} placeholder="Ex. Réglure" aria-label="Autre type" className="h-11 w-36 rounded-xl border border-[#C9D5E8] px-3 text-[16px] font-bold outline-none" />
                  : <button type="button" onClick={() => setShowCustomVariantType(true)} className="press min-h-11 px-2 text-[15px] font-extrabold text-[#0D47A1] underline">+ Autre</button>}
              </div>
              {form.variantTypes.map(type => (
                <Field key={type} label={type}>
                  <ChipInput values={form.variantOptions[type] || []} onAdd={v => { if (!(form.variantOptions[type] || []).includes(v)) addVariantOption(type, v); }} onRemove={i => removeVariantOption(type, i)} label={type} placeholder={type === colorType ? 'Autre couleur, puis Entrée' : 'Ex. A4, puis Entrée'} />
                  {type === colorType && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {Object.keys(COLORS).filter(c => !(form.variantOptions[type] || []).includes(c)).map(c => <button type="button" key={c} onClick={() => { addVariantOption(type, c); setVariantOptionColor(c, COLORS[c]); }} className="press min-h-11 px-3 rounded-xl bg-[#F3F6FB] text-[15px] font-extrabold flex items-center gap-2"><span className="w-5 h-5 rounded-full border border-[#C9D5E8]" style={{ background: COLORS[c] }} />{c}</button>)}
                    </div>
                  )}
                </Field>
              ))}
              {combos.length > 1 && base > 0 && combos.some(c => num(variantRows[c.key]?.priceSell) !== base) && <button type="button" onClick={() => everywhere('priceSell', form.basePriceSell)} className="press self-start min-h-11 px-4 rounded-xl bg-[#EAF0FA] text-[#0D47A1] text-[16px] font-extrabold">Mettre {formatPrice(base)} partout</button>}
              {isEditing && !sharedStock && !loadedRef.current?.countedAt && combos.some(c => parseInt(variantRows[c.key]?.stock) > 0) && (
                <div className="bg-[#FFF6DA] rounded-2xl px-4 py-3 flex flex-col gap-1">
                  <p className="text-[16px] font-extrabold">Ce produit n'est pas encore compté : la caisse affiche « ? ».</p>
                  <Toggle checked={stockIsRight} onChange={setStockIsRight} label="Les quantités ci-dessous sont justes" />
                </div>
              )}
              {combos.map(c => {
                const row = variantRows[c.key] || {};
                const color = c.options[colorType];
                return (
                  <div key={c.key} className="bg-[#F3F6FB] rounded-2xl p-3.5 flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                      {colorType && <input type="color" value={form.variantOptionColors[color] || COLORS[color] || '#cccccc'} onChange={e => setVariantOptionColor(color, e.target.value)} aria-label={`Couleur ${color}`} className="w-11 h-11 shrink-0 rounded-xl border border-[#C9D5E8] bg-white p-1" />}
                      <span className="flex-1 min-w-0 text-[18px] font-black"><bdi>{c.key}</bdi></span>
                      <div className="w-[84px] shrink-0 [&>div]:h-16"><Dropzone src={row.image} onFile={f => handleVariantImage(c.key, f)} onRemove={() => updateVariantRow(c.key, 'image', '')} /></div>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <label className={labelCls}>Vente<input inputMode="decimal" value={comma(row.priceSell)} onChange={e => updateVariantRow(c.key, 'priceSell', digits(e.target.value))} aria-label={`Prix ${c.key}`} className={small} /></label>
                      {isAdmin && <label className={labelCls}>Achat<input inputMode="decimal" value={comma(row.priceCost)} onChange={e => updateVariantRow(c.key, 'priceCost', digits(e.target.value))} aria-label={`Achat ${c.key}`} className={small} /></label>}
                      {sharedStock ? <span className="self-end pb-3 text-[15px] font-bold text-[#52617A]">Stock compté au total</span> : <label className={labelCls}>Stock<input inputMode="numeric" value={row.stock ?? ''} onChange={e => updateVariantRow(c.key, 'stock', e.target.value.replace(/[^\d-]/g, '').slice(0, 6))} aria-label={`Stock ${c.key}`} className={small} /></label>}
                    </div>
                    <label className={labelCls}>Code-barres, s'il est différent<span className="flex items-center gap-2"><input value={row.barcode ?? ''} onChange={e => updateVariantRow(c.key, 'barcode', e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} aria-label={`Code ${c.key}`} autoComplete="off" className={small} /><ScanButton onCode={v => updateVariantRow(c.key, 'barcode', v)} /></span></label>
                  </div>
                );
              })}
            </>
          )}
        </Section>

        <Section title="Promotion et badge" id="promo" startOpen={section === 'promo'} summary={[form.promo.enabled && `Promo ${formatPrice(num(form.promo.promoPrice))}`, BADGES.find(b => b.v && b.v === form.badge)?.l, form.isFeatured && "Page d'accueil"].filter(Boolean).join(', ') || 'Aucun'}>
          <Toggle checked={form.promo.enabled} onChange={v => setNested('promo', 'enabled', v)} label="En promotion sur le site" />
          {form.promo.enabled && (
            <div className="grid grid-cols-2 gap-3">
              <label className={labelCls}>Remise %<PercentInput label="Remise promo" value={base > 0 && num(form.promo.promoPrice) > 0 ? (1 - num(form.promo.promoPrice) / base) * 100 : 0} onChange={n => { if (base) setNested('promo', 'promoPrice', comma(Math.round(base * (100 - n)) / 100)); }} className={inputCls} /></label>
              <label className={labelCls}>Prix promo (DH)<input inputMode="decimal" value={comma(form.promo.promoPrice)} onChange={e => setNested('promo', 'promoPrice', digits(e.target.value))} className={inputCls} /></label>
              <label className={labelCls}>Du<input type="date" value={form.promo.startDate || ''} onChange={e => setNested('promo', 'startDate', e.target.value)} className={small} /></label>
              <label className={labelCls}>Au<input type="date" value={form.promo.endDate || ''} onChange={e => setNested('promo', 'endDate', e.target.value)} className={small} /></label>
            </div>
          )}
          <Field label="Badge sur la photo"><div className="flex flex-wrap gap-2">{BADGES.map(b => <Pill key={b.l} active={(form.badge === 'promo' ? null : form.badge) === b.v} onClick={() => set('badge', b.v)}>{b.l}</Pill>)}</div></Field>
          <Toggle checked={form.isFeatured} onChange={v => set('isFeatured', v)} label="Montrer sur la page d'accueil" />
        </Section>

        {/* SECTION 7b — Livre */}
        {isBookCategory && (
          <Section title="Livre" id="livre" summary={[form.bookInfo.author, form.bookInfo.publisher].filter(Boolean).join(', ') || 'Auteur, maison d\'édition, genre'} startOpen={section === 'livre'}>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Auteur">
                <input
                  value={form.bookInfo.author}
                  onChange={e => setNested('bookInfo', 'author', e.target.value)}
                  className={inputCls}
                  placeholder="Ex: Paulo Coelho, محمد المخطاري"
                  dir="auto"
                />
              </Field>
              <Field label="Éditeur / Maison d'édition">
                <input
                  value={form.bookInfo.publisher}
                  onChange={e => setNested('bookInfo', 'publisher', e.target.value)}
                  className={inputCls}
                  placeholder="Ex: Dar Al Maarif, Hachette"
                />
              </Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Genre(s)">
                <div className="flex flex-col gap-2">
                  {isRoman && <div className="flex flex-wrap gap-1.5">{ROMAN_GENRES.filter(g => !form.bookInfo.genres.includes(g)).map(g => <button key={g} type="button" onClick={() => addGenreChip(g)} className="press min-h-11 px-3.5 rounded-xl border-2 border-[#C9D5E8] text-[15px] font-extrabold text-[#0D47A1]">+ {g}</button>)}</div>}
                  {form.bookInfo.genres.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {form.bookInfo.genres.map(g => (
                        <span key={g} className="inline-flex items-center bg-[#EAF0FA] text-[#14213D] text-[16px] font-extrabold pl-3 rounded-xl">
                          {g}
                          <button
                            type="button"
                            onClick={() => setNested('bookInfo', 'genres', form.bookInfo.genres.filter(x => x !== g))}
                            aria-label={`Enlever ${g}`} className="press w-10 h-10 grid place-items-center text-[#52617A]"
                          >
                            <X size={17} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="relative" ref={genreDropdownRef}>
                    <input
                      value={genreSearch}
                      onChange={e => { setGenreSearch(e.target.value); setShowGenreDropdown(true); }}
                      onFocus={() => setShowGenreDropdown(true)}
                      placeholder={bookGenres.length === 0 ? 'Tapez pour créer votre premier genre...' : 'Ajouter ou rechercher un genre...'}
                      className={inputCls}
                    />
                    {showGenreDropdown && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl z-20 max-h-52 overflow-y-auto">
                        {filteredBookGenres.map(g => (
                          <button
                            key={g.fr}
                            type="button"
                            onMouseDown={e => { e.preventDefault(); addGenreChip(g.fr); }}
                            className="w-full text-left px-4 min-h-11 text-[16px] font-bold text-[#1a1a2e] hover:bg-gray-50"
                          >
                            {g.fr}
                          </button>
                        ))}
                        {genreSearch.trim() && !bookGenres.some(g => g.fr.toLowerCase() === genreSearch.trim().toLowerCase()) && (
                          <button
                            type="button"
                            onMouseDown={e => { e.preventDefault(); handleCreateAndAddGenre(); }}
                            className="w-full text-left px-4 min-h-11 text-[16px] font-bold text-[#2563eb] font-semibold hover:bg-[#eff6ff] flex items-center gap-1.5 border-t border-gray-100"
                          >
                            <Plus size={12} /> Créer "{genreSearch.trim()}"
                          </button>
                        )}
                        {filteredBookGenres.length === 0 && !genreSearch.trim() && (
                          <div className="px-3 py-2.5 text-[15px] font-bold text-[#52617A]">Tous les genres sont sélectionnés</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </Field>
              <Field label="Langue">
                <select value={form.bookInfo.language} onChange={e => setNested('bookInfo', 'language', e.target.value)} className={inputCls}>
                  <option value="">Sélectionner...</option>
                  {BOOK_LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </Field>
              <Field label="Nombre de pages">
                <input
                  type="number"
                  value={form.bookInfo.pages}
                  onChange={e => setNested('bookInfo', 'pages', e.target.value)}
                  className={`${inputCls}`}
                  placeholder="320"
                />
              </Field>
            </div>
            <div className="grid grid-cols-[1fr_110px] gap-4">
              <Field label="Série, si le roman a plusieurs parties">
                <input value={form.bookInfo.series} list="series" aria-label="Série" onChange={e => setNested('bookInfo', 'series', e.target.value)} className={inputCls} placeholder="أرض زيكولا" dir="auto" />
                <datalist id="series">{seriesNames.map(n => <option key={n} value={n} />)}</datalist>
              </Field>
              <Field label="Partie">
                <input inputMode="numeric" aria-label="Partie" value={form.bookInfo.part} onChange={e => setNested('bookInfo', 'part', e.target.value.replace(/\D/g, ''))} className={inputCls} placeholder="1" />
              </Field>
            </div>
            {isRoman && <Field label="Coup de cœur : votre phrase (vide = pas un coup de cœur)">
              <textarea dir="auto" aria-label="Coup de cœur" maxLength={160} value={form.bookInfo.pick} onChange={e => setNested('bookInfo', 'pick', e.target.value)} className={`${inputCls} !h-24 py-3 resize-none`} placeholder="On l'a lu en une nuit." />
            </Field>}
            <Field label="ISBN (optionnel)">
              <input
                value={form.bookInfo.isbn}
                onChange={e => setNested('bookInfo', 'isbn', e.target.value)}
                className={`${inputCls}`}
                placeholder="978-..."
              />
            </Field>
          </Section>
        )}

        <Section title="Description" id="description" summary={form.shortDescription || 'Vide'}>
          <textarea dir="auto" aria-label="Description" value={form.shortDescription} onChange={e => set('shortDescription', e.target.value)} className={`${inputCls} !h-28 py-3 resize-none`} />
        </Section>

        {/* SECTION 9 — Produits associés */}
        <Section title="Produits liés" id="lies" summary={form.relatedProductIds.length + form.frequentlyBoughtWith.length ? `${form.relatedProductIds.length + form.frequentlyBoughtWith.length} produits` : 'Aucun'}>
          {id && <SeriesLinks product={products.find(p => p.id === id)} onOpen={p => navigate(`/admin/produits/${p.id}`)} />}
          <Field label="Montrer aussi sur le site">
            <ProductPicker
              allProducts={products}
              excludeId={productId}
              selectedIds={form.relatedProductIds}
              onAdd={pid => set('relatedProductIds', [...form.relatedProductIds, pid])}
              onRemove={pid => set('relatedProductIds', form.relatedProductIds.filter(x => x !== pid))}
              placeholder="Rechercher un produit..."
            />
          </Field>
          <Field label="Souvent achetés ensemble">
            <ProductPicker
              allProducts={products}
              excludeId={productId}
              selectedIds={form.frequentlyBoughtWith}
              onAdd={pid => set('frequentlyBoughtWith', [...form.frequentlyBoughtWith, pid])}
              onRemove={pid => set('frequentlyBoughtWith', form.frequentlyBoughtWith.filter(x => x !== pid))}
              placeholder="Rechercher un produit..."
            />
          </Field>
        </Section>
      </div>
      </div>

      <div className="shrink-0 bg-white border-t border-[#E4EAF4] px-3.5 py-3 md:px-8">
        <div className="max-w-[760px] mx-auto flex items-center gap-2.5">
          {!isEditing && draftSavedFlash && <span className="hidden sm:flex items-center gap-1 text-[15px] text-[#1B6B3A] font-extrabold"><Check size={17} /> Brouillon gardé</span>}
          <button onClick={handleCancelClick} className="press h-14 px-5 ml-auto rounded-2xl border border-[#C9D5E8] text-[17px] font-extrabold">Annuler</button>
          <button onClick={handleSave} disabled={saving} className="press h-14 px-8 flex-1 sm:flex-none rounded-2xl bg-[#FFC107] text-[18px] font-black disabled:opacity-50">{saving ? 'Un instant...' : 'Enregistrer'}</button>
        </div>
      </div>

      {showCancelConfirm && (
        <Sheet title="Garder ce que vous avez tapé ?" onClose={() => setShowCancelConfirm(false)}>
          <button onClick={() => navigate('/admin/produits')} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black">Garder pour plus tard</button>
          <button onClick={() => { localStorage.removeItem(PRODUCT_DRAFT_KEY); draftOffRef.current = true; navigate('/admin/produits'); }} className="press h-14 rounded-2xl border border-[#C9D5E8] text-[17px] font-extrabold text-[#B3261E]">Effacer</button>
        </Sheet>
      )}
    </div>
  );
}
