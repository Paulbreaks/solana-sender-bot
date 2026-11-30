import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BrowserRouter, NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { LanguageProvider, useLanguage } from "@/lib/i18n";

type User = {
  id: number;
  email: string;
  role: "ADMIN" | "VIEWER";
};

type Wallet = {
  id: number;
  pubkey: string;
  emptySol: boolean;
  emptyToken: boolean;
  createdAt: string;
  updatedAt: string | null;
};

type WalletBalanceToken = {
  pubkey: string;
  symbol: string;
  decimal: number;
  amount: string;
};

type WalletBalanceResponse = {
  walletId: number;
  pubkey: string;
  sol: number;
  tokens: WalletBalanceToken[];
};

type AdminWalletItem = {
  id: number;
  pubkey: string;
};

type SettingsResponse = {
  id: number;
  status: "on" | "off";
  timeSec: number;
  minAmount: number;
  maxAmount: number;
};

type TransferResponse = {
  success: boolean;
  message: string;
  signature: string | null;
  errorCode?: "INSUFFICIENT_SOL_BALANCE" | "INSUFFICIENT_TOKEN_BALANCE" | "RPC_ERROR" | null;
};

type WalletWithdrawAsset = "sol" | "token";

type WalletFilter = "working" | "new" | "no-sol" | "no-token";

type LogItem = {
  id: number;
  amount: string;
  txid: string;
  createdAt: string;
};

type LogsResponse = {
  items: LogItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

const PAGE_SIZE = 50;
const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  `${window.location.protocol}//${window.location.hostname}:38127`;

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

function wsUrl(path: string): string {
  const base = API_BASE.replace(/^http:/, "ws:").replace(/^https:/, "wss:");
  return `${base}${path}`;
}

function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, credentials: "include" });
}

