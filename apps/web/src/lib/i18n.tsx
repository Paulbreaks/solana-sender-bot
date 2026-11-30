import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";

export type Locale = "en" | "ru";

type LanguageContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
};

const LANGUAGE_STORAGE_KEY = "token-activity-bot-language";

const translations: Record<string, string> = {
  "Не удалось загрузить кошельки": "Failed to load wallets",
  "Не удалось загрузить статус бота.": "Failed to load bot status.",
  "Не удалось обновить статус бота.": "Failed to update bot status.",
  "Не удалось создать кошельки": "Failed to create wallets",
  "Выбери хотя бы один пункт пополнения.": "Select at least one top-up option.",
  "Не удалось обновить статус пополнения.": "Failed to update top-up status.",
  "Не удалось удалить кошелек.": "Failed to delete wallet.",
  "Не удалось загрузить баланс.": "Failed to load balance.",
  "Не удалось подготовить данные для перевода.": "Failed to prepare transfer data.",
  "Сначала создай кошелек админа в настройках.": "Create an admin wallet in Settings first.",
  "Сумма должна быть больше 0.": "Amount must be greater than 0.",
  "Не удалось выполнить перевод.": "Transfer failed.",
  "Создать кошельки": "Create wallets",
  "Обновить": "Refresh",
  "Сохраняем...": "Saving...",
  "Вкл": "On",
  "Выкл": "Off",
  "Тумблер бота": "Bot toggle",
  "Данные берутся из таблицы wallets.": "Data is read from the wallets table.",
  "Укажи количество кошельков от 1 до 300. По умолчанию 100.": "Choose between 1 and 300 wallets. The default is 100.",
  "Количество": "Count",
  "Отмена": "Cancel",
  "Создаем...": "Creating...",
  "Создать": "Create",
  "Пополнить кошелек": "Top up wallet",
  "Отправь SOL на адрес ниже.": "Send SOL to the address below.",
  "Отправь токен на адрес ниже.": "Send the token to the address below.",
  "Отправь средства на адрес ниже.": "Send funds to the address below.",
  "Адрес кошелька": "Wallet address",
  "Скопировать адрес": "Copy address",
  "Скопировано": "Copied",
  "SOL - Пополнено": "SOL funded",
  "Токен - Пополнено": "Token funded",
  "Пополнено!": "Funded!",
  "Удалить кошелек": "Delete wallet",
  "Это действие необратимо. Кошелек будет удален из базы.": "This action cannot be undone. The wallet will be removed from the database.",
  "Кошелек": "Wallet",
  "Удаляем...": "Deleting...",
  "Удалить": "Delete",
  "Баланс кошелька": "Wallet balance",
  "SOL и наши токены.": "SOL and configured tokens.",
  "Загрузка баланса...": "Loading balance...",
  "В таблице token пока нет записей": "The token table has no entries yet",
  "Закрыть": "Close",
  "Перевод админу": "Withdraw to admin",
  "Снять средства с рабочего кошелька на кошелек админа.": "Move funds from this wallet to the admin wallet.",
  "Что переводим": "Asset",
  "Кошелек админа": "Admin wallet",
  "Кошелек админа не создан": "Admin wallet has not been created",
  "Сумма": "Amount",
  "Все": "All",
  "При переводе `Все` оставляем резерв": "When withdrawing all, reserve",
  "на комиссию.": "for fees.",
  "Загружаем баланс кошелька...": "Loading wallet balance...",
  "Выполняем...": "Processing...",
  "Снять": "Withdraw",
  "Адрес": "Address",
  "Создан": "Created",
  "Действия": "Actions",
  "Загрузка...": "Loading...",
  "Нет кошельков": "No wallets",
  "Баланс": "Balance",
  "Страница": "Page",
  "из": "of",
  "Назад": "Previous",
  "Вперед": "Next",
  "Не удалось загрузить настройки и токены.": "Failed to load settings and tokens.",
  "должен быть целым числом >= 1.": "must be an integer >= 1.",
  "и": "and",
  "должны быть целыми числами >= 0.": "must be integers >= 0.",
  "должен быть больше или равен": "must be greater than or equal to",
  "Настройки сохранены.": "Settings saved.",
  "Не удалось сохранить настройки.": "Failed to save settings.",
  "Разрешен только один токен.": "Only one token is allowed.",
  "Заполни все поля токенов корректно.": "Complete all token fields correctly.",
  "Pubkey токенов должны быть уникальными.": "Token public keys must be unique.",
  "Не удалось сохранить токены.": "Failed to save tokens.",
  "Токены сохранены.": "Tokens saved.",
  "Кошелек админа создан.": "Admin wallet created.",
  "Кошелек админа удален.": "Admin wallet deleted.",
  "Не удалось удалить кошелек админа.": "Failed to delete admin wallet.",
  "Не удалось загрузить баланс кошелька админа.": "Failed to load admin wallet balance.",
  "Токен удален.": "Token deleted.",
  "Настройки": "Settings",
  "Параметры бота.": "Bot parameters.",
  "Выключатель": "Toggle",
  "Включен": "Enabled",
  "Выключен": "Disabled",
  "Статус бота": "Bot status",
  "Интервал (сек)": "Interval (sec)",
  "Мин. сумма": "Min. amount",
  "Макс. сумма": "Max. amount",
  "Сохранить": "Save",
  "Кошелек с которого пополняются балансы.": "Wallet used to fund balances.",
  "Скопировать адрес кошелька админа": "Copy admin wallet address",
  "Кошелек админа не создан.": "Admin wallet has not been created.",
  "Кастомный токен": "Custom token",
  "Адрес смартконтракта и символ.": "Mint address and symbol.",
  "Добавить токен": "Add token",
  "Действие": "Action",
  "Нет токенов": "No tokens",
  "Сохранить токены": "Save tokens",
  "Удалить токен": "Delete token",
  "Подтверди удаление токена из формы настроек.": "Confirm removal of this token from Settings.",
  "Подтверди удаление кошелька админа.": "Confirm removal of the admin wallet.",
  "SOL и токены из таблицы token.": "SOL and tokens from the token table.",
  "Токен": "Token",
  "Не удалось загрузить данные для переводов.": "Failed to load transfer data.",
  "Нет кошельков для зачисления.": "No wallets available to fund.",
  "Укажи корректную сумму.": "Enter a valid amount.",
  "Не удалось создать кошелек админа.": "Failed to create admin wallet.",
  "Укажи корректный адрес кошелька.": "Enter a valid wallet address.",
  "Укажи корректную сумму больше 0.": "Enter a valid amount greater than 0.",
  "Переводы и зачисления": "Transfers and funding",
  "Переводы из кошелька админа": "Transfers from the admin wallet",
  "Свободный перевод": "Manual transfer",
  "Перевод из админского кошелька.": "Transfer from the admin wallet.",
  "Перевести": "Transfer",
  "Зачислить SOL": "Fund SOL",
  "Зачислить SOL на кошельки.": "Fund wallets with SOL.",
  "Кошельки:": "Wallets:",
  "Сумма пополнения:": "Funding amount:",
  "Требуется SOL:": "Required SOL:",
  "Статус:": "Status:",
  "Пусто": "Empty",
  "Достаточно": "Sufficient",
  "Не достаточно": "Insufficient",
  "Зачислить": "Fund",
  "Подтверждение": "Confirmation",
  "Да, зачислить": "Yes, fund",
  "Зачисление SOL": "SOL funding",
  "Выполняется по одному кошельку с паузой 1 сек.": "Processing one wallet at a time with a 1-second delay.",
  "Операция завершена.": "Operation complete.",
  "Лог пуст.": "The log is empty.",
  "Укажи сумму": "Enter an amount",
  "Зачисление": "Funding",
  "Укажи адрес кошелька, актив и сумму для перевода из кошелька админа.": "Enter a wallet address, asset, and amount to transfer from the admin wallet.",
  "Вставь Solana адрес": "Paste a Solana address",
  "Кнопка `Все` подставляет сумму за вычетом резерва": "The All button uses the balance minus a reserve of",
  "Выполнить": "Send",
  "Успешно": "Success",
  "Ошибка": "Error",
  "Результат выполнения перевода.": "Transfer result.",
  "Нет ответа": "No response",
  "Не удалось загрузить историю операций.": "Failed to load transaction history.",
  "Таблица прогресса": "Activity log",
  "Список операций": "Transaction list",
  "подключаемся...": "connecting...",
  "отключено": "disconnected",
  "Дата": "Date",
  "Нет операций.": "No transactions.",
  "Неверный email или пароль": "Invalid email or password",
  "Не удалось подключиться к API": "Unable to connect to the API",
  "Вход в usdtx": "Sign in",
  "Авторизация для работы с кошельками.": "Sign in to manage wallets.",
  "Пароль": "Password",
  "Входим...": "Signing in...",
  "Войти": "Sign in",
  "Главная": "Home",
  "Рабочие": "Working",
  "Новые": "New",
  "Нет Токена": "No token",
  "Нет SOL": "No SOL",
  "Переводы": "Transfers",
  "Выйти": "Sign out",
  "Рабочие кошельки": "Working wallets",
  "Список кошельков с балансами.": "Wallets with balances.",
  "Новые кошельки": "New wallets",
  "Кошельки которые еще не пополнены.": "Wallets that have not been funded yet.",
  "Кошельки на которых кончился SOL.": "Wallets with no SOL remaining.",
  "Кошельки на которых нет токена.": "Wallets with no token remaining.",
  "Подтверждение выхода": "Confirm sign out",
  "Вы уверены, что хотите выйти из аккаунта?": "Are you sure you want to sign out?"
};

