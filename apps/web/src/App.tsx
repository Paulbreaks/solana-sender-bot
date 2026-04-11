import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BrowserRouter, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type WalletFilter = "working" | "new" | "no-sol" | "no-token";

const USER_STORAGE_KEY = "usdtx_user";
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
  return date.toLocaleString();
}

function WalletsPage({
  title,
  filter,
  showGenerateButton = false,
}: {
  title: string;
  filter: WalletFilter;
  showGenerateButton?: boolean;
}) {
  const [items, setItems] = useState<Wallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    void load();
  }, [filter]);

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{title}</CardTitle>
          <div className="flex gap-2">
            {showGenerateButton ? (
              <Button
                onClick={() => {
                  window.alert("Логику генерации добавим на следующем шаге.");
                }}
              >
                Сгенерировать кошельки
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => void load()}>
              Обновить
            </Button>
          </div>
        </div>
        <CardDescription>Данные берутся из таблицы wallets.</CardDescription>
        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Pubkey</TableHead>
                <TableHead>empty_sol</TableHead>
                <TableHead>empty_token</TableHead>
                <TableHead>created_at</TableHead>
                <TableHead>updated_at</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    Загрузка...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    Нет кошельков
                  </TableCell>
                </TableRow>
              ) : (
                items.map((wallet) => (
                  <TableRow key={wallet.id}>
                    <TableCell>{wallet.id}</TableCell>
                    <TableCell className="font-mono text-xs md:text-sm">{wallet.pubkey}</TableCell>
                    <TableCell>{String(wallet.emptySol)}</TableCell>
                    <TableCell>{String(wallet.emptyToken)}</TableCell>
                    <TableCell>{formatDate(wallet.createdAt)}</TableCell>
                    <TableCell>{formatDate(wallet.updatedAt)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function SettingsPage() {
  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle>Настройки</CardTitle>
        <CardDescription>Заглушка. Параметры добавим после согласования логики.</CardDescription>
      </CardHeader>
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
                title="Рабочие кошельки (empty_sol=false и empty_token=false)"
                filter="working"
                showGenerateButton
              />
            }
          />
          <Route
            path="/new-wallets"
            element={<WalletsPage title="Новые кошельки (updated_at = none)" filter="new" />}
          />
          <Route
            path="/no-sol"
            element={<WalletsPage title="Нет SOL (empty_sol = true)" filter="no-sol" />}
          />
          <Route
            path="/no-token"
            element={<WalletsPage title="Нет Токена (empty_token = true)" filter="no-token" />}
          />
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
