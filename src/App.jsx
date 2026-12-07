import React, { useState, useEffect } from 'react';
import { AppProvider, useAppContext } from './context/AppContext';
import LoginPage from './pages/LoginPage';
import PatronDashboard from './pages/PatronDashboard';
import CoiffeurDashboard from './pages/CoiffeurDashboard';
import AdminSettings from './pages/AdminSettings';
import LoyaltyManager from './pages/LoyaltyManager';
import ClientLoyaltyView from './pages/ClientLoyaltyView';
import QrCodeSvg from './components/QrCodeSvg';
import { LayoutDashboard, Scissors, LogOut, Settings, X, BellRing, Store, QrCode, Wallet, Printer } from 'lucide-react';

const AppContent = () => {
  const {
    currentUser,
    logout,
    loading,
    error,
    dailyRecapModal,
    setDailyRecapModal,
    lockScreenPushPreview,
    setLockScreenPushPreview
  } = useAppContext();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [showQuickQrModal, setShowQuickQrModal] = useState(false);

  // Strict URL-based app separation:
  //   - /carte (or legacy ?fidelity=1 / ?code=) -> Dedicated Client Loyalty Card App (no Pro Dashboard)
  //   - / or /pro -> Dedicated Staff & Patron Pro App (always gives access to Dashboard)
  const isClientRoute = (() => {
    if (typeof window === 'undefined') return false;
    try {
      localStorage.removeItem('mazagan_client_only_mode');
    } catch {
      // ignore
    }
    const pathname = (window.location.pathname || '/').toLowerCase();
    const params = new URLSearchParams(window.location.search);
    return (
      pathname === '/carte' ||
      pathname.startsWith('/carte/') ||
      params.get('fidelity') === '1' ||
      Boolean(params.get('code'))
    );
  })();

  const [clientPreviewMode, setClientPreviewMode] = useState(false);

  // Handle automatic role-based tab selection on login
  useEffect(() => {
    if (currentUser) {
      setActiveTab(currentUser.role === 'patron' ? 'dashboard' : 'prestation');
    }
  }, [currentUser]);

  // Global Lock-Screen Apple / Google Wallet Push Notification Overlay
  const renderLockScreenWalletToast = () => {
    if (!lockScreenPushPreview) return null;
    return (
      <div
        style={{
          position: 'fixed',
          top: 'calc(env(safe-area-inset-top, 12px) + 10px)',
          left: '12px',
          right: '12px',
          zIndex: 5000,
          display: 'flex',
          justifyContent: 'center',
          pointerEvents: 'none'
        }}
      >
        <div
          className="animate-in"
          style={{
            pointerEvents: 'auto',
            width: '100%',
            maxWidth: '430px',
            background: 'rgba(18, 20, 30, 0.96)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1.5px solid rgba(226, 176, 83, 0.6)',
            borderRadius: '22px',
            padding: '12px 14px',
            boxShadow: '0 20px 45px rgba(0, 0, 0, 0.8)',
            color: 'white'
          }}
        >
          <div className="flex-between" style={{ marginBottom: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <img
                src="/barber-logo.png"
                alt="Mazagan Wallet"
                style={{ width: '22px', height: '22px', borderRadius: '6px', background: '#08090d', padding: '2px' }}
              />
              <span style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '1px', color: 'var(--accent-gold)', textTransform: 'uppercase' }}>
                APPLE / GOOGLE WALLET • ÉCRAN VERROUILLÉ
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.66rem', color: 'var(--text-secondary)' }}>
                maintenant ({lockScreenPushPreview.time})
              </span>
              <button
                type="button"
                onClick={() => setLockScreenPushPreview(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 0 }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div style={{ fontWeight: 800, fontSize: '0.88rem', marginBottom: '3px', color: '#ffffff' }}>
            {lockScreenPushPreview.title}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#e2e8f0', lineHeight: 1.35 }}>
            {lockScreenPushPreview.body}
          </div>

          {lockScreenPushPreview.walletPassInfo && (
            <div
              style={{
                marginTop: '8px',
                paddingTop: '7px',
                borderTop: '1px solid rgba(255,255,255,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.68rem',
                color: 'var(--accent-gold)',
                fontWeight: 800
              }}
            >
              <span>{lockScreenPushPreview.walletPassInfo.badge}</span>
              <span>
                {lockScreenPushPreview.walletPassInfo.stamps}/{lockScreenPushPreview.walletPassInfo.goal} SCANS
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  if (isClientRoute || clientPreviewMode) {
    return (
      <>
        {renderLockScreenWalletToast()}
        <ClientLoyaltyView
          isClientOnly={isClientRoute}
          onBackToStaff={isClientRoute ? null : () => setClientPreviewMode(false)}
        />
      </>
    );
  }

  if (error) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: '20px', padding: '2rem', textAlign: 'center' }}>
        <X size={48} color="#ff4d4d" />
        <h2 style={{ color: 'white' }}>Erreur de Configuration</h2>
        <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
        <div className="glass-card" style={{ fontSize: '0.8rem', textAlign: 'left', marginTop: '1rem' }}>
          Astuce : Vérifiez que les variables <b>VITE_SUPABASE_URL</b> et <b>VITE_SUPABASE_ANON_KEY</b> sont bien configurées sur Netlify.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: '16px' }}>
        <img src="/barber-logo.png" alt="BarBer Manager" style={{ height: '80px', animation: 'pulse 2s infinite' }} />
        <h2 style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '3px', textTransform: 'uppercase', background: 'linear-gradient(135deg, #d4a847, #fff8e7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', margin: 0 }}>BarBer Manager</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', letterSpacing: '2px', margin: 0 }}>CHARGEMENT DES DONNÉES...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        {renderLockScreenWalletToast()}
        <LoginPage onOpenClientWallet={() => setClientPreviewMode(true)} />
      </>
    );
  }

  return (
    <div className="container">
      {renderLockScreenWalletToast()}

      {/* Header */}
      <header className="flex-between" style={{ marginBottom: '1.1rem', marginTop: '0.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <img src="/barber-logo.png" alt="BarberShop Manager" style={{ height: '38px', flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: '1.1rem', fontWeight: 700, letterSpacing: '0.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {activeTab === 'dashboard'
                ? 'Tableau de Bord'
                : activeTab === 'prestation'
                ? 'Espace Prestation'
                : activeTab === 'fidelite'
                ? 'Fidélité Wallet & Push'
                : 'Administration'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {currentUser.name} • {currentUser.role === 'patron' ? 'Administrateur' : 'Coiffeur'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setShowQuickQrModal(true)}
            style={{
              background: 'linear-gradient(135deg, #e2b053, #b8860b)',
              border: 'none',
              color: '#08090d',
              padding: '9px 11px',
              borderRadius: '12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '0.75rem',
              fontWeight: 800,
              boxShadow: '0 4px 14px rgba(226, 176, 83, 0.35)'
            }}
            title="Afficher le QR Code du Salon à faire scanner au client"
          >
            <QrCode size={16} />
            <span>QR Code</span>
          </button>

          <button
            type="button"
            onClick={() => setClientPreviewMode(true)}
            style={{
              background: 'rgba(226, 176, 83, 0.14)',
              border: '1px solid rgba(226, 176, 83, 0.35)',
              color: 'var(--accent-gold)',
              padding: '9px 10px',
              borderRadius: '12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '0.73rem',
              fontWeight: 700
            }}
            title="Aperçu Carte Client Apple / Google Wallet"
          >
            <Wallet size={16} />
            <span>Carte</span>
          </button>

          <button 
            type="button"
            onClick={logout}
            style={{ 
              background: 'var(--surface-color)', 
              border: '1px solid var(--surface-border)',
              color: 'var(--text-secondary)',
              padding: '10px', 
              borderRadius: '12px', 
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
            title="Déconnexion"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="animate-in">
        {activeTab === 'dashboard' && currentUser.role === 'patron' && <PatronDashboard />}
        {activeTab === 'prestation' && <CoiffeurDashboard onOpenLoyaltyTab={() => setActiveTab('fidelite')} />}
        {activeTab === 'fidelite' && <LoyaltyManager onOpenClientCardView={() => setClientPreviewMode(true)} />}
        {activeTab === 'admin' && currentUser.role === 'patron' && <AdminSettings />}
      </main>

      {/* Instant Salon QR Code Modal (Accessible in 1 tap from the top bar anywhere) */}
      {showQuickQrModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.86)',
            backdropFilter: 'blur(12px)',
            zIndex: 4500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
        >
          <div
            className="glass-card animate-in"
            style={{
              width: '100%',
              maxWidth: '400px',
              padding: '1.5rem',
              border: '1.5px solid var(--accent-gold)',
              textAlign: 'center',
              position: 'relative'
            }}
          >
            <button
              type="button"
              onClick={() => setShowQuickQrModal(false)}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'transparent',
                border: 'none',
                color: 'white',
                cursor: 'pointer'
              }}
            >
              <X size={22} />
            </button>

            <div style={{ fontSize: '0.7rem', color: 'var(--accent-gold)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
              MAZAGAN BARBER SHOP • COMPTOIR
            </div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: '4px', marginBottom: '0.35rem' }}>
              QR Code Fidélité à faire scanner au client
            </h3>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '1.1rem' }}>
              Le client scanne ce QR Code avec son téléphone après sa coupe : <b style={{ color: 'var(--accent-gold)' }}>+1 visite ajoutée (5 visites = 1 Cire Offerte 🎁)</b>
            </p>

            <div style={{ marginBottom: '1.1rem' }}>
              <QrCodeSvg
                value={`${window.location.origin}/carte?scan=1`}
                size={210}
                label="SCANNEZ APRÈS VOTRE COUPE"
              />
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '6px', fontFamily: 'monospace' }}>
                {window.location.origin}/carte
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowQuickQrModal(false);
                  window.open(`${window.location.origin}/carte`, '_blank', 'noopener,noreferrer');
                }}
                className="btn-primary"
                style={{ flex: 1, padding: '11px', fontSize: '0.8rem' }}
              >
                <Wallet size={16} /> Ouvrir /carte
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="glass"
                style={{
                  padding: '11px 14px',
                  borderRadius: '12px',
                  border: '1px solid rgba(226, 176, 83, 0.4)',
                  color: 'var(--accent-gold)',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Printer size={16} /> Imprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 20h Daily Recap Notification Modal for Patron */}
      {dailyRecapModal && currentUser.role === 'patron' && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(12px)',
          zIndex: 3500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div className="glass-card animate-in" style={{
            width: '100%', maxWidth: '400px', padding: '1.5rem',
            border: '1px solid rgba(251, 191, 36, 0.35)', position: 'relative'
          }}>
            <button
              type="button"
              onClick={() => setDailyRecapModal(null)}
              style={{
                position: 'absolute', top: '1rem', right: '1rem',
                background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer'
              }}
            >
              <X size={22} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem' }}>
              <div style={{
                width: '42px', height: '42px', borderRadius: '14px',
                background: 'rgba(251, 191, 36, 0.16)', border: '1px solid rgba(251, 191, 36, 0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
              }}>
                <BellRing size={22} color="var(--accent-gold)" />
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--accent-gold)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Notification Fin de Journée ({dailyRecapModal.time})
                </div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>Bilan CA par Salon</h3>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '1.1rem' }}>
              {dailyRecapModal.salonBreakdown.map(salon => (
                <div key={salon.id} className="flex-between" style={{
                  background: 'rgba(255,255,255,0.04)', padding: '10px 12px',
                  borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Store size={16} color="var(--accent-cyan)" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{salon.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        {salon.count} prestation{salon.count > 1 ? 's' : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--accent-gold)' }}>
                    {salon.revenue.toFixed(2)}€
                  </div>
                </div>
              ))}
            </div>

            <div className="flex-between" style={{
              padding: '12px 14px', borderRadius: '14px',
              background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.16), rgba(34, 211, 238, 0.1))',
              border: '1px solid rgba(251, 191, 36, 0.3)', marginBottom: '1.1rem'
            }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
                  Total Journée
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {dailyRecapModal.totalCount} prestation{dailyRecapModal.totalCount > 1 ? 's' : ''} au total
                </div>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--accent-gold)' }}>
                {dailyRecapModal.totalRevenue.toFixed(2)}€
              </div>
            </div>

            <button
              type="button"
              className="btn-primary"
              onClick={() => setDailyRecapModal(null)}
              style={{ width: '100%', padding: '12px' }}
            >
              Fermer le bilan
            </button>
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <nav className="bottom-nav">
        {currentUser.role === 'patron' && (
          <button 
            type="button"
            className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} 
            onClick={() => setActiveTab('dashboard')}
          >
            <LayoutDashboard size={22} />
            <span>Synthèse</span>
          </button>
        )}
        <button 
          type="button"
          className={`nav-item ${activeTab === 'prestation' ? 'active' : ''}`} 
          onClick={() => setActiveTab('prestation')}
        >
          <Scissors size={22} />
          <span>Ventes</span>
        </button>
        <button 
          type="button"
          className={`nav-item ${activeTab === 'fidelite' ? 'active' : ''}`} 
          onClick={() => setActiveTab('fidelite')}
        >
          <QrCode size={22} />
          <span>Fidélité & Push</span>
        </button>
        {currentUser.role === 'patron' && (
          <button 
            type="button"
            className={`nav-item ${activeTab === 'admin' ? 'active' : ''}`} 
            onClick={() => setActiveTab('admin')}
          >
            <Settings size={22} />
            <span>Équipe</span>
          </button>
        )}
      </nav>
    </div>
  );
};

function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
