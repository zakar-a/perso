import React, { createContext, useContext, useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Safety check before initialization
const supabase = (supabaseUrl && supabaseAnonKey) 
  ? createClient(supabaseUrl, supabaseAnonKey) 
  : null;

const AppContext = createContext();

export const useAppContext = () => useContext(AppContext);

const getInitialLoyaltyClients = () => [];

const mapLoyaltyClientFromDb = (row) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  phone: row.phone || 'Non renseigné',
  favoriteSalonId: Number(row.favorite_salon_id) || 1,
  stamps: Number(row.stamps) || 0,
  totalScans: Number(row.total_scans) || 0,
  rewardsAvailable: Number(row.rewards_available) || 0,
  rewardsRedeemed: Number(row.rewards_redeemed) || 0,
  walletAdded: Boolean(row.wallet_added),
  walletType: row.wallet_type || 'Apple Wallet',
  proximityEnabled: row.proximity_enabled !== false,
  lastVisitAt: row.last_visit_at || new Date().toISOString(),
  lastAutoRemindAt: row.last_auto_remind_at || null
});

const mapLoyaltyClientToDb = (c) => ({
  id: c.id,
  code: c.code,
  name: c.name,
  phone: c.phone || 'Non renseigné',
  favorite_salon_id: Number(c.favoriteSalonId) || 1,
  stamps: Number(c.stamps) || 0,
  total_scans: Number(c.totalScans) || 0,
  rewards_available: Number(c.rewardsAvailable) || 0,
  rewards_redeemed: Number(c.rewardsRedeemed) || 0,
  wallet_added: Boolean(c.walletAdded),
  wallet_type: c.walletType || 'Apple Wallet',
  proximity_enabled: c.proximityEnabled !== false,
  last_visit_at: c.lastVisitAt || new Date().toISOString(),
  last_auto_remind_at: c.lastAutoRemindAt || null
});

const INITIAL_LOYALTY_CONFIG = {
  stampsGoal: 5,
  rewardLabel: '1 Cire Offerte',
  proximityTriggerEnabled: true,
  proximityMessage: 'Vous passez devant Mazagan Barber ! Un fauteuil est libre tout de suite — passez vous rafraîchir sans attente.',
  autoQuietSlotPushEnabled: true,
  quietSlotIntervalMinutes: 180,
  quietSlotDefaultMessage: 'Le salon est calme cet après-midi : des places sont disponibles immédiatement chez Mazagan Barber !',
  auto5WeeksReminderEnabled: true,
  fiveWeeksMessageTemplate: "Salut {name}, ça fait 5 semaines qu'on ne t'a pas vu chez Mazagan Barber ! Ton fauteuil t'attend (Carte fidélité : {stamps}/5 visites avant ta Cire offerte)."
};

