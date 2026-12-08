import React, { useState, useMemo } from 'react';
import { useAppContext } from '../context/AppContext';
import QrCodeSvg from '../components/QrCodeSvg';
import {
  QrCode,
  BellRing,
  Navigation,
  Clock,
  Gift,
  Sparkles,
  CheckCircle2,
  UserPlus,
  Send,
  Smartphone,
  Scissors,
  Search,
  Share2,
  Eye,
  X,
  Crown,
  Trash2,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const LOYALTY_SQL_SCRIPT = `CREATE TABLE IF NOT EXISTS public.loyalty_clients (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  phone TEXT DEFAULT 'Non renseigné',
  favorite_salon_id BIGINT DEFAULT 1,
  stamps INTEGER NOT NULL DEFAULT 1,
  total_scans INTEGER NOT NULL DEFAULT 1,
  rewards_available INTEGER NOT NULL DEFAULT 0,
  rewards_redeemed INTEGER NOT NULL DEFAULT 0,
  wallet_added BOOLEAN DEFAULT true,
  wallet_type TEXT DEFAULT 'Apple Wallet',
  proximity_enabled BOOLEAN DEFAULT true,
  last_visit_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_auto_remind_at TIMESTAMPTZ
);
ALTER TABLE public.loyalty_clients DISABLE ROW LEVEL SECURITY;`;

const LoyaltyManager = ({ onOpenClientCardView }) => {
  const {
    salons,
    currentUser,
    loyaltyClients,
    loyaltyConfig,
    setLoyaltyConfig,
    pushCampaigns,
    registerOrGetLoyaltyClient,
    scanClientQrCode,
    redeemClientReward,
    deleteLoyaltyClient,
    resetAllLoyaltyData,
    triggerProximityLockScreenPush,
    sendQuietSlotBroadcastPush,
    getInactiveClients5Weeks,
    send5WeeksInactivityPush,
    loyaltyDbStatus,
    loyaltyDbError,
    refreshLoyaltyClients
  } = useAppContext();

  const isPatron = currentUser?.role === 'patron';
  const [subTab, setSubTab] = useState('qr_salon'); // Default directly to the Salon Counter QR Code!
  const [searchQuery, setSearchQuery] = useState('');
  const [qrInputCode, setQrInputCode] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [showNewClientModal, setShowNewClientModal] = useState(false);
  const [dbSetupToken, setDbSetupToken] = useState('');
  const [dbSetupLoading, setDbSetupLoading] = useState(false);
  const [newClientForm, setNewClientForm] = useState({
    name: '',
    phone: '',
    favoriteSalonId: salons[0]?.id || 1,
    walletType: 'Apple Wallet'
  });

  // Push broadcast message state
  const [quietSlotMsg, setQuietSlotMsg] = useState(
    loyaltyConfig.quietSlotDefaultMessage ||
      '💈 Le salon est calme cet après-midi : des places sont disponibles immédiatement chez Mazagan Barber !'
  );
  const [onlyFiveScans, setOnlyFiveScans] = useState(false);

  const stampsGoal = loyaltyConfig.stampsGoal || 5;
  const inactive5WeeksClients = useMemo(() => getInactiveClients5Weeks(), [loyaltyClients]);
  const fiveScansRegularsCount = useMemo(
    () => loyaltyClients.filter(c => (c.totalScans || 0) >= 5 || (c.stamps || 0) >= 5).length,
    [loyaltyClients]
  );

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return loyaltyClients;
    return loyaltyClients.filter(
      c =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [loyaltyClients, searchQuery]);

  const showToast = (message, type = 'success') => {
    setFeedback({ message, type });
    setTimeout(() => setFeedback(null), 3200);
  };

  const handleScanClient = async (clientIdOrCode) => {
    const res = await scanClientQrCode(clientIdOrCode, salons[0]?.id || 1, { byStaff: true });
    if (res.success) {
      showToast(res.message, res.reachedFifthScan ? 'gold' : 'success');
      setQrInputCode('');
    } else {
      showToast(res.message, 'error');
    }
  };

  const handleManualQrSubmit = (e) => {
    e.preventDefault();
    if (!qrInputCode.trim()) return;
    handleScanClient(qrInputCode.trim());
  };

  const handleCreateClient = (e) => {
    e.preventDefault();
    const created = registerOrGetLoyaltyClient(newClientForm);
    if (created) {
      showToast(`Carte Wallet créée pour ${created.name} (1/5 scan validé) !`, 'success');
      setShowNewClientModal(false);
      setNewClientForm({
        name: '',
        phone: '',
        favoriteSalonId: salons[0]?.id || 1,
        walletType: 'Apple Wallet'
      });
    }
  };

  const salonLoyaltyUrl = `${window.location.origin}/carte?scan=1`;
  const clientAppUrl = `${window.location.origin}/carte`;
  const proAppUrl = `${window.location.origin}/pro`;

  return (
    <div className="loyalty-manager animate-in">
      {/* Header Summary Card ("Zéro Fauteuil Vide") */}
      <div
        className="glass-card"
        style={{
          padding: '1.1rem',
          marginBottom: '1rem',
          border: '1px solid rgba(226, 176, 83, 0.38)',
          background: 'linear-gradient(145deg, rgba(25, 22, 14, 0.96), rgba(10, 11, 18, 0.96))'
        }}
      >
        <div className="flex-between" style={{ marginBottom: '0.75rem', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '0.68rem', color: 'var(--accent-gold)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
              APPLE WALLET & GOOGLE WALLET • ZÉRO FAUTEUIL VIDE
            </div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 800 }}>
              Carte de Fidélité (5 Visites = 1 Cire Offerte)
            </h2>
            <div style={{ fontSize: '0.68rem', marginTop: '3px', fontWeight: 700, color: loyaltyDbStatus === 'synced' ? '#4ade80' : loyaltyDbStatus === 'checking' ? 'var(--text-secondary)' : '#fda4af' }}>
              {loyaltyDbStatus === 'synced'
                ? `🟢 Synchronisé Supabase (${loyaltyClients.length} carte${loyaltyClients.length > 1 ? 's' : ''}) • v2.6`
                : loyaltyDbStatus === 'checking'
                ? '⏳ Vérification Supabase... • v2.6'
                : `🔴 Synchro Supabase : ${loyaltyDbError || 'Table non détectée'} • v2.6`}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={async () => {
                await refreshLoyaltyClients();
                showToast('🔄 Liste des cartes actualisée depuis Supabase !', 'success');
              }}
              style={{
                background: 'rgba(34, 211, 238, 0.14)',
                border: '1px solid rgba(34, 211, 238, 0.35)',
                color: 'var(--accent-cyan)',
                padding: '7px 10px',
                borderRadius: '10px',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <RefreshCw size={13} /> Actualiser
            </button>
            {onOpenClientCardView && (
              <button
                type="button"
                onClick={onOpenClientCardView}
                style={{
                  background: 'rgba(226, 176, 83, 0.16)',
                  border: '1px solid rgba(226, 176, 83, 0.4)',
                  color: 'var(--accent-gold)',
                  padding: '7px 11px',
                  borderRadius: '10px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Eye size={14} /> Voir Carte Client
              </button>
            )}
          </div>
        </div>

        {/* Supabase Table Missing Alert (Explains why cards from other phones don't appear yet!) */}
        {loyaltyDbStatus === 'missing_table' && isPatron && (
          <div
            style={{
              background: 'rgba(251, 191, 36, 0.14)',
              border: '1.5px solid rgba(251, 191, 36, 0.55)',
              borderRadius: '12px',
              padding: '10px 12px',
              marginBottom: '0.75rem',
              fontSize: '0.74rem',
              color: '#fef3c7'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800, color: 'var(--accent-gold)', marginBottom: '4px' }}>
              <AlertTriangle size={16} />
              <span>Table Supabase « loyalty_clients » non créée</span>
            </div>
            <div style={{ marginBottom: '8px', lineHeight: 1.4 }}>
              Exécutez la mise à jour de la base directement ici (avec votre token <code>sbp_...</code> depuis{' '}
              <b>supabase.com/dashboard/account/tokens</b>) ou via le fichier <code>update-database.bat</code> :
            </div>
            <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
              <input
                type="password"
                value={dbSetupToken}
                onChange={(e) => setDbSetupToken(e.target.value)}
                placeholder="Token Supabase (sbp_...) — optionnel si déjà sur Netlify"
                className="glass"
                style={{
                  flex: 1,
                  minWidth: '180px',
                  padding: '7px 10px',
                  fontSize: '0.74rem',
                  color: 'white',
                  border: '1px solid rgba(251, 191, 36, 0.35)'
                }}
              />
              <button
                type="button"
                disabled={dbSetupLoading}
                onClick={async () => {
                  setDbSetupLoading(true);
                  try {
                    const res = await fetch('/api/setup-loyalty-db', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
                        accessToken: dbSetupToken.trim() || undefined
                      })
                    });
                    const data = await res.json();
                    if (res.ok && data.ok) {
                      setDbSetupToken('');
                      await refreshLoyaltyClients();
                      showToast(data.message || '✅ Base Supabase mise à jour !', 'gold');
                    } else {
                      showToast(data.message || 'Token Supabase requis (sbp_...).', 'error');
                    }
                  } catch {
                    showToast('Erreur réseau lors de la mise à jour.', 'error');
                  } finally {
                    setDbSetupLoading(false);
                  }
                }}
                style={{
                  background: 'linear-gradient(135deg, #4ade80, #16a34a)',
                  color: '#08090d',
                  border: 'none',
                  padding: '7px 12px',
                  borderRadius: '9px',
                  fontWeight: 900,
                  fontSize: '0.75rem',
                  cursor: dbSetupLoading ? 'wait' : 'pointer'
                }}
              >
                {dbSetupLoading ? '⏳ Exécution...' : '🚀 Mettre à jour la base'}
              </button>
            </div>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(LOYALTY_SQL_SCRIPT);
                showToast('📋 Script SQL copié ! Collez-le dans Supabase → SQL Editor → Run.', 'gold');
              }}
              style={{
                background: 'rgba(255,255,255,0.08)',
                color: 'var(--accent-gold)',
                border: '1px solid rgba(251, 191, 36, 0.4)',
                padding: '6px 10px',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.72rem',
                cursor: 'pointer'
              }}
            >
              📋 Ou copier le script SQL
            </button>
          </div>
        )}

        {/* 3 Key Metrics */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
          <div style={{ background: 'rgba(255,255,255,0.04)', padding: '8px 10px', borderRadius: '12px', textAlign: 'center' }}>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-gold)' }}>
              {loyaltyClients.length}
            </div>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)' }}>Cartes Wallet</div>
          </div>
          <div style={{ background: 'rgba(34, 211, 238, 0.08)', padding: '8px 10px', borderRadius: '12px', textAlign: 'center' }}>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>
              {fiveScansRegularsCount}
            </div>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)' }}>Habitués (5 Scans)</div>
          </div>
          <div style={{ background: 'rgba(251, 113, 133, 0.1)', padding: '8px 10px', borderRadius: '12px', textAlign: 'center' }}>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-rose)' }}>
              {inactive5WeeksClients.length}
            </div>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)' }}>Absents +5 sem.</div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            style={{
              marginBottom: '0.9rem',
              padding: '11px 14px',
              borderRadius: '14px',
              fontWeight: 700,
              fontSize: '0.84rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background:
                feedback.type === 'gold'
                  ? 'linear-gradient(135deg, rgba(226, 176, 83, 0.28), rgba(234, 179, 8, 0.18))'
                  : feedback.type === 'error'
                  ? 'rgba(251, 113, 133, 0.2)'
                  : 'rgba(34, 197, 94, 0.2)',
              border:
                feedback.type === 'gold'
                  ? '1px solid var(--accent-gold)'
                  : feedback.type === 'error'
                  ? '1px solid var(--accent-rose)'
                  : '1px solid #4ade80',
              color:
                feedback.type === 'gold'
                  ? '#fde68a'
                  : feedback.type === 'error'
                  ? '#fda4af'
                  : '#86efac'
            }}
          >
            <CheckCircle2 size={18} />
            <span>{feedback.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation Sub-Tabs (Coiffeurs only see Scan QR & QR Comptoir; Patron also sees Push & +5 Sem.) */}
      <div
        className="glass"
        style={{
          marginBottom: '1rem',
          padding: '4px',
          borderRadius: '14px',
          display: 'grid',
          gridTemplateColumns: isPatron ? 'repeat(4, 1fr)' : 'repeat(2, 1fr)',
          gap: '4px'
        }}
      >
        {(isPatron
          ? [
              { key: 'qr_salon', label: '📱 QR Code Salon' },
              { key: 'scan', label: 'Suivi Clients (5/5)' },
              { key: 'push', label: 'Push Places' },
              { key: '5weeks', label: `+5 Sem. (${inactive5WeeksClients.length})` }
            ]
          : [
              { key: 'qr_salon', label: '📱 QR Code Salon (À scanner)' },
              { key: 'scan', label: 'Liste Clients (5/5)' }
            ]
        ).map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            style={{
              padding: '9px 4px',
              border: 'none',
              borderRadius: '10px',
              cursor: 'pointer',
              fontSize: '0.73rem',
              fontWeight: 700,
              background: subTab === t.key ? 'rgba(226, 176, 83, 0.22)' : 'transparent',
              color: subTab === t.key ? 'var(--accent-gold)' : 'var(--text-secondary)'
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: SCAN QR CODE CLIENT (5 SCANS = AVANTAGE & PUSH) */}
      {subTab === 'scan' && (
        <div>
          {/* Fast QR Code Input / Scanner Bar */}
          <div className="glass-card" style={{ padding: '1rem', marginBottom: '1rem', border: '1px solid rgba(34, 211, 238, 0.28)' }}>
            <div className="flex-between" style={{ marginBottom: '0.65rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <QrCode size={18} color="var(--accent-cyan)" />
                <span style={{ fontSize: '0.85rem', fontWeight: 800 }}>
                  Scanner / Tamponner une Carte Client (Objectif : {stampsGoal} scans)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowNewClientModal(true)}
                style={{
                  background: 'var(--accent-gold)',
                  color: '#08090d',
                  border: 'none',
                  padding: '6px 10px',
                  borderRadius: '9px',
                  fontSize: '0.73rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <UserPlus size={14} /> Nouveau Client
              </button>
            </div>

            <form onSubmit={handleManualQrSubmit} style={{ display: 'flex', gap: '8px', marginBottom: '0.65rem' }}>
              <input
                type="text"
                value={qrInputCode}
                onChange={(e) => setQrInputCode(e.target.value.toUpperCase())}
                placeholder="Code QR client (ex: MAZ-4821) ou Tél..."
                className="glass"
                style={{
                  flex: 1,
                  padding: '10px 12px',
                  color: 'white',
                  border: '1px solid rgba(34, 211, 238, 0.3)',
                  fontSize: '0.85rem'
                }}
              />
              <button
                type="submit"
                className="btn-primary"
                style={{ padding: '10px 14px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
              >
                <QrCode size={16} /> +1 Scan
              </button>
            </form>

            {/* Search Filter */}
            <div className="glass" style={{ display: 'flex', alignItems: 'center', padding: '0 10px', borderRadius: '10px' }}>
              <Search size={15} color="var(--text-secondary)" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un client par prénom, code ou téléphone..."
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'white',
                  padding: '8px 10px',
                  width: '100%',
                  outline: 'none',
                  fontSize: '0.8rem'
                }}
              />
            </div>
          </div>

          {/* Client Cards List with 1-Click "+1 Scan QR" & "5/5 Reward" */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {filteredClients.length === 0 ? (
              <div className="glass-card" style={{ textAlign: 'center', padding: '1.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Aucune carte client enregistrée pour le moment.<br />
                Dès qu&apos;un client scanne le <b>QR Code du Salon</b> (ou via le bouton <b>+ Nouveau Client</b>), sa carte apparaîtra ici.
              </div>
            ) : (
            filteredClients.map(client => {
              const stamps = Number(client.stamps) || 0;
              const isAtFive = stamps >= stampsGoal;
              const daysAgo = client.lastVisitAt
                ? Math.floor((Date.now() - new Date(client.lastVisitAt).getTime()) / (24 * 60 * 60 * 1000))
                : 0;

              return (
                <div
                  key={client.id}
                  className="glass-card"
                  style={{
                    padding: '1rem',
                    border: isAtFive
                      ? '1.5px solid var(--accent-gold)'
                      : daysAgo >= 35
                      ? '1px solid rgba(251, 113, 133, 0.4)'
                      : '1px solid var(--surface-border)'
                  }}
                >
                  <div className="flex-between" style={{ marginBottom: '0.65rem', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.96rem' }}>{client.name}</span>
                        <span
                          style={{
                            fontSize: '0.66rem',
                            padding: '2px 7px',
                            borderRadius: '6px',
                            background: 'rgba(226, 176, 83, 0.16)',
                            color: 'var(--accent-gold)',
                            fontFamily: 'monospace',
                            fontWeight: 700
                          }}
                        >
                          {client.code}
                        </span>
                        <span
                          style={{
                            fontSize: '0.64rem',
                            padding: '2px 7px',
                            borderRadius: '6px',
                            background: 'rgba(255,255,255,0.06)',
                            color: 'var(--text-secondary)'
                          }}
                        >
                          {client.walletType || 'Apple Wallet'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        📞 {client.phone} • Dernière visite :{' '}
                        <b style={{ color: daysAgo >= 35 ? 'var(--accent-rose)' : '#e2e8f0' }}>
                          {daysAgo === 0 ? "Aujourd'hui" : `il y a ${daysAgo} jour(s)`}
                        </b>{' '}
                        ({client.totalScans || stamps} passages au total)
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {isAtFive ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await redeemClientReward(client.id);
                            showToast(`🎁 Cire Offerte remise à ${client.name} ! Compteur remis à 0/5.`, 'gold');
                          }}
                          style={{
                            background: 'linear-gradient(135deg, #e2b053, #b8860b)',
                            color: '#08090d',
                            border: 'none',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <Gift size={15} /> Offrir la Cire (5/5) & Reset
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleScanClient(client.id)}
                          style={{
                            background: 'rgba(34, 211, 238, 0.16)',
                            border: '1px solid rgba(34, 211, 238, 0.4)',
                            color: 'var(--accent-cyan)',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            fontSize: '0.78rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <QrCode size={15} /> +1 Scan QR ({stamps}/{stampsGoal})
                        </button>
                      )}
                      {isPatron && (
                        <button
                          type="button"
                          onClick={() => deleteLoyaltyClient(client.id)}
                          title="Supprimer cette carte client"
                          style={{
                            background: 'rgba(251, 113, 133, 0.12)',
                            border: '1px solid rgba(251, 113, 133, 0.3)',
                            color: 'var(--accent-rose)',
                            padding: '8px',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 5 Stamp Dots Visual */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px' }}>
                    {Array.from({ length: stampsGoal }).map((_, i) => {
                      const num = i + 1;
                      const filled = num <= stamps;
                      return (
                        <div
                          key={num}
                          style={{
                            padding: '6px 4px',
                            borderRadius: '8px',
                            textAlign: 'center',
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            background: filled
                              ? 'linear-gradient(135deg, rgba(226, 176, 83, 0.32), rgba(226, 176, 83, 0.14))'
                              : 'rgba(255,255,255,0.03)',
                            border: filled
                              ? '1px solid var(--accent-gold)'
                              : '1px solid rgba(255,255,255,0.08)',
                            color: filled ? 'var(--accent-gold)' : 'var(--text-secondary)'
                          }}
                        >
                          {filled ? `✓ Scan ${num}` : `Scan ${num}`}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LES 2 PUSH "PLACES DISPONIBLES / MARDI CALME" & "PROXIMITÉ BOUTIQUE" */}
      {subTab === 'push' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* 1. Push Créneau Calme / Places Disponibles (Mardi après-midi ou après 5 scans) */}
          <div className="glass-card" style={{ padding: '1.15rem', border: '1px solid rgba(34, 211, 238, 0.35)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.5rem' }}>
              <BellRing size={19} color="var(--accent-cyan)" />
              <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                Push « Places Disponibles / Mardi Après-Midi Calme »
              </h3>
            </div>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
              Un après-midi est calme ? Envoyez un seul message gratuit et illimité sur l&apos;écran verrouillé de vos clients (ou relancez en priorité les habitués au bout de 5 scans QR).
            </p>

            {/* Quick Template Pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '0.75rem' }}>
              {[
                {
                  label: '🔥 Places dispo maintenant',
                  text: '💈 Un fauteuil vient de se libérer chez Mazagan Barber ! Passez maintenant sans attente.'
                },
                {
                  label: '📅 Mardi après-midi calme (La veille)',
                  text: '💈 Mardi après-midi est calme au salon demain : réservez votre créneau ou passez directement vous rafraîchir !'
                },
                {
                  label: '👑 Spécial Habitués (5 Scans QR)',
                  text: '👑 Message Habitué Mazagan (5 scans QR) : des places sont disponibles au salon cet après-midi, votre fauteuil vous attend !'
                }
              ].map((tpl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setQuietSlotMsg(tpl.text);
                    if (idx === 2) setOnlyFiveScans(true);
                  }}
                  className="glass"
                  style={{
                    padding: '6px 10px',
                    borderRadius: '9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: 'white',
                    border: '1px solid rgba(34, 211, 238, 0.3)',
                    cursor: 'pointer'
                  }}
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={quietSlotMsg}
              onChange={(e) => setQuietSlotMsg(e.target.value)}
              className="glass"
              style={{
                width: '100%',
                padding: '10px',
                color: 'white',
                border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: '12px',
                fontSize: '0.83rem',
                marginBottom: '0.75rem',
                outline: 'none'
              }}
            />

            {/* Filter option: All clients vs 5-Scan Regulars */}
            <div
              onClick={() => setOnlyFiveScans(prev => !prev)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                background: 'rgba(255,255,255,0.04)',
                borderRadius: '10px',
                marginBottom: '0.85rem',
                cursor: 'pointer',
                border: onlyFiveScans ? '1px solid var(--accent-gold)' : '1px solid transparent'
              }}
            >
              <span style={{ fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Crown size={15} color="var(--accent-gold)" />
                Cibler uniquement les habitués ayant atteint 5 scans QR ({fiveScansRegularsCount} clients)
              </span>
              <input type="checkbox" checked={onlyFiveScans} readOnly />
            </div>

            <button
              type="button"
              onClick={async () => {
                const camp = await sendQuietSlotBroadcastPush({
                  customMessage: quietSlotMsg,
                  onlyFiveScansRegulars: onlyFiveScans
                });
                showToast(`📢 Push envoyé gratuitement à ${camp.recipientsCount} client(s) sur leur écran verrouillé !`, 'success');
              }}
              className="btn-primary"
              style={{ width: '100%', padding: '12px', fontSize: '0.88rem' }}
            >
              <Send size={16} /> Envoyer le Push « Places Disponibles » maintenant
            </button>
          </div>

          {/* 2. Détection de Proximité devant la boutique (Apple Wallet / Google Wallet Lock Screen) */}
          <div className="glass-card" style={{ padding: '1.15rem', border: '1px solid rgba(226, 176, 83, 0.35)' }}>
            <div className="flex-between" style={{ marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Navigation size={19} color="var(--accent-gold)" />
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--accent-gold)' }}>
                  1. Passage devant la boutique (Écran Verrouillé Wallet)
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  setLoyaltyConfig(prev => ({
                    ...prev,
                    proximityTriggerEnabled: !prev.proximityTriggerEnabled
                  }))
                }
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  border: 'none',
                  background: loyaltyConfig.proximityTriggerEnabled ? 'rgba(34, 197, 94, 0.2)' : 'rgba(255,255,255,0.08)',
                  color: loyaltyConfig.proximityTriggerEnabled ? '#4ade80' : 'var(--text-secondary)'
                }}
              >
                {loyaltyConfig.proximityTriggerEnabled ? '🟢 Actif' : 'Inactif'}
              </button>
            </div>

            <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              Quand un habitué passe devant le salon, sa carte Apple Wallet / Google Wallet affiche automatiquement ce message sur son écran verrouillé :
            </p>

            <input
              type="text"
              value={loyaltyConfig.proximityMessage}
              onChange={(e) => setLoyaltyConfig(prev => ({ ...prev, proximityMessage: e.target.value }))}
              className="glass"
              style={{
                width: '100%',
                padding: '10px',
                color: 'white',
                border: '1px solid rgba(226, 176, 83, 0.3)',
                borderRadius: '10px',
                fontSize: '0.8rem',
                marginBottom: '0.75rem'
              }}
            />

            <button
              type="button"
              onClick={async () => {
                await triggerProximityLockScreenPush();
                showToast('📍 Notification de proximité simulée sur écran verrouillé !', 'gold');
              }}
              className="glass"
              style={{
                width: '100%',
                padding: '10px',
                borderRadius: '10px',
                border: '1px solid rgba(226, 176, 83, 0.45)',
                color: 'var(--accent-gold)',
                fontWeight: 800,
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              <Smartphone size={16} /> Tester l&apos;affichage Écran Verrouillé (Passage devant le salon)
            </button>
          </div>

          {/* Push History Log */}
          <div className="glass-card" style={{ padding: '1rem' }}>
            <h4 style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.75rem' }}>
              Historique des Notifications Envoyées (Gratuites & Illimitées)
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {pushCampaigns.slice(0, 6).map(camp => (
                <div
                  key={camp.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '10px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)'
                  }}
                >
                  <div className="flex-between" style={{ marginBottom: '2px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-gold)' }}>{camp.title}</span>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                      {new Date(camp.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#e2e8f0' }}>{camp.body}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: RELANCE AUTOMATIQUE "+5 SEMAINES SANS VISITE" (REVOILA) */}
      {subTab === '5weeks' && (
        <div>
          <div className="glass-card" style={{ padding: '1.15rem', marginBottom: '1rem', border: '1px solid rgba(251, 113, 133, 0.35)' }}>
            <div className="flex-between" style={{ marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={19} color="var(--accent-rose)" />
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#fda4af' }}>
                  3. Relance Auto « Absent depuis +5 semaines »
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  setLoyaltyConfig(prev => ({
                    ...prev,
                    auto5WeeksReminderEnabled: !prev.auto5WeeksReminderEnabled
                  }))
                }
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  border: 'none',
                  background: loyaltyConfig.auto5WeeksReminderEnabled ? 'rgba(34, 197, 94, 0.2)' : 'rgba(255,255,255,0.08)',
                  color: loyaltyConfig.auto5WeeksReminderEnabled ? '#4ade80' : 'var(--text-secondary)'
                }}
              >
                {loyaltyConfig.auto5WeeksReminderEnabled ? '🟢 Auto-Pilote Actif' : 'Pause'}
              </button>
            </div>

            <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
              Dès qu&apos;un client n&apos;a pas scanné sa carte depuis <b>5 semaines (35 jours)</b>, le système le repère et lui envoie automatiquement ce petit mot sur son téléphone :
            </p>

            <textarea
              rows={2}
              value={loyaltyConfig.fiveWeeksMessageTemplate}
              onChange={(e) => setLoyaltyConfig(prev => ({ ...prev, fiveWeeksMessageTemplate: e.target.value }))}
              className="glass"
              style={{
                width: '100%',
                padding: '10px',
                color: 'white',
                border: '1px solid rgba(251, 113, 133, 0.3)',
                borderRadius: '10px',
                fontSize: '0.8rem',
                marginBottom: '0.85rem'
              }}
            />

            <button
              type="button"
              onClick={async () => {
                const res = await send5WeeksInactivityPush();
                if (res) {
                  showToast(`⏰ Petit mot automatique envoyé aux ${res.recipientsCount} client(s) absents depuis +5 semaines !`, 'success');
                } else {
                  showToast('Aucun client absent depuis plus de 5 semaines.', 'success');
                }
              }}
              className="btn-primary"
              style={{ width: '100%', padding: '11px', fontSize: '0.85rem' }}
            >
              <Send size={16} /> Relancer tous les absents (+5 semaines) maintenant ({inactive5WeeksClients.length})
            </button>
          </div>

          {/* Detected 5-Week Overdue Clients List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {inactive5WeeksClients.length === 0 ? (
              <div className="glass-card" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Tous vos clients sont venus il y a moins de 5 semaines !
              </div>
            ) : (
              inactive5WeeksClients.map(client => (
                <div
                  key={client.id}
                  className="glass-card"
                  style={{
                    padding: '1rem',
                    border: '1px solid rgba(251, 113, 133, 0.32)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>{client.name}</span>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          padding: '2px 7px',
                          borderRadius: '6px',
                          background: 'rgba(251, 113, 133, 0.18)',
                          color: '#fda4af',
                          fontWeight: 800
                        }}
                      >
                        ⏳ {client.weeksSinceVisit} semaines ({client.daysSinceVisit} j)
                      </span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      📞 {client.phone} • Carte : <b style={{ color: 'var(--accent-gold)' }}>{client.stamps}/5 scans</b>
                      {client.lastAutoRemindAt && (
                        <span style={{ color: '#4ade80', marginLeft: '6px' }}>
                          • ✓ Relancé à {new Date(client.lastAutoRemindAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      await send5WeeksInactivityPush(client);
                      showToast(`👋 Petit mot envoyé à ${client.name} !`, 'success');
                    }}
                    style={{
                      background: 'rgba(251, 113, 133, 0.16)',
                      border: '1px solid rgba(251, 113, 133, 0.4)',
                      color: '#fda4af',
                      padding: '8px 12px',
                      borderRadius: '10px',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <BellRing size={14} /> Envoyer petit mot
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: QR CODE COMPTOIR DU SALON (SANS TÉLÉCHARGEMENT) */}
      {subTab === 'qr_salon' && (
        <div className="glass-card" style={{ padding: '1.4rem', textAlign: 'center', border: '1px solid rgba(226, 176, 83, 0.4)' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--accent-gold)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' }}>
            AFFICHE COMPTOIR & FAUTEUIL • MAZAGAN BARBER
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '0.4rem' }}>
            Scannez pour activer votre Carte de Fidélité Wallet
          </h3>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '1.1rem' }}>
            Aucune application à télécharger • S&apos;ajoute dans Apple Wallet ou Google Wallet en 3 secondes • <b style={{ color: 'var(--accent-gold)' }}>Après 5 visites = 1 Cire Offerte 🎁</b>
          </p>

          <div style={{ marginBottom: '1.1rem' }}>
            <QrCodeSvg value={salonLoyaltyUrl} size={190} label="MAZAGAN • CARTE FIDÉLITÉ" />
          </div>

          {/* Explicit 2-App URL Box for easy testing on same phone */}
          <div
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '14px',
              padding: '0.85rem',
              marginBottom: '1rem',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              fontSize: '0.75rem'
            }}
          >
            <div style={{ fontSize: '0.7rem', color: 'var(--accent-cyan)', fontWeight: 800, textTransform: 'uppercase' }}>
              2 Applications Séparées (2 Icônes Indépendantes)
            </div>
            <div className="flex-between" style={{ gap: '6px' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.68rem' }}>💼 App Pro (Patron & Coiffeurs) :</div>
                <div style={{ fontFamily: 'monospace', color: '#ffffff', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {proAppUrl}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(proAppUrl);
                  showToast('URL App Pro (/pro) copiée !', 'success');
                }}
                className="glass"
                style={{ padding: '5px 9px', borderRadius: '8px', color: 'var(--accent-cyan)', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', border: '1px solid rgba(34,211,238,0.35)' }}
              >
                Copier
              </button>
            </div>

            <div className="flex-between" style={{ gap: '6px' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.68rem' }}>💳 App Client (Carte Fidélité uniquement) :</div>
                <div style={{ fontFamily: 'monospace', color: 'var(--accent-gold)', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {clientAppUrl}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(clientAppUrl);
                  showToast('URL App Client (/carte) copiée !', 'success');
                }}
                className="glass"
                style={{ padding: '5px 9px', borderRadius: '8px', color: 'var(--accent-gold)', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', border: '1px solid rgba(226,176,83,0.4)' }}
              >
                Copier
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => window.open(clientAppUrl, '_blank', 'noopener,noreferrer')}
              className="btn-primary"
              style={{ padding: '10px 16px', fontSize: '0.82rem' }}
            >
              <Smartphone size={16} /> Ouvrir App Client (/carte)
            </button>
            <button
              type="button"
              onClick={async () => {
                if (navigator.share) {
                  try {
                    await navigator.share({
                      title: 'Carte de Fidélité Mazagan Barber',
                      text: 'Activez votre carte de fidélité digitale Mazagan (Apple / Google Wallet) :',
                      url: salonLoyaltyUrl
                    });
                    return;
                  } catch {
                    // ignore
                  }
                }
                await navigator.clipboard.writeText(salonLoyaltyUrl);
                showToast('Lien de la carte de fidélité copié !', 'success');
              }}
              className="glass"
              style={{
                padding: '10px 16px',
                borderRadius: '12px',
                border: '1px solid rgba(226, 176, 83, 0.4)',
                color: 'var(--accent-gold)',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Share2 size={16} /> Partager le lien Carte Client
            </button>
          </div>
        </div>
      )}

      {/* Modal: Create New Client Loyalty Card */}
      <AnimatePresence>
        {showNewClientModal && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.82)',
              backdropFilter: 'blur(10px)',
              zIndex: 3500,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem'
            }}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="glass-card"
              style={{ width: '100%', maxWidth: '410px', position: 'relative', border: '1px solid rgba(226, 176, 83, 0.4)' }}
            >
              <button
                type="button"
                onClick={() => setShowNewClientModal(false)}
                style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'transparent', border: 'none', color: 'white', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>

              <h3 style={{ marginBottom: '1rem', fontSize: '1.05rem', color: 'var(--accent-gold)' }}>
                Nouvelle Carte Fidélité Client (1/5 Scan)
              </h3>

              <form onSubmit={handleCreateClient}>
                <div style={{ marginBottom: '0.85rem' }}>
                  <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--text-secondary)', marginBottom: '4px', fontWeight: 700 }}>
                    PRÉNOM & NOM DU CLIENT
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Amine T."
                    value={newClientForm.name}
                    onChange={(e) => setNewClientForm({ ...newClientForm, name: e.target.value })}
                    className="glass"
                    style={{ width: '100%', padding: '10px', color: 'white', border: '1px solid var(--surface-border)' }}
                  />
                </div>

                <div style={{ marginBottom: '0.85rem' }}>
                  <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--text-secondary)', marginBottom: '4px', fontWeight: 700 }}>
                    TÉLÉPHONE
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="Ex: 06 11 22 33 44"
                    value={newClientForm.phone}
                    onChange={(e) => setNewClientForm({ ...newClientForm, phone: e.target.value })}
                    className="glass"
                    style={{ width: '100%', padding: '10px', color: 'white', border: '1px solid var(--surface-border)' }}
                  />
                </div>

                <div style={{ marginBottom: '1.1rem' }}>
                  <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--text-secondary)', marginBottom: '4px', fontWeight: 700 }}>
                    PORTEFEUILLE DU CLIENT
                  </label>
                  <select
                    value={newClientForm.walletType}
                    onChange={(e) => setNewClientForm({ ...newClientForm, walletType: e.target.value })}
                    className="glass"
                    style={{ width: '100%', padding: '10px', color: 'white', background: '#11131f' }}
                  >
                    <option value="Apple Wallet">🍎 Apple Wallet</option>
                    <option value="Google Wallet">🤖 Google Wallet</option>
                  </select>
                </div>

                <button type="submit" className="btn-primary" style={{ width: '100%', padding: '12px' }}>
                  <Sparkles size={16} /> Créer la carte & Valider le 1er Scan
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default LoyaltyManager;
