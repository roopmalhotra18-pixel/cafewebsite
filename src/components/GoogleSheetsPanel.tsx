import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Table2,
  UploadCloud,
} from 'lucide-react';
import type { MenuItem, OrderRecord, TableReservation } from '../types/cafetina';
import {
  getAccessToken,
  logoutWorkspace,
  googleSignIn,
  subscribeWorkspaceAuth,
} from '../utils/googleWorkspaceAuth';
import {
  createCafetinaSpreadsheet,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  importMenuFromSheetTab,
  readSheetTabRows,
  readSheetsConfig,
  saveSheetsConfig,
  SHEETS_CONFIG_EVENT,
  syncWebsiteDataToSheet,
  type GoogleSheetsLinkConfig,
} from '../utils/googleSheetsSync';
import {
  GoogleSignInButton,
  SheetConfirmModal,
  type SheetConfirmRequest,
} from './GoogleSignInButton';

interface GoogleSheetsPanelProps {
  compact?: boolean;
  menu: MenuItem[];
  orders?: OrderRecord[];
  reservations?: TableReservation[];
  onImportMenuToWebsite?: (items: MenuItem[]) => Promise<void>;
}

export function GoogleSheetsPanel({
  compact = false,
  menu,
  orders = [],
  reservations = [],
  onImportMenuToWebsite,
}: GoogleSheetsPanelProps) {
  const [user, setUser] = useState<User | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [config, setConfig] = useState<GoogleSheetsLinkConfig>(() => readSheetsConfig());
  const [sheetInput, setSheetInput] = useState(() => readSheetsConfig().spreadsheetId);
  const [busy, setBusy] = useState(false);
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmReq, setConfirmReq] = useState<SheetConfirmRequest | null>(null);

  useEffect(() => {
    const unsub = subscribeWorkspaceAuth(({ user: u, hasToken: tok }) => {
      setUser(u);
      setHasToken(tok);
    });
    const onConfigChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GoogleSheetsLinkConfig>).detail;
      if (detail) {
        setConfig(detail);
        if (detail.spreadsheetId) setSheetInput(detail.spreadsheetId);
      }
    };
    window.addEventListener(SHEETS_CONFIG_EVENT, onConfigChange);
    return () => {
      unsub();
      window.removeEventListener(SHEETS_CONFIG_EVENT, onConfigChange);
    };
  }, []);

  const refreshPreview = async (spreadsheetId: string, tabName: string) => {
    const token = await getAccessToken();
    if (!token || !spreadsheetId || !tabName) return;
    try {
      const rows = await readSheetTabRows(token, spreadsheetId, tabName, 8);
      setPreviewRows(rows);
    } catch {
      setPreviewRows([]);
    }
  };

  useEffect(() => {
    if (hasToken && config.spreadsheetId && config.selectedTab) {
      refreshPreview(config.spreadsheetId, config.selectedTab);
    }
  }, [hasToken, config.spreadsheetId, config.selectedTab]);

  const handleSignIn = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setSigningIn(true);
    try {
      await googleSignIn();
      setStatusMsg('Connected to Google Sheets.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to sign in with Google Sheets permission.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logoutWorkspace();
    setPreviewRows([]);
    setStatusMsg('Disconnected Google session.');
  };

  const handleCreateNewSheet = async () => {
    const token = await getAccessToken();
    if (!token) {
      setErrorMsg('Sign in with Google first to create a spreadsheet.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const meta = await createCafetinaSpreadsheet(token, {
        menu,
        orders,
        reservations,
      });
      const next: GoogleSheetsLinkConfig = {
        ...config,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        tabs: meta.tabs,
        selectedTab: meta.tabs[0] || 'Menu',
        lastSyncedAt: new Date().toISOString(),
      };
      saveSheetsConfig(next);
      setConfig(next);
      setSheetInput(meta.spreadsheetId);
      setStatusMsg(`Created "${meta.title}" with Menu, Orders, Reservations & Chatbot_Logs tabs.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create Google Sheet.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    const id = extractSpreadsheetId(sheetInput);
    if (!id) {
      setErrorMsg('Paste a valid Google Sheet link or Spreadsheet ID.');
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      setErrorMsg('Please sign in with Google first.');
      return;
    }
    setBusy(true);
    try {
      const meta = await fetchSpreadsheetMetadata(token, id);
      const nextTab = meta.tabs.includes(config.selectedTab)
        ? config.selectedTab
        : meta.tabs[0] || '';
      const next: GoogleSheetsLinkConfig = {
        ...config,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        tabs: meta.tabs,
        selectedTab: nextTab,
      };
      saveSheetsConfig(next);
      setConfig(next);
      setStatusMsg(`Linked "${meta.title}" (${meta.tabs.length} tabs).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open that Google Sheet.');
    } finally {
      setBusy(false);
    }
  };

  const requestSyncWebsiteToSheet = () => {
    if (!config.spreadsheetId) return;
    setConfirmReq({
      title: 'Sync Website Data to Google Sheet?',
      description: `This will update the "Menu", "Orders", and "Reservations" tabs inside "${config.spreadsheetTitle}" with your current website records.`,
      details: [
        `Spreadsheet: ${config.spreadsheetTitle}`,
        `Menu rows to write: ${menu.length} items`,
        `Order rows to write: ${orders.length} orders`,
        `Reservation rows to write: ${reservations.length} bookings`,
      ],
      confirmLabel: 'Sync to Google Sheet',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) return;
        setBusy(true);
        setErrorMsg('');
        try {
          const meta = await syncWebsiteDataToSheet(token, config.spreadsheetId, {
            menu,
            orders,
            reservations,
          });
          const next: GoogleSheetsLinkConfig = {
            ...config,
            tabs: meta.tabs,
            selectedTab: config.selectedTab || meta.tabs[0] || 'Menu',
            lastSyncedAt: new Date().toISOString(),
          };
          saveSheetsConfig(next);
          setConfig(next);
          await refreshPreview(config.spreadsheetId, next.selectedTab);
          setStatusMsg('Website menu, orders & reservations synced to Google Sheets.');
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Sync failed.');
        } finally {
          setBusy(false);
          setConfirmReq(null);
        }
      },
    });
  };

  const requestImportMenuFromSheet = () => {
    if (!config.spreadsheetId || !config.selectedTab || !onImportMenuToWebsite) return;
    setConfirmReq({
      title: 'Import Menu from Google Sheet?',
      description: `This will read rows from tab "${config.selectedTab}" and replace your live CAFETINA website menu.`,
      details: [
        `Source Spreadsheet: ${config.spreadsheetTitle}`,
        `Source Tab: ${config.selectedTab}`,
      ],
      confirmLabel: 'Import Menu to Website',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) return;
        setBusy(true);
        setErrorMsg('');
        try {
          const items = await importMenuFromSheetTab(
            token,
            config.spreadsheetId,
            config.selectedTab,
            menu
          );
          await onImportMenuToWebsite(items);
          setStatusMsg(`Imported ${items.length} menu items from "${config.selectedTab}".`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
        } finally {
          setBusy(false);
          setConfirmReq(null);
        }
      },
    });
  };

  const handleToggleAutoLog = (
    field: 'autoLogOrders' | 'autoLogReservations' | 'autoLogChats',
    label: string,
    tabTarget: string
  ) => {
    const currentlyEnabled = config[field];
    if (currentlyEnabled) {
      const next = { ...config, [field]: false };
      saveSheetsConfig(next);
      setConfig(next);
      setStatusMsg(`${label} paused.`);
      return;
    }
    if (!config.spreadsheetId) {
      setErrorMsg('Create or connect a Google Sheet first.');
      return;
    }
    setConfirmReq({
      title: `Enable ${label}?`,
      description: `New ${label.toLowerCase()} will automatically append rows into the "${tabTarget}" tab of "${config.spreadsheetTitle}" while you are signed in.`,
      details: [
        `Target Spreadsheet: ${config.spreadsheetTitle}`,
        `Target Tab: ${tabTarget}`,
      ],
      confirmLabel: 'Enable Auto-Logging',
      onConfirm: () => {
        const next = { ...config, [field]: true };
        saveSheetsConfig(next);
        setConfig(next);
        setStatusMsg(`${label} enabled.`);
        setConfirmReq(null);
      },
    });
  };

  if (!hasToken) {
    return (
      <div
        className={`${
          compact ? 'p-4 space-y-3' : 'p-6 sm:p-8 space-y-5'
        } rounded-2xl bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/18 dark:border-[#9cb36b]/25`}
      >
        <div className="flex items-start gap-3">
          <FileSpreadsheet className="w-5 h-5 text-[#465a24] dark:text-[#9cb36b] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-display text-lg sm:text-xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
              Connect Google Sheets
            </h4>
            <p className="text-xs text-[#4a5343] dark:text-[#c5cbbd] leading-relaxed">
              Sign in with Google to create or link a spreadsheet for your CAFETINA website menu, orders, reservations, and CAFIE chatbot logs.
            </p>
          </div>
        </div>

        <GoogleSignInButton onClick={handleSignIn} loading={signingIn} />

        {config.spreadsheetId && (
          <div className="text-[11px] text-[#6f7866] dark:text-[#939b8a]">
            Previously linked: <strong>{config.spreadsheetTitle || config.spreadsheetId}</strong> (sign in to resume syncing).
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-xl text-xs bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={compact ? 'space-y-3.5' : 'space-y-6'}>
      {/* Signed-in Bar */}
      <div className="p-4 rounded-2xl bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/15 dark:border-[#9cb36b]/20 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-[#465a24] dark:text-[#9cb36b] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1f2419] dark:text-[#f7f8f3] truncate">
              {user?.displayName || user?.email || 'Google Connected'}
            </div>
            <div className="text-[11px] text-[#6f7866] dark:text-[#939b8a] truncate">
              {user?.email || 'Google Sheets permission active'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium border border-[#465a24]/25 dark:border-[#9cb36b]/30 text-[#4a5343] dark:text-[#c5cbbd] hover:text-[#1f2419] cursor-pointer"
        >
          <LogOut className="w-3 h-3" />
          <span>Sign out</span>
        </button>
      </div>

      {/* Create or Link Spreadsheet */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#121510] border border-[#465a24]/15 dark:border-[#9cb36b]/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
            Spreadsheet Connection
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={handleCreateNewSheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-semibold bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#38481c] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New CAFETINA Sheet</span>
          </button>
        </div>

        <form onSubmit={handleConnectExisting} className="flex gap-2">
          <input
            type="text"
            value={sheetInput}
            onChange={(e) => setSheetInput(e.target.value)}
            placeholder="Or paste existing Google Sheet URL or ID..."
            className="flex-1 px-3 py-2 rounded-xl text-xs bg-[#faf8f3] dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25 focus:outline-none focus:border-[#465a24]"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#465a24] dark:border-[#9cb36b] text-[#465a24] dark:text-[#9cb36b] cursor-pointer whitespace-nowrap"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Connect</span>
          </button>
        </form>

        {config.spreadsheetId && (
          <div className="pt-2 border-t border-[#465a24]/10 dark:border-[#9cb36b]/15 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#465a24] dark:text-[#9cb36b]">
                  {config.spreadsheetTitle}
                </div>
                <div className="text-[11px] font-mono-tabular text-[#6f7866] dark:text-[#939b8a]">
                  ID: {config.spreadsheetId.slice(0, 18)}...
                </div>
              </div>
              {config.spreadsheetUrl.startsWith('https://') && (
                <a
                  href={config.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#465a24] dark:text-[#9cb36b] hover:underline"
                >
                  <span>Open Sheet</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {/* Dynamic Tab Selector (never assumes Sheet1) */}
            {config.tabs.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11px] font-medium text-[#4a5343] dark:text-[#c5cbbd] flex items-center gap-1">
                  <Table2 className="w-3.5 h-3.5 text-[#465a24] dark:text-[#9cb36b]" />
                  <span>CAFIE / Preview Tab:</span>
                </label>
                <select
                  value={config.selectedTab}
                  onChange={(e) => {
                    const next = { ...config, selectedTab: e.target.value };
                    saveSheetsConfig(next);
                    setConfig(next);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-[#faf8f3] dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                >
                  {config.tabs.map((tabName) => (
                    <option key={tabName} value={tabName}>
                      {tabName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => refreshPreview(config.spreadsheetId, config.selectedTab)}
                  aria-label="Refresh sheet preview"
                  className="p-1.5 rounded-lg border border-[#465a24]/20 dark:border-[#9cb36b]/25 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Auto-logging toggles */}
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
                Live Sheet Automation
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleToggleAutoLog('autoLogChats', 'Log CAFIE Chatbot Q&A', 'Chatbot_Logs')
                  }
                  className={`px-3 py-1.5 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                    config.autoLogChats
                      ? 'bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] border-transparent'
                      : 'border-[#465a24]/25 dark:border-[#9cb36b]/30 text-[#4a5343] dark:text-[#c5cbbd]'
                  }`}
                >
                  {config.autoLogChats ? '✓ Logging CAFIE Chats' : '+ Log CAFIE Chats'}
                </button>

                {!compact && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleAutoLog('autoLogOrders', 'Log Website Orders', 'Orders')
                      }
                      className={`px-3 py-1.5 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                        config.autoLogOrders
                          ? 'bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] border-transparent'
                          : 'border-[#465a24]/25 dark:border-[#9cb36b]/30 text-[#4a5343] dark:text-[#c5cbbd]'
                      }`}
                    >
                      {config.autoLogOrders ? '✓ Logging Orders' : '+ Auto-Log Orders'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleToggleAutoLog(
                          'autoLogReservations',
                          'Log Table Reservations',
                          'Reservations'
                        )
                      }
                      className={`px-3 py-1.5 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                        config.autoLogReservations
                          ? 'bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] border-transparent'
                          : 'border-[#465a24]/25 dark:border-[#9cb36b]/30 text-[#4a5343] dark:text-[#c5cbbd]'
                      }`}
                    >
                      {config.autoLogReservations
                        ? '✓ Logging Reservations'
                        : '+ Auto-Log Reservations'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Bulk Sync Actions (Owner Console) */}
            {!compact && (
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={requestSyncWebsiteToSheet}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] disabled:opacity-50 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Sync Website Data to Sheet</span>
                </button>
                {onImportMenuToWebsite && (
                  <button
                    type="button"
                    disabled={busy || !config.selectedTab}
                    onClick={requestImportMenuFromSheet}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border border-[#465a24] dark:border-[#9cb36b] text-[#465a24] dark:text-[#9cb36b] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Import Menu from &ldquo;{config.selectedTab}&rdquo;</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sheet Data Preview */}
      {previewRows.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#121510] border border-[#465a24]/15 dark:border-[#9cb36b]/20 overflow-x-auto">
          <div className="text-[11px] font-semibold text-[#6f7866] dark:text-[#939b8a] mb-2">
            Live Sheet Preview · {config.selectedTab}
          </div>
          <table className="w-full text-left text-[11px] border-collapse">
            <tbody>
              {previewRows.slice(0, compact ? 4 : 8).map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={`border-b border-[#465a24]/10 dark:border-[#9cb36b]/12 ${
                    rIdx === 0 ? 'font-semibold text-[#465a24] dark:text-[#9cb36b]' : ''
                  }`}
                >
                  {row.slice(0, compact ? 4 : 6).map((cell, cIdx) => (
                    <td key={cIdx} className="py-1.5 pr-3 max-w-[160px] truncate">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {statusMsg && (
        <div className="p-2.5 rounded-xl text-xs bg-[#465a24]/10 dark:bg-[#9cb36b]/15 text-[#465a24] dark:text-[#9cb36b]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-2.5 rounded-xl text-xs bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <SheetConfirmModal
        request={confirmReq}
        busy={busy}
        onCancel={() => setConfirmReq(null)}
      />
    </div>
  );
}
