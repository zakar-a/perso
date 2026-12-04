import React, { useState, useEffect } from 'react';
import { Download, Share, PlusSquare, MoreVertical, Smartphone, X, CheckCircle2, Sparkles, ArrowDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const ClientInstallPrompt = ({ autoOpen = true, triggerSignal = 0 }) => {
  const [deferredPrompt, setDeferredPrompt] = useState(
    () => (typeof window !== 'undefined' ? window.__MAZAGAN_INSTALL_PROMPT__ : null)
  );
  const [isStandalone, setIsStandalone] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [installedJustNow, setInstalledJustNow] = useState(false);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOSNonSafari = isIOS && (/CriOS|FxiOS|EdgiOS|Instagram|FBAN|FBAV/.test(ua));

  useEffect(() => {
    const checkStandalone = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
      setIsStandalone(standalone);
      return standalone;
    };

    const standaloneNow = checkStandalone();

    const onInstallReady = () => {
      setDeferredPrompt(window.__MAZAGAN_INSTALL_PROMPT__ || null);
    };

    const onBeforeInstallPrompt = (e) => {
      e.preventDefault();
      window.__MAZAGAN_INSTALL_PROMPT__ = e;
      setDeferredPrompt(e);
    };

    const onAppInstalled = () => {
      window.__MAZAGAN_INSTALL_PROMPT__ = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowModal(false);
      setInstalledJustNow(true);
    };

    window.addEventListener('mazagan-install-ready', onInstallReady);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    // Automatically open the install prompt on client QR scan (once per session unless triggered)
    let timer = null;
    if (autoOpen && !standaloneNow && !sessionStorage.getItem('mazagan_install_prompt_shown')) {
      timer = setTimeout(() => {
        sessionStorage.setItem('mazagan_install_prompt_shown', '1');
        setShowModal(true);
      }, 900);
    }

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('mazagan-install-ready', onInstallReady);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [autoOpen]);

  // Allow parent (e.g., right after creating loyalty card) to pop the install prompt immediately
  useEffect(() => {
    if (triggerSignal > 0 && !isStandalone) {
      setShowModal(true);
    }
  }, [triggerSignal, isStandalone]);

  if (isStandalone) {
    if (!installedJustNow) return null;
    return (
      <div
        style={{
          background: 'rgba(34, 197, 94, 0.18)',
          border: '1px solid rgba(34, 197, 94, 0.45)',
          color: '#86efac',
          padding: '10px 14px',
          borderRadius: '14px',
          fontSize: '0.8rem',
          fontWeight: 700,
          marginBottom: '0.9rem',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}
      >
        <CheckCircle2 size={18} />
        <span>Application Mazagan Barber installée sur votre téléphone !</span>
      </div>
    );
  }

  const handleNativeInstall = async () => {
    const promptObj = deferredPrompt || window.__MAZAGAN_INSTALL_PROMPT__;
    if (promptObj) {
      promptObj.prompt();
      const { outcome } = await promptObj.userChoice;
      if (outcome === 'accepted') {
        window.__MAZAGAN_INSTALL_PROMPT__ = null;
        setDeferredPrompt(null);
        setShowModal(false);
        setInstalledJustNow(true);
      }
      return;
    }
    setShowModal(true);
  };

  return (
    <>
      {/* Persistent Compact Top Install Bar (always visible until installed) */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(226, 176, 83, 0.22), rgba(20, 18, 12, 0.95))',
          border: '1.5px solid rgba(226, 176, 83, 0.55)',
          borderRadius: '16px',
          padding: '10px 12px',
          marginBottom: '0.9rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          boxShadow: '0 8px 24px rgba(226, 176, 83, 0.16)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <img
            src="/barber-logo.png"
            alt="Mazagan Barber"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: '#08090d',
              padding: '3px',
              border: '1px solid rgba(226, 176, 83, 0.5)',
              flexShrink: 0
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#ffffff' }}>
              Appli Mazagan Barber (Carte Fidélité)
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--accent-gold)', fontWeight: 600 }}>
              {isIOS ? 'Installer sur iPhone (2 clics)' : 'Installer sur Android (1 clic)'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleNativeInstall}
          style={{
            background: 'linear-gradient(135deg, #e2b053, #b8860b)',
            color: '#08090d',
            border: 'none',
            borderRadius: '10px',
            padding: '8px 12px',
            fontWeight: 900,
            fontSize: '0.76rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            flexShrink: 0,
            boxShadow: '0 4px 12px rgba(226, 176, 83, 0.35)'
          }}
        >
          <Download size={14} /> Installer
        </button>
      </div>

      {/* Automatic Bottom-Sheet Install Modal (Apple iPhone & Android) */}
      <AnimatePresence>
        {showModal && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.84)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              zIndex: 4800,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              padding: '0.75rem'
            }}
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              className="glass-card"
              style={{
                width: '100%',
                maxWidth: '430px',
                padding: '1.35rem',
                borderRadius: '26px',
                border: '1.5px solid rgba(226, 176, 83, 0.65)',
                background: 'linear-gradient(160deg, #161824 0%, #090a10 100%)',
                position: 'relative',
                marginBottom: '0.5rem'
              }}
            >
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Fermer"
                style={{
                  position: 'absolute',
                  top: '1rem',
                  right: '1rem',
                  background: 'rgba(255,255,255,0.08)',
                  border: 'none',
                  color: 'white',
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={17} />
              </button>

              {/* App Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem' }}>
                <img
                  src="/barber-logo.png"
                  alt="Mazagan Barber"
                  style={{
                    width: '54px',
                    height: '54px',
                    borderRadius: '14px',
                    background: '#08090d',
                    padding: '4px',
                    border: '1.5px solid var(--accent-gold)',
                    boxShadow: '0 6px 18px rgba(226, 176, 83, 0.3)',
                    flexShrink: 0
                  }}
                />
                <div style={{ paddingRight: '24px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--accent-gold)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
                    APPLICATION OFFICIELLE • GRATUITE
                  </div>
                  <h3 style={{ fontSize: '1.08rem', fontWeight: 900, color: 'white', lineHeight: 1.2 }}>
                    Installez votre Carte Mazagan Barber
                  </h3>
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    5 visites = <b style={{ color: 'var(--accent-gold)' }}>1 Cire Offerte 🎁</b> + Alertes places dispo
                  </div>
                </div>
              </div>

              {/* ANDROID: 1-Click Native Install if available, otherwise 2-step Chrome menu guide */}
              {!isIOS ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {deferredPrompt || window.__MAZAGAN_INSTALL_PROMPT__ ? (
                    <>
                      <div
                        style={{
                          background: 'rgba(34, 197, 94, 0.1)',
                          border: '1px solid rgba(34, 197, 94, 0.3)',
                          borderRadius: '12px',
                          padding: '10px 12px',
                          fontSize: '0.78rem',
                          color: '#d1fae5'
                        }}
                      >
                        <Sparkles size={15} color="#4ade80" style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                        Votre carte de fidélité s&apos;ouvre directement en plein écran depuis votre téléphone et se met à jour automatiquement à chaque coupe !
                      </div>

                      <button
                        type="button"
                        onClick={handleNativeInstall}
                        style={{
                          width: '100%',
                          padding: '14px',
                          borderRadius: '14px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #e2b053 0%, #b8860b 100%)',
                          color: '#08090d',
                          fontWeight: 900,
                          fontSize: '0.94rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          boxShadow: '0 10px 25px rgba(226, 176, 83, 0.4)'
                        }}
                      >
                        <Download size={19} /> Installer l&apos;appli Mazagan Barber
                      </button>
                    </>
                  ) : (
                    <>
                      <div style={{ fontSize: '0.8rem', color: '#e2e8f0', fontWeight: 700 }}>
                        Installez l&apos;application sur votre téléphone Android en 2 clics :
                      </div>
                      <div
                        style={{
                          background: 'rgba(255,255,255,0.05)',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          fontSize: '0.8rem'
                        }}
                      >
                        <MoreVertical size={18} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
                        <span>
                          <b>1.</b> Appuyez sur le menu <b>⋮</b> tout en haut à droite de votre navigateur Chrome.
                        </span>
                      </div>
                      <div
                        style={{
                          background: 'rgba(255,255,255,0.05)',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          fontSize: '0.8rem'
                        }}
                      >
                        <Smartphone size={18} color="#4ade80" style={{ flexShrink: 0 }} />
                        <span>
                          <b>2.</b> Appuyez sur <b>« Installer l&apos;application »</b> (ou <b>« Ajouter à l&apos;écran d&apos;accueil »</b>).
                        </span>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                /* APPLE iPHONE / iPAD GUIDE */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {isIOSNonSafari && (
                    <div
                      style={{
                        background: 'rgba(251, 191, 36, 0.16)',
                        border: '1px solid rgba(251, 191, 36, 0.45)',
                        borderRadius: '12px',
                        padding: '9px 11px',
                        fontSize: '0.76rem',
                        color: '#fde68a',
                        fontWeight: 700
                      }}
                    >
                      ⚠️ Sur iPhone, ouvrez d&apos;abord ce lien dans <b>Safari</b> pour installer l&apos;application sur l&apos;écran d&apos;accueil.
                    </div>
                  )}

                  <div style={{ fontSize: '0.8rem', color: '#e2e8f0', fontWeight: 700 }}>
                    Sur iPhone (Safari), ajoutez votre carte sur l&apos;écran d&apos;accueil en 2 secondes :
                  </div>

                  <div
                    style={{
                      background: 'rgba(255,255,255,0.06)',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      fontSize: '0.82rem'
                    }}
                  >
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '9px',
                        background: 'rgba(34, 211, 238, 0.18)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <Share size={17} color="var(--accent-cyan)" />
                    </div>
                    <span>
                      <b>1.</b> Appuyez sur le bouton <b>Partager</b> tout en bas de Safari.
                    </span>
                  </div>

                  <div
                    style={{
                      background: 'rgba(255,255,255,0.06)',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      fontSize: '0.82rem'
                    }}
                  >
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '9px',
                        background: 'rgba(226, 176, 83, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <PlusSquare size={17} color="var(--accent-gold)" />
                    </div>
                    <span>
                      <b>2.</b> Sélectionnez <b>« Sur l&apos;écran d&apos;accueil »</b> puis appuyez sur <b>Ajouter</b>.
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      color: 'var(--accent-gold)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      marginTop: '2px'
                    }}
                  >
                    <ArrowDown size={15} />
                    <span>Le bouton Partager est juste en bas de votre écran</span>
                    <ArrowDown size={15} />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{
                  width: '100%',
                  marginTop: '0.9rem',
                  padding: '10px',
                  background: 'transparent',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  color: 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Continuer sur la carte
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default ClientInstallPrompt;
