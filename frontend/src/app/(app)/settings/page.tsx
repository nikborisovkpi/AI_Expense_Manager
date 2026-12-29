"use client";

import {
  Bell,
  CheckCircle2,
  Edit3,
  Plus,
  Save,
  ShieldCheck,
  Store as StoreIcon,
  Trash2,
  Upload,
  UserCircle2,
} from "lucide-react";
import { useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import {
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import { useAuthenticatedBlobUrl } from "@/hooks/use-authenticated-blob-url";
import {
  getProfileAvatarUrl,
  useCreateStore,
  useDeleteProfileAvatar,
  useDeleteStore,
  useProfile,
  useStoreChains,
  useStores,
  useUpdateProfile,
  useUpdateStore,
  useUploadProfileAvatar,
} from "@/hooks/api";
import {
  type CurrencyCode,
  type Profile,
  type Store,
  type StoreChain,
  SUPPORTED_CURRENCIES,
} from "@/types/api";

function ProfileSettingsForm({ profile }: { profile: Profile }) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>(
    profile.preferred_currency,
  );
  const [locale, setLocale] = useState(profile.locale);
  const [timezone, setTimezone] = useState(profile.timezone);
  const [thresholdPct, setThresholdPct] = useState(
    profile.preferences.budget_alert_threshold_pct,
  );
  const [alertsEnabled, setAlertsEnabled] = useState(
    profile.preferences.budget_alerts_enabled,
  );
  const [autoRefreshInsights, setAutoRefreshInsights] = useState(
    profile.preferences.auto_refresh_insights,
  );
  const [savedBanner, setSavedBanner] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const updateProfileMutation = useUpdateProfile();
  const uploadAvatarMutation = useUploadProfileAvatar();
  const deleteAvatarMutation = useDeleteProfileAvatar();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedBanner(false);
    await updateProfileMutation.mutateAsync({
      display_name: displayName.trim(),
      preferred_currency: preferredCurrency,
      locale: locale.trim() || "en-US",
      timezone: timezone.trim() || "Europe/Bucharest",
      preferences: {
        budget_alert_threshold_pct: Math.min(
          100,
          Math.max(1, Number(thresholdPct) || 80),
        ),
        budget_alerts_enabled: alertsEnabled,
        auto_refresh_insights: autoRefreshInsights,
      },
    });
    setSavedBanner(true);
  };

  const avatarApiUrl = profile.has_avatar
    ? getProfileAvatarUrl(profile.updated_at)
    : null;
  const { blobUrl: avatarUrl } = useAuthenticatedBlobUrl(avatarApiUrl);
  const { isAuthEnabled, signOut } = useAuth();

  return (
    <form
      onSubmit={(e) => void handleSaveProfile(e)}
      className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt="Profile avatar"
                className="h-full w-full object-cover"
              />
            ) : (
              <UserCircle2 className="h-9 w-9 text-slate-400" />
            )}
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Account Profile &amp; Avatar
            </h2>
            <p className="text-xs text-slate-500">
              {profile.email
                ? `${profile.email} · Private avatar`
                : "Private backend-streamed avatar"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAuthEnabled && (
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign Out
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadAvatarMutation.mutateAsync(f);
            }}
          />
          <button
            type="button"
            disabled={uploadAvatarMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploadAvatarMutation.isPending ? "Uploading..." : "Upload Avatar"}
          </button>
          {profile.has_avatar && (
            <button
              type="button"
              disabled={deleteAvatarMutation.isPending}
              onClick={() => void deleteAvatarMutation.mutateAsync()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          )}
        </div>
      </div>

      {(updateProfileMutation.error ||
        uploadAvatarMutation.error ||
        deleteAvatarMutation.error) && (
        <ErrorBanner
          error={
            updateProfileMutation.error ??
            uploadAvatarMutation.error ??
            deleteAvatarMutation.error
          }
        />
      )}

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Profile preferences saved.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="settings-display-name"
            className="block text-xs font-medium text-slate-700"
          >
            Display Name
          </label>
          <input
            id="settings-display-name"
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="settings-currency"
            className="block text-xs font-medium text-slate-700"
          >
            Preferred Currency
          </label>
          <select
            id="settings-currency"
            value={preferredCurrency}
            onChange={(e) =>
              setPreferredCurrency(e.target.value as CurrencyCode)
            }
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="settings-timezone"
            className="block text-xs font-medium text-slate-700"
          >
            IANA Timezone
          </label>
          <input
            id="settings-timezone"
            type="text"
            required
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            placeholder="Europe/Bucharest"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="settings-locale"
            className="block text-xs font-medium text-slate-700"
          >
            Formatting Locale
          </label>
          <input
            id="settings-locale"
            type="text"
            required
            value={locale}
            onChange={(e) => setLocale(e.target.value)}
            placeholder="en-US"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {/* Notification & Insight Preferences */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Bell className="h-4 w-4 text-emerald-600" />
          <span>Notifications &amp; Dashboard Insights</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="settings-threshold"
              className="block text-xs font-medium text-slate-700"
            >
              Budget Alert Threshold (%)
            </label>
            <input
              id="settings-threshold"
              type="number"
              min={1}
              max={100}
              value={thresholdPct}
              onChange={(e) => setThresholdPct(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>

          <label className="flex items-center gap-2.5 pt-4 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={alertsEnabled}
              onChange={(e) => setAlertsEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            <span>Enable budget threshold alerts (`budget_alerts_enabled`)</span>
          </label>

          <label className="flex items-center gap-2.5 pt-4 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={autoRefreshInsights}
              onChange={(e) => setAutoRefreshInsights(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            <span>
              Auto-refresh cached dashboard insights (`auto_refresh_insights`)
            </span>
          </label>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={updateProfileMutation.isPending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {updateProfileMutation.isPending
            ? "Saving Profile..."
            : "Save Preferences"}
        </button>
      </div>
    </form>
  );
}

function StoreManagementSection({
  stores,
  chains,
}: {
  stores: Store[];
  chains: StoreChain[];
}) {
  const [newName, setNewName] = useState("");
  const [newChainId, setNewChainId] = useState("");
  const [newCity, setNewCity] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editChainId, setEditChainId] = useState("");
  const [editBranch, setEditBranch] = useState("");

  const createStoreMutation = useCreateStore();
  const updateStoreMutation = useUpdateStore();
  const deleteStoreMutation = useDeleteStore();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createStoreMutation.mutateAsync({
      display_name: newName.trim(),
      store_chain_id: newChainId || null,
      city: newCity.trim() || null,
    });
    setNewName("");
    setNewCity("");
  };

  const startEdit = (store: Store) => {
    setEditingId(store.id);
    setEditName(store.display_name);
    setEditChainId(store.store_chain_id);
    setEditBranch(store.branch_name ?? "");
  };

  const saveEdit = async (storeId: string) => {
    await updateStoreMutation.mutateAsync({
      id: storeId,
      payload: {
        display_name: editName.trim(),
        store_chain_id: editChainId || null,
        branch_name: editBranch.trim() || null,
      },
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center gap-2">
        <StoreIcon className="h-5 w-5 text-emerald-600" />
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Store Management &amp; Unknown Store Renaming
          </h2>
          <p className="text-xs text-slate-500">
            Rename unrecognized or custom stores extracted from receipts and
            map them to supermarket chains.
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-4"
      >
        <input
          type="text"
          required
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Store display name (e.g. Kaufland Barbu Vacarescu)"
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs sm:col-span-2"
        />
        <select
          value={newChainId}
          onChange={(e) => setNewChainId(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="">Other / Custom Chain</option>
          {chains.map((c) => (
            <option key={c.id} value={c.id}>
              {c.canonical_name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={createStoreMutation.isPending}
          className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Store
        </button>
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {stores.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No stores created yet. Confirming a receipt will automatically
            register its store here.
          </p>
        ) : (
          stores.map((store) => {
            const isEditing = editingId === store.id;
            const isFallback = store.chain_slug === "other";

            return (
              <div key={store.id} className="p-3.5 text-xs">
                {isEditing ? (
                  <div className="grid gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      aria-label="Edit store display name"
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={editChainId}
                      onChange={(e) => setEditChainId(e.target.value)}
                      aria-label="Edit store chain"
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      {chains.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.canonical_name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editBranch}
                      onChange={(e) => setEditBranch(e.target.value)}
                      placeholder="Branch name"
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void saveEdit(store.id)}
                        className="rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {store.display_name}
                        </span>
                        <StatusBadge
                          variant={isFallback ? "warning" : "info"}
                        >
                          {store.chain_name}
                        </StatusBadge>
                      </div>
                      {store.branch_name && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Branch: {store.branch_name}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(store)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3" />
                        Rename / Map Chain
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteStoreMutation.mutateAsync(store.id)
                        }
                        aria-label={`Archive ${store.display_name}`}
                        className="rounded-md border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const profileQuery = useProfile();
  const storesQuery = useStores();
  const chainsQuery = useStoreChains();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your local profile, currency &amp; timezone preferences,
          supermarket stores, and Zero Data Retention (ZDR) privacy controls.
        </p>
      </div>

      {profileQuery.isLoading ? (
        <LoadingState label="Loading local profile..." />
      ) : profileQuery.error ? (
        <ErrorBanner error={profileQuery.error} />
      ) : profileQuery.data ? (
        <ProfileSettingsForm
          key={profileQuery.data.updated_at}
          profile={profileQuery.data}
        />
      ) : null}

      <StoreManagementSection
        stores={storesQuery.data ?? []}
        chains={chainsQuery.data ?? []}
      />

      {/* Privacy & Strict ZDR Status Panel */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-emerald-950">
                Privacy &amp; Strict ZDR Enforcement Status
              </h2>
              <StatusBadge variant="success">Active</StatusBadge>
            </div>
            <p className="text-xs text-emerald-900">
              All AI receipt extraction and shopping assistant requests enforce
              strict Zero Data Retention routing on the FastAPI backend. No
              cloud SDKs or third-party storage keys exist in the browser.
            </p>
            <div className="grid gap-2 pt-1 text-xs sm:grid-cols-3">
              <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2">
                <span className="text-slate-500">OpenRouter ZDR Policy</span>
                <p className="font-mono font-semibold text-emerald-800">
                  zdr=true
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2">
                <span className="text-slate-500">Provider Data Collection</span>
                <p className="font-mono font-semibold text-emerald-800">
                  data_collection=deny
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2">
                <span className="text-slate-500">Workspace Isolation</span>
                <p className="font-semibold text-emerald-800">
                  Local single-user profile
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
