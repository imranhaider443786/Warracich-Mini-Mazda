import { IMPORTED_DRIVER_SHEET_ENTRIES } from '../data/importedDriverSheets';
import { DEFAULT_BILTY_STATIONERY, DEFAULT_SETTINGS } from '../i18n';
import {
  BiltyRecord,
  BiltyStationerySettings,
  DriverEntry,
  LedgerDatabase,
  OrderEntry,
  PendingPdfJob,
} from '../types';

export function migrateStationerySettings(
  savedStationery?: Partial<BiltyStationerySettings>
): BiltyStationerySettings {
  const migratedBrandTitle =
    !savedStationery?.brandTitleUrdu ||
    savedStationery.brandTitleUrdu.trim() === 'وڑائچ گڈز سمندری'
      ? DEFAULT_BILTY_STATIONERY.brandTitleUrdu
      : savedStationery.brandTitleUrdu;

  const migratedBrandSubtitle =
    !savedStationery?.brandSubtitleUrdu ||
    savedStationery.brandSubtitleUrdu.trim() ===
      'گڈز ٹرانسپورٹ کمپنی اوکاڑہ بائی پاس 466 روڈ سمندری'
      ? DEFAULT_BILTY_STATIONERY.brandSubtitleUrdu
      : savedStationery.brandSubtitleUrdu;

  const rawPatronLabel = savedStationery?.patronLabelUrdu?.trim() || '';
  const migratedPatronLabel =
    !rawPatronLabel || rawPatronLabel === 'سرپرست اعلیٰ لاہور'
      ? DEFAULT_BILTY_STATIONERY.patronLabelUrdu
      : savedStationery!.patronLabelUrdu!;

  const rawPatronDesig = savedStationery?.patronDesignationUrdu?.trim() || '';
  const migratedPatronDesig =
    !rawPatronDesig ||
    rawPatronDesig === 'صدر پاکستان منی مزدا گڈز ایسوسی ایشن لاہور' ||
    rawPatronDesig === 'پنجاب مزدا اونرز ایسوسی ایشن\nپنجاب رجسٹرڈ'
      ? DEFAULT_BILTY_STATIONERY.patronDesignationUrdu
      : savedStationery!.patronDesignationUrdu!;

  const oldDefaultPhones = [
    '0300-7285443',
    '0300-7249443',
    '0324-7220443',
    '0342-1979443',
  ];
  const savedPhones = Array.isArray(savedStationery?.primaryContactPhones)
    ? savedStationery.primaryContactPhones.map((p) => String(p).trim()).filter(Boolean)
    : [];
  const isOldDefaultPhones =
    savedPhones.length === 0 ||
    (savedPhones.length === oldDefaultPhones.length &&
      savedPhones.every((p, idx) => p === oldDefaultPhones[idx]));

  const rawContactTitle = savedStationery?.primaryContactTitle?.trim() || '';
  const migratedContactTitle =
    !rawContactTitle ||
    rawContactTitle === 'عمران حیدر وڑائچ سمندری والے' ||
    rawContactTitle === 'عمران حیدر وڑائچ'
      ? DEFAULT_BILTY_STATIONERY.primaryContactTitle
      : savedStationery!.primaryContactTitle!;

  return {
    ...DEFAULT_BILTY_STATIONERY,
    ...(savedStationery || {}),
    brandTitleUrdu: migratedBrandTitle,
    brandSubtitleUrdu: migratedBrandSubtitle,
    primaryContactTitle: migratedContactTitle,
    primaryContactPhones: isOldDefaultPhones
      ? [...DEFAULT_BILTY_STATIONERY.primaryContactPhones]
      : savedPhones,
    patronLabelUrdu: migratedPatronLabel,
    patronNameUrdu:
      savedStationery?.patronNameUrdu?.trim() || DEFAULT_BILTY_STATIONERY.patronNameUrdu,
    patronDesignationUrdu: migratedPatronDesig,
    patronPhone:
      savedStationery?.patronPhone?.trim() || DEFAULT_BILTY_STATIONERY.patronPhone,
    patronNoteUrdu:
      savedStationery?.patronNoteUrdu?.trim() || DEFAULT_BILTY_STATIONERY.patronNoteUrdu,
  };
}