export const AppProvider = ({ children }) => {
  const [salons, setSalons] = useState([]);
  const [users, setUsers] = useState([]);
  const [services, setServices] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('salon_current_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Clean up old demo keys from localStorage on first run
  useEffect(() => {
    localStorage.removeItem('mazagan_loyalty_clients_v1');
    localStorage.removeItem('mazagan_push_campaigns_v1');
    if (!localStorage.getItem('mazagan_clean_reset_done_v1')) {
      localStorage.removeItem('mazagan_active_client_id');
      localStorage.setItem('mazagan_clean_reset_done_v1', 'true');
    }
  }, []);

  // --- Loyalty Card (5 QR Scans) & 3 Push Notification Engines State ---
  const [loyaltyClients, setLoyaltyClients] = useState(() => {
    const saved = localStorage.getItem('mazagan_loyalty_clients_v2');
    return saved ? JSON.parse(saved) : getInitialLoyaltyClients();
  });

  const [loyaltyConfig, setLoyaltyConfig] = useState(() => {
    const saved = localStorage.getItem('mazagan_loyalty_config_v2');
    return saved ? { ...INITIAL_LOYALTY_CONFIG, ...JSON.parse(saved) } : INITIAL_LOYALTY_CONFIG;
  });

  const [pushCampaigns, setPushCampaigns] = useState(() => {
    const saved = localStorage.getItem('mazagan_push_campaigns_v2');
    return saved ? JSON.parse(saved) : [];
  });

  // Live Lock-Screen Wallet Notification Preview Banner
  const [lockScreenPushPreview, setLockScreenPushPreview] = useState(null);
  const [googleWalletStatus, setGoogleWalletStatus] = useState({
    configured: false,
    merchantId: 'BCR2DN6DWLK2HMDE',
    issuerId: '3388000000023254660',
    hasIssuerId: true,
    hasServiceAccount: false,
    missing: ['GOOGLE_WALLET_SERVICE_ACCOUNT_JSON']
  });
  const loyaltyChannelRef = React.useRef(null);

  // Check official Google Wallet Netlify Function status on load
  useEffect(() => {
    const checkWalletApi = async () => {
      try {
        const res = await fetch('/api/google-wallet');
        if (res.ok) {
          const data = await res.json();
          setGoogleWalletStatus(prev => ({ ...prev, ...data }));
        }
      } catch {
        // Local dev without Netlify Functions
      }
    };
    checkWalletApi();
  }, []);

  const callGoogleWalletApi = async (payload) => {
    try {
      const res = await fetch('/api/google-wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: window.location.origin,
          stampsGoal: loyaltyConfig.stampsGoal || 5,
          rewardLabel: loyaltyConfig.rewardLabel || '1 Cire Offerte',
          ...payload
        })
      });
      if (!res.ok) return { ok: false, configured: googleWalletStatus.configured };
      const data = await res.json();
      if (typeof data.configured === 'boolean') {
        setGoogleWalletStatus(prev => ({
          ...prev,
          configured: data.configured,
          merchantId: data.merchantId || prev.merchantId,
          missing: data.missing || prev.missing
        }));
      }
      return data;
    } catch {
      return { ok: false, configured: false };
    }
  };

  const createGoogleWalletSaveLink = async (client, salonName = null) => {
    const targetSalon =
      salonName ||
      salons.find(s => Number(s.id) === Number(client?.favoriteSalonId))?.name ||
      salons[0]?.name ||
      'Mazagan Barber Shop';
    return callGoogleWalletApi({
      action: 'create_save_link',
      client,
      salonName: targetSalon
    });
  };

  useEffect(() => {
    localStorage.setItem('mazagan_loyalty_clients_v2', JSON.stringify(loyaltyClients));
  }, [loyaltyClients]);

  useEffect(() => {
    localStorage.setItem('mazagan_loyalty_config_v2', JSON.stringify(loyaltyConfig));
  }, [loyaltyConfig]);

  useEffect(() => {
    localStorage.setItem('mazagan_push_campaigns_v2', JSON.stringify(pushCampaigns));
  }, [pushCampaigns]);

  const [loyaltyDbStatus, setLoyaltyDbStatus] = useState('checking'); // 'checking' | 'synced' | 'missing_table' | 'error'
  const [loyaltyDbError, setLoyaltyDbError] = useState(null);

  // Helper to sync a loyalty client to Supabase DB
  const persistLoyaltyClientToDb = async (client) => {
    if (!supabase || !client) return false;
    try {
      const { error: upErr } = await supabase
        .from('loyalty_clients')
        .upsert([mapLoyaltyClientToDb(client)], { onConflict: 'id' });
      if (upErr) {
        const msg = upErr.message || String(upErr);
        setLoyaltyDbError(msg);
        setLoyaltyDbStatus(msg.includes('loyalty_clients') || upErr.code === '42P01' || upErr.code === 'PGRST205' ? 'missing_table' : 'error');
        return false;
      }
      setLoyaltyDbError(null);
      setLoyaltyDbStatus('synced');
      return true;
    } catch (err) {
      setLoyaltyDbError(err?.message || 'Erreur réseau Supabase');
      setLoyaltyDbStatus('error');
      return false;
    }
  };

  const fetchLoyaltyClientsFromDb = async () => {
    if (!supabase) return;
    try {
      const { data, error: lErr } = await supabase
        .from('loyalty_clients')
        .select('*')
        .order('last_visit_at', { ascending: false });

      if (lErr) {
        const msg = lErr.message || String(lErr);
        setLoyaltyDbError(msg);
        setLoyaltyDbStatus(msg.includes('loyalty_clients') || lErr.code === '42P01' || lErr.code === 'PGRST205' ? 'missing_table' : 'error');
        return;
      }

      setLoyaltyDbError(null);
      setLoyaltyDbStatus('synced');

      if (Array.isArray(data)) {
        const dbClients = data.map(mapLoyaltyClientFromDb);
        const savedLocal = localStorage.getItem('mazagan_loyalty_clients_v2');
        const localList = savedLocal ? JSON.parse(savedLocal) : [];

        // Push any local-only cards that haven't reached Supabase yet
        const dbIds = new Set(dbClients.map(c => c.id));
        const unsyncedLocal = Array.isArray(localList)
          ? localList.filter(c => c && c.id && !dbIds.has(c.id))
          : [];

        if (unsyncedLocal.length > 0) {
          const { error: syncErr } = await supabase
            .from('loyalty_clients')
            .upsert(unsyncedLocal.map(mapLoyaltyClientToDb), { onConflict: 'id' });
          if (syncErr) {
            setLoyaltyDbError(syncErr.message);
          }
          setLoyaltyClients([...unsyncedLocal, ...dbClients]);
        } else {
          setLoyaltyClients(dbClients);
        }
      }
    } catch (err) {
      setLoyaltyDbError(err?.message || 'Erreur réseau Supabase');
      setLoyaltyDbStatus('error');
    }
  };

  // Realtime Multi-Phone Sync via Supabase Broadcast + DB Postgres Changes (iPhone & Android live sync)
  useEffect(() => {
    if (!supabase) return;

    fetchLoyaltyClientsFromDb();
    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchLoyaltyClientsFromDb();
      }
    }, 15000);

    const channel = supabase
      .channel('mazagan-loyalty-live', {
        config: { broadcast: { self: false } }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loyalty_clients' }, () => {
        fetchLoyaltyClientsFromDb();
      })
      .on('broadcast', { event: 'client_upsert' }, ({ payload }) => {
        if (!payload?.client) return;
        setLoyaltyClients(prev => {
          const exists = prev.some(c => c.id === payload.client.id);
          return exists
            ? prev.map(c => (c.id === payload.client.id ? payload.client : c))
            : [payload.client, ...prev];
        });
      })
      .on('broadcast', { event: 'push_broadcast' }, ({ payload }) => {
        if (!payload) return;
        if (payload.campaign) {
          setPushCampaigns(prev => [payload.campaign, ...prev]);
        }
        setLockScreenPushPreview({
          id: 'lpush-' + Date.now(),
          title: payload.title,
          body: payload.body,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          walletPassInfo: payload.walletPassInfo || null
        });
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            if ('serviceWorker' in navigator) {
              navigator.serviceWorker.getRegistration().then(reg => {
                if (reg && reg.showNotification) {
                  reg.showNotification(payload.title, {
                    body: payload.body,
                    icon: '/barber-logo.png',
                    badge: '/barber-logo.png'
                  });
                }
              }).catch(() => {});
            } else {
              new Notification(payload.title, {
                body: payload.body,
                icon: '/barber-logo.png',
                badge: '/barber-logo.png'
              });
            }
          } catch {
            // Safari fallback
          }
        }
      })
      .subscribe();

    loyaltyChannelRef.current = channel;

    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        fetchLoyaltyClientsFromDb();
      }
    };
    document.addEventListener('visibilitychange', handleVis);

    return () => {
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, []);

  // Data Fetching from Supabase
  useEffect(() => {
    if (!supabase) {
      setError("Configuration Supabase manquante (Variables d'environnement)");
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      try {
        setLoading(true);
        const [
          { data: sData, error: sErr }, 
          { data: uData, error: uErr }, 
          { data: svData, error: svErr }, 
          { data: tData, error: tErr }
        ] = await Promise.all([
          supabase.from('salons').select('*'),
          supabase.from('users').select('*'),
          supabase.from('services').select('*'),
          supabase.from('transactions').select('*').order('timestamp', { ascending: false })
        ]);

        if (sErr || uErr || svErr || tErr) {
          throw new Error("Erreur de connexion à la base de données");
        }
        if (sData) setSalons(sData);
        if (uData && sData) {
          const validSalonIds = sData.map(s => String(s.id));
          const cleanedUsers = uData.map(u => {
            const assigned = u.assigned_salons || [];
            const filtered = assigned.filter(sid => validSalonIds.includes(String(sid)));
            return { ...u, assignedSalons: filtered };
          });
          
          setUsers(cleanedUsers);
          
          if (currentUser) {
            const updatedMe = cleanedUsers.find(u => u.id === currentUser.id);
            if (updatedMe) setCurrentUser(updatedMe);
          }
        }
        if (svData) setServices(svData);
        if (tData) setTransactions(tData.map(t => ({
          ...t,
          amount: Number(t.amount) || 0,
          salonId: Number(t.salon_id),
          coiffeurId: t.coiffeur_id,
          coiffeurName: t.coiffeur_name,
          serviceId: t.service_id,
          serviceName: t.service_name,
          paymentMethod: t.payment_method
        })));
        setLoading(false);
      } catch (err) { 
        console.error("Fetch error:", err); 
        setError("Erreur de chargement des données");
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    localStorage.setItem('salon_current_user', JSON.stringify(currentUser));
  }, [currentUser]);

  const login = (username, password) => {
    const user = users.find(u => u.username === username && u.password === password);
    if (user) {
      setCurrentUser(user);
      return { success: true };
    }
    return { success: false, message: 'Identifiants incorrects' };
  };

  const logout = () => {
    setCurrentUser(null);
  };

  const addUser = async (userData) => {
    const id = 'u' + Date.now();
    const newUser = {
      id, username: userData.username, password: userData.password || '123',
      name: userData.name, role: userData.role, assigned_salons: userData.assignedSalons
    };
    const { error } = await supabase.from('users').insert([newUser]);
    if (!error) setUsers(prev => [...prev, { ...userData, id, assignedSalons: userData.assignedSalons }]);
  };

  const updateUser = async (userId, userData) => {
    const updateData = {
      name: userData.name, username: userData.username, password: userData.password,
      role: userData.role, assigned_salons: userData.assignedSalons
    };
    const { error } = await supabase.from('users').update(updateData).eq('id', userId);
    if (!error) setUsers(prev => prev.map(u => u.id === userId ? { ...u, ...userData } : u));
  };

  const deleteUser = async (userId) => {
    if (confirm("Supprimer cet employé ?")) {
      const { error } = await supabase.from('users').delete().eq('id', userId);
      if (!error) setUsers(prev => prev.filter(u => u.id !== userId));
    }
  };

  const addSalon = async (salonData) => {
    const { data, error } = await supabase.from('salons').insert([salonData]).select();
    if (!error && data) setSalons(prev => [...prev, data[0]]);
  };

  const updateSalon = async (salonId, salonData) => {
    const { error } = await supabase.from('salons').update(salonData).eq('id', salonId);
    if (!error) setSalons(prev => prev.map(s => s.id === salonId ? { ...s, ...salonData } : s));
  };

  const deleteSalon = async (salonId) => {
    if (confirm("Supprimer ce salon ? (Cela l'enlèvera aussi de l'accès des coiffeurs)")) {
      const { error } = await supabase.from('salons').delete().eq('id', salonId);
      if (!error) {
        setSalons(prev => prev.filter(s => s.id !== salonId));
        setUsers(prev => prev.map(u => ({
          ...u,
          assignedSalons: u.assignedSalons.filter(sid => sid !== salonId)
        })));
      }
    }
  };

  const addService = async (serviceData) => {
    const { data, error } = await supabase.from('services').insert([serviceData]).select();
    if (!error && data) setServices(prev => [...prev, data[0]]);
  };

  const updateService = async (serviceId, serviceData) => {
    const { error } = await supabase.from('services').update(serviceData).eq('id', serviceId);
    if (!error) setServices(prev => prev.map(s => s.id === serviceId ? { ...s, ...serviceData } : s));
  };

  const deleteService = async (serviceId) => {
    if (confirm("Supprimer cette prestation ?")) {
      const { error } = await supabase.from('services').delete().eq('id', serviceId);
      if (!error) setServices(prev => prev.filter(s => s.id !== serviceId));
    }
  };

  const updateServicePrice = async (serviceId, salonId, newPrice) => {
    const service = services.find(s => s.id === serviceId);
    if (!service) return;
    const currentPrices = service.prices || {};
    const priceValue = newPrice === '' ? 0 : parseFloat(newPrice);
    const newPrices = { ...currentPrices, [salonId]: priceValue };
    const { error } = await supabase.from('services').update({ prices: newPrices }).eq('id', serviceId);
    if (!error) setServices(prev => prev.map(s => s.id === serviceId ? { ...s, prices: newPrices } : s));
  };

  const addTransaction = async (coiffeurId, serviceId, paymentMethod, salonId) => {
    const user = users.find(u => u.id === coiffeurId);
    const service = services.find(s => s.id === serviceId);
    const prices = service?.prices || {};
    const rawPrice = prices[salonId] ?? prices[String(salonId)] ?? prices[Object.keys(prices)[0]] ?? 0;
    const price = parseFloat(rawPrice) || 0;
    
    const newTransaction = {
      coiffeur_id: coiffeurId,
      coiffeur_name: user?.name,
      salon_id: parseInt(salonId, 10),
      service_id: serviceId,
      service_name: service?.name,
      payment_method: paymentMethod,
      amount: price
    };

    const { data, error } = await supabase.from('transactions').insert([newTransaction]).select();
    if (!error && data && data[0]) {
      const row = data[0];
      const formatted = {
        ...row,
        amount: Number(row.amount) || price,
        timestamp: row.timestamp || new Date().toISOString(),
        coiffeurId: row.coiffeur_id,
        coiffeurName: row.coiffeur_name,
        salonId: Number(row.salon_id),
        serviceId: row.service_id,
        serviceName: row.service_name,
        paymentMethod: row.payment_method
      };
      setTransactions(prev => [formatted, ...prev]);
      return formatted;
    }
    return null;
  };

  const cancelTransaction = async (transaction) => {
    if (!transaction || transaction.isCancelled) return null;
    const rawAmount = Number(transaction.amount) || 0;
    if (rawAmount <= 0) return null;
    
    const cancellation = {
      coiffeur_id: transaction.coiffeurId || transaction.coiffeur_id,
      coiffeur_name: transaction.coiffeurName || transaction.coiffeur_name,
      salon_id: parseInt(transaction.salonId ?? transaction.salon_id, 10),
      service_id: transaction.serviceId || transaction.service_id,
      service_name: transaction.serviceName || transaction.service_name,
      payment_method: transaction.paymentMethod || transaction.payment_method,
      amount: -Math.abs(rawAmount)
    };

    const { data, error } = await supabase.from('transactions').insert([cancellation]).select();
    if (!error && data && data[0]) {
      const row = data[0];
      const formatted = {
        ...row,
        amount: Number(row.amount) || -Math.abs(rawAmount),
        timestamp: row.timestamp || new Date().toISOString(),
        coiffeurId: row.coiffeur_id,
        coiffeurName: row.coiffeur_name,
        salonId: Number(row.salon_id),
        serviceId: row.service_id,
        serviceName: row.service_name,
        paymentMethod: row.payment_method
      };
      setTransactions(prev => [formatted, ...prev]);
      return formatted;
    }
    return null;
  };

  const getStats = (filter = 'day', salonId = null, customRange = null) => {
    const now = new Date();
    let filtered = transactions;

    if (salonId && salonId !== 'all') {
      filtered = filtered.filter(t => Number(t.salonId) === parseInt(salonId, 10));
    } else if (currentUser && currentUser.role === 'coiffeur' && !salonId) {
      filtered = filtered.filter(t => t.coiffeurId === currentUser.id);
    }

    if (filter === 'day') {
      filtered = filtered.filter(t => t.timestamp && new Date(t.timestamp).toDateString() === now.toDateString());
    } else if (filter === 'week') {
      const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      filtered = filtered.filter(t => t.timestamp && new Date(t.timestamp) >= oneWeekAgo);
    } else if (filter === 'month') {
      filtered = filtered.filter(t => {
        if (!t.timestamp) return false;
        const d = new Date(t.timestamp);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
    } else if (filter === 'custom' && customRange) {
      const start = new Date(customRange.start);
      start.setHours(0, 0, 0, 0);
      const end = new Date(customRange.end);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter(t => {
        if (!t.timestamp) return false;
        const d = new Date(t.timestamp);
        return d >= start && d <= end;
      });
    }

    const annotated = filtered.map(t => ({ ...t, amount: Number(t.amount) || 0, isCancelled: false }));
    const cancellations = annotated.filter(t => t.amount < 0);
    cancellations.forEach(cancelTx => {
      const targetAmount = Math.abs(cancelTx.amount);
      for (let i = annotated.length - 1; i >= 0; i--) {
        const cand = annotated[i];
        if (
          cand.amount > 0 &&
          !cand.isCancelled &&
          Math.abs(cand.amount - targetAmount) < 0.01 &&
          (cand.serviceId === cancelTx.serviceId || cand.serviceName === cancelTx.serviceName) &&
          cand.coiffeurId === cancelTx.coiffeurId &&
          Number(cand.salonId) === Number(cancelTx.salonId) &&
          cand.paymentMethod === cancelTx.paymentMethod
        ) {
          cand.isCancelled = true;
          break;
        }
      }
    });

    const totalRevenue = parseFloat(
      annotated.reduce((sum, t) => sum + t.amount, 0).toFixed(2)
    );

    const count = Math.max(
      0,
      annotated.reduce((acc, t) => acc + (t.amount > 0 ? 1 : t.amount < 0 ? -1 : 0), 0)
    );
    
    const byMethod = annotated.reduce((acc, t) => {
      const method = t.paymentMethod || 'Autre';
      acc[method] = parseFloat(((acc[method] || 0) + t.amount).toFixed(2));
      return acc;
    }, {});

    const byService = annotated.reduce((acc, t) => {
      const sName = t.serviceName || 'Prestation';
      acc[sName] = parseFloat(((acc[sName] || 0) + t.amount).toFixed(2));
      return acc;
    }, {});

    const byUser = annotated.reduce((acc, t) => {
      acc[t.coiffeurId] = parseFloat(((acc[t.coiffeurId] || 0) + t.amount).toFixed(2));
      return acc;
    }, {});

    return { totalRevenue, count, byMethod, byService, byUser, filtered: annotated };
  };

  const downloadCSV = (data) => {
    if (!data || data.length === 0) return;

    const headers = ['Date', 'Heure', 'Salon', 'Employé', 'Service', 'Prix (€)', 'Méthode'];
    
    const rows = data.map(t => {
      const d = new Date(t.timestamp);
      const salon = salons.find(s => s.id === t.salonId)?.name || `Salon ${t.salonId}`;
      return [
        d.toLocaleDateString(),
        d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        salon,
        t.coiffeurName,
        t.serviceName,
        t.amount.toFixed(2),
        t.paymentMethod
      ].join(';');
    });

    const csvContent = [headers.join(';'), ...rows].join('\n');
    const blob = new Blob(["\ufeff" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Rapport_Mazagan_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- Push Notification Helper (Browser / ServiceWorker + Lock-Screen Wallet Banner) ---
  const [notifPermission, setNotifPermission] = useState(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const [notifEnabled, setNotifEnabled] = useState(() => {
    const saved = localStorage.getItem('barber_20h_notif_enabled');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [dailyRecapModal, setDailyRecapModal] = useState(null);

  useEffect(() => {
    localStorage.setItem('barber_20h_notif_enabled', JSON.stringify(notifEnabled));
  }, [notifEnabled]);

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      return 'unsupported';
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        setNotifEnabled(true);
      }
      return perm;
    } catch (e) {
      console.error('Notification permission error:', e);
      return Notification.permission;
    }
  };

  const triggerSystemAndWalletPush = async ({ title, body, tag = 'mazagan-wallet-push', walletPassInfo = null, broadcastToClients = true, campaign = null }) => {
    // 0. Broadcast in real-time to all connected client phones via Supabase Realtime
    if (broadcastToClients && loyaltyChannelRef.current) {
      try {
        loyaltyChannelRef.current.send({
          type: 'broadcast',
          event: 'push_broadcast',
          payload: { title, body, walletPassInfo, campaign }
        });
      } catch (e) {
        console.warn('Broadcast warning:', e);
      }
    }

    // 1. Show realistic Apple/Google Wallet lock-screen notification banner inside the app (works 100% on iPhone & Android)
    setLockScreenPushPreview({
      id: 'lpush-' + Date.now(),
      title,
      body,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      walletPassInfo
    });

    // 2. Fire OS notification ONLY if already granted (never block/hang iOS Safari by calling requestPermission here)
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        const notifOptions = {
          body,
          icon: '/barber-logo.png',
          badge: '/barber-logo.png',
          tag: tag + '-' + Date.now()
        };
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && reg.showNotification) {
            await reg.showNotification(title, notifOptions);
            return true;
          }
        }
        new Notification(title, notifOptions);
        return true;
      }
    } catch (err) {
      console.warn('OS notification skipped (iOS/browser restriction):', err);
    }
    return false;
  };

  // --- LOYALTY CARD & 5 QR SCANS ENGINE ---
  const registerOrGetLoyaltyClient = ({ name, phone, favoriteSalonId = 1, walletType = 'Apple Wallet', fromSalonQrScan = true }) => {
    const cleanPhone = (phone || '').trim();
    const cleanName = (name || '').trim();
    if (!cleanName) return null;

    const existing = loyaltyClients.find(
      c =>
        (cleanPhone && c.phone.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, '')) ||
        c.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      localStorage.setItem('mazagan_active_client_id', existing.id);
      persistLoyaltyClientToDb(existing);
      return existing;
    }

    const randomCode = 'MAZ-' + Math.floor(1000 + Math.random() * 9000);
    const initialStamps = fromSalonQrScan ? 1 : 0;
    const newClient = {
      id: 'cli-' + Date.now(),
      code: randomCode,
      name: cleanName,
      phone: cleanPhone || 'Non renseigné',
      favoriteSalonId: Number(favoriteSalonId) || salons[0]?.id || 1,
      stamps: initialStamps,
      totalScans: initialStamps,
      rewardsAvailable: 0,
      rewardsRedeemed: 0,
      walletAdded: true,
      walletType,
      proximityEnabled: true,
      lastVisitAt: fromSalonQrScan ? new Date().toISOString() : null,
      lastAutoRemindAt: null
    };

    setLoyaltyClients(prev => [newClient, ...prev]);
    localStorage.setItem('mazagan_active_client_id', newClient.id);
    if (fromSalonQrScan) {
      localStorage.setItem('mazagan_last_scan_day_' + newClient.id, new Date().toDateString());
    }
    persistLoyaltyClientToDb(newClient);
    if (loyaltyChannelRef.current) {
      loyaltyChannelRef.current.send({
        type: 'broadcast',
        event: 'client_upsert',
        payload: { client: newClient }
      });
    }
    return newClient;
  };

  const scanClientQrCode = async (clientIdOrCode, salonId = null, options = {}) => {
    const { byStaff = false } = options || {};
    const query = String(clientIdOrCode || '').trim().toUpperCase();
    const target = loyaltyClients.find(
      c => c.id === clientIdOrCode || c.code.toUpperCase() === query || c.phone.replace(/\s+/g, '') === query.replace(/\s+/g, '')
    );
    if (!target) {
      return { success: false, message: 'Carte client introuvable (vérifiez le code QR).' };
    }

    // Anti-duplicate / Anti-refresh guard for client self-scans: max 1 visit per calendar day!
    const todayKey = new Date().toDateString();
    const lastVisitDay = target.lastVisitAt ? new Date(target.lastVisitAt).toDateString() : null;
    const savedLocalDay = localStorage.getItem('mazagan_last_scan_day_' + target.id);
    if (!byStaff && (lastVisitDay === todayKey || savedLocalDay === todayKey)) {
      return {
        success: false,
        alreadyScannedToday: true,
        client: target,
        message: "✂️ Votre visite d'aujourd'hui est déjà enregistrée sur votre carte (1 passage max par jour)."
      };
    }

    const goal = loyaltyConfig.stampsGoal || 5;
    const rawNextStamps = (Number(target.stamps) || 0) + 1;
    const reachedFifthScan = rawNextStamps >= goal;
    const updatedStamps = reachedFifthScan ? goal : rawNextStamps;
    const updatedRewards = reachedFifthScan ? (target.rewardsAvailable || 0) + 1 : (target.rewardsAvailable || 0);

    const updatedClient = {
      ...target,
      stamps: updatedStamps,
      totalScans: (Number(target.totalScans) || 0) + 1,
      rewardsAvailable: updatedRewards,
      favoriteSalonId: salonId ? Number(salonId) : target.favoriteSalonId,
      lastVisitAt: new Date().toISOString()
    };

    localStorage.setItem('mazagan_last_scan_day_' + target.id, todayKey);
    setLoyaltyClients(prev => prev.map(c => (c.id === target.id ? updatedClient : c)));
    persistLoyaltyClientToDb(updatedClient);
    if (loyaltyChannelRef.current) {
      loyaltyChannelRef.current.send({
        type: 'broadcast',
        event: 'client_upsert',
        payload: { client: updatedClient }
      });
    }

    if (reachedFifthScan) {
      // Upon 5 QR scans: unlock Free Hair Wax ("1 Cire Offerte") + trigger push notification!
      const title = `🎉 5/5 Visites • 1 Cire Offerte pour ${updatedClient.name} !`;
      const body = `Bravo ${updatedClient.name} ! Vos 5 visites sont validées : 1 CIRE EST OFFERTE chez Mazagan Barber !`;

      await triggerSystemAndWalletPush({
        title,
        body,
        tag: 'mazagan-5-scans',
        walletPassInfo: {
          clientName: updatedClient.name,
          stamps: updatedStamps,
          goal,
          badge: '🎁 5/5 VISITES • 1 CIRE OFFERTE DÉBLOQUÉE'
        }
      });

      callGoogleWalletApi({
        action: 'sync_pass',
        client: updatedClient,
        salonName: salons.find(s => Number(s.id) === Number(updatedClient.favoriteSalonId))?.name || 'Mazagan Barber Shop',
        notifyHeader: '5/5 Visites • 1 Cire Offerte !',
        notifyBody: body
      });

      setPushCampaigns(prev => [
        {
          id: 'push-' + Date.now(),
          type: 'five_scans',
          title,
          body,
          recipientsCount: 1,
          timestamp: new Date().toISOString()
        },
        ...prev
      ]);
    } else {
      const scanBody = `Carte de ${updatedClient.name} mise à jour dans ${updatedClient.walletType || 'Apple / Google Wallet'} : plus que ${goal - updatedStamps} visite(s) avant votre Cire Offerte !`;
      await triggerSystemAndWalletPush({
        title: `✅ Visite Validée (${updatedStamps}/${goal}) • Mazagan Wallet`,
        body: scanBody,
        tag: 'mazagan-scan-update',
        walletPassInfo: {
          clientName: updatedClient.name,
          stamps: updatedStamps,
          goal,
          badge: `VISITE ${updatedStamps}/${goal} • OBJECTIF : 1 CIRE OFFERTE`
        }
      });

      callGoogleWalletApi({
        action: 'sync_pass',
        client: updatedClient,
        salonName: salons.find(s => Number(s.id) === Number(updatedClient.favoriteSalonId))?.name || 'Mazagan Barber Shop',
        notifyHeader: `Visite ${updatedStamps}/${goal} validée`,
        notifyBody: scanBody
      });
    }

    return {
      success: true,
      reachedFifthScan,
      client: updatedClient,
      message: reachedFifthScan
        ? `🎉 5/5 Visites atteintes pour ${updatedClient.name} ! 1 CIRE OFFERTE débloquée.`
        : `✅ Scan validé pour ${updatedClient.name} (${updatedStamps}/${goal} avant la Cire offerte)`
    };
  };

  const redeemClientReward = async (clientId) => {
    const target = loyaltyClients.find(c => c.id === clientId);
    if (!target) return null;

    const updated = {
      ...target,
      stamps: 0,
      rewardsAvailable: Math.max(0, (target.rewardsAvailable || 1) - 1),
      rewardsRedeemed: (target.rewardsRedeemed || 0) + 1,
      lastVisitAt: new Date().toISOString()
    };

    setLoyaltyClients(prev => prev.map(c => (c.id === clientId ? updated : c)));
    persistLoyaltyClientToDb(updated);
    if (loyaltyChannelRef.current) {
      loyaltyChannelRef.current.send({
        type: 'broadcast',
        event: 'client_upsert',
        payload: { client: updated }
      });
    }

    await triggerSystemAndWalletPush({
      title: `🎁 Cire Offerte Remise • ${updated.name}`,
      body: `Votre Cire Offerte (5 visites) a bien été remise ! Nouveau cycle de 5 visites démarré (0/5) chez Mazagan Barber.`,
      tag: 'mazagan-reward-redeem'
    });

    callGoogleWalletApi({
      action: 'sync_pass',
      client: updated,
      salonName: salons.find(s => Number(s.id) === Number(updated.favoriteSalonId))?.name || 'Mazagan Barber Shop',
      notifyHeader: 'Cire Offerte remise !',
      notifyBody: 'Nouveau cycle de 5 visites démarré (0/5) chez Mazagan Barber.'
    });

    return updated;
  };

  const deleteLoyaltyClient = async (clientId) => {
    if (confirm('Supprimer cette carte client ?')) {
      setLoyaltyClients(prev => prev.filter(c => c.id !== clientId));
      if (localStorage.getItem('mazagan_active_client_id') === clientId) {
        localStorage.removeItem('mazagan_active_client_id');
      }
      if (supabase) {
        try {
          await supabase.from('loyalty_clients').delete().eq('id', clientId);
        } catch {
          // ignore
        }
      }
    }
  };

  const resetAllLoyaltyData = () => {
    if (confirm('Réinitialiser toutes les cartes de fidélité et notifications de test ?')) {
      setLoyaltyClients([]);
      setPushCampaigns([]);
      localStorage.removeItem('mazagan_loyalty_clients_v1');
      localStorage.removeItem('mazagan_loyalty_clients_v2');
      localStorage.removeItem('mazagan_push_campaigns_v1');
      localStorage.removeItem('mazagan_push_campaigns_v2');
      localStorage.removeItem('mazagan_active_client_id');
    }
  };

  // 1. ENGINE 1: Proximity Lock-Screen Push ("Un habitué passe devant la boutique -> message sur écran verrouillé")
  const triggerProximityLockScreenPush = async (client = null, salon = null) => {
    const activeClient = client || loyaltyClients[0];
    const activeSalon = salon || salons.find(s => Number(s.id) === Number(activeClient?.favoriteSalonId)) || salons[0] || { name: 'Mazagan Barber Shop' };
    const title = `💈 ${activeSalon.name} • À proximité (Écran verrouillé)`;
    const body = `${loyaltyConfig.proximityMessage} (Carte Wallet : ${activeClient ? `${activeClient.stamps}/5 scans` : 'Actif'})`;

    await triggerSystemAndWalletPush({
      title,
      body,
      tag: 'mazagan-proximity',
      walletPassInfo: {
        clientName: activeClient?.name || 'Client Habitué',
        stamps: activeClient?.stamps || 4,
        goal: loyaltyConfig.stampsGoal || 5,
        badge: '📍 À PROXIMITÉ DU SALON • APPLE / GOOGLE WALLET'
      }
    });

    setPushCampaigns(prev => [
      {
        id: 'push-' + Date.now(),
        type: 'proximity',
        title,
        body,
        recipientsCount: 1,
        timestamp: new Date().toISOString()
      },
      ...prev
    ]);
  };

  // 2. ENGINE 2: Quiet Afternoon / Available Chairs Broadcast ("Mardi après-midi calme / Places dispo au bout de 5 scans")
  const sendQuietSlotBroadcastPush = async ({ customMessage = null, onlyFiveScansRegulars = false, salonId = 'all' } = {}) => {
    const salonObj = salonId !== 'all' ? salons.find(s => String(s.id) === String(salonId)) : null;
    const salonLabel = salonObj ? salonObj.name : 'Mazagan Barber Shop';

    const recipients = loyaltyClients.filter(c => {
      if (onlyFiveScansRegulars && (c.totalScans || 0) < 5 && (c.stamps || 0) < 5) return false;
      if (salonObj && Number(c.favoriteSalonId) !== Number(salonObj.id)) return false;
      return true;
    });

    const count = Math.max(1, recipients.length);
    const title = onlyFiveScansRegulars
      ? `👑 Push Habitués (5 Scans) • Places Dispo (${salonLabel})`
      : `💈 ${salonLabel} • Places disponibles !`;
    const body = customMessage || loyaltyConfig.quietSlotDefaultMessage;

    await triggerSystemAndWalletPush({
      title,
      body,
      tag: 'mazagan-quiet-slot',
      walletPassInfo: {
        clientName: `${count} client(s) notifié(s)`,
        stamps: 5,
        goal: 5,
        badge: '📢 PUSH CRÉNEAU CALME • FAUTEUILS DISPONIBLES'
      }
    });

    if (recipients.length > 0) {
      callGoogleWalletApi({
        action: 'broadcast_push',
        clients: recipients,
        salonName: salonLabel,
        title,
        body
      });
    }

    const campaign = {
      id: 'push-' + Date.now(),
      type: 'quiet_slot',
      title,
      body,
      recipientsCount: count,
      timestamp: new Date().toISOString()
    };
    setPushCampaigns(prev => [campaign, ...prev]);
    return campaign;
  };

  // 3. ENGINE 3: 5-Week Inactivity Automatic Detector & Push ("Un client n'est pas revenu depuis 5 semaines -> petit mot tout seul")
  const getInactiveClients5Weeks = () => {
    const now = Date.now();
    const fiveWeeksMs = 35 * 24 * 60 * 60 * 1000;
    return loyaltyClients
      .map(c => {
        const lastVisitMs = c.lastVisitAt ? new Date(c.lastVisitAt).getTime() : 0;
        const daysSinceVisit = Math.floor((now - lastVisitMs) / (24 * 60 * 60 * 1000));
        return {
          ...c,
          daysSinceVisit,
          weeksSinceVisit: Math.floor(daysSinceVisit / 7),
          isOver5Weeks: now - lastVisitMs >= fiveWeeksMs
        };
      })
      .filter(c => c.isOver5Weeks)
      .sort((a, b) => b.daysSinceVisit - a.daysSinceVisit);
  };

  const send5WeeksInactivityPush = async (specificClient = null) => {
    const targets = specificClient ? [specificClient] : getInactiveClients5Weeks();
    if (targets.length === 0) return null;

    const first = targets[0];
    const firstName = (first.name || 'Client').split(' ')[0];
    const msg = (loyaltyConfig.fiveWeeksMessageTemplate || INITIAL_LOYALTY_CONFIG.fiveWeeksMessageTemplate)
      .replace('{name}', firstName)
      .replace('{stamps}', String(first.stamps || 0));

    const title =
      targets.length === 1
        ? `👋 Relance Auto (+5 semaines) • ${first.name}`
        : `⏰ Relance Auto (+5 semaines) • ${targets.length} clients relancés`;

    await triggerSystemAndWalletPush({
      title,
      body: msg,
      tag: 'mazagan-5-weeks',
      walletPassInfo: {
        clientName: first.name,
        stamps: first.stamps || 0,
        goal: 5,
        badge: `⏰ RELANCE AUTO +5 SEMAINES (${first.daysSinceVisit || 35} JOURS)`
      }
    });

    if (targets.length > 0) {
      callGoogleWalletApi({
        action: 'broadcast_push',
        clients: targets,
        salonName: 'Mazagan Barber Shop',
        title: 'Mazagan Barber • On vous attend !',
        body: msg
      });
    }

    const nowIso = new Date().toISOString();
    const targetIds = targets.map(t => t.id);
    setLoyaltyClients(prev =>
      prev.map(c => (targetIds.includes(c.id) ? { ...c, lastAutoRemindAt: nowIso } : c))
    );

    const campaign = {
      id: 'push-' + Date.now(),
      type: 'five_weeks',
      title,
      body: msg,
      recipientsCount: targets.length,
      timestamp: nowIso
    };
    setPushCampaigns(prev => [campaign, ...prev]);
    return campaign;
  };

  // Automatic Background Check for 5-Week Inactivity & Periodic "Places Dispo" Push
  useEffect(() => {
    if (loading) return;

    // 1. Auto-check 5-week inactive clients once per day when app runs
    if (loyaltyConfig.auto5WeeksReminderEnabled) {
      const todayKey = new Date().toDateString();
      const lastAuto5W = localStorage.getItem('mazagan_last_auto_5weeks_date');
      const overdue = getInactiveClients5Weeks().filter(c => !c.lastAutoRemindAt);
      if (lastAuto5W !== todayKey && overdue.length > 0) {
        localStorage.setItem('mazagan_last_auto_5weeks_date', todayKey);
        // Trigger gentle automatic notification for 5-week overdue clients
        setTimeout(() => {
          send5WeeksInactivityPush();
        }, 2500);
      }
    }
  }, [loading, loyaltyConfig.auto5WeeksReminderEnabled]);

  const getDailySalonSummary = () => {
    const salonBreakdown = salons.map(salon => {
      const sStats = getStats('day', salon.id);
      return {
        id: salon.id,
        name: salon.name,
        revenue: sStats.totalRevenue,
        count: sStats.count
      };
    });
    const totalStats = getStats('day', 'all');
    return {
      salonBreakdown,
      totalRevenue: totalStats.totalRevenue,
      totalCount: totalStats.count
    };
  };

  const sendDailyRecapNotification = async (isTest = false) => {
    const summary = getDailySalonSummary();
    const lines = summary.salonBreakdown.map(
      s => `📍 ${s.name} : ${s.revenue.toFixed(2)}€ (${s.count} prest.)`
    );
    lines.push(`💰 Total : ${summary.totalRevenue.toFixed(2)}€ (${summary.totalCount} prest.)`);

    const title = isTest
      ? '🔔 Test Bilan 20h • BarBer Manager'
      : '📊 Bilan 20h • Chiffre d\'Affaires du Jour';
    const body = lines.join('\n');

    setDailyRecapModal({
      title,
      isTest,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      ...summary
    });

    return triggerSystemAndWalletPush({
      title,
      body,
      tag: isTest ? 'barber-daily-recap-test' : 'barber-daily-recap-20h'
    });
  };

  // Automatic 20:00 daily trigger for Patron
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'patron' || loading || !notifEnabled || salons.length === 0) {
      return;
    }

    const checkAndTrigger20h = () => {
      const now = new Date();
      const todayKey = now.toDateString();
      const lastSentDate = localStorage.getItem('barber_last_20h_notif_date');

      if (now.getHours() >= 20 && lastSentDate !== todayKey) {
        localStorage.setItem('barber_last_20h_notif_date', todayKey);
        sendDailyRecapNotification(false);
      }
    };

    checkAndTrigger20h();
    const intervalId = setInterval(checkAndTrigger20h, 20000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkAndTrigger20h();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [currentUser, loading, notifEnabled, salons, transactions]);

  return (
    <AppContext.Provider value={{ 
      salons, users, services, transactions, 
      currentUser, setCurrentUser, loading, error,
      login, logout, addUser, updateUser, deleteUser,
      addSalon, updateSalon, deleteSalon,
      addService, updateService, deleteService,
      updateServicePrice, addTransaction, cancelTransaction,
      getStats, downloadCSV,
      notifPermission, notifEnabled, setNotifEnabled,
      requestNotificationPermission, sendDailyRecapNotification,
      dailyRecapModal, setDailyRecapModal,
      // Loyalty & 3 Push Notification Engines
      loyaltyClients, setLoyaltyClients,
      loyaltyConfig, setLoyaltyConfig,
      pushCampaigns,
      lockScreenPushPreview, setLockScreenPushPreview,
      registerOrGetLoyaltyClient,
      scanClientQrCode,
      redeemClientReward,
      deleteLoyaltyClient,
      resetAllLoyaltyData,
      triggerProximityLockScreenPush,
      sendQuietSlotBroadcastPush,
      getInactiveClients5Weeks,
      send5WeeksInactivityPush,
      googleWalletStatus,
      createGoogleWalletSaveLink,
      loyaltyDbStatus,
      loyaltyDbError,
      refreshLoyaltyClients: fetchLoyaltyClientsFromDb
    }}>
      {children}
    </AppContext.Provider>
  );
};