function formatDate(value: string | null): string {
  if (!value) return "none";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year}, ${hours}:${minutes}`;
}

function buildPageItems(current: number, total: number): Array<number | "dots"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  if (current <= 3) {
    pages.add(2);
    pages.add(3);
  }
  if (current >= total - 2) {
    pages.add(total - 1);
    pages.add(total - 2);
  }

  const sorted = Array.from(pages).filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result: Array<number | "dots"> = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const page = sorted[i];
    const prev = sorted[i - 1];
    if (i > 0 && prev !== undefined && page - prev > 1) {
      result.push("dots");
    }
    result.push(page);
  }

  return result;
}

function LanguageSelector() {
  const { locale, setLocale } = useLanguage();
  return (
    <div className="flex items-center gap-1" aria-label="Language">
      <Button
        size="sm"
        variant={locale === "en" ? "default" : "outline"}
        onClick={() => setLocale("en")}
      >
        EN
      </Button>
      <Button
        size="sm"
        variant={locale === "ru" ? "default" : "outline"}
        onClick={() => setLocale("ru")}
      >
        RU
      </Button>
    </div>
  );
}

function WalletsPage({
  title,
  filter,
  subtitle,
  showGenerateButton = false,
  showBotToggle = false,
  showCountInTitle = false,
  compactView = false,
  showRefresh = true,
  alignCenter = false,
  actionButtons = [],
  topUpMode = "both",
}: {
  title: string;
  filter: WalletFilter;
  subtitle?: string;
  showGenerateButton?: boolean;
  showBotToggle?: boolean;
  showCountInTitle?: boolean;
  compactView?: boolean;
  showRefresh?: boolean;
  alignCenter?: boolean;
  actionButtons?: Array<{
    label: string;
    variant?: "default" | "outline" | "destructive";
  }>;
  topUpMode?: "both" | "sol-only" | "token-only";
}) {
  const SOL_GAS_RESERVE = 0.001; // rent-exempt reserve + fee + safety
  const navigate = useNavigate();
  const [items, setItems] = useState<Wallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [botEnabled, setBotEnabled] = useState(false);
  const [botSaving, setBotSaving] = useState(false);
  const [botError, setBotError] = useState<string | null>(null);
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [generateCount, setGenerateCount] = useState("100");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [topUpWallet, setTopUpWallet] = useState<Wallet | null>(null);
  const [copied, setCopied] = useState(false);
  const [topUpSolFilled, setTopUpSolFilled] = useState(true);
  const [topUpTokenFilled, setTopUpTokenFilled] = useState(true);
  const [topUpSaving, setTopUpSaving] = useState(false);
  const [topUpError, setTopUpError] = useState<string | null>(null);
  const [deleteWallet, setDeleteWallet] = useState<Wallet | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [balanceWallet, setBalanceWallet] = useState<Wallet | null>(null);
  const [balanceData, setBalanceData] = useState<WalletBalanceResponse | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [balanceCopied, setBalanceCopied] = useState(false);
  const [withdrawWallet, setWithdrawWallet] = useState<Wallet | null>(null);
  const [withdrawAdminWallet, setWithdrawAdminWallet] = useState<AdminWalletItem | null>(null);
  const [withdrawAsset, setWithdrawAsset] = useState<WalletWithdrawAsset>("token");
  const [withdrawAmount, setWithdrawAmount] = useState("0");
  const [withdrawAll, setWithdrawAll] = useState(false);
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawBalanceData, setWithdrawBalanceData] = useState<WalletBalanceResponse | null>(null);
  const [withdrawBalanceLoading, setWithdrawBalanceLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(apiUrl(`/api/wallets?filter=${filter}`));
      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
      }
      const payload = (await response.json()) as { items: Wallet[] };
      setItems(payload.items ?? []);
    } catch {
      setError("Не удалось загрузить кошельки");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
    void load();
  }, [filter]);

  useEffect(() => {
    if (!showBotToggle) return;

    const loadBotStatus = async () => {
      setBotError(null);
      try {
        const response = await apiFetch(apiUrl("/api/settings"));
        if (!response.ok) {
          throw new Error(`Settings request failed: ${response.status}`);
        }
        const payload = (await response.json()) as SettingsResponse;
        setBotEnabled(payload.status === "on");
      } catch {
        setBotError("Не удалось загрузить статус бота.");
      }
    };

    void loadBotStatus();
  }, [showBotToggle]);

  const updateBotStatus = async (checked: boolean) => {
    setBotSaving(true);
    setBotError(null);

    try {
      const currentResponse = await apiFetch(apiUrl("/api/settings"));
      if (!currentResponse.ok) {
        throw new Error(`Settings request failed: ${currentResponse.status}`);
      }
      const current = (await currentResponse.json()) as SettingsResponse;

      const saveResponse = await apiFetch(apiUrl("/api/settings"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: checked ? "on" : "off",
          timeSec: current.timeSec,
          minAmount: current.minAmount,
          maxAmount: current.maxAmount
        })
      });

      if (!saveResponse.ok) {
        throw new Error(`Settings save failed: ${saveResponse.status}`);
      }

      setBotEnabled(checked);
    } catch {
      setBotError("Не удалось обновить статус бота.");
    } finally {
      setBotSaving(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const cardTitle = showCountInTitle ? `${title} (${items.length})` : title;
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return items.slice(start, start + PAGE_SIZE);
  }, [items, safePage]);

  const submitGenerate = async () => {
    const parsed = Number.parseInt(generateCount, 10);
    const count = Math.min(300, Math.max(1, Number.isFinite(parsed) ? parsed : 100));

    setIsGenerating(true);
    setGenerateError(null);

    try {
      const response = await apiFetch(apiUrl("/api/wallets/generate"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count }),
      });

      if (!response.ok) {
        throw new Error(`Generate failed: ${response.status}`);
      }

      setIsGenerateOpen(false);
      setGenerateCount("100");
      setPage(1);
      await load();
      navigate("/new-wallets");
    } catch {
      setGenerateError("Не удалось создать кошельки");
    } finally {
      setIsGenerating(false);
    }
  };

  const copyWalletAddress = async () => {
    if (!topUpWallet) return;
    try {
      await navigator.clipboard.writeText(topUpWallet.pubkey);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const closeTopUpDialog = () => {
    setTopUpWallet(null);
    setCopied(false);
    setTopUpError(null);
    setTopUpSaving(false);
    setTopUpSolFilled(true);
    setTopUpTokenFilled(true);
  };

  const submitTopUp = async () => {
    if (!topUpWallet) return;

    if (topUpMode === "both" && !topUpSolFilled && !topUpTokenFilled) {
      setTopUpError("Выбери хотя бы один пункт пополнения.");
      return;
    }

    setTopUpSaving(true);
    setTopUpError(null);

    try {
      const response = await apiFetch(apiUrl("/api/wallets/top-up"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletId: topUpWallet.id,
          solFilled:
            topUpMode === "sol-only" ? true : topUpMode === "token-only" ? false : topUpSolFilled,
          tokenFilled:
            topUpMode === "sol-only" ? false : topUpMode === "token-only" ? true : topUpTokenFilled,
        }),
      });

      if (!response.ok) {
        throw new Error(`Top-up failed: ${response.status}`);
      }

      closeTopUpDialog();
      await load();
    } catch {
      setTopUpError("Не удалось обновить статус пополнения.");
    } finally {
      setTopUpSaving(false);
    }
  };

  const submitDelete = async () => {
    if (!deleteWallet) return;
    setDeleteSaving(true);
    setDeleteError(null);
    try {
      const response = await apiFetch(apiUrl(`/api/wallets/${deleteWallet.id}`), {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error(`Delete failed: ${response.status}`);
      }

      setDeleteWallet(null);
      await load();
    } catch {
      setDeleteError("Не удалось удалить кошелек.");
    } finally {
      setDeleteSaving(false);
    }
  };

  const closeBalanceDialog = () => {
    setBalanceWallet(null);
    setBalanceData(null);
    setBalanceError(null);
    setBalanceLoading(false);
    setBalanceCopied(false);
  };

  const openBalanceDialog = async (wallet: Wallet) => {
    setBalanceWallet(wallet);
    setBalanceData(null);
    setBalanceError(null);
    setBalanceLoading(true);
    setBalanceCopied(false);

    try {
      const response = await apiFetch(apiUrl(`/api/wallets/${wallet.id}/balance`));
      if (!response.ok) {
        throw new Error(`Balance failed: ${response.status}`);
      }
      const payload = (await response.json()) as WalletBalanceResponse;
      setBalanceData(payload);
    } catch {
      setBalanceError("Не удалось загрузить баланс.");
    } finally {
      setBalanceLoading(false);
    }
  };

  const copyBalanceAddress = async () => {
    if (!balanceWallet) return;
    try {
      await navigator.clipboard.writeText(balanceWallet.pubkey);
      setBalanceCopied(true);
      setTimeout(() => setBalanceCopied(false), 1500);
    } catch {
      setBalanceCopied(false);
    }
  };

  const closeWithdrawDialog = () => {
    setWithdrawWallet(null);
    setWithdrawAdminWallet(null);
    setWithdrawAsset("token");
    setWithdrawAmount("0");
    setWithdrawAll(false);
    setWithdrawError(null);
    setWithdrawLoading(false);
    setWithdrawBalanceData(null);
    setWithdrawBalanceLoading(false);
  };

  const applyWithdrawAll = () => {
    if (!withdrawBalanceData) return;

    if (withdrawAsset === "sol") {
      const amount = Math.max(0, withdrawBalanceData.sol - SOL_GAS_RESERVE);
      setWithdrawAmount(amount.toString());
      setWithdrawAll(true);
      return;
    }

    const tokenAmount = withdrawBalanceData.tokens[0]?.amount ?? "0";
    setWithdrawAmount(tokenAmount);
    setWithdrawAll(true);
  };

  const openWithdrawDialog = async (wallet: Wallet) => {
    setWithdrawWallet(wallet);
    setWithdrawError(null);
    setWithdrawLoading(false);
    setWithdrawBalanceLoading(true);
    setWithdrawAll(false);
    setWithdrawAmount("0");

    try {
      const [adminResponse, balanceResponse] = await Promise.all([
        apiFetch(apiUrl("/api/settings/admin-wallet")),
        apiFetch(apiUrl(`/api/wallets/${wallet.id}/balance`)),
      ]);

      if (!adminResponse.ok) {
        throw new Error(`Admin wallet request failed: ${adminResponse.status}`);
      }
      if (!balanceResponse.ok) {
        throw new Error(`Balance request failed: ${balanceResponse.status}`);
      }

      const adminPayload = (await adminResponse.json()) as { item: AdminWalletItem | null };
      const balancePayload = (await balanceResponse.json()) as WalletBalanceResponse;
      setWithdrawAdminWallet(adminPayload.item);
      setWithdrawBalanceData(balancePayload);

      if (filter === "working") {
        setWithdrawAsset("sol");
      } else if (filter === "no-sol") {
        setWithdrawAsset("token");
      } else {
        const hasTokenAmount = Number.parseFloat(balancePayload.tokens[0]?.amount ?? "0") > 0;
        setWithdrawAsset(hasTokenAmount ? "token" : "sol");
      }
    } catch {
      setWithdrawError("Не удалось подготовить данные для перевода.");
    } finally {
      setWithdrawBalanceLoading(false);
    }
  };

  const submitWithdraw = async () => {
    if (!withdrawWallet) return;
    if (!withdrawAdminWallet) {
      setWithdrawError("Сначала создай кошелек админа в настройках.");
      return;
    }

    const amount = Number.parseFloat(withdrawAmount);
    if (!withdrawAll && (!Number.isFinite(amount) || amount <= 0)) {
      setWithdrawError("Сумма должна быть больше 0.");
      return;
    }

    setWithdrawLoading(true);
    setWithdrawError(null);

    try {
      const response = await apiFetch(apiUrl("/api/wallets/withdraw-to-admin"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletId: withdrawWallet.id,
          asset: withdrawAsset,
          amount: Number.isFinite(amount) ? amount : 0,
          all: withdrawAll,
        }),
      });

      const payload = (await response.json()) as TransferResponse | { message?: string };
      if (!response.ok || !("success" in payload) || !payload.success) {
        const message =
          "message" in payload && typeof payload.message === "string"
            ? payload.message
            : "Не удалось выполнить перевод.";
        setWithdrawError(message);
        return;
      }

      closeWithdrawDialog();
      await load();
    } catch {
      setWithdrawError("Не удалось выполнить перевод.");
    } finally {
      setWithdrawLoading(false);
    }
  };

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>{cardTitle}</CardTitle>
            {subtitle ? <CardDescription>{subtitle}</CardDescription> : null}
          </div>
          <div className="flex gap-2">
            {showGenerateButton ? (
              <Button
                onClick={() => {
                  setGenerateError(null);
                  setIsGenerateOpen(true);
                }}
              >
                Создать кошельки
              </Button>
            ) : null}
            {showRefresh ? (
              <Button variant="outline" onClick={() => void load()}>
                Обновить
              </Button>
            ) : null}
          </div>
        </div>
        {showBotToggle ? (
          <div className="flex justify-end">
            <div className="flex items-center gap-2 rounded-md border px-3 py-1.5">
              <span className="text-sm text-muted-foreground">
                {botSaving ? "Сохраняем..." : botEnabled ? "Вкл" : "Выкл"}
              </span>
              <Switch
                checked={botEnabled}
                onCheckedChange={(checked) => {
                  void updateBotStatus(checked);
                }}
                disabled={botSaving}
                aria-label="Тумблер бота"
              />
            </div>
          </div>
        ) : null}
        {botError ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {botError}
          </div>
        ) : null}
        {!showGenerateButton && !showBotToggle && !subtitle ? (
          <CardDescription>Данные берутся из таблицы wallets.</CardDescription>
        ) : null}
        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}
      </CardHeader>
      <CardContent>
        <Dialog
          open={isGenerateOpen}
          onOpenChange={(open) => {
            setIsGenerateOpen(open);
            if (!open) {
              setGenerateError(null);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Создать кошельки</DialogTitle>
              <DialogDescription>
                Укажи количество кошельков от 1 до 300. По умолчанию 100.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="generate-count">Количество</Label>
              <Input
                id="generate-count"
                type="number"
                min={1}
                max={300}
                value={generateCount}
                onChange={(event) => setGenerateCount(event.currentTarget.value)}
              />
            </div>
            {generateError ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {generateError}
              </div>
            ) : null}
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setIsGenerateOpen(false);
                }}
                disabled={isGenerating}
              >
                Отмена
              </Button>
              <Button onClick={() => void submitGenerate()} disabled={isGenerating}>
                {isGenerating ? "Создаем..." : "Создать"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={Boolean(topUpWallet)}
          onOpenChange={(open) => {
            if (!open) {
              closeTopUpDialog();
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Пополнить кошелек</DialogTitle>
              <DialogDescription>
                {topUpMode === "sol-only"
                  ? "Отправь SOL на адрес ниже."
                  : topUpMode === "token-only"
                    ? "Отправь токен на адрес ниже."
                    : "Отправь средства на адрес ниже."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label>Адрес кошелька</Label>
              <div className="flex w-full items-start gap-2 rounded-md border px-3 py-2">
                <code className="min-w-0 flex-1 break-all text-xs md:text-sm">
                  {topUpWallet?.pubkey}
                </code>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => void copyWalletAddress()}
                  aria-label="Скопировать адрес"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              {copied ? (
                <p className="text-xs text-muted-foreground">Скопировано</p>
              ) : null}
              {topUpMode === "both" ? (
                <div className="space-y-3 rounded-md border px-3 py-2">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={topUpSolFilled}
                      onCheckedChange={(next) => {
                        setTopUpSolFilled(Boolean(next));
                      }}
                    />
                    <span>SOL - Пополнено</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={topUpTokenFilled}
                      onCheckedChange={(next) => {
                        setTopUpTokenFilled(Boolean(next));
                      }}
                    />
                    <span>Токен - Пополнено</span>
                  </label>
                </div>
              ) : null}
              {topUpError ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {topUpError}
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={closeTopUpDialog}
                disabled={topUpSaving}
              >
                Отмена
              </Button>
              <Button onClick={() => void submitTopUp()} disabled={topUpSaving}>
                {topUpSaving ? "Сохраняем..." : "Пополнено!"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={Boolean(deleteWallet)}
          onOpenChange={(open) => {
            if (!open) {
              setDeleteWallet(null);
              setDeleteError(null);
              setDeleteSaving(false);
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Удалить кошелек</DialogTitle>
              <DialogDescription>
                Это действие необратимо. Кошелек будет удален из базы.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label>Кошелек</Label>
              <div className="rounded-md border px-3 py-2 text-sm">
                <p className="font-medium">ID: {deleteWallet?.id}</p>
                <p className="break-all font-mono text-xs text-muted-foreground md:text-sm">
                  {deleteWallet?.pubkey}
                </p>
              </div>
              {deleteError ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {deleteError}
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setDeleteWallet(null);
                  setDeleteError(null);
                  setDeleteSaving(false);
                }}
                disabled={deleteSaving}
              >
                Отмена
              </Button>
              <Button
                variant="destructive"
                onClick={() => void submitDelete()}
                disabled={deleteSaving}
              >
                {deleteSaving ? "Удаляем..." : "Удалить"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={Boolean(balanceWallet)}
          onOpenChange={(open) => {
            if (!open) {
              closeBalanceDialog();
            }
          }}
        >
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Баланс кошелька</DialogTitle>
              <DialogDescription>
                SOL и наши токены.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Адрес кошелька</Label>
                <div className="mt-1 flex w-full items-start gap-2 rounded-md border px-3 py-2">
                  <code className="min-w-0 flex-1 break-all text-xs md:text-sm">
                    {balanceWallet?.pubkey}
                  </code>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => void copyBalanceAddress()}
                    aria-label="Скопировать адрес"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                {balanceCopied ? (
                  <p className="mt-1 text-xs text-muted-foreground">Скопировано</p>
                ) : null}
              </div>
              {balanceLoading ? (
                <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
                  Загрузка баланса...
                </div>
              ) : null}
              {balanceError ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {balanceError}
                </div>
              ) : null}
              {balanceData ? (
                <div className="space-y-3">
                  <div className="rounded-md border px-3 py-2">
                    <p className="text-sm">
                      <span className="text-muted-foreground">SOL:</span>{" "}
                      <span className="font-medium">{balanceData.sol}</span>
                    </p>
                  </div>
                  <div className="rounded-md border px-3 py-2">
                    {balanceData.tokens.length === 0 ? (
                      <p className="text-sm text-muted-foreground">В таблице token пока нет записей</p>
                    ) : (
                      <div className="space-y-1">
                        {balanceData.tokens.map((token) => (
                          <p key={token.pubkey} className="text-sm">
                            <span className="text-muted-foreground">{token.symbol}:</span>{" "}
                            <span className="font-medium">{token.amount}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={closeBalanceDialog}>
                Закрыть
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={Boolean(withdrawWallet)}
          onOpenChange={(open) => {
            if (!open) {
              closeWithdrawDialog();
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Перевод админу</DialogTitle>
              <DialogDescription>
                Снять средства с рабочего кошелька на кошелек админа.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="withdraw-asset">Что переводим</Label>
                <select
                  id="withdraw-asset"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={withdrawAsset}
                  onChange={(event) => {
                    const next = event.currentTarget.value as WalletWithdrawAsset;
                    setWithdrawAsset(next);
                    setWithdrawAll(false);
                    setWithdrawAmount("0");
                  }}
                  disabled={withdrawLoading || withdrawBalanceLoading}
                >
                  <option value="token">{withdrawBalanceData?.tokens[0]?.symbol ?? "Токен"}</option>
                  <option value="sol">SOL</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Кошелек админа</Label>
                <div className="rounded-md border px-3 py-2 text-xs md:text-sm">
                  <code className="break-all">
                    {withdrawAdminWallet?.pubkey ?? "Кошелек админа не создан"}
                  </code>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="withdraw-amount">Сумма</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="withdraw-amount"
                    type="number"
                    min={0}
                    step="any"
                    value={withdrawAmount}
                    onChange={(event) => {
                      setWithdrawAmount(event.currentTarget.value);
                      setWithdrawAll(false);
                    }}
                    disabled={withdrawLoading || withdrawBalanceLoading}
                  />
                  <Button
                    variant="outline"
                    onClick={applyWithdrawAll}
                    disabled={withdrawLoading || withdrawBalanceLoading || !withdrawBalanceData}
                  >
                    Все
                  </Button>
                </div>
                {withdrawAsset === "sol" ? (
                  <p className="text-xs text-muted-foreground">
                    При переводе `Все` оставляем резерв {SOL_GAS_RESERVE} SOL на комиссию.
                  </p>
                ) : null}
              </div>
              {withdrawBalanceLoading ? (
                <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
                  Загружаем баланс кошелька...
                </div>
              ) : null}
              {withdrawError ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {withdrawError}
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={closeWithdrawDialog} disabled={withdrawLoading}>
                Отмена
              </Button>
              <Button onClick={() => void submitWithdraw()} disabled={withdrawLoading || withdrawBalanceLoading}>
                {withdrawLoading ? "Выполняем..." : "Снять"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={cn(alignCenter && "text-center")}>ID</TableHead>
                <TableHead className={cn(alignCenter && "text-center")}>
                  {compactView ? "Адрес" : "Pubkey"}
                </TableHead>
                {compactView ? null : (
                  <TableHead className={cn(alignCenter && "text-center")}>empty_sol</TableHead>
                )}
                {compactView ? null : (
                  <TableHead className={cn(alignCenter && "text-center")}>empty_token</TableHead>
                )}
                <TableHead className={cn(alignCenter && "text-center")}>
                  {compactView ? "Создан" : "created_at"}
                </TableHead>
                {compactView ? null : (
                  <TableHead className={cn(alignCenter && "text-center")}>updated_at</TableHead>
                )}
                {compactView ? (
                  <TableHead className={cn(alignCenter && "text-center")}>Действия</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={compactView ? 4 : 6}
                    className="h-24 text-center text-muted-foreground"
                  >
                    Загрузка...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={compactView ? 4 : 6}
                    className="h-24 text-center text-muted-foreground"
                  >
                    Нет кошельков
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((wallet) => (
                  <TableRow key={wallet.id}>
                    <TableCell className={cn(alignCenter && "text-center")}>{wallet.id}</TableCell>
                    <TableCell
                      className={cn(
                        "font-mono text-xs md:text-sm",
                        alignCenter && "text-center"
                      )}
                    >
                      {wallet.pubkey}
                    </TableCell>
                    {compactView ? null : (
                      <TableCell className={cn(alignCenter && "text-center")}>
                        {String(wallet.emptySol)}
                      </TableCell>
                    )}
                    {compactView ? null : (
                      <TableCell className={cn(alignCenter && "text-center")}>
                        {String(wallet.emptyToken)}
                      </TableCell>
                    )}
                    <TableCell className={cn(alignCenter && "text-center")}>
                      {formatDate(wallet.createdAt)}
                    </TableCell>
                    {compactView ? null : (
                      <TableCell className={cn(alignCenter && "text-center")}>
                        {formatDate(wallet.updatedAt)}
                      </TableCell>
                    )}
                    {compactView ? (
                      <TableCell className={cn(alignCenter && "text-center")}>
                        <div
                          className={cn(
                            "flex gap-2",
                            alignCenter && "justify-center"
                          )}
                        >
                          {actionButtons.map((action) => (
                            <Button
                              key={action.label}
                              size="sm"
                              variant={action.variant ?? "outline"}
                              onClick={() => {
                                if (action.label === "Пополнить") {
                                  setTopUpWallet(wallet);
                                  setCopied(false);
                                  setTopUpSolFilled(true);
                                  setTopUpTokenFilled(true);
                                  setTopUpError(null);
                                  return;
                                }
                                if (action.label === "Удалить") {
                                  setDeleteWallet(wallet);
                                  setDeleteError(null);
                                  return;
                                }
                                if (action.label === "Баланс") {
                                  void openBalanceDialog(wallet);
                                  return;
                                }
                                if (action.label === "Снять") {
                                  void openWithdrawDialog(wallet);
                                  return;
                                }
                                window.alert(`${action.label}: ${wallet.pubkey}`);
                              }}
                            >
                              {action.label}
                            </Button>
                          ))}
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {items.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              Страница {safePage} из {totalPages}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Назад
              </Button>
              {buildPageItems(safePage, totalPages).map((item, index) =>
                item === "dots" ? (
                  <span key={`dots-${index}`} className="px-1 text-muted-foreground">
                    ...
                  </span>
                ) : (
                  <Button
                    key={item}
                    size="sm"
                    variant={item === safePage ? "default" : "outline"}
                    onClick={() => setPage(item)}
                  >
                    {item}
                  </Button>
                )
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={safePage >= totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              >
                Вперед
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function SettingsPage() {
  const [adminWallet, setAdminWallet] = useState<AdminWalletItem | null>(null);
  const [adminWalletLoading, setAdminWalletLoading] = useState(false);
  const [adminWalletError, setAdminWalletError] = useState<string | null>(null);
  const [adminWalletSuccess, setAdminWalletSuccess] = useState<string | null>(null);
  const [adminWalletDeleteOpen, setAdminWalletDeleteOpen] = useState(false);
  const [adminWalletBalanceData, setAdminWalletBalanceData] = useState<WalletBalanceResponse | null>(null);
  const [adminWalletBalanceOpen, setAdminWalletBalanceOpen] = useState(false);
  const [adminWalletBalanceLoading, setAdminWalletBalanceLoading] = useState(false);
  const [adminWalletBalanceError, setAdminWalletBalanceError] = useState<string | null>(null);
  const [adminWalletCopied, setAdminWalletCopied] = useState(false);
  const [tokens, setTokens] = useState<Array<{ pubkey: string; symbol: string; decimal: string }>>(
    []
  );
  const [tokenDeleteIndex, setTokenDeleteIndex] = useState<number | null>(null);
  const [status, setStatus] = useState(false);
  const [timeSec, setTimeSec] = useState("60");
  const [minAmount, setMinAmount] = useState("1");
  const [maxAmount, setMaxAmount] = useState("1000");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tokensSaving, setTokensSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [tokensError, setTokensError] = useState<string | null>(null);
  const [tokensSuccess, setTokensSuccess] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      setTokensError(null);
      setAdminWalletError(null);
      try {
        const [settingsResponse, tokensResponse, adminWalletResponse] = await Promise.all([
          apiFetch(apiUrl("/api/settings")),
          apiFetch(apiUrl("/api/settings/tokens")),
          apiFetch(apiUrl("/api/settings/admin-wallet")),
        ]);

        if (!settingsResponse.ok || !tokensResponse.ok || !adminWalletResponse.ok) {
          throw new Error("Load failed");
        }

        const payload = (await settingsResponse.json()) as {
          status: "on" | "off";
          timeSec: number;
          minAmount: number;
          maxAmount: number;
        };
        const tokensPayload = (await tokensResponse.json()) as {
          items: Array<{ pubkey: string; symbol: string; decimal: number }>;
        };
        const adminWalletPayload = (await adminWalletResponse.json()) as {
          item: AdminWalletItem | null;
        };
        setStatus(payload.status === "on");
        setTimeSec(String(payload.timeSec));
        setMinAmount(String(payload.minAmount));
        setMaxAmount(String(payload.maxAmount));
        setAdminWallet(adminWalletPayload.item ?? null);
        setTokens(
          (tokensPayload.items ?? []).map((item) => ({
            pubkey: item.pubkey,
            symbol: item.symbol,
            decimal: String(item.decimal),
          }))
        );
      } catch {
        setError("Не удалось загрузить настройки и токены.");
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, []);

  const save = async () => {
    const nextTimeSec = Number.parseInt(timeSec, 10);
    const nextMin = Number.parseInt(minAmount, 10);
    const nextMax = Number.parseInt(maxAmount, 10);

    if (!Number.isFinite(nextTimeSec) || nextTimeSec < 1) {
      setError("time_sec должен быть целым числом >= 1.");
      setSuccess(null);
      return;
    }

    if (!Number.isFinite(nextMin) || nextMin < 0 || !Number.isFinite(nextMax) || nextMax < 0) {
      setError("min_amount и max_amount должны быть целыми числами >= 0.");
      setSuccess(null);
      return;
    }

    if (nextMax < nextMin) {
      setError("max_amount должен быть больше или равен min_amount.");
      setSuccess(null);
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await apiFetch(apiUrl("/api/settings"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: status ? "on" : "off",
          timeSec: nextTimeSec,
          minAmount: nextMin,
          maxAmount: nextMax,
        }),
      });

      if (!response.ok) {
        throw new Error(`Save failed: ${response.status}`);
      }

      setSuccess("Настройки сохранены.");
    } catch {
      setError("Не удалось сохранить настройки.");
    } finally {
      setSaving(false);
    }
  };

  const setTokenField = (
    index: number,
    field: "pubkey" | "symbol" | "decimal",
    value: string
  ) => {
    setTokens((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const addTokenRow = () => {
    if (tokens.length > 0) return;
    setTokens([{ pubkey: "", symbol: "", decimal: "6" }]);
  };

  const normalizeTokens = (source: Array<{ pubkey: string; symbol: string; decimal: string }>) => {
    if (source.length > 1) {
      setTokensError("Разрешен только один токен.");
      setTokensSuccess(null);
      return null;
    }

    const normalized = source.map((item) => ({
      pubkey: item.pubkey.trim(),
      symbol: item.symbol.trim(),
      decimal: Number.parseInt(item.decimal, 10),
    }));

    if (
      normalized.some(
        (item) => !item.pubkey || !item.symbol || !Number.isFinite(item.decimal) || item.decimal < 0
      )
    ) {
      setTokensError("Заполни все поля токенов корректно.");
      setTokensSuccess(null);
      return null;
    }

    const unique = new Set(normalized.map((item) => item.pubkey));
    if (unique.size !== normalized.length) {
      setTokensError("Pubkey токенов должны быть уникальными.");
      setTokensSuccess(null);
      return null;
    }

    return normalized;
  };

  const persistTokens = async (
    source: Array<{ pubkey: string; symbol: string; decimal: string }>,
    successMessage: string
  ) => {
    const normalized = normalizeTokens(source);
    if (!normalized) return false;

    setTokensSaving(true);
    setTokensError(null);
    setTokensSuccess(null);

    try {
      const response = await apiFetch(apiUrl("/api/settings/tokens"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: normalized }),
      });

      if (!response.ok) {
        throw new Error(`Save tokens failed: ${response.status}`);
      }

      setTokens(source);
      setTokensSuccess(successMessage);
      return true;
    } catch {
      setTokensError("Не удалось сохранить токены.");
      return false;
    } finally {
      setTokensSaving(false);
    }
  };

  const saveTokens = async () => {
    await persistTokens(tokens, "Токены сохранены.");
  };

  const createAdminWallet = async () => {
    setAdminWalletLoading(true);
    setAdminWalletError(null);
    setAdminWalletSuccess(null);
    try {
      const response = await apiFetch(apiUrl("/api/settings/admin-wallet"), {
        method: "POST"
      });
      if (!response.ok) {
        throw new Error(`Create admin wallet failed: ${response.status}`);
      }
      const payload = (await response.json()) as AdminWalletItem;
      setAdminWallet(payload);
      setAdminWalletSuccess("Кошелек админа создан.");
    } catch {
      setAdminWalletError("Не удалось создать кошелек админа.");
    } finally {
      setAdminWalletLoading(false);
    }
  };

  const deleteAdminWallet = async () => {
    if (!adminWallet) return;
    setAdminWalletLoading(true);
    setAdminWalletError(null);
    setAdminWalletSuccess(null);
    try {
      const response = await apiFetch(apiUrl(`/api/settings/admin-wallet/${adminWallet.id}`), {
        method: "DELETE"
      });
      if (!response.ok) {
        throw new Error(`Delete admin wallet failed: ${response.status}`);
      }
      setAdminWallet(null);
      setAdminWalletDeleteOpen(false);
      setAdminWalletSuccess("Кошелек админа удален.");
    } catch {
      setAdminWalletError("Не удалось удалить кошелек админа.");
    } finally {
      setAdminWalletLoading(false);
    }
  };

  const openAdminWalletBalance = async () => {
    if (!adminWallet) return;
    setAdminWalletBalanceOpen(true);
    setAdminWalletBalanceLoading(true);
    setAdminWalletBalanceError(null);
    setAdminWalletBalanceData(null);
    setAdminWalletCopied(false);
    try {
      const response = await apiFetch(apiUrl(`/api/settings/admin-wallet/${adminWallet.id}/balance`));
      if (!response.ok) {
        throw new Error(`Load admin wallet balance failed: ${response.status}`);
      }
      const payload = (await response.json()) as WalletBalanceResponse;
      setAdminWalletBalanceData(payload);
    } catch {
      setAdminWalletBalanceError("Не удалось загрузить баланс кошелька админа.");
    } finally {
      setAdminWalletBalanceLoading(false);
    }
  };

  const copyAdminWalletAddress = async () => {
    if (!adminWallet) return;
    try {
      await navigator.clipboard.writeText(adminWallet.pubkey);
      setAdminWalletCopied(true);
      setTimeout(() => setAdminWalletCopied(false), 1500);
    } catch {
      setAdminWalletCopied(false);
    }
  };

  const confirmDeleteToken = async () => {
    if (tokenDeleteIndex === null) return;
    const nextTokens = tokens.filter((_, idx) => idx !== tokenDeleteIndex);
    const success = await persistTokens(nextTokens, "Токен удален.");
    if (success) {
      setTokenDeleteIndex(null);
    }
  };

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle>Настройки</CardTitle>
        <CardDescription>Параметры бота.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
            Загрузка...
          </div>
        ) : null}
        {!loading ? (
          <>
            <div className="flex items-center justify-between rounded-md border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Выключатель</p>
                <p className="text-xs text-muted-foreground">{status ? "Включен" : "Выключен"}</p>
              </div>
              <Switch
                checked={status}
                onCheckedChange={(checked) => {
                  setStatus(checked);
                }}
                aria-label="Статус бота"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="settings-time-sec">Интервал (сек)</Label>
                <Input
                  id="settings-time-sec"
                  type="number"
                  min={1}
                  step={1}
                  value={timeSec}
                  onChange={(event) => setTimeSec(event.currentTarget.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-min-amount">Мин. сумма</Label>
                <Input
                  id="settings-min-amount"
                  type="number"
                  min={0}
                  step={1}
                  value={minAmount}
                  onChange={(event) => setMinAmount(event.currentTarget.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-max-amount">Макс. сумма</Label>
                <Input
                  id="settings-max-amount"
                  type="number"
                  min={0}
                  step={1}
                  value={maxAmount}
                  onChange={(event) => setMaxAmount(event.currentTarget.value)}
                />
              </div>
            </div>

            {error ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            ) : null}
            {success ? (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">
                {success}
              </div>
            ) : null}
            <div className="flex justify-end">
              <Button onClick={() => void save()} disabled={saving}>
                {saving ? "Сохраняем..." : "Сохранить"}
              </Button>
            </div>

            <div className="mt-4 space-y-3 rounded-md border p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Кошелек админа</p>
                  <p className="text-xs text-muted-foreground">Кошелек с которого пополняются балансы.</p>
                </div>
                {!adminWallet ? (
                  <Button onClick={() => void createAdminWallet()} disabled={adminWalletLoading}>
                    {adminWalletLoading ? "Создаем..." : "Создать"}
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => void openAdminWalletBalance()}
                      disabled={adminWalletLoading}
                    >
                      Баланс
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => setAdminWalletDeleteOpen(true)}
                      disabled={adminWalletLoading}
                    >
                      Удалить
                    </Button>
                  </div>
                )}
              </div>

              {adminWallet ? (
                <div className="rounded-md border px-3 py-2">
                  <p className="text-sm font-medium">Адрес</p>
                  <div className="mt-1 flex items-start gap-2">
                    <code className="min-w-0 flex-1 break-all text-xs md:text-sm">{adminWallet.pubkey}</code>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => void copyAdminWalletAddress()}
                      aria-label="Скопировать адрес кошелька админа"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  {adminWalletCopied ? (
                    <p className="mt-1 text-xs text-muted-foreground">Скопировано</p>
                  ) : null}
                </div>
              ) : (
                <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
                  Кошелек админа не создан.
                </div>
              )}

              {adminWalletError ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {adminWalletError}
                </div>
              ) : null}
              {adminWalletSuccess ? (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">
                  {adminWalletSuccess}
                </div>
              ) : null}
            </div>

            <div className="mt-4 space-y-3 rounded-md border p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Кастомный токен</p>
                  <p className="text-xs text-muted-foreground">Адрес смартконтракта и символ.</p>
                </div>
                {tokens.length === 0 ? (
                  <Button size="sm" variant="outline" onClick={addTokenRow}>
                    Добавить токен
                  </Button>
                ) : null}
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pubkey</TableHead>
                      <TableHead>Symbol</TableHead>
                      <TableHead>Decimal</TableHead>
                      <TableHead className="text-right">Действие</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tokens.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground">
                          Нет токенов
                        </TableCell>
                      </TableRow>
                    ) : (
                      tokens.map((item, index) => (
                        <TableRow key={`${item.pubkey}-${index}`}>
                          <TableCell>
                            <Input
                              value={item.pubkey}
                              onChange={(event) =>
                                setTokenField(index, "pubkey", event.currentTarget.value)
                              }
                              placeholder="Mint pubkey"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              value={item.symbol}
                              onChange={(event) =>
                                setTokenField(index, "symbol", event.currentTarget.value)
                              }
                              placeholder="USDT"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={0}
                              step={1}
                              value={item.decimal}
                              onChange={(event) =>
                                setTokenField(index, "decimal", event.currentTarget.value)
                              }
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => setTokenDeleteIndex(index)}
                              disabled={tokensSaving}
                            >
                              Удалить
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {tokensError ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {tokensError}
                </div>
              ) : null}
              {tokensSuccess ? (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">
                  {tokensSuccess}
                </div>
              ) : null}
              <div className="flex justify-end">
                <Button onClick={() => void saveTokens()} disabled={tokensSaving}>
                  {tokensSaving ? "Сохраняем..." : "Сохранить токены"}
                </Button>
              </div>
            </div>

            <Dialog
              open={tokenDeleteIndex !== null}
              onOpenChange={(open) => {
                if (!open) {
                  setTokenDeleteIndex(null);
                }
              }}
            >
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Удалить токен</DialogTitle>
                  <DialogDescription>
                    Подтверди удаление токена из формы настроек.
                  </DialogDescription>
                </DialogHeader>
                <div className="rounded-md border px-3 py-2 text-sm">
                  {tokenDeleteIndex !== null ? (
                    <>
                      <p className="font-medium">{tokens[tokenDeleteIndex]?.symbol || "-"}</p>
                      <p className="break-all font-mono text-xs text-muted-foreground">
                        {tokens[tokenDeleteIndex]?.pubkey || "-"}
                      </p>
                    </>
                  ) : null}
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setTokenDeleteIndex(null)}
                    disabled={tokensSaving}
                  >
                    Отмена
                  </Button>
                  <Button variant="destructive" onClick={() => void confirmDeleteToken()} disabled={tokensSaving}>
                    {tokensSaving ? "Удаляем..." : "Удалить"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog
              open={adminWalletDeleteOpen}
              onOpenChange={(open) => {
                if (!open) {
                  setAdminWalletDeleteOpen(false);
                }
              }}
            >
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Удалить кошелек админа</DialogTitle>
                  <DialogDescription>
                    Подтверди удаление кошелька админа.
                  </DialogDescription>
                </DialogHeader>
                <div className="rounded-md border px-3 py-2 text-sm">
                  <p className="font-medium">ID: {adminWallet?.id ?? "-"}</p>
                  <p className="break-all font-mono text-xs text-muted-foreground">
                    {adminWallet?.pubkey ?? "-"}
                  </p>
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setAdminWalletDeleteOpen(false)}
                    disabled={adminWalletLoading}
                  >
                    Отмена
                  </Button>
                  <Button variant="destructive" onClick={() => void deleteAdminWallet()} disabled={adminWalletLoading}>
                    {adminWalletLoading ? "Удаляем..." : "Удалить"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog
              open={adminWalletBalanceOpen}
              onOpenChange={(open) => {
                if (!open) {
                  setAdminWalletBalanceOpen(false);
                  setAdminWalletBalanceData(null);
                  setAdminWalletBalanceError(null);
                  setAdminWalletBalanceLoading(false);
                }
              }}
            >
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Баланс кошелька</DialogTitle>
                  <DialogDescription>SOL и токены из таблицы token.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label>Адрес кошелька</Label>
                    <div className="mt-1 rounded-md border px-3 py-2">
                      <code className="break-all text-xs md:text-sm">
                        {adminWalletBalanceData?.pubkey ?? adminWallet?.pubkey ?? "-"}
                      </code>
                    </div>
                  </div>
                  {adminWalletBalanceLoading ? (
                    <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
                      Загрузка баланса...
                    </div>
                  ) : null}
                  {adminWalletBalanceError ? (
                    <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      {adminWalletBalanceError}
                    </div>
                  ) : null}
                  {adminWalletBalanceData ? (
                    <div className="space-y-3">
                      <div className="rounded-md border px-3 py-2">
                        <p className="text-sm">
                          <span className="text-muted-foreground">SOL:</span>{" "}
                          <span className="font-medium">{adminWalletBalanceData.sol}</span>
                        </p>
                      </div>
                      <div className="rounded-md border px-3 py-2">
                        {adminWalletBalanceData.tokens.length === 0 ? (
                          <p className="text-sm text-muted-foreground">В таблице token пока нет записей</p>
                        ) : (
                          <div className="space-y-1">
                            {adminWalletBalanceData.tokens.map((token) => (
                              <p key={token.pubkey} className="text-sm">
                                <span className="text-muted-foreground">{token.symbol}:</span>{" "}
                                <span className="font-medium">{token.amount}</span>
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setAdminWalletBalanceOpen(false);
                      setAdminWalletBalanceData(null);
                      setAdminWalletBalanceError(null);
                    }}
                  >
                    Закрыть
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

function TransferPage() {
  const TRANSFER_SOL_RESERVE = 0.001;
  const [adminWallet, setAdminWallet] = useState<AdminWalletItem | null>(null);
  const [balanceData, setBalanceData] = useState<WalletBalanceResponse | null>(null);
  const [solTopUpWallets, setSolTopUpWallets] = useState<Wallet[]>([]);
  const [tokenTopUpWallets, setTokenTopUpWallets] = useState<Wallet[]>([]);
  const [solTopUpWalletsCount, setSolTopUpWalletsCount] = useState(0);
  const [tokenTopUpWalletsCount, setTokenTopUpWalletsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [targetWalletPubkey, setTargetWalletPubkey] = useState("");
  const [asset, setAsset] = useState<"sol" | "token">("sol");
  const [transferAmount, setTransferAmount] = useState("0.001");
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferResult, setTransferResult] = useState<TransferResponse | null>(null);
  const [transferResultOpen, setTransferResultOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [solTopUpNote, setSolTopUpNote] = useState<string | null>(null);
  const [solTopUpConfirmOpen, setSolTopUpConfirmOpen] = useState(false);
  const [solTopUpProgressOpen, setSolTopUpProgressOpen] = useState(false);
  const [solTopUpRunning, setSolTopUpRunning] = useState(false);
  const [solTopUpLogs, setSolTopUpLogs] = useState<string[]>([]);
  const [solTopUpAmount, setSolTopUpAmount] = useState<"0.001" | "0.002">("0.002");
  const [tokenTopUpAmount, setTokenTopUpAmount] = useState("10000");
  const [tokenTopUpNote, setTokenTopUpNote] = useState<string | null>(null);
  const [tokenTopUpConfirmOpen, setTokenTopUpConfirmOpen] = useState(false);
  const [tokenTopUpProgressOpen, setTokenTopUpProgressOpen] = useState(false);
  const [tokenTopUpRunning, setTokenTopUpRunning] = useState(false);
  const [tokenTopUpLogs, setTokenTopUpLogs] = useState<string[]>([]);
  const transferTokenLabel = balanceData?.tokens[0]?.symbol || "Токен";
  const customTokenSymbol = balanceData?.tokens[0]?.symbol || "SYMB";
  const customTokenBalance = Number.parseFloat(balanceData?.tokens[0]?.amount ?? "0");
  const solTopUpAmountNumber = Number.parseFloat(solTopUpAmount);
  const hasSolTopUpWallets = solTopUpWalletsCount > 0;
  const hasTokenTopUpWallets = tokenTopUpWalletsCount > 0;
  const tokenTopUpAmountNumber = Number.parseFloat(tokenTopUpAmount);
  const hasValidTokenTopUpAmount = Number.isFinite(tokenTopUpAmountNumber) && tokenTopUpAmountNumber > 0;
  const requiredSolForTopUp = Number((solTopUpWalletsCount * solTopUpAmountNumber).toFixed(3));
  const requiredTokenForTopUp = Number(
    ((hasValidTokenTopUpAmount ? tokenTopUpAmountNumber : 0) * tokenTopUpWalletsCount).toFixed(6)
  );
  const hasEnoughSolForTopUp = (balanceData?.sol ?? 0) >= requiredSolForTopUp;
  const hasEnoughTokenForTopUp = customTokenBalance >= requiredTokenForTopUp;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [adminWalletResponse, newWalletsResponse, noSolWalletsResponse, noTokenWalletsResponse] =
        await Promise.all([
        apiFetch(apiUrl("/api/settings/admin-wallet")),
        apiFetch(apiUrl("/api/wallets?filter=new")),
        apiFetch(apiUrl("/api/wallets?filter=no-sol")),
        apiFetch(apiUrl("/api/wallets?filter=no-token"))
      ]);

      if (!adminWalletResponse.ok) {
        throw new Error("Load failed");
      }
      if (newWalletsResponse.ok && noSolWalletsResponse.ok && noTokenWalletsResponse.ok) {
        const [newPayload, noSolPayload, noTokenPayload] = await Promise.all([
          newWalletsResponse.json() as Promise<{ items?: Wallet[] }>,
          noSolWalletsResponse.json() as Promise<{ items?: Wallet[] }>,
          noTokenWalletsResponse.json() as Promise<{ items?: Wallet[] }>
        ]);

        const solMergedById = new Map<number, Wallet>();
        for (const wallet of newPayload.items ?? []) {
          solMergedById.set(wallet.id, wallet);
        }
        for (const wallet of noSolPayload.items ?? []) {
          solMergedById.set(wallet.id, wallet);
        }

        const tokenMergedById = new Map<number, Wallet>();
        for (const wallet of newPayload.items ?? []) {
          tokenMergedById.set(wallet.id, wallet);
        }
        for (const wallet of noTokenPayload.items ?? []) {
          tokenMergedById.set(wallet.id, wallet);
        }

        const nextSolWallets = Array.from(solMergedById.values());
        const nextTokenWallets = Array.from(tokenMergedById.values());
        setSolTopUpWallets(nextSolWallets);
        setTokenTopUpWallets(nextTokenWallets);
        setSolTopUpWalletsCount(nextSolWallets.length);
        setTokenTopUpWalletsCount(nextTokenWallets.length);
      } else {
        setSolTopUpWallets([]);
        setTokenTopUpWallets([]);
        setSolTopUpWalletsCount(0);
        setTokenTopUpWalletsCount(0);
      }

      const adminWalletPayload = (await adminWalletResponse.json()) as { item: AdminWalletItem | null };
      const nextAdminWallet = adminWalletPayload.item ?? null;

      setAdminWallet(nextAdminWallet);

      if (nextAdminWallet) {
        const balanceResponse = await apiFetch(apiUrl(`/api/settings/admin-wallet/${nextAdminWallet.id}/balance`));
        if (balanceResponse.ok) {
          const balancePayload = (await balanceResponse.json()) as WalletBalanceResponse;
          setBalanceData(balancePayload);
        } else {
          setBalanceData(null);
        }
      } else {
        setBalanceData(null);
      }
    } catch {
      setError("Не удалось загрузить данные для переводов.");
    } finally {
      setLoading(false);
    }
  };

  const sleep = (ms: number) => new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

  const appendSolTopUpLog = (line: string) => {
    setSolTopUpLogs((prev) => [...prev, line]);
  };

  const appendTokenTopUpLog = (line: string) => {
    setTokenTopUpLogs((prev) => [...prev, line]);
  };

  const startSolTopUp = async () => {
    if (!adminWallet) {
      setSolTopUpNote("Сначала создай кошелек админа.");
      setSolTopUpConfirmOpen(false);
      return;
    }

    const wallets = [...solTopUpWallets];
    if (wallets.length === 0) {
      setSolTopUpNote("Нет кошельков для зачисления.");
      setSolTopUpConfirmOpen(false);
      return;
    }

    setSolTopUpConfirmOpen(false);
    setSolTopUpProgressOpen(true);
    setSolTopUpRunning(true);
    setSolTopUpLogs([]);
    appendSolTopUpLog(`Старт зачисления SOL. Кошельков: ${wallets.length}.`);

    for (let index = 0; index < wallets.length; index += 1) {
      const wallet = wallets[index];
      const shortAddress = `${wallet.pubkey.slice(0, 8)}...${wallet.pubkey.slice(-8)}`;
      appendSolTopUpLog(
        `[${index + 1}/${wallets.length}] ${shortAddress}: отправка ${solTopUpAmountNumber.toFixed(3)} SOL...`
      );

      try {
        const transferResponse = await apiFetch(apiUrl("/api/settings/tests/transfer"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            walletPubkey: wallet.pubkey,
            asset: "sol",
            amount: solTopUpAmountNumber
          })
        });

        const transferPayload = (await transferResponse.json()) as TransferResponse | { message?: string };
        if (!transferResponse.ok || !("success" in transferPayload) || !transferPayload.success) {
          const message =
            "message" in transferPayload && typeof transferPayload.message === "string"
              ? transferPayload.message
              : "Transfer failed";
          appendSolTopUpLog(`[${index + 1}/${wallets.length}] ${shortAddress}: ошибка перевода (${message})`);
          await sleep(1000);
          continue;
        }

        const updateResponse = await apiFetch(apiUrl("/api/wallets/top-up"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            walletId: wallet.id,
            solFilled: true,
            tokenFilled: false
          })
        });

        if (!updateResponse.ok) {
          appendSolTopUpLog(`[${index + 1}/${wallets.length}] ${shortAddress}: перевод OK, но БД не обновлена`);
        } else {
          appendSolTopUpLog(`[${index + 1}/${wallets.length}] ${shortAddress}: OK`);
        }
      } catch (e) {
        appendSolTopUpLog(
          `[${index + 1}/${wallets.length}] ${shortAddress}: ошибка (${e instanceof Error ? e.message : "unknown"})`
        );
      }

      await sleep(1000);
    }

    appendSolTopUpLog("Зачисление завершено.");
    setSolTopUpRunning(false);
    await load();
  };

  const startTokenTopUp = async () => {
    if (!adminWallet) {
      setTokenTopUpNote("Сначала создай кошелек админа.");
      setTokenTopUpConfirmOpen(false);
      return;
    }

    if (!hasValidTokenTopUpAmount) {
      setTokenTopUpNote("Укажи корректную сумму.");
      setTokenTopUpConfirmOpen(false);
      return;
    }

    const wallets = [...tokenTopUpWallets];
    if (wallets.length === 0) {
      setTokenTopUpNote("Нет кошельков для зачисления.");
      setTokenTopUpConfirmOpen(false);
      return;
    }

    setTokenTopUpConfirmOpen(false);
    setTokenTopUpProgressOpen(true);
    setTokenTopUpRunning(true);
    setTokenTopUpLogs([]);
    appendTokenTopUpLog(`Старт зачисления ${customTokenSymbol}. Кошельков: ${wallets.length}.`);

    for (let index = 0; index < wallets.length; index += 1) {
      const wallet = wallets[index];
      const shortAddress = `${wallet.pubkey.slice(0, 8)}...${wallet.pubkey.slice(-8)}`;
      appendTokenTopUpLog(
        `[${index + 1}/${wallets.length}] ${shortAddress}: отправка ${tokenTopUpAmountNumber} ${customTokenSymbol}...`
      );

      try {
        const transferResponse = await apiFetch(apiUrl("/api/settings/tests/transfer"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            walletPubkey: wallet.pubkey,
            asset: "token",
            amount: tokenTopUpAmountNumber
          })
        });

        const transferPayload = (await transferResponse.json()) as TransferResponse | { message?: string };
        if (!transferResponse.ok || !("success" in transferPayload) || !transferPayload.success) {
          const message =
            "message" in transferPayload && typeof transferPayload.message === "string"
              ? transferPayload.message
              : "Transfer failed";
          appendTokenTopUpLog(`[${index + 1}/${wallets.length}] ${shortAddress}: ошибка перевода (${message})`);
          await sleep(1000);
          continue;
        }

        const updateResponse = await apiFetch(apiUrl("/api/wallets/top-up"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            walletId: wallet.id,
            solFilled: false,
            tokenFilled: true
          })
        });

        if (!updateResponse.ok) {
          appendTokenTopUpLog(`[${index + 1}/${wallets.length}] ${shortAddress}: перевод OK, но БД не обновлена`);
        } else {
          appendTokenTopUpLog(`[${index + 1}/${wallets.length}] ${shortAddress}: OK`);
        }
      } catch (e) {
        appendTokenTopUpLog(
          `[${index + 1}/${wallets.length}] ${shortAddress}: ошибка (${e instanceof Error ? e.message : "unknown"})`
        );
      }

      await sleep(1000);
    }

    appendTokenTopUpLog("Зачисление завершено.");
    setTokenTopUpRunning(false);
    await load();
  };

  useEffect(() => {
    void load();
  }, []);

  const createAdminWallet = async () => {
    setWorking(true);
    setError(null);
    try {
      const response = await apiFetch(apiUrl("/api/settings/admin-wallet"), { method: "POST" });
      if (!response.ok) {
        throw new Error("Create failed");
      }
      await load();
    } catch {
      setError("Не удалось создать кошелек админа.");
    } finally {
      setWorking(false);
    }
  };

  const submitTransfer = async () => {
    const walletPubkey = targetWalletPubkey.trim();
    const amount = Number.parseFloat(transferAmount);

    const showTransferResult = (result: TransferResponse) => {
      setTransferResult(result);
      setIsTransferOpen(false);
      setTransferResultOpen(true);
    };

    if (walletPubkey.length < 32) {
      showTransferResult({
        success: false,
        message: "Укажи корректный адрес кошелька.",
        signature: null
      });
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      showTransferResult({
        success: false,
        message: "Укажи корректную сумму больше 0.",
        signature: null
      });
      return;
    }

    setTransferLoading(true);

    try {
      const response = await apiFetch(apiUrl("/api/settings/tests/transfer"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletPubkey,
          asset,
          amount
        })
      });

      if (!response.ok) {
        const payload = (await response.json()) as { message?: string };
        throw new Error(payload.message ?? "Transfer failed");
      }

      const payload = (await response.json()) as TransferResponse;
      if (payload.success) {
        await load();
      }
      showTransferResult(payload);
    } catch (e) {
      showTransferResult({
        success: false,
        message: e instanceof Error ? e.message : "Transfer failed",
        signature: null
      });
    } finally {
      setTransferLoading(false);
    }
  };

  const applyTransferAllSol = () => {
    const currentSolBalance = balanceData?.sol ?? 0;
    const amount = Math.max(0, currentSolBalance - TRANSFER_SOL_RESERVE);
    setTransferAmount(amount.toString());
  };

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle>Переводы и зачисления</CardTitle>
        <CardDescription>Переводы из кошелька админа</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">Загрузка...</div>
        ) : null}
        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <div className="space-y-3 rounded-md border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Свободный перевод</p>
              <p className="text-xs text-muted-foreground">Перевод из админского кошелька.</p>
            </div>
            {!adminWallet ? (
              <Button onClick={() => void createAdminWallet()} disabled={working}>
                {working ? "Создаем..." : "Создать"}
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setBalanceOpen(true)}>
                  Баланс
                </Button>
                <Button
                  onClick={() => {
                    setAsset("sol");
                    setTransferAmount("0.001");
                    setTargetWalletPubkey("");
                    setTransferResult(null);
                    setIsTransferOpen(true);
                  }}
                >
                  Перевести
                </Button>
              </div>
            )}
          </div>

          {adminWallet ? (
            <div className="rounded-md border px-3 py-2">
              <p className="text-sm font-medium">Адрес</p>
              <code className="mt-1 block break-all text-xs md:text-sm">{adminWallet.pubkey}</code>
            </div>
          ) : (
            <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">Кошелек админа не создан.</div>
          )}

          {balanceData ? (
            <div className="rounded-md border px-3 py-2">
              <p className="text-sm">
                <span className="text-muted-foreground">SOL:</span>{" "}
                <span className="font-medium">{balanceData.sol}</span>
              </p>
              {balanceData.tokens.map((token) => (
                <p key={token.pubkey} className="text-sm">
                  <span className="text-muted-foreground">{token.symbol}:</span>{" "}
                  <span className="font-medium">{token.amount}</span>
                </p>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-3 rounded-md border p-3">
          <div>
            <p className="text-sm font-medium">Зачислить SOL</p>
            <p className="text-xs text-muted-foreground">Зачислить SOL на кошельки.</p>
          </div>
          <div className="rounded-md border px-3 py-2">
            <p className="text-sm">
              <span className="text-muted-foreground">Кошельки:</span>{" "}
              <span className="font-medium">{solTopUpWalletsCount}</span>
            </p>
            <div className="mt-1 flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Сумма пополнения:</span>
              <select
                value={solTopUpAmount}
                onChange={(event) => {
                  const next = event.currentTarget.value === "0.001" ? "0.001" : "0.002";
                  setSolTopUpAmount(next);
                }}
                className="flex h-8 rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs"
              >
                <option value="0.001">0.001 SOL</option>
                <option value="0.002">0.002 SOL</option>
              </select>
            </div>
            <p className="mt-1 text-sm">
              <span className="text-muted-foreground">Требуется SOL:</span>{" "}
              <span className="font-medium">{requiredSolForTopUp.toFixed(3)} SOL</span>
            </p>
            <p className="mt-1 text-sm">
              <span className="text-muted-foreground">Статус:</span>{" "}
              <span
                className={cn(
                  "font-medium",
                  !hasSolTopUpWallets
                    ? "text-muted-foreground"
                    : hasEnoughSolForTopUp
                      ? "text-emerald-800"
                      : "text-red-800"
                )}
              >
                {!hasSolTopUpWallets ? "Пусто" : hasEnoughSolForTopUp ? "Достаточно" : "Не достаточно"}
              </span>
            </p>
          </div>
          <div className="flex items-center justify-between gap-2">
            {solTopUpNote ? <p className="text-xs text-muted-foreground">{solTopUpNote}</p> : <span />}
            <Button
              disabled={!hasSolTopUpWallets || solTopUpRunning}
              onClick={() => {
                if (!hasSolTopUpWallets) {
                  setSolTopUpNote("Нет кошельков для зачисления.");
                  return;
                }
                if (!adminWallet) {
                  setSolTopUpNote("Сначала создай кошелек админа.");
                  return;
                }
                setSolTopUpNote(null);
                setSolTopUpConfirmOpen(true);
              }}
            >
              Зачислить
            </Button>
          </div>
        </div>

        <Dialog open={solTopUpConfirmOpen} onOpenChange={setSolTopUpConfirmOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Подтверждение</DialogTitle>
              <DialogDescription>
                Вы уверены? С кошелька админа спишется примерно {requiredSolForTopUp.toFixed(3)} SOL.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSolTopUpConfirmOpen(false)}>
                Отмена
              </Button>
              <Button onClick={() => void startSolTopUp()}>
                Да, зачислить
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={solTopUpProgressOpen} onOpenChange={(open) => {
          if (!solTopUpRunning) {
            setSolTopUpProgressOpen(open);
          }
        }}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Зачисление SOL</DialogTitle>
              <DialogDescription>
                {solTopUpRunning ? "Выполняется по одному кошельку с паузой 1 сек." : "Операция завершена."}
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-80 overflow-auto rounded-md border bg-muted/20 p-3">
              {solTopUpLogs.length === 0 ? (
                <p className="text-sm text-muted-foreground">Лог пуст.</p>
              ) : (
                <div className="space-y-1">
                  {solTopUpLogs.map((line, index) => (
                    <p key={`${index}-${line}`} className="font-mono text-xs">
                      {line}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={solTopUpRunning}
                onClick={() => setSolTopUpProgressOpen(false)}
              >
                Закрыть
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <div className="space-y-3 rounded-md border p-3">
          <div>
            <p className="text-sm font-medium">Зачислить {customTokenSymbol}</p>
            <p className="text-xs text-muted-foreground">Зачислить {customTokenSymbol} на кошельки.</p>
          </div>
          <div className="rounded-md border px-3 py-2">
            <p className="text-sm">
              <span className="text-muted-foreground">Кошельки:</span>{" "}
              <span className="font-medium">{tokenTopUpWalletsCount}</span>
            </p>
            <div className="mt-1 flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Сумма пополнения:</span>
              <Input
                type="number"
                min={0}
                step="0.000001"
                value={tokenTopUpAmount}
                onChange={(event) => setTokenTopUpAmount(event.currentTarget.value)}
                className="h-8 w-36"
              />
              <span className="font-medium">{customTokenSymbol}</span>
            </div>
            <p className="mt-1 text-sm">
              <span className="text-muted-foreground">Требуется {customTokenSymbol}:</span>{" "}
              <span className="font-medium">{requiredTokenForTopUp.toFixed(6)}</span>
            </p>
            <p className="mt-1 text-sm">
              <span className="text-muted-foreground">Статус:</span>{" "}
              <span
                className={cn(
                  "font-medium",
                  !hasTokenTopUpWallets || !hasValidTokenTopUpAmount
                    ? "text-muted-foreground"
                    : hasEnoughTokenForTopUp
                      ? "text-emerald-800"
                      : "text-red-800"
                )}
              >
                {!hasTokenTopUpWallets
                  ? "Пусто"
                  : !hasValidTokenTopUpAmount
                    ? "Укажи сумму"
                    : hasEnoughTokenForTopUp
                      ? "Достаточно"
                      : "Не достаточно"}
              </span>
            </p>
          </div>
          <div className="flex items-center justify-between gap-2">
            {tokenTopUpNote ? <p className="text-xs text-muted-foreground">{tokenTopUpNote}</p> : <span />}
            <Button
              disabled={!hasTokenTopUpWallets || !hasValidTokenTopUpAmount || tokenTopUpRunning}
              onClick={() => {
                if (!hasTokenTopUpWallets) {
                  setTokenTopUpNote("Нет кошельков для зачисления.");
                  return;
                }
                if (!hasValidTokenTopUpAmount) {
                  setTokenTopUpNote("Укажи корректную сумму.");
                  return;
                }
                if (!adminWallet) {
                  setTokenTopUpNote("Сначала создай кошелек админа.");
                  return;
                }
                setTokenTopUpNote(null);
                setTokenTopUpConfirmOpen(true);
              }}
            >
              Зачислить
            </Button>
          </div>
        </div>

        <Dialog open={tokenTopUpConfirmOpen} onOpenChange={setTokenTopUpConfirmOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Подтверждение</DialogTitle>
              <DialogDescription>
                Вы уверены? С кошелька админа спишется примерно {requiredTokenForTopUp.toFixed(6)} {customTokenSymbol}.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setTokenTopUpConfirmOpen(false)}>
                Отмена
              </Button>
              <Button onClick={() => void startTokenTopUp()}>
                Да, зачислить
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={tokenTopUpProgressOpen} onOpenChange={(open) => {
          if (!tokenTopUpRunning) {
            setTokenTopUpProgressOpen(open);
          }
        }}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Зачисление {customTokenSymbol}</DialogTitle>
              <DialogDescription>
                {tokenTopUpRunning ? "Выполняется по одному кошельку с паузой 1 сек." : "Операция завершена."}
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-80 overflow-auto rounded-md border bg-muted/20 p-3">
              {tokenTopUpLogs.length === 0 ? (
                <p className="text-sm text-muted-foreground">Лог пуст.</p>
              ) : (
                <div className="space-y-1">
                  {tokenTopUpLogs.map((line, index) => (
                    <p key={`${index}-${line}`} className="font-mono text-xs">
                      {line}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={tokenTopUpRunning}
                onClick={() => setTokenTopUpProgressOpen(false)}
              >
                Закрыть
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={isTransferOpen}
          onOpenChange={(open) => {
            setIsTransferOpen(open);
            if (!open) {
              setTransferResult(null);
            }
          }}
        >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Перевести</DialogTitle>
            <DialogDescription>
                Укажи адрес кошелька, актив и сумму для перевода из кошелька админа.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
                <Label htmlFor="transfer-wallet-pubkey">Адрес кошелька</Label>
                <Input
                  id="transfer-wallet-pubkey"
                  value={targetWalletPubkey}
                  onChange={(event) => setTargetWalletPubkey(event.currentTarget.value)}
                  placeholder="Вставь Solana адрес"
                />
            </div>
              <div className="space-y-2">
                <Label htmlFor="transfer-asset">Что переводим</Label>
                <select
                  id="transfer-asset"
                  value={asset}
                  onChange={(event) => {
                    const nextAsset = event.currentTarget.value as "sol" | "token";
                    setAsset(nextAsset);
                    setTransferAmount(nextAsset === "sol" ? "0.001" : "1");
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                >
                  <option value="sol">SOL</option>
                  <option value="token">{transferTokenLabel}</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transfer-amount">Сумма</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="transfer-amount"
                    type="number"
                    min={0}
                    step={asset === "sol" ? "0.000001" : "0.000001"}
                    value={transferAmount}
                    onChange={(event) => setTransferAmount(event.currentTarget.value)}
                  />
                  {asset === "sol" ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={applyTransferAllSol}
                      disabled={!balanceData}
                    >
                      Все
                    </Button>
                  ) : null}
                </div>
                {asset === "sol" ? (
                  <p className="text-xs text-muted-foreground">
                    Кнопка `Все` подставляет сумму за вычетом резерва {TRANSFER_SOL_RESERVE} SOL.
                  </p>
                ) : null}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsTransferOpen(false)} disabled={transferLoading}>
                Отмена
              </Button>
              <Button onClick={() => void submitTransfer()} disabled={transferLoading}>
                {transferLoading ? "Выполняем..." : "Выполнить"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={transferResultOpen} onOpenChange={setTransferResultOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{transferResult?.success ? "Успешно" : "Ошибка"}</DialogTitle>
              <DialogDescription>Результат выполнения перевода.</DialogDescription>
            </DialogHeader>
            <div
              className={cn(
                "rounded-md border px-3 py-2 text-sm",
                transferResult?.success
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              )}
            >
              <p>{transferResult?.message ?? "Нет ответа"}</p>
              {transferResult?.signature ? (
                <p className="mt-1 break-all text-xs">{transferResult.signature}</p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                onClick={() => {
                  setTransferResultOpen(false);
                }}
              >
                ОК
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={balanceOpen} onOpenChange={setBalanceOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Баланс кошелька</DialogTitle>
              <DialogDescription>SOL и токены из таблицы token.</DialogDescription>
            </DialogHeader>
            {balanceData ? (
              <div className="space-y-3">
                <div className="rounded-md border px-3 py-2">
                  <p className="text-sm">
                    <span className="text-muted-foreground">SOL:</span>{" "}
                    <span className="font-medium">{balanceData.sol}</span>
                  </p>
                </div>
                <div className="rounded-md border px-3 py-2">
                  {balanceData.tokens.length === 0 ? (
                    <p className="text-sm text-muted-foreground">В таблице token пока нет записей</p>
                  ) : (
                    <div className="space-y-1">
                      {balanceData.tokens.map((token) => (
                        <p key={token.pubkey} className="text-sm">
                          <span className="text-muted-foreground">{token.symbol}:</span>{" "}
                          <span className="font-medium">{token.amount}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">Нет данных баланса</div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setBalanceOpen(false)}>
                Закрыть
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

function LogsPage() {
  const [items, setItems] = useState<LogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [liveStatus, setLiveStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [botEnabled, setBotEnabled] = useState(false);
  const [botSaving, setBotSaving] = useState(false);
  const [botError, setBotError] = useState<string | null>(null);
  const pageRef = useRef(1);

  const load = async (nextPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(apiUrl(`/api/logs?page=${nextPage}&limit=${PAGE_SIZE}`));
      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
      }
      const payload = (await response.json()) as LogsResponse;
      setItems(payload.items ?? []);
      setPage(payload.page ?? nextPage);
      setTotalPages(payload.totalPages ?? 1);
    } catch {
      setError("Не удалось загрузить историю операций.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(1);
  }, []);

  useEffect(() => {
    const loadBotStatus = async () => {
      setBotError(null);
      try {
        const response = await apiFetch(apiUrl("/api/settings"));
        if (!response.ok) {
          throw new Error(`Settings request failed: ${response.status}`);
        }
        const payload = (await response.json()) as SettingsResponse;
        setBotEnabled(payload.status === "on");
      } catch {
        setBotError("Не удалось загрузить статус бота.");
      }
    };

    void loadBotStatus();
  }, []);

  const updateBotStatus = async (checked: boolean) => {
    setBotSaving(true);
    setBotError(null);

    try {
      const currentResponse = await apiFetch(apiUrl("/api/settings"));
      if (!currentResponse.ok) {
        throw new Error(`Settings request failed: ${currentResponse.status}`);
      }
      const current = (await currentResponse.json()) as SettingsResponse;

      const saveResponse = await apiFetch(apiUrl("/api/settings"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: checked ? "on" : "off",
          timeSec: current.timeSec,
          minAmount: current.minAmount,
          maxAmount: current.maxAmount
        })
      });

      if (!saveResponse.ok) {
        throw new Error(`Settings save failed: ${saveResponse.status}`);
      }

      setBotEnabled(checked);
    } catch {
      setBotError("Не удалось обновить статус бота.");
    } finally {
      setBotSaving(false);
    }
  };

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      setLiveStatus("connecting");
      socket = new WebSocket(wsUrl("/ws/logs"));

      socket.onopen = () => {
        setLiveStatus("connected");
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as { type?: string };
          if (payload.type === "logs:init" || payload.type === "logs:update") {
            void load(pageRef.current);
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onerror = () => {
        socket?.close();
      };

      socket.onclose = () => {
        setLiveStatus("disconnected");
        if (!stopped) {
          reconnectTimer = window.setTimeout(() => {
            connect();
          }, 3000);
        }
      };
    };

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      socket?.close();
    };
  }, []);

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Таблица прогресса</CardTitle>
            <CardDescription>
              Список операций :{" "}
              {liveStatus === "connected" ? "Online" : liveStatus === "connecting" ? "подключаемся..." : "отключено"}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 rounded-md border px-3 py-1.5">
            <span className="text-sm text-muted-foreground">
              {botSaving ? "Сохраняем..." : botEnabled ? "Вкл" : "Выкл"}
            </span>
            <Switch
              checked={botEnabled}
              onCheckedChange={(checked) => {
                void updateBotStatus(checked);
              }}
              disabled={botSaving}
              aria-label="Тумблер бота"
            />
          </div>
        </div>
        {botError ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {botError}
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">Загрузка...</div>
        ) : null}
        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[220px]">Дата</TableHead>
                <TableHead className="w-[120px]">Сумма</TableHead>
                <TableHead>TXID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 && !loading ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground">
                    Нет операций.
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{formatDate(item.createdAt)}</TableCell>
                    <TableCell>{item.amount}</TableCell>
                    <TableCell>
                      <a
                        href={`https://solscan.io/tx/${item.txid}`}
                        target="_blank"
                        rel="noreferrer"
                        className="break-all text-primary underline-offset-4 hover:underline"
                      >
                        {item.txid}
                      </a>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">
            Страница {page} из {Math.max(1, totalPages)}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={loading || page <= 1}
              onClick={() => void load(page - 1)}
            >
              Назад
            </Button>
            {buildPageItems(page, Math.max(1, totalPages)).map((item, index) =>
              item === "dots" ? (
                <span key={`logs-dots-${index}`} className="px-1 text-muted-foreground">
                  ...
                </span>
              ) : (
                <Button
                  key={`logs-page-${item}`}
                  variant={item === page ? "default" : "outline"}
                  disabled={loading}
                  onClick={() => void load(item)}
                >
                  {item}
                </Button>
              )
            )}
            <Button
              variant="outline"
              disabled={loading || page >= totalPages}
              onClick={() => void load(page + 1)}
            >
              Вперед
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function LoginPage({ onSuccess }: { onSuccess: (user: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await apiFetch(apiUrl("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        setError("Неверный email или пароль");
        return;
      }

      const user = (await response.json()) as User;
      onSuccess(user);
    } catch {
      setError("Не удалось подключиться к API");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/30 p-4">
      <div className="absolute right-4 top-4">
        <LanguageSelector />
      </div>
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader>
          <CardTitle>Вход в usdtx</CardTitle>
          <CardDescription>Авторизация для работы с кошельками.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.currentTarget.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Пароль</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
                required
              />
            </div>
            {error ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            ) : null}
            <Button className="w-full" type="submit" disabled={loading}>
              {loading ? "Входим..." : "Войти"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

function AppShell({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [workingCount, setWorkingCount] = useState<number | null>(null);
  const [newWalletsCount, setNewWalletsCount] = useState<number | null>(null);
  const [noTokenCount, setNoTokenCount] = useState<number | null>(null);
  const [noSolCount, setNoSolCount] = useState<number | null>(null);

  useEffect(() => {
    let stopped = false;

    const loadNewWalletsCount = async () => {
      try {
        const [workingResponse, newResponse, noTokenResponse, noSolResponse] = await Promise.all([
          apiFetch(apiUrl("/api/wallets?filter=working")),
          apiFetch(apiUrl("/api/wallets?filter=new")),
          apiFetch(apiUrl("/api/wallets?filter=no-token")),
          apiFetch(apiUrl("/api/wallets?filter=no-sol"))
        ]);

        if (workingResponse.ok) {
          const payload = (await workingResponse.json()) as { items?: Wallet[] };
          if (!stopped) {
            setWorkingCount(payload.items?.length ?? 0);
          }
        }

        if (newResponse.ok) {
          const payload = (await newResponse.json()) as { items?: Wallet[] };
          if (!stopped) {
            setNewWalletsCount(payload.items?.length ?? 0);
          }
        }

        if (noTokenResponse.ok) {
          const payload = (await noTokenResponse.json()) as { items?: Wallet[] };
          if (!stopped) {
            setNoTokenCount(payload.items?.length ?? 0);
          }
        }

        if (noSolResponse.ok) {
          const payload = (await noSolResponse.json()) as { items?: Wallet[] };
          if (!stopped) {
            setNoSolCount(payload.items?.length ?? 0);
          }
        }
      } catch {
        // keep last value
      }
    };

    void loadNewWalletsCount();
    const timer = window.setInterval(() => {
      void loadNewWalletsCount();
    }, 5000);

    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  const navItems = useMemo(
    () => [
      { to: "/", label: "Главная" },
      { to: "/working", label: workingCount === null ? "Рабочие" : `Рабочие (${workingCount})` },
      {
        to: "/new-wallets",
        label: newWalletsCount === null ? "Новые" : `Новые (${newWalletsCount})`
      },
      { to: "/no-token", label: noTokenCount === null ? "Нет Токена" : `Нет Токена (${noTokenCount})` },
      { to: "/no-sol", label: noSolCount === null ? "Нет SOL" : `Нет SOL (${noSolCount})` },
      { to: "/transfer", label: "Переводы" },
      { to: "/settings", label: "Настройки" },
    ],
    [workingCount, newWalletsCount, noTokenCount, noSolCount],
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <header className="border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <span className="mr-2 text-lg font-semibold tracking-tight">usdtx</span>
          <LanguageSelector />
          <nav className="flex flex-wrap items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  cn(
                    "rounded-md px-3 py-1.5 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground",
                    isActive && "bg-muted text-foreground",
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="text-sm text-muted-foreground">{user.email}</span>
            <Button variant="outline" size="sm" onClick={() => setLogoutConfirmOpen(true)}>
              Выйти
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6">
        <Routes>
          <Route path="/" element={<LogsPage />} />
          <Route
            path="/working"
            element={
              <WalletsPage
                title="Рабочие кошельки"
                filter="working"
                subtitle="Список кошельков с балансами."
                compactView
                alignCenter
                actionButtons={[
                  { label: "Баланс", variant: "outline" },
                  { label: "Снять", variant: "outline" },
                  { label: "Удалить", variant: "destructive" },
                ]}
              />
            }
          />
          <Route path="/logs" element={<Navigate to="/" replace />} />
          <Route
            path="/new-wallets"
            element={
              <WalletsPage
                title="Новые кошельки"
                subtitle="Кошельки которые еще не пополнены."
                filter="new"
                showGenerateButton
                showCountInTitle
                compactView
                alignCenter
                actionButtons={[
                  { label: "Баланс", variant: "outline" },
                  { label: "Снять", variant: "outline" },
                  { label: "Удалить", variant: "destructive" },
                ]}
              />
            }
          />
          <Route
            path="/no-sol"
            element={
              <WalletsPage
                title="Нет SOL"
                subtitle="Кошельки на которых кончился SOL."
                filter="no-sol"
                compactView
                alignCenter
                topUpMode="sol-only"
                actionButtons={[
                  { label: "Баланс", variant: "outline" },
                  { label: "Снять", variant: "outline" },
                  { label: "Удалить", variant: "destructive" },
                ]}
              />
            }
          />
          <Route
            path="/no-token"
            element={
              <WalletsPage
                title="Нет Токена"
                subtitle="Кошельки на которых нет токена."
                filter="no-token"
                compactView
                alignCenter
                topUpMode="token-only"
                actionButtons={[
                  { label: "Баланс", variant: "outline" },
                  { label: "Снять", variant: "outline" },
                  { label: "Удалить", variant: "destructive" },
                ]}
              />
            }
          />
          <Route path="/transfer" element={<TransferPage />} />
          <Route path="/tests" element={<Navigate to="/transfer" replace />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <Dialog open={logoutConfirmOpen} onOpenChange={setLogoutConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Подтверждение выхода</DialogTitle>
            <DialogDescription>Вы уверены, что хотите выйти из аккаунта?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLogoutConfirmOpen(false)}>
              Отмена
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setLogoutConfirmOpen(false);
                onLogout();
              }}
            >
              Выйти
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AppContent() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const response = await apiFetch(apiUrl("/api/auth/me"));
        if (!response.ok) return;
        const sessionUser = (await response.json()) as User;
        setUser(sessionUser);
      } catch {
        // The login form is shown when API is unavailable or the session expired.
      }
    };
    void restoreSession();
  }, []);

  const login = (nextUser: User) => {
    setUser(nextUser);
  };

  const logout = async () => {
    try {
      await apiFetch(apiUrl("/api/auth/logout"), { method: "POST" });
    } finally {
      setUser(null);
    }
  };

  return (
    <BrowserRouter>
      {user ? <AppShell user={user} onLogout={logout} /> : <LoginPage onSuccess={login} />}
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}