const DB_NAME = 'adda-ledger-pro-db';
const DB_VERSION = 1;
const STORE_STATE = 'app_state';
const STORE_PDF_QUEUE = 'pending_pdfs';
const STATE_KEY = 'ledger';
const KEY_IMPORTED_SHEETS_V1 = 'imported_sheets_2026_sep_nov_v1';
const QUICK_BOOT_CACHE_KEY = 'adda_ledger_quick_boot_v1';

function driverFingerprint(d: DriverEntry): string {
  const digits = (d.mobileNumber || '').replace(/\D/g, '');
  const phoneKey = digits.length >= 10 ? digits.slice(-10) : digits;
  return [
    (d.date || '').trim(),
    (d.gariNumber || '').trim().toUpperCase().replace(/\s+/g, ''),
    phoneKey,
    (d.driverName || '').trim().toLowerCase(),
  ].join('|');
}

export function mergeImportedDriverSheets(existingDrivers: DriverEntry[]): {
  merged: DriverEntry[];
  addedCount: number;
} {
  const seenIds = new Set(existingDrivers.map((d) => d.id));
  const seenFingerprints = new Set(existingDrivers.map(driverFingerprint));
  const additions: DriverEntry[] = [];

  for (const row of IMPORTED_DRIVER_SHEET_ENTRIES) {
    const fp = driverFingerprint(row);
    if (seenIds.has(row.id) || seenFingerprints.has(fp)) continue;
    seenIds.add(row.id);
    seenFingerprints.add(fp);
    additions.push(row);
  }

  return {
    merged: [...existingDrivers, ...additions],
    addedCount: additions.length,
  };
}

export function createEmptyDatabase(): LedgerDatabase {
  return {
    drivers: [...IMPORTED_DRIVER_SHEET_ENTRIES],
    orders: [],
    bilties: [],
    rooznamcha: [],
    settings: {
      ...DEFAULT_SETTINGS,
      biltyStationery: { ...DEFAULT_BILTY_STATIONERY },
    },
    syncMeta: {
      pendingChanges: 0,
      lastLocalEditAt: 0,
      lastSyncedAt: null,
      lastDriveModifiedTime: null,
    },
  };
}

function normalizeDriver(d: DriverEntry): DriverEntry {
  return {
    ...d,
    weightCapacity: d.weightCapacity !== undefined && d.weightCapacity !== null ? String(d.weightCapacity) : '',
  };
}

function normalizeOrder(o: OrderEntry): OrderEntry {
  return {
    ...o,
    date: o.date ? String(o.date) : '',
    customerName: o.customerName ? String(o.customerName) : '',
    mobileNumber: o.mobileNumber ? String(o.mobileNumber) : '',
    goodsType: o.goodsType ? String(o.goodsType) : '',
    weight: o.weight ? String(o.weight) : '',
    pickupLocation: o.pickupLocation ? String(o.pickupLocation) : '',
    dropoffLocation: o.dropoffLocation ? String(o.dropoffLocation) : '',
    estimateFare: o.estimateFare !== undefined && o.estimateFare !== null ? String(o.estimateFare) : '',
    notes: o.notes ? String(o.notes) : '',
  };
}

