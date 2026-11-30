import React, { useState, useMemo } from 'react';
import { useAppContext } from '../context/AppContext';
import QrCodeSvg from '../components/QrCodeSvg';
import {
  Scissors,
  Sparkles,
  BellRing,
  MapPin,
  Smartphone,
  CheckCircle2,
  Gift,
  ArrowLeft,
  Navigation,
  ShieldCheck,
  Wallet
} from 'lucide-react';
import { motion } from 'framer-motion';

const ClientLoyaltyView = ({ onBackToStaff }) => {
  const {
    salons,
    loyaltyClients,
    loyaltyConfig,
    registerOrGetLoyaltyClient,
    triggerProximityLockScreenPush,
    sendQuietSlotBroadcastPush,
    requestNotificationPermission,
    notifPermission
  } = useAppContext();

  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const urlCode = urlParams.get('code');
  const urlSalonId = urlParams.get('salon');

  const [activeClientId, setActiveClientId] = useState(() => {
    if (urlCode) {
      const found = loyaltyClients.find(c => c.code.toUpperCase() === urlCode.toUpperCase());
      if (found) return found.id;
    }
    return localStorage.getItem('mazagan_active_client_id') || loyaltyClients[0]?.id || null;
  });

  const activeClient = useMemo(() => {
    return loyaltyClients.find(c => c.id === activeClientId) || null;
  }, [loyaltyClients, activeClientId]);

  const [showRegisterForm, setShowRegisterForm] = useState(!activeClient);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedWallet, setSelectedWallet] = useState('Apple Wallet');
  const [favoriteSalonId, setFavoriteSalonId] = useState(() => Number(urlSalonId) || salons[0]?.id || 1);
  const [walletSavedBanner, setWalletSavedBanner] = useState(null);

  const stampsGoal = loyaltyConfig?.stampsGoal || 5;
  const currentStamps = activeClient?.stamps || 0;
  const isRewardUnlocked = currentStamps >= stampsGoal || (activeClient?.rewardsAvailable || 0) > 0;

  const handleCreateCard = (e) => {
    e.preventDefault();
    const client = registerOrGetLoyaltyClient({
      name,
      phone,
      favoriteSalonId,
      walletType: selectedWallet
    });
    if (client) {
      setActiveClientId(client.id);
      setShowRegisterForm(false);
      setWalletSavedBanner(`Carte ajoutée à votre ${selectedWallet} !`);
      setTimeout(() => setWalletSavedBanner(null), 3500);
    }
  };

  const handleAddToWallet = async (walletName) => {
    await requestNotificationPermission();
    setWalletSavedBanner(
      `✅ Carte enregistrée dans ${walletName} ! Les notifications d'écran verrouillé (proximité & places dispo) sont actives.`
    );
    setTimeout(() => setWalletSavedBanner(null), 4000);
  };

  const currentSalon =
    salons.find(s => Number(s.id) === Number(activeClient?.favoriteSalonId)) ||
    salons[0] || { name: 'Mazagan Barber Shop' };

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: '1rem',
        paddingBottom: '3rem',
        maxWidth: '480px',
        margin: '0 auto'
      }}
    >
      {/* Top Bar */}
      <div className="flex-between" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <img src="/barber-logo.png" alt="Mazagan" style={{ height: '34px' }} />
          <div>
            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--accent-gold)', letterSpacing: '1px' }}>
              MAZAGAN WALLET
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
              Carte de Fidélité Sans Application • Apple & Google Wallet
            </div>
          </div>
        </div>

        {onBackToStaff && (
          <button
            type="button"
            onClick={onBackToStaff}
            className="glass"
            style={{
              padding: '7px 11px',
              borderRadius: '10px',
              color: 'var(--text-secondary)',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              border: '1px solid var(--surface-border)'
            }}
          >
            <ArrowLeft size={14} /> Espace Pro
          </button>
        )}
      </div>

      {walletSavedBanner && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.22), rgba(16, 185, 129, 0.15))',
            border: '1px solid rgba(34, 197, 94, 0.45)',
            color: '#86efac',
            padding: '10px 14px',
            borderRadius: '14px',
            fontSize: '0.8rem',
            fontWeight: 700,
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <CheckCircle2 size={18} />
          <span>{walletSavedBanner}</span>
        </motion.div>
      )}

      {/* Client Switcher / New Card Toggle */}
      <div className="flex-between" style={{ marginBottom: '0.85rem', gap: '8px', flexWrap: 'wrap' }}>
        <select
          value={showRegisterForm ? 'new' : activeClient?.id || ''}
          onChange={(e) => {
            if (e.target.value === 'new') {
              setShowRegisterForm(true);
            } else {
              setShowRegisterForm(false);
              setActiveClientId(e.target.value);
              localStorage.setItem('mazagan_active_client_id', e.target.value);
            }
          }}
          className="glass"
          style={{
            flex: 1,
            padding: '9px 12px',
            borderRadius: '12px',
            color: 'white',
            background: '#11131f',
            border: '1px solid rgba(226, 176, 83, 0.35)',
            fontSize: '0.82rem',
            fontWeight: 700
          }}
        >
          {loyaltyClients.map(c => (
            <option key={c.id} value={c.id}>
              💳 Carte de {c.name} ({c.stamps}/{stampsGoal} scans • {c.code})
            </option>
          ))}
          <option value="new">➕ Créer une nouvelle carte client (1er scan QR)</option>
        </select>
      </div>

      {showRegisterForm || !activeClient ? (
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card"
          style={{
            padding: '1.5rem',
            border: '1px solid rgba(226, 176, 83, 0.35)'
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
            <div
              style={{
                display: 'inline-flex',
                padding: '12px',
                borderRadius: '16px',
                background: 'rgba(226, 176, 83, 0.15)',
                border: '1px solid rgba(226, 176, 83, 0.35)',
                marginBottom: '0.6rem'
              }}
            >
              <Wallet size={28} color="var(--accent-gold)" />
            </div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-gold)' }}>
              Activez votre Carte de Fidélité
            </h2>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Aucun téléchargement requis • Rangée dans votre Apple Wallet ou Google Wallet • 1er tampon offert !
            </p>
          </div>

          <form onSubmit={handleCreateCard}>
            <div style={{ marginBottom: '0.9rem' }}>
              <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '4px', fontWeight: 700 }}>
                VOTRE PRÉNOM & NOM
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Karim B."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="glass"
                style={{ width: '100%', padding: '11px 12px', color: 'white', border: '1px solid var(--surface-border)', fontSize: '0.95rem' }}
              />
            </div>

            <div style={{ marginBottom: '0.9rem' }}>
              <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '4px', fontWeight: 700 }}>
                TÉLÉPHONE MOBILE
              </label>
              <input
                type="tel"
                required
                placeholder="Ex: 06 12 34 56 78"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="glass"
                style={{ width: '100%', padding: '11px 12px', color: 'white', border: '1px solid var(--surface-border)', fontSize: '0.95rem' }}
              />
            </div>

            <div className="grid-kpi" style={{ marginBottom: '1.1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '4px', fontWeight: 700 }}>
                  SALON HABITUEL
                </label>
                <select
                  value={favoriteSalonId}
                  onChange={(e) => setFavoriteSalonId(Number(e.target.value))}
                  className="glass"
                  style={{ width: '100%', padding: '10px', color: 'white', background: '#11131f' }}
                >
                  {salons.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  {salons.length === 0 && <option value={1}>Mazagan Barber Shop</option>}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '4px', fontWeight: 700 }}>
                  PORTEFEUILLE MOBILE
                </label>
                <select
                  value={selectedWallet}
                  onChange={(e) => setSelectedWallet(e.target.value)}
                  className="glass"
                  style={{ width: '100%', padding: '10px', color: 'white', background: '#11131f' }}
                >
                  <option value="Apple Wallet">🍎 Apple Wallet</option>
                  <option value="Google Wallet">🤖 Google Wallet</option>
                </select>
              </div>
            </div>

            <button type="submit" className="btn-primary" style={{ width: '100%', padding: '13px', fontSize: '0.95rem' }}>
              <Sparkles size={18} /> Obtenir ma Carte Wallet (1/5 scan validé)
            </button>
          </form>
        </motion.div>
      ) : (
        <>
          {/* APPLE WALLET / GOOGLE WALLET DIGITAL PASS */}
          <motion.div
            key={activeClient.id}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{
              borderRadius: '26px',
              background: 'linear-gradient(155deg, #171926 0%, #090a10 55%, #1d170b 100%)',
              border: '1.5px solid rgba(226, 176, 83, 0.55)',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(255, 255, 255, 0.15)',
              padding: '1.35rem',
              position: 'relative',
              overflow: 'hidden',
              marginBottom: '1rem'
            }}
          >
            {/* Top Pass Header */}
            <div className="flex-between" style={{ marginBottom: '1.1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img
                  src="/barber-logo.png"
                  alt="Mazagan"
                  style={{
                    width: '44px',
                    height: '44px',
                    objectFit: 'contain',
                    borderRadius: '12px',
                    background: 'rgba(226, 176, 83, 0.12)',
                    padding: '4px',
                    border: '1px solid rgba(226, 176, 83, 0.35)'
                  }}
                />
                <div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--accent-gold)', fontWeight: 800, letterSpacing: '1.5px', textTransform: 'uppercase' }}>
                    {activeClient.walletType || 'APPLE / GOOGLE WALLET'}
                  </div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#ffffff' }}>
                    MAZAGAN BARBER
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <MapPin size={11} color="var(--accent-gold)" /> {currentSalon.name}
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 700 }}>
                  SCANS QR
                </div>
                <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--accent-gold)', lineHeight: 1 }}>
                  {currentStamps}/{stampsGoal}
                </div>
              </div>
            </div>

            {/* 5 STAMPS BAR (5 Scans QR Code) */}
            <div
              style={{
                background: 'rgba(0, 0, 0, 0.42)',
                borderRadius: '18px',
                padding: '1rem 0.75rem',
                border: '1px solid rgba(226, 176, 83, 0.28)',
                marginBottom: '1.1rem'
              }}
            >
              <div className="flex-between" style={{ marginBottom: '0.7rem', padding: '0 4px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#e2e8f0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Progression Carte ({stampsGoal} scans = Avantage VIP)
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: isRewardUnlocked ? '#4ade80' : 'var(--accent-gold)' }}>
                  {isRewardUnlocked ? '🎉 5/5 Débloqué !' : `Plus que ${stampsGoal - currentStamps} scan(s)`}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
                {Array.from({ length: stampsGoal }).map((_, idx) => {
                  const stepNum = idx + 1;
                  const isFilled = stepNum <= currentStamps;
                  const isFifth = stepNum === stampsGoal;
                  return (
                    <motion.div
                      key={stepNum}
                      initial={{ scale: 0.9 }}
                      animate={{ scale: isFilled ? 1 : 0.95 }}
                      style={{
                        aspectRatio: '1 / 1',
                        borderRadius: '50%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: isFilled
                          ? 'linear-gradient(135deg, #e2b053 0%, #b8860b 100%)'
                          : 'rgba(255, 255, 255, 0.04)',
                        border: isFilled
                          ? '2px solid #fff8dc'
                          : isFifth
                          ? '1.5px dashed rgba(226, 176, 83, 0.6)'
                          : '1.5px solid rgba(255, 255, 255, 0.12)',
                        boxShadow: isFilled ? '0 0 16px rgba(226, 176, 83, 0.45)' : 'none',
                        color: isFilled ? '#08090d' : 'var(--text-secondary)'
                      }}
                    >
                      {isFifth ? (
                        <Gift size={20} strokeWidth={2.4} />
                      ) : (
                        <Scissors size={18} strokeWidth={2.4} />
                      )}
                      <span style={{ fontSize: '0.62rem', fontWeight: 800, marginTop: '2px' }}>
                        {isFilled ? '✓' : `#${stepNum}`}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Client Details Row */}
            <div
              className="flex-between"
              style={{
                padding: '0.65rem 0.85rem',
                background: 'rgba(255,255,255,0.03)',
                borderRadius: '12px',
                marginBottom: '1.1rem',
                fontSize: '0.78rem'
              }}
            >
              <div>
                <div style={{ fontSize: '0.64rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>TITULAIRE</div>
                <div style={{ fontWeight: 800, color: 'white' }}>{activeClient.name}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.64rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>STATUT PUSH</div>
                <div style={{ fontWeight: 700, color: '#4ade80', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <ShieldCheck size={14} /> Proximité & Places Dispo
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.64rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>VISITES</div>
                <div style={{ fontWeight: 800, color: 'var(--accent-gold)' }}>{activeClient.totalScans || currentStamps}</div>
              </div>
            </div>

            {/* Client QR Code to be Scanned by Barber */}
            <div style={{ textAlign: 'center' }}>
              <QrCodeSvg
                value={`MAZAGAN:${activeClient.code}:${activeClient.id}`}
                size={158}
                label={activeClient.code}
              />
              <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.6rem' }}>
                Présentez ce QR Code au coiffeur à chaque passage.<br />
                <b style={{ color: 'var(--accent-gold)' }}>Au 5ème scan :</b> avantage débloqué & alertes places disponibles !
              </div>
            </div>
          </motion.div>

          {/* Add to Apple Wallet / Google Wallet Buttons */}
          <div className="grid-kpi" style={{ marginBottom: '1rem' }}>
            <button
              type="button"
              onClick={() => handleAddToWallet('Apple Wallet')}
              style={{
                background: '#000000',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.22)',
                borderRadius: '14px',
                padding: '11px 10px',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px'
              }}
            >
              <Smartphone size={16} color="var(--accent-gold)" />
              Ajouter à Apple Wallet
            </button>

            <button
              type="button"
              onClick={() => handleAddToWallet('Google Wallet')}
              style={{
                background: '#111827',
                color: '#ffffff',
                border: '1px solid rgba(34, 211, 238, 0.3)',
                borderRadius: '14px',
                padding: '11px 10px',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px'
              }}
            >
              <Wallet size={16} color="var(--accent-cyan)" />
              Ajouter à Google Wallet
            </button>
          </div>

          {/* Interactive Demo of Lock-Screen Notifications on Client's Phone */}
          <div className="glass-card" style={{ padding: '1rem', border: '1px solid rgba(34, 211, 238, 0.25)' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
              🔔 Notifications Intelligentes (Écran Verrouillé)
            </div>
            <p style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '0.8rem' }}>
              État des notifications sur ce téléphone :{' '}
              <b style={{ color: notifPermission === 'granted' ? '#4ade80' : 'var(--accent-gold)' }}>
                {notifPermission === 'granted' ? 'Activées (Gratuites & Illimitées)' : 'Cliquez ci-dessous pour tester'}
              </b>
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                onClick={() => triggerProximityLockScreenPush(activeClient, currentSalon)}
                className="glass"
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: '1px solid rgba(226, 176, 83, 0.35)',
                  color: 'white',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  textAlign: 'left'
                }}
              >
                <Navigation size={16} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
                <span>1. Simuler « Je passe devant la boutique » (Message écran verrouillé)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  sendQuietSlotBroadcastPush({
                    customMessage: `💈 Des places sont disponibles maintenant chez ${currentSalon.name} ! Passez sans attente (Votre carte : ${activeClient.stamps}/5 scans).`
                  })
                }
                className="glass"
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: '1px solid rgba(34, 211, 238, 0.35)',
                  color: 'white',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  textAlign: 'left'
                }}
              >
                <BellRing size={16} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
                <span>2. Simuler « Push Places Disponibles / Après-midi calme »</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ClientLoyaltyView;