function translate(source: string, locale: Locale): string {
  if (locale === "ru") return source;
  const exact = translations[source];
  if (exact) return exact;

  return source
    .replace(/^Страница (\d+) из (\d+)$/, "Page $1 of $2")
    .replace(/^Рабочие \((\d+)\)$/, "Working ($1)")
    .replace(/^Новые \((\d+)\)$/, "New ($1)")
    .replace(/^Нет Токена \((\d+)\)$/, "No token ($1)")
    .replace(/^Нет SOL \((\d+)\)$/, "No SOL ($1)")
    .replace(/^Старт зачисления SOL\. Кошельков: (\d+)\.$/, "SOL funding started. Wallets: $1.")
    .replace(/^Зачисление завершено\.$/, "Funding complete.");
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function useDomTranslations(locale: Locale) {
  const textSources = useRef(new WeakMap<Text, string>());
  const attributeSources = useRef(new WeakMap<Element, Map<string, string>>());

  useLayoutEffect(() => {
    const applyText = (node: Text) => {
      const source = textSources.current.get(node) ?? node.nodeValue ?? "";
      textSources.current.set(node, source);
      const leading = source.match(/^\s*/)?.[0] ?? "";
      const trailing = source.match(/\s*$/)?.[0] ?? "";
      const content = source.trim();
      if (content) node.nodeValue = `${leading}${translate(content, locale)}${trailing}`;
    };

    const applyElement = (element: Element) => {
      for (const attribute of ["aria-label", "placeholder", "title"]) {
        const value = element.getAttribute(attribute);
        if (!value) continue;
        const sources = attributeSources.current.get(element) ?? new Map<string, string>();
        attributeSources.current.set(element, sources);
        const source = sources.get(attribute) ?? value;
        sources.set(attribute, source);
        element.setAttribute(attribute, translate(source, locale));
      }
    };

    const applyTree = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) applyText(root as Text);
      if (root.nodeType === Node.ELEMENT_NODE) applyElement(root as Element);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let current: Node | null = walker.nextNode();
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) applyText(current as Text);
        if (current.nodeType === Node.ELEMENT_NODE) applyElement(current as Element);
        current = walker.nextNode();
      }
    };

    applyTree(document.body);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") applyText(record.target as Text);
        for (const node of record.addedNodes) applyTree(node);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.documentElement.lang = locale;
    return () => observer.disconnect();
  }, [locale]);
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() => {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === "ru" ? "ru" : "en";
  });
  useDomTranslations(locale);

  const value = useMemo(
    () => ({
      locale,
      setLocale: (nextLocale: Locale) => {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLocale);
        setLocale(nextLocale);
      }
    }),
    [locale]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside LanguageProvider");
  return value;
}