function normalizeBilty(b: BiltyRecord): BiltyRecord {
  const freight = Math.max(0, Number(b.freightAmount) || 0);
  const advance = Math.max(0, Number(b.advancePaid) || 0);
  const biltyFee = Math.max(0, Number(b.biltyFee) || 0);
  const mazdooriFee = Math.max(0, Number(b.mazdooriFee) || 0);
  return {
    ...b,
    packagesCount: b.packagesCount !== undefined && b.packagesCount !== null ? String(b.packagesCount) : '',
    weight: b.weight !== undefined && b.weight !== null ? String(b.weight) : '',
    freightAmount: freight,
    advancePaid: advance,
    biltyFee,
    mazdooriFee,
    balanceDue: Number.isFinite(b.balanceDue)
      ? b.balanceDue
      : Math.max(0, freight - advance + biltyFee + mazdooriFee),
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
      if (!db.objectStoreNames.contains(STORE_PDF_QUEUE)) {
        db.createObjectStore(STORE_PDF_QUEUE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function normalizeSavedLedger(savedLedger: Partial<LedgerDatabase>): LedgerDatabase {
  const savedSettings = savedLedger.settings;
  const savedStationery = savedSettings?.biltyStationery;
  const migratedAddaNameUrdu =
    !savedSettings?.addaNameUrdu ||
    savedSettings.addaNameUrdu.trim() === 'وڑائچ گڈز سمندری'
      ? DEFAULT_SETTINGS.addaNameUrdu
      : savedSettings.addaNameUrdu;

  return {
    drivers: Array.isArray(savedLedger.drivers)
      ? savedLedger.drivers.map(normalizeDriver)
      : [],
    orders: Array.isArray(savedLedger.orders)
      ? savedLedger.orders.map(normalizeOrder)
      : [],
    bilties: Array.isArray(savedLedger.bilties)
      ? savedLedger.bilties.map(normalizeBilty)
      : [],
    rooznamcha: Array.isArray(savedLedger.rooznamcha) ? savedLedger.rooznamcha : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...(savedSettings || {}),
      addaNameUrdu: migratedAddaNameUrdu,
      biltyStationery: migrateStationerySettings(savedStationery),
    },
    syncMeta: {
      pendingChanges: savedLedger.syncMeta?.pendingChanges ?? 0,
      lastLocalEditAt: savedLedger.syncMeta?.lastLocalEditAt ?? 0,
      lastSyncedAt: savedLedger.syncMeta?.lastSyncedAt ?? null,
      lastDriveModifiedTime: savedLedger.syncMeta?.lastDriveModifiedTime ?? null,
    },
  };
}

export function writeQuickLedgerSnapshot(data: LedgerDatabase): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(QUICK_BOOT_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private mode failures; IndexedDB remains primary.
  }
}

export function readQuickLedgerSnapshot(): LedgerDatabase | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(QUICK_BOOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LedgerDatabase> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeSavedLedger(parsed);
  } catch {
    return null;
  }
}

export async function loadLedgerFromIndexedDb(): Promise<LedgerDatabase> {
  try {
    const db = await openDb();
    const { savedLedger, sheetsApplied } = await new Promise<{
      savedLedger: LedgerDatabase | undefined;
      sheetsApplied: boolean;
    }>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readonly');
      const store = tx.objectStore(STORE_STATE);
      const reqLedger = store.get(STATE_KEY);
      const reqFlag = store.get(KEY_IMPORTED_SHEETS_V1);
      tx.oncomplete = () =>
        resolve({
          savedLedger: reqLedger.result as LedgerDatabase | undefined,
          sheetsApplied: Boolean(reqFlag.result),
        });
      tx.onerror = () => reject(tx.error);
    });

    let resolved: LedgerDatabase = !savedLedger
      ? createEmptyDatabase()
      : normalizeSavedLedger(savedLedger);

    if (!sheetsApplied) {
      const { merged, addedCount } = mergeImportedDriverSheets(resolved.drivers);
      resolved = {
        ...resolved,
        drivers: merged,
        syncMeta: {
          ...resolved.syncMeta,
          pendingChanges:
            savedLedger && addedCount > 0
              ? resolved.syncMeta.pendingChanges + addedCount
              : resolved.syncMeta.pendingChanges,
        },
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_STATE, 'readwrite');
        const store = tx.objectStore(STORE_STATE);
        store.put(resolved, STATE_KEY);
        store.put(true, KEY_IMPORTED_SHEETS_V1);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    writeQuickLedgerSnapshot(resolved);
    return resolved;
  } catch {
    return readQuickLedgerSnapshot() ?? createEmptyDatabase();
  }
}

export async function saveLedgerToIndexedDb(data: LedgerDatabase): Promise<void> {
  writeQuickLedgerSnapshot(data);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      tx.objectStore(STORE_STATE).put(data, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('Failed to persist state to IndexedDB:', err);
  }
}

export async function enqueuePendingPdf(job: PendingPdfJob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PDF_QUEUE, 'readwrite');
    tx.objectStore(STORE_PDF_QUEUE).put(job);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPendingPdfs(): Promise<PendingPdfJob[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PDF_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_PDF_QUEUE).getAll();
      req.onsuccess = () => resolve((req.result as PendingPdfJob[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removePendingPdf(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PDF_QUEUE, 'readwrite');
    tx.objectStore(STORE_PDF_QUEUE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
