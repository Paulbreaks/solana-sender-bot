import { useEffect, useMemo, useState, type FormEvent } from "react";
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

type User = {
  id: number;
  email: string;
};

type Wallet = {
  id: number;
  pubkey: string;
  encryptedPrivatekey: string;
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

type WalletFilter = "working" | "new" | "no-sol" | "no-token";

const USER_STORAGE_KEY = "usdtx_user";
const PAGE_SIZE = 100;
const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  `${window.location.protocol}//${window.location.hostname}:38127`;

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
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

function WalletsPage({
  title,
  filter,
  subtitle,
  showGenerateButton = false,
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
  compactView?: boolean;
  showRefresh?: boolean;
  alignCenter?: boolean;
  actionButtons?: Array<{
    label: string;
    variant?: "default" | "outline" | "destructive";
  }>;
  topUpMode?: "both" | "sol-only" | "token-only";
}) {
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

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(apiUrl(`/api/wallets?filter=${filter}`));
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
    if (!showGenerateButton) return;

    const loadBotStatus = async () => {
      setBotError(null);
      try {
        const response = await fetch(apiUrl("/api/settings"));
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
  }, [showGenerateButton]);

  const updateBotStatus = async (checked: boolean) => {
    setBotSaving(true);
    setBotError(null);

    try {
      const currentResponse = await fetch(apiUrl("/api/settings"));
      if (!currentResponse.ok) {
        throw new Error(`Settings request failed: ${currentResponse.status}`);
      }
      const current = (await currentResponse.json()) as SettingsResponse;

      const saveResponse = await fetch(apiUrl("/api/settings"), {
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
      const response = await fetch(apiUrl("/api/wallets/generate"), {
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
      const response = await fetch(apiUrl("/api/wallets/top-up"), {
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
      const response = await fetch(apiUrl(`/api/wallets/${deleteWallet.id}`), {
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
      const response = await fetch(apiUrl(`/api/wallets/${wallet.id}/balance`));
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

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>{title}</CardTitle>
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
        {showGenerateButton ? (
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
        {!showGenerateButton && !subtitle ? (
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
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Назад
              </Button>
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
          fetch(apiUrl("/api/settings")),
          fetch(apiUrl("/api/settings/tokens")),
          fetch(apiUrl("/api/settings/admin-wallet")),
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
      const response = await fetch(apiUrl("/api/settings"), {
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
      const response = await fetch(apiUrl("/api/settings/tokens"), {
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
      const response = await fetch(apiUrl("/api/settings/admin-wallet"), {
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
      const response = await fetch(apiUrl(`/api/settings/admin-wallet/${adminWallet.id}`), {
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
      const response = await fetch(apiUrl(`/api/settings/admin-wallet/${adminWallet.id}/balance`));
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
                <Label htmlFor="settings-time-sec">time_sec</Label>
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
                <Label htmlFor="settings-min-amount">min_amount</Label>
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
                <Label htmlFor="settings-max-amount">max_amount</Label>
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
                  <p className="text-xs text-muted-foreground">Основной рабочий кошелек администратора.</p>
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
                  <p className="text-sm font-medium">Наш токен</p>
                  <p className="text-xs text-muted-foreground">Детали кастомного токена.</p>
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

function TestsPage() {
  const [adminWallet, setAdminWallet] = useState<AdminWalletItem | null>(null);
  const [balanceData, setBalanceData] = useState<WalletBalanceResponse | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [targetWalletId, setTargetWalletId] = useState("");
  const [asset, setAsset] = useState<"sol" | "token">("sol");
  const [transferAmount, setTransferAmount] = useState("0.001");
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferResult, setTransferResult] = useState<TransferResponse | null>(null);
  const [transferResultOpen, setTransferResultOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [adminWalletResponse, walletsResponse] = await Promise.all([
        fetch(apiUrl("/api/settings/admin-wallet")),
        fetch(apiUrl("/api/wallets?filter=working")),
      ]);

      if (!adminWalletResponse.ok || !walletsResponse.ok) {
        throw new Error("Load failed");
      }

      const adminWalletPayload = (await adminWalletResponse.json()) as { item: AdminWalletItem | null };
      const walletsPayload = (await walletsResponse.json()) as { items: Wallet[] };
      const nextAdminWallet = adminWalletPayload.item ?? null;
      const nextWallets = walletsPayload.items ?? [];

      setAdminWallet(nextAdminWallet);
      setWallets(nextWallets);

      if (nextWallets.length > 0) {
        setTargetWalletId(String(nextWallets[0].id));
      }

      if (nextAdminWallet) {
        const balanceResponse = await fetch(apiUrl(`/api/settings/admin-wallet/${nextAdminWallet.id}/balance`));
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
      setError("Не удалось загрузить данные для тестов.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const createAdminWallet = async () => {
    setWorking(true);
    setError(null);
    try {
      const response = await fetch(apiUrl("/api/settings/admin-wallet"), { method: "POST" });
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

  const deleteAdminWallet = async () => {
    if (!adminWallet) return;
    setWorking(true);
    setError(null);
    try {
      const response = await fetch(apiUrl(`/api/settings/admin-wallet/${adminWallet.id}`), {
        method: "DELETE"
      });
      if (!response.ok) {
        throw new Error("Delete failed");
      }
      setDeleteOpen(false);
      await load();
    } catch {
      setError("Не удалось удалить кошелек админа.");
    } finally {
      setWorking(false);
    }
  };

  const submitTransfer = async () => {
    const walletId = Number.parseInt(targetWalletId, 10);
    const amount = Number.parseFloat(transferAmount);

    const showTransferResult = (result: TransferResponse) => {
      setTransferResult(result);
      setIsTransferOpen(false);
      setTransferResultOpen(true);
    };

    if (!Number.isFinite(walletId) || walletId < 1) {
      showTransferResult({
        success: false,
        message: "Укажи корректный ID кошелька.",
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
      const response = await fetch(apiUrl("/api/settings/tests/transfer"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletId,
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

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle>Тесты</CardTitle>
        <CardDescription>Тестовые действия для SDK эндпоинтов.</CardDescription>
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
              <p className="text-sm font-medium">Кошелек админа</p>
              <p className="text-xs text-muted-foreground">Перевод SOL или токена в выбранный рабочий кошелек.</p>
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
                    setTransferResult(null);
                    setIsTransferOpen(true);
                  }}
                >
                  Перевести
                </Button>
                <Button variant="destructive" onClick={() => setDeleteOpen(true)} disabled={working}>
                  Удалить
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
                Выбери кошелек по ID и актив для перевода из кошелька админа.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="transfer-wallet-id">ID кошелька</Label>
                <Input
                  id="transfer-wallet-id"
                  type="number"
                  min={1}
                  value={targetWalletId}
                  onChange={(event) => setTargetWalletId(event.currentTarget.value)}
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
                  <option value="token">Кастомный токен</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transfer-amount">Сумма</Label>
                <Input
                  id="transfer-amount"
                  type="number"
                  min={0}
                  step={asset === "sol" ? "0.000001" : "0.000001"}
                  value={transferAmount}
                  onChange={(event) => setTransferAmount(event.currentTarget.value)}
                />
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

        <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Удалить кошелек админа</DialogTitle>
              <DialogDescription>Подтверди удаление кошелька админа.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={working}>
                Отмена
              </Button>
              <Button variant="destructive" onClick={() => void deleteAdminWallet()} disabled={working}>
                {working ? "Удаляем..." : "Удалить"}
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

function LoginPage({ onSuccess }: { onSuccess: (user: User) => void }) {
  const [email, setEmail] = useState("admin@usdtx.local");
  const [password, setPassword] = useState("demo12345");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(apiUrl("/api/auth/login"), {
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
  const navItems = useMemo(
    () => [
      { to: "/", label: "Главная" },
      { to: "/new-wallets", label: "Новые" },
      { to: "/no-sol", label: "Нет SOL" },
      { to: "/no-token", label: "Нет Токена" },
      { to: "/tests", label: "Тесты" },
      { to: "/settings", label: "Настройки" },
    ],
    [],
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <header className="border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <span className="mr-2 text-lg font-semibold tracking-tight">usdtx</span>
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
            <Button variant="outline" size="sm" onClick={onLogout}>
              Выйти
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6">
        <Routes>
          <Route
            path="/"
            element={
              <WalletsPage
                title="Рабочие кошельки"
                filter="working"
                subtitle="список кошельков которые в работе."
                showGenerateButton
                compactView
                alignCenter
                actionButtons={[
                  { label: "Пополнить", variant: "default" },
                  { label: "Баланс", variant: "outline" },
                  { label: "Удалить", variant: "destructive" },
                ]}
              />
            }
          />
          <Route
            path="/new-wallets"
            element={
              <WalletsPage
                title="Новые кошельки"
                subtitle="Кошельки которые еще не пополнены."
                filter="new"
                compactView
                alignCenter
                actionButtons={[
                  { label: "Пополнить", variant: "default" },
                  { label: "Баланс", variant: "outline" },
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
                  { label: "Пополнить", variant: "default" },
                  { label: "Баланс", variant: "outline" },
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
                subtitle="Кошельки на которых кончился токен."
                filter="no-token"
                compactView
                alignCenter
                topUpMode="token-only"
                actionButtons={[
                  { label: "Пополнить", variant: "default" },
                  { label: "Баланс", variant: "outline" },
                  { label: "Удалить", variant: "destructive" },
                ]}
              />
            }
          />
          <Route path="/tests" element={<TestsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as User;
      if (parsed?.id && parsed?.email) {
        setUser(parsed);
      }
    } catch {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  }, []);

  const login = (nextUser: User) => {
    setUser(nextUser);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(USER_STORAGE_KEY);
  };

  return (
    <BrowserRouter>
      {user ? <AppShell user={user} onLogout={logout} /> : <LoginPage onSuccess={login} />}
    </BrowserRouter>
  );
}
