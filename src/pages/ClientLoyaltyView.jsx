import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useAppContext } from '../context/AppContext';
import QrCodeSvg, { generateRealQrMatrix } from '../components/QrCodeSvg';
import ClientInstallPrompt from '../components/ClientInstallPrompt';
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
  Wallet,
  Camera,
  QrCode,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const ClientLoyaltyView = ({ onBackToStaff, isClientOnly = false }) => {
  const {
    salons,
    loyaltyClients,
    loyaltyConfig,
    registerOrGetLoyaltyClient,
    scanClientQrCode,
    redeemClientReward,
    triggerProximityLockScreenPush,
    sendQuietSlotBroadcastPush,
    requestNotificationPermission,
    notifPermission,
    createGoogleWalletSaveLink
  } = useAppContext();

  const [walletLoading, setWalletLoading] = useState(false);
  const [installPromptTrigger, setInstallPromptTrigger] = useState(0);

  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const urlCode = urlParams.get('code');
  const urlSalonId = urlParams.get('salon');
  // Consume the real Salon QR scan intent ONCE (stripped from URL by index.html so refreshing NEVER re-triggers it!)
  const pendingQrScanRef = useRef(
    Boolean(typeof window !== 'undefined' && window.__MAZAGAN_PENDING_SCAN__) || urlParams.get('scan') === '1'
  );
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.__MAZAGAN_PENDING_SCAN__ = false;
    }
  }, []);

  const [activeClientId, setActiveClientId] = useState(() => {
    if (urlCode) {
      const found = loyaltyClients.find(c => c.code.toUpperCase() === urlCode.toUpperCase());
      if (found) return found.id;
    }
    const savedId = localStorage.getItem('mazagan_active_client_id');
    if (savedId) return savedId;
    return isClientOnly ? null : loyaltyClients[0]?.id || null;
  });

  const activeClient = useMemo(() => {
    return loyaltyClients.find(c => c.id === activeClientId) || null;
  }, [loyaltyClients, activeClientId]);

  const [showRegisterForm, setShowRegisterForm] = useState(!activeClient);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedWallet, setSelectedWallet] = useState(() => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    return /iPad|iPhone|iPod/.test(ua) ? 'Apple Wallet' : 'Google Wallet';
  });
  const [favoriteSalonId, setFavoriteSalonId] = useState(() => Number(urlSalonId) || salons[0]?.id || 1);
  const [walletSavedBanner, setWalletSavedBanner] = useState(null);
  const [showQrScannerModal, setShowQrScannerModal] = useState(false);
  const [showFifthVisitRecapModal, setShowFifthVisitRecapModal] = useState(false);
  const [walletExportModal, setWalletExportModal] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanLoopRef = useRef(null);
  const autoScannedRef = useRef(false);
  const [hasNativeBarcodeDetector, setHasNativeBarcodeDetector] = useState(false);

  const stampsGoal = loyaltyConfig?.stampsGoal || 5;
  const currentStamps = activeClient?.stamps || 0;
  const isRewardUnlocked = currentStamps >= stampsGoal || (activeClient?.rewardsAvailable || 0) > 0;
  const alreadyVisitedToday = useMemo(() => {
    if (!activeClient) return false;
    const todayKey = new Date().toDateString();
    const lastDay = activeClient.lastVisitAt ? new Date(activeClient.lastVisitAt).toDateString() : null;
    const savedDay = localStorage.getItem('mazagan_last_scan_day_' + activeClient.id);
    return lastDay === todayKey || savedDay === todayKey;
  }, [activeClient]);

  // Auto-sync client when loyaltyClients loads asynchronously from Supabase (essential on iPhone PWA!)
  useEffect(() => {
    if (loyaltyClients.length === 0) return;
    if (urlCode) {
      const foundByCode = loyaltyClients.find(c => c.code.toUpperCase() === urlCode.toUpperCase());
      if (foundByCode && activeClientId !== foundByCode.id) {
        setActiveClientId(foundByCode.id);
        setShowRegisterForm(false);
        localStorage.setItem('mazagan_active_client_id', foundByCode.id);
        return;
      }
    }
    if (!activeClient) {
      const savedId = localStorage.getItem('mazagan_active_client_id');
      if (savedId) {
        const foundById = loyaltyClients.find(c => c.id === savedId);
        if (foundById) {
          setActiveClientId(foundById.id);
          setShowRegisterForm(false);
        }
      }
    }
  }, [loyaltyClients, urlCode, activeClientId, activeClient]);

  // Keep client's personal ?code= in URL on /carte (WITHOUT ?scan=1) so refresh / Home Screen NEVER adds a visit!
  useEffect(() => {
    if (isClientOnly && activeClient?.code && typeof window !== 'undefined') {
      const targetUrl = `/carte?code=${encodeURIComponent(activeClient.code)}`;
      if (window.location.pathname + window.location.search !== targetUrl) {
        try {
          window.history.replaceState(null, '', targetUrl);
        } catch {
          // ignore
        }
      }
    }
  }, [isClientOnly, activeClient?.code]);

  // When a returning client ACTUALLY scans the physical Salon Counter QR Code (/carte?scan=1) with their camera:
  // Executes ONCE per real QR scan, blocked if already visited today, NEVER triggered on page refresh!
  useEffect(() => {
    if (pendingQrScanRef.current && activeClient && !showRegisterForm && !autoScannedRef.current) {
      autoScannedRef.current = true;
      pendingQrScanRef.current = false;
      scanClientQrCode(activeClient.id, Number(urlSalonId) || activeClient.favoriteSalonId, { byStaff: false }).then(res => {
        if (res?.success) {
          setWalletSavedBanner(res.message);
          if (res.reachedFifthScan) {
            setShowFifthVisitRecapModal(true);
          }
          setTimeout(() => setWalletSavedBanner(null), 5000);
        } else if (res?.alreadyScannedToday) {
          setWalletSavedBanner(res.message);
          setTimeout(() => setWalletSavedBanner(null), 4500);
        }
      });
    }
  }, [activeClient, showRegisterForm]);

  const stopCamera = () => {
    if (scanLoopRef.current) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const openClientCameraScanner = async () => {
    setCameraError(null);
    setShowQrScannerModal(true);
    const detectorSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    setHasNativeBarcodeDetector(detectorSupported);

    if (!detectorSupported) {
      setCameraError(
        "Sur iPhone / ce navigateur, ouvrez simplement l'Appareil Photo natif de votre téléphone et visez le QR Code affiché au comptoir du salon : votre coupe (+1 visite) sera validée automatiquement !"
      );
      return;
    }

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const scanFrame = async () => {
          if (!videoRef.current || !streamRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const codes = await detector.detect(videoRef.current);
              const matched = codes.find((code) => {
                const raw = String(code.rawValue || '');
                return raw.includes('/carte') || raw.includes('scan=1') || raw.toUpperCase().includes('MAZAGAN');
              });
              if (matched && activeClient) {
                stopCamera();
                setShowQrScannerModal(false);
                const res = await scanClientQrCode(activeClient.id, currentSalon?.id || 1, { byStaff: false });
                if (res?.success) {
                  setWalletSavedBanner(res.message);
                  if (res.reachedFifthScan) setShowFifthVisitRecapModal(true);
                  setTimeout(() => setWalletSavedBanner(null), 5000);
                } else if (res?.message) {
                  setWalletSavedBanner(res.message);
                  setTimeout(() => setWalletSavedBanner(null), 4500);
                }
                return;
              }
            }
          } catch {
            // keep scanning
          }
          scanLoopRef.current = requestAnimationFrame(scanFrame);
        };
        scanLoopRef.current = requestAnimationFrame(scanFrame);
      } else {
        setCameraError("Ouvrez l'Appareil Photo de votre téléphone et visez le QR Code du comptoir au salon pour ajouter votre coupe.");
      }
    } catch {
      setCameraError("Autorisez la caméra ou ouvrez directement l'Appareil Photo de votre téléphone pour scanner le QR Code du salon.");
    }
  };

  const closeClientCameraScanner = () => {
    stopCamera();
    setShowQrScannerModal(false);
  };

  const handleCreateCard = (e) => {
    e.preventDefault();
    const cameFromQrScan = pendingQrScanRef.current;
    // Prevent the auto-scan effect from double-counting right after card creation!
    autoScannedRef.current = true;
    pendingQrScanRef.current = false;

    const client = registerOrGetLoyaltyClient({
      name,
      phone,
      favoriteSalonId,
      walletType: selectedWallet,
      fromSalonQrScan: cameFromQrScan
    });
    if (client) {
      setActiveClientId(client.id);
      setShowRegisterForm(false);
      setWalletSavedBanner(
        cameFromQrScan
          ? `✅ Carte créée (1/5 visite validée par QR) ! Installez maintenant l'appli Mazagan Fidélité.`
          : `✅ Carte créée (0/5) ! Scannez le QR Code du comptoir après votre coupe pour ajouter votre 1ère visite.`
      );
      setInstallPromptTrigger(prev => prev + 1);
      setTimeout(() => setWalletSavedBanner(null), 5000);
    }
  };

  const generateAndDownloadWalletPassPng = (client, salonName) => {
    if (!client) return;
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1040;
    const ctx = canvas.getContext('2d');

    // Card Background
    const grad = ctx.createLinearGradient(0, 0, 720, 1040);
    grad.addColorStop(0, '#141624');
    grad.addColorStop(0.6, '#090a10');
    grad.addColorStop(1, '#1f180a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 720, 1040);

    // Gold Border
    ctx.strokeStyle = '#e2b053';
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 16, 688, 1008);

    // Header
    ctx.fillStyle = '#e2b053';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('MAZAGAN BARBER SHOP • CARTE DE FIDÉLITÉ', 48, 76);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(salonName || 'Mazagan Barber', 48, 128);

    // Client Info & Stamps
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('TITULAIRE DE LA CARTE', 48, 195);
    ctx.fillText('PROGRESSION (5 VISITES = 1 CIRE OFFERTE)', 48, 295);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${client.name} (${client.code})`, 48, 236);

    const stamps = Number(client.stamps) || 0;
    ctx.fillStyle = '#e2b053';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText(`${stamps} / 5 VISITES VALIDÉES`, 48, 342);

    // Draw 5 circles
    for (let i = 0; i < 5; i++) {
      const cx = 104 + i * 128;
      const cy = 420;
      const filled = i < stamps;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fillStyle = filled ? '#e2b053' : '#1e2235';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#e2b053';
      ctx.stroke();

      ctx.fillStyle = filled ? '#08090d' : '#94a3b8';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(filled ? '✓' : `${i + 1}`, cx, cy + 9);
    }
    ctx.textAlign = 'left';

    // Draw Real ISO-18004 QR Code on white square
    const qrPayload = `${window.location.origin}/carte?code=${client.code}`;
    const matrix = generateRealQrMatrix(qrPayload);
    const qrBoxSize = 380;
    const qrStartX = (720 - qrBoxSize) / 2;
    const qrStartY = 515;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qrStartX, qrStartY, qrBoxSize, qrBoxSize);

    const quiet = 3;
    const totalMods = matrix.length + quiet * 2;
    const modPx = qrBoxSize / totalMods;

    ctx.fillStyle = '#08090d';
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix.length; c++) {
        if (matrix[r][c]) {
          ctx.fillRect(
            qrStartX + (c + quiet) * modPx,
            qrStartY + (r + quiet) * modPx,
            Math.ceil(modPx),
            Math.ceil(modPx)
          );
        }
      }
    }

    // Footer code label
    ctx.fillStyle = '#e2b053';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`CODE : ${client.code} • 5 VISITES = 1 CIRE OFFERTE`, 360, 955);

    const link = document.createElement('a');
    link.download = `Carte-Mazagan-${client.code}.png`;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAddToWallet = async (walletName) => {
    await requestNotificationPermission();

    if (walletName === 'Google Wallet' && activeClient) {
      setWalletLoading(true);
      const res = await createGoogleWalletSaveLink(activeClient, currentSalon?.name);
      setWalletLoading(false);

      if (res?.ok && res?.saveUrl) {
        setWalletSavedBanner(
          '✅ Ouverture de Google Wallet ! Cliquez sur « Enregistrer » pour activer votre carte automatique (5 visites = 1 Cire Offerte).'
        );
        window.open(res.saveUrl, '_blank', 'noopener,noreferrer');
        return;
      }
    }

    generateAndDownloadWalletPassPng(activeClient, currentSalon?.name);
    setWalletExportModal(walletName);
    setWalletSavedBanner(
      `✅ Pass ${walletName} téléchargé (${activeClient?.code}) ! Suivez les 2 clics ci-dessous pour l'importer dans ${walletName}.`
    );
  };

  const currentSalon =
    salons.find(s => Number(s.id) === Number(activeClient?.favoriteSalonId)) ||
    salons[0] || { name: 'Mazagan Barber Shop' };

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: '1rem',
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 3rem)',
        maxWidth: '480px',
        margin: '0 auto'
      }}
    >
      {/* Automatic Mobile App Install Prompt (iPhone Safari & Android Chrome) */}
      <ClientInstallPrompt autoOpen={isClientOnly} triggerSignal={installPromptTrigger} />

      {/* Top Bar */}
      <div className="flex-between" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <img src="/barber-logo.png" alt="Mazagan" style={{ height: '34px' }} />
          <div>
            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--accent-gold)', letterSpacing: '1px' }}>
              MAZAGAN BARBER
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
              Ma Carte de Fidélité • 5 Visites = 1 Cire Offerte
            </div>
          </div>
        </div>

        {!isClientOnly && onBackToStaff && (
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

      {/* Client Switcher / New Card Toggle — Hidden for real clients (shown only in staff preview) */}
      {!isClientOnly && (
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
      )}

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

            {/* 5 STAMPS BAR (5 Scans QR Code — iPhone Safari safe fixed-size circles + progress bar) */}
            <div
              style={{
                background: 'rgba(0, 0, 0, 0.45)',
                borderRadius: '18px',
                padding: '1rem 0.75rem',
                border: isRewardUnlocked ? '1.5px solid #4ade80' : '1px solid rgba(226, 176, 83, 0.32)',
                marginBottom: '1.1rem'
              }}
            >
              <div className="flex-between" style={{ marginBottom: '0.75rem', padding: '0 2px', flexWrap: 'wrap', gap: '4px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#e2e8f0', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                  {stampsGoal} Visites = 1 Cire Offerte 🎁
                </span>
                <span style={{ fontSize: '0.74rem', fontWeight: 900, color: isRewardUnlocked ? '#4ade80' : 'var(--accent-gold)' }}>
                  {isRewardUnlocked ? '🎉 5/5 • 1 Cire Offerte !' : `${currentStamps}/${stampsGoal} • Encore ${stampsGoal - currentStamps}`}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '6px',
                  marginBottom: '0.75rem'
                }}
              >
                {Array.from({ length: stampsGoal }).map((_, idx) => {
                  const stepNum = idx + 1;
                  const isFilled = stepNum <= currentStamps;
                  const isFifth = stepNum === stampsGoal;
                  return (
                    <div
                      key={stepNum}
                      style={{
                        width: '52px',
                        height: '52px',
                        flexShrink: 0,
                        borderRadius: '50%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: isFilled
                          ? isFifth
                            ? 'linear-gradient(135deg, #4ade80 0%, #16a34a 100%)'
                            : 'linear-gradient(135deg, #e2b053 0%, #b8860b 100%)'
                          : 'rgba(255, 255, 255, 0.05)',
                        border: isFilled
                          ? '2px solid #fff8dc'
                          : isFifth
                          ? '1.5px dashed rgba(226, 176, 83, 0.7)'
                          : '1.5px solid rgba(255, 255, 255, 0.16)',
                        boxShadow: isFilled
                          ? isFifth
                            ? '0 0 18px rgba(74, 222, 128, 0.55)'
                            : '0 0 14px rgba(226, 176, 83, 0.45)'
                          : 'none',
                        color: isFilled ? '#08090d' : 'var(--text-secondary)',
                        transition: 'transform 0.2s ease, background 0.25s ease'
                      }}
                    >
                      {isFifth ? (
                        <Gift size={18} strokeWidth={2.5} />
                      ) : (
                        <Scissors size={16} strokeWidth={2.5} />
                      )}
                      <span style={{ fontSize: '0.62rem', fontWeight: 900, marginTop: '1px', lineHeight: 1 }}>
                        {isFilled ? '✓' : `#${stepNum}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Crisp Visual Progress Bar (iOS & Android) */}
              <div
                style={{
                  width: '100%',
                  height: '7px',
                  borderRadius: '999px',
                  background: 'rgba(255,255,255,0.08)',
                  overflow: 'hidden'
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, Math.round((currentStamps / stampsGoal) * 100))}%`,
                    height: '100%',
                    borderRadius: '999px',
                    background: isRewardUnlocked
                      ? 'linear-gradient(90deg, #4ade80, #22c55e)'
                      : 'linear-gradient(90deg, #b8860b, #e2b053)',
                    transition: 'width 0.35s ease'
                  }}
                />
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

            {/* Client Self-Scan Button: "J'ai fini ma coupe -> Scanner le QR Code du Salon" */}
            <div style={{ marginBottom: '1rem' }}>
              {isRewardUnlocked ? (
                <div
                  style={{
                    background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.22), rgba(226, 176, 83, 0.25))',
                    border: '1.5px solid #4ade80',
                    borderRadius: '16px',
                    padding: '12px',
                    textAlign: 'center'
                  }}
                >
                  <div style={{ fontSize: '0.9rem', fontWeight: 900, color: '#4ade80', marginBottom: '4px' }}>
                    🎁 5/5 VISITES : VOTRE CIRE EST OFFERTE !
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#e2e8f0', marginBottom: '10px' }}>
                    Montrez cet écran à votre coiffeur pour récupérer votre Cire Coiffante offerte.
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await redeemClientReward(activeClient.id);
                      setWalletSavedBanner('🎁 Cire Offerte récupérée ! Nouveau cycle de 5 visites démarré (0/5).');
                      setTimeout(() => setWalletSavedBanner(null), 4000);
                    }}
                    style={{
                      width: '100%',
                      padding: '11px',
                      borderRadius: '12px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #4ade80, #16a34a)',
                      color: '#08090d',
                      fontWeight: 900,
                      fontSize: '0.82rem',
                      cursor: 'pointer'
                    }}
                  >
                    ✅ J&apos;ai récupéré ma Cire Offerte (Repartir à 0/5)
                  </button>
                </div>
              ) : alreadyVisitedToday ? (
                <div
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '16px',
                    border: '1px solid rgba(74, 222, 128, 0.4)',
                    background: 'rgba(34, 197, 94, 0.12)',
                    color: '#86efac',
                    fontWeight: 800,
                    fontSize: '0.82rem',
                    textAlign: 'center',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  <CheckCircle2 size={18} />
                  <span>Coupe d&apos;aujourd&apos;hui validée ! Prochain scan disponible à votre prochaine visite.</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={openClientCameraScanner}
                  style={{
                    width: '100%',
                    padding: '13px 14px',
                    borderRadius: '16px',
                    border: '1.5px solid #fff8dc',
                    background: 'linear-gradient(135deg, #e2b053 0%, #b8860b 100%)',
                    color: '#08090d',
                    fontWeight: 900,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '9px',
                    boxShadow: '0 10px 25px rgba(226, 176, 83, 0.4)'
                  }}
                >
                  <Camera size={20} />
                  <span>Scanner le QR Code du Salon (+1 Visite)</span>
                </button>
              )}
            </div>

            {/* Client QR Code to be Scanned by Barber */}
            <div style={{ textAlign: 'center' }}>
              <QrCodeSvg
                value={`MAZAGAN:${activeClient.code}:${activeClient.id}`}
                size={145}
                label={activeClient.code}
              />
              <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.6rem' }}>
                Scannez le QR Code au comptoir après votre coupe (ou présentez ce code au coiffeur).<br />
                <b style={{ color: 'var(--accent-gold)' }}>Après 5 visites : 1 Cire Coiffante est OFFERTE !</b>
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
              disabled={walletLoading}
              onClick={() => handleAddToWallet('Google Wallet')}
              style={{
                background: '#111827',
                color: '#ffffff',
                border: '1px solid rgba(34, 211, 238, 0.3)',
                borderRadius: '14px',
                padding: '11px 10px',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: walletLoading ? 'wait' : 'pointer',
                opacity: walletLoading ? 0.7 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px'
              }}
            >
              <Wallet size={16} color="var(--accent-cyan)" />
              {walletLoading ? 'Connexion...' : 'Ajouter à Google Wallet'}
            </button>
          </div>

          {/* Client Push Notifications Box (Clean Activation for Real Clients, Simulators for Staff Preview) */}
          <div className="glass-card" style={{ padding: '1rem', border: '1px solid rgba(34, 211, 238, 0.25)' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
              🔔 Alertes Places Disponibles & Fidélité
            </div>
            <p style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '0.8rem' }}>
              État sur ce téléphone :{' '}
              <b style={{ color: notifPermission === 'granted' ? '#4ade80' : 'var(--accent-gold)' }}>
                {notifPermission === 'granted'
                  ? 'Activées (vous serez prévenu dès qu’un fauteuil est libre !)'
                  : 'Désactivées — activez pour recevoir les créneaux disponibles'}
              </b>
            </p>

            {isClientOnly ? (
              notifPermission !== 'granted' ? (
                <button
                  type="button"
                  onClick={async () => {
                    const perm = await requestNotificationPermission();
                    if (perm === 'granted') {
                      setWalletSavedBanner('🔔 Notifications activées ! Vous serez prévenu dès qu’une place est disponible au salon.');
                      setTimeout(() => setWalletSavedBanner(null), 4000);
                    }
                  }}
                  className="btn-primary"
                  style={{ width: '100%', padding: '11px', fontSize: '0.82rem' }}
                >
                  <BellRing size={16} /> Activer les notifications places disponibles
                </button>
              ) : (
                <div
                  style={{
                    background: 'rgba(34, 197, 94, 0.12)',
                    border: '1px solid rgba(34, 197, 94, 0.35)',
                    color: '#86efac',
                    padding: '9px 12px',
                    borderRadius: '11px',
                    fontSize: '0.77rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px'
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>Notifications actives : alertes places dispo & suivi de votre Cire offerte activés.</span>
                </div>
              )
            ) : (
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
            )}
          </div>

          {/* Camera QR Scanner Modal for Client when scanning the Salon Counter QR Code */}
          <AnimatePresence>
            {showQrScannerModal && (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0,0,0,0.88)',
                  backdropFilter: 'blur(12px)',
                  zIndex: 4500,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '1rem'
                }}
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  className="glass-card"
                  style={{
                    width: '100%',
                    maxWidth: '400px',
                    padding: '1.35rem',
                    border: '1.5px solid var(--accent-gold)',
                    position: 'relative',
                    textAlign: 'center'
                  }}
                >
                  <button
                    type="button"
                    onClick={closeClientCameraScanner}
                    style={{
                      position: 'absolute',
                      top: '0.9rem',
                      right: '0.9rem',
                      background: 'transparent',
                      border: 'none',
                      color: 'white',
                      cursor: 'pointer'
                    }}
                  >
                    <X size={22} />
                  </button>

                  <div style={{ fontSize: '0.7rem', color: 'var(--accent-gold)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
                    VALIDATION DE VOTRE COUPE
                  </div>
                  <h3 style={{ fontSize: '1.08rem', fontWeight: 800, marginTop: '4px', marginBottom: '0.6rem' }}>
                    Scannez le QR Code du Salon Mazagan
                  </h3>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.9rem' }}>
                    Pointez la caméra vers le QR Code affiché au comptoir ou sur le téléphone de votre coiffeur pour ajouter <b>+1 visite</b> ({currentStamps}/{stampsGoal}).
                  </p>

                  {/* Live Camera Viewfinder (Real QR Detection Only — No Manual Bypass Button) */}
                  <div
                    style={{
                      width: '100%',
                      height: '220px',
                      borderRadius: '18px',
                      overflow: 'hidden',
                      background: '#05060a',
                      border: '2px dashed var(--accent-gold)',
                      position: 'relative',
                      marginBottom: '1rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    {cameraError && (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1rem', background: 'rgba(8,9,13,0.94)', gap: '8px' }}>
                        <QrCode size={44} color="var(--accent-gold)" />
                        <span style={{ fontSize: '0.8rem', color: '#e2e8f0', fontWeight: 600, lineHeight: 1.45 }}>{cameraError}</span>
                      </div>
                    )}
                  </div>

                  {hasNativeBarcodeDetector && !cameraError && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--accent-gold)', fontWeight: 700, marginBottom: '0.85rem' }}>
                      🔍 Recherche automatique du QR Code Mazagan... Visez le QR Code du comptoir.
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={closeClientCameraScanner}
                    className="glass"
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '12px',
                      border: '1px solid rgba(255,255,255,0.16)',
                      color: 'white',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      cursor: 'pointer'
                    }}
                  >
                    Fermer le scanner
                  </button>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* Modal explaining how to import the downloaded Pass into Google Wallet / Apple Wallet */}
          <AnimatePresence>
            {walletExportModal && (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0,0,0,0.86)',
                  backdropFilter: 'blur(12px)',
                  zIndex: 4600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '1rem'
                }}
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  className="glass-card"
                  style={{
                    width: '100%',
                    maxWidth: '410px',
                    padding: '1.4rem',
                    border: '1.5px solid var(--accent-gold)',
                    position: 'relative'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setWalletExportModal(null)}
                    style={{
                      position: 'absolute',
                      top: '0.9rem',
                      right: '0.9rem',
                      background: 'transparent',
                      border: 'none',
                      color: 'white',
                      cursor: 'pointer'
                    }}
                  >
                    <X size={22} />
                  </button>

                  <div style={{ fontSize: '0.7rem', color: 'var(--accent-gold)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
                    CARTE TÉLÉCHARGÉE ({activeClient?.code})
                  </div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: '4px', marginBottom: '0.75rem' }}>
                    Ajouter dans votre application {walletExportModal}
                  </h3>

                  {walletExportModal === 'Google Wallet' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.82rem', color: '#e2e8f0', marginBottom: '1.1rem' }}>
                      <div style={{ background: 'rgba(255,255,255,0.05)', padding: '10px 12px', borderRadius: '12px' }}>
                        <b>1.</b> Votre carte <b style={{ color: 'var(--accent-gold)' }}>Carte-Mazagan-{activeClient?.code}.png</b> vient de se télécharger sur votre téléphone.
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.05)', padding: '10px 12px', borderRadius: '12px' }}>
                        <b>2.</b> Ouvrez l&apos;application <b>Google Wallet</b> sur votre téléphone et appuyez sur le bouton <b>« + Ajouter à Wallet »</b> en bas à droite.
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.05)', padding: '10px 12px', borderRadius: '12px' }}>
                        <b>3.</b> Choisissez <b>« Photo »</b> (ou <b>« Tout le reste »</b>) et sélectionnez l&apos;image téléchargée : <b>Google Wallet détecte automatiquement le QR Code</b> et crée votre carte dans Google Wallet !
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.82rem', color: '#e2e8f0', marginBottom: '1.1rem' }}>
                      <div style={{ background: 'rgba(255,255,255,0.05)', padding: '10px 12px', borderRadius: '12px' }}>
                        <b>1.</b> Votre carte haute définition <b style={{ color: 'var(--accent-gold)' }}>Carte-Mazagan-{activeClient?.code}.png</b> vient d&apos;être enregistrée.
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.05)', padding: '10px 12px', borderRadius: '12px' }}>
                        <b>2.</b> Sur iPhone (Safari), appuyez aussi sur <b>Partager → Sur l&apos;écran d&apos;accueil</b> pour avoir l&apos;icône directe de votre carte avec les notifications Push en temps réel.
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setWalletExportModal(null)}
                    className="btn-primary"
                    style={{ width: '100%', padding: '12px', fontSize: '0.88rem' }}
                  >
                    J&apos;ai compris
                  </button>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* 5/5 VISITES CELEBRATION RECAP MODAL (100% visible on iPhone & Android) */}
          <AnimatePresence>
            {showFifthVisitRecapModal && (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0,0,0,0.88)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  zIndex: 4900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '1rem'
                }}
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  className="glass-card"
                  style={{
                    width: '100%',
                    maxWidth: '390px',
                    padding: '1.6rem 1.35rem',
                    border: '2px solid #4ade80',
                    background: 'linear-gradient(160deg, #102418 0%, #090a10 100%)',
                    textAlign: 'center',
                    position: 'relative'
                  }}
                >
                  <div
                    style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, #4ade80, #16a34a)',
                      color: '#08090d',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      margin: '0 auto 0.9rem auto',
                      boxShadow: '0 0 28px rgba(74, 222, 128, 0.55)'
                    }}
                  >
                    <Gift size={32} strokeWidth={2.5} />
                  </div>

                  <div style={{ fontSize: '0.72rem', color: '#4ade80', fontWeight: 900, letterSpacing: '1.5px', textTransform: 'uppercase' }}>
                    RÉCAPITULATIF FIDÉLITÉ • 5 / 5 VISITES
                  </div>
                  <h3 style={{ fontSize: '1.35rem', fontWeight: 900, color: 'white', marginTop: '4px', marginBottom: '0.5rem' }}>
                    🎉 1 Cire Coiffante OFFERTE !
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: '#d1fae5', lineHeight: 1.45, marginBottom: '1.15rem' }}>
                    Bravo <b>{activeClient?.name}</b> ! Vos <b>5 visites</b> chez <b>{currentSalon?.name}</b> sont validées. Présentez cet écran au coiffeur pour récupérer votre cire offerte.
                  </p>

                  <button
                    type="button"
                    onClick={() => setShowFifthVisitRecapModal(false)}
                    style={{
                      width: '100%',
                      padding: '13px',
                      borderRadius: '14px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #4ade80, #16a34a)',
                      color: '#08090d',
                      fontWeight: 900,
                      fontSize: '0.9rem',
                      cursor: 'pointer'
                    }}
                  >
                    Super, voir ma carte (5/5)
                  </button>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
};

export default ClientLoyaltyView;
