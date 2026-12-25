import { useState } from 'react';
import { Download, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { buildBackup, downloadJson, moveCosts } from '../lib/backup';

const LABELS = {
  products: 'Produits', 'products/variants': 'Variantes', packs: 'Packs', purchaseOrders: 'Bons de commande',
  suppliers: 'Fournisseurs', clients: 'Clients', sales: 'Ventes', orders: 'Commandes en ligne',
};

function Notice({ ok, children }) {
  const Icon = ok ? CheckCircle2 : AlertTriangle;
  return (
    <div role="status" className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-[13px] ${ok ? 'bg-[#22c55e]/10 text-[#15803d]' : 'bg-[#ef4444]/10 text-[#b91c1c]'}`}>
      <Icon size={16} className="shrink-0 mt-0.5" /> <div>{children}</div>
    </div>
  );
}

const btnCls = 'self-start flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-[14px] text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

export default function Backup() {
  const [busy, setBusy] = useState('');
  const [backup, setBackup] = useState(null);
  const [backupError, setBackupError] = useState(false);
  const [move, setMove] = useState(null);

  async function handleBackup() {
    setBackupError(false);
    setBusy('Lecture des données...');
    try {
      const result = await buildBackup(name => setBusy(`Lecture : ${LABELS[name] || name}...`));
      const stamp = result.createdAt.slice(0, 16).replace(/[:T]/g, '-');
      downloadJson(result, `younasser-sauvegarde-${stamp}.json`);
      setBackup({ counts: result.counts, failed: result.failed });
    } catch (err) {
      console.error(err);
      setBackupError(true);
    } finally {
      setBusy('');
    }
  }

  async function handleMove() {
    setBusy('Vérification des produits...');
    try {
      const result = await moveCosts((n, total) => setBusy(`Déplacement : ${n} sur ${total}`));
      setMove(result);
    } catch (err) {
      console.error(err);
      setMove({ error: true });
    } finally {
      setBusy('');
    }
  }

  const backupOk = backup && backup.failed.length === 0;

  return (
    <div className="h-full w-full overflow-y-auto bg-[#f5f6fa] p-5">
      <div className="max-w-2xl flex flex-col gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1a1a2e]">Sauvegarde</h1>
          <p className="text-[13px] text-gray-500">Gardez une copie de toutes les données de la boutique.</p>
        </div>

        <section className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col gap-3">
          <h2 className="font-bold text-[15px] text-[#1a1a2e]">1. Télécharger une sauvegarde</h2>
          <p className="text-[13px] text-gray-500">
            Le fichier contient les produits, clients, ventes et commandes. Il contient aussi les prix d'achat et les téléphones des clients : gardez-le en privé. Les photos ne sont pas incluses.
          </p>
          <button onClick={handleBackup} disabled={!!busy} className={`${btnCls} bg-[#2563eb] hover:bg-[#1d4ed8]`}>
            <Download size={16} /> Télécharger la sauvegarde
          </button>
          {backupOk && (
            <Notice ok>
              Sauvegarde complète. {Object.entries(LABELS).map(([k, l]) => `${l} : ${backup.counts[k] || 0}`).join(' · ')}
            </Notice>
          )}
          {backup && !backupOk && (
            <Notice>Sauvegarde incomplète. Non lus : {backup.failed.join(', ')}. Publiez les nouvelles règles Firestore, puis recommencez.</Notice>
          )}
          {backupError && <Notice>La sauvegarde a échoué. Vérifiez la connexion, puis recommencez.</Notice>}
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col gap-3">
          <h2 className="font-bold text-[15px] text-[#1a1a2e]">2. Rendre les prix d'achat privés</h2>
          <p className="text-[13px] text-gray-500">
            Déplace les prix d'achat dans un espace réservé aux administrateurs. À faire une seule fois, après une sauvegarde complète.
          </p>
          <button onClick={handleMove} disabled={!!busy || !backupOk} className={`${btnCls} bg-[#1e2956] hover:brightness-125`}>
            <Lock size={16} /> Déplacer les prix d'achat
          </button>
          {move && !move.error && move.remaining === 0 && (
            <Notice ok>
              {move.moved > 0 ? `Terminé : ${move.moved} produits traités. ` : 'Rien à déplacer. '}
              Aucun prix d'achat n'est visible publiquement.
            </Notice>
          )}
          {move && !move.error && move.remaining > 0 && <Notice>{move.remaining} produits restent à traiter. Recommencez.</Notice>}
          {move?.error && <Notice>Le déplacement s'est arrêté. Aucun prix n'est perdu : vous pouvez recommencer.</Notice>}
        </section>

        {busy && <p role="status" className="text-[13px] font-medium text-[#2563eb]">{busy} Ne fermez pas cette page.</p>}
      </div>
    </div>
  );
}
