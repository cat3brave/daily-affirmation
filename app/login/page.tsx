"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Image from "next/image";
import { createSupabaseBrowserClient } from "../lib/supabaseClient";
import { useRouter } from "next/navigation";
import Link from "next/link";

const LOGIN_FAILURE_MESSAGE =
  "ログインに失敗しました。メールアドレスとパスワードを確認してください。";
const GOOGLE_LOGIN_FAILURE_MESSAGE =
  "Googleログインに失敗しました。もう一度お試しください。";
const AUTH_MESSAGE_ID = "auth-message";
type InvalidField = "email" | "password" | null;
type ErrorFocusTarget = "email" | "password" | "summary";

const subscribeToInitialLocation = () => () => {};
const clientLocation = () => window.location.search;
const serverLocation = () => "";

function getLoginNotice(search: string) {
  const params = new URLSearchParams(search);
  if (params.get("accountDeleted") === "1") return "アカウントの削除が完了しました。";
  if (params.get("logoutCleanupIncomplete") === "1") {
    return "ログアウトしました。このブラウザーに一部の保存データが残っている可能性があります。";
  }
  return "";
}

export default function LoginPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const authInFlightRef = useRef(false);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const initialLocation = useSyncExternalStore(subscribeToInitialLocation, clientLocation, serverLocation);
  const displayedMessage = message ?? getLoginNotice(initialLocation);
  const [invalidField, setInvalidField] = useState<InvalidField>(null);
  const [messageType, setMessageType] = useState<"success" | "error">(
    "success",
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorFocusRequest, setErrorFocusRequest] = useState<{
    target: ErrorFocusTarget;
    sequence: number;
  } | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!errorFocusRequest) return;

    const targets = {
      email: emailInputRef,
      password: passwordInputRef,
      summary: errorSummaryRef,
    };
    targets[errorFocusRequest.target].current?.focus();
  }, [errorFocusRequest]);

  const requestErrorFocus = (target: ErrorFocusTarget) => {
    setErrorFocusRequest((current) => ({
      target,
      sequence: (current?.sequence ?? 0) + 1,
    }));
  };

  const clearError = () => {
    if (messageType !== "error") return;
    setMessage("");
    setInvalidField(null);
  };
  // 入力チェック
  const validateEmailAndPassword = () => {
    if (!email.trim()) {
      setMessageType("error");
      setInvalidField("email");
      setMessage("メールアドレスを入力してください。");
      requestErrorFocus("email");
      return false;
    }

    if (!password.trim()) {
      setMessageType("error");
      setInvalidField("password");
      setMessage("パスワードを入力してください。");
      requestErrorFocus("password");
      return false;
    }

    setInvalidField(null);
    setMessage("");
    return true;
  };
  // ログインの処理
  const handleLogin = async () => {
    if (authInFlightRef.current) return;
    if (!validateEmailAndPassword()) return;

    authInFlightRef.current = true;
    setIsLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setMessageType("error");
        setInvalidField(null);
        setMessage(LOGIN_FAILURE_MESSAGE);
        requestErrorFocus("summary");
      } else {
        setInvalidField(null);
        setMessage("");
        router.push("/dashboard");
      }
    } catch (error) {
      console.error("ログイン中に想定外のエラー:", error);
      setMessageType("error");
      setInvalidField(null);
      setMessage(LOGIN_FAILURE_MESSAGE);
      requestErrorFocus("summary");
    } finally {
      authInFlightRef.current = false;
      setIsLoading(false);
    }
  };
  // Googleログインの処理
  const handleGoogleLogin = async () => {
    if (authInFlightRef.current) return;

    authInFlightRef.current = true;
    setIsLoading(true);

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) {
        console.error("Googleログインエラー:", error.message);
        setMessageType("error");
        setInvalidField(null);
        setMessage(GOOGLE_LOGIN_FAILURE_MESSAGE);
        requestErrorFocus("summary");
        authInFlightRef.current = false;
        setIsLoading(false);
      }
    } catch (error) {
      console.error("Googleログインエラー:", error);
      setMessageType("error");
      setInvalidField(null);
      setMessage(GOOGLE_LOGIN_FAILURE_MESSAGE);
      requestErrorFocus("summary");
      authInFlightRef.current = false;
      setIsLoading(false);
    }
  };

  // フォーム送信の処理
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    await handleLogin();
  };

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex flex-col items-center justify-center min-h-screen bg-pink-50 p-4"
    >
      <div className="bg-white p-8 rounded-[2rem] shadow-sm w-full max-w-md">
        <h1 className="text-2xl font-bold text-pink-600 mb-2 text-center">
          おかえりなさい🌷
        </h1>

        <p className="text-sm text-pink-700 text-center leading-relaxed mb-6">
          登録済みのメールアドレス、
          <br />
          またはGoogleアカウントでログインできます。
          <br />
          新規登録は受け付けていません。
        </p>
        <form onSubmit={handleSubmit} aria-busy={isLoading}>
          {isLoading && (
            <p role="status" aria-live="polite" className="sr-only">
              認証処理中です。
            </p>
          )}

          {displayedMessage && (
            <div
              id={AUTH_MESSAGE_ID}
              ref={errorSummaryRef}
              role={messageType === "success" ? "status" : "alert"}
              tabIndex={
                messageType === "error" && invalidField === null ? -1 : undefined
              }
              className={`mb-4 rounded-xl px-4 py-3 text-sm leading-relaxed ${
                messageType === "success"
                  ? "bg-green-50 text-green-700 border border-green-100"
                  : "bg-red-50 text-red-700 border border-red-100"
              }`}
            >
              {displayedMessage}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isLoading}
            className="mb-6 w-full flex items-center justify-center gap-2 bg-white border border-gray-300 text-gray-700 py-3 rounded-xl font-bold hover:bg-gray-50 transition-all shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Image
              src="/google-g.svg"
              alt=""
              aria-hidden="true"
              width={20}
              height={20}
              className="w-5 h-5"
            />
            {isLoading ? "送信中..." : "Googleでログイン"}
          </button>

          <div className="mb-4">
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-bold text-pink-600"
            >
              メールアドレス
            </label>
            <input
              id="email"
              ref={emailInputRef}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="メールアドレス"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearError();
              }}
              disabled={isLoading}
              aria-invalid={invalidField === "email" ? "true" : undefined}
              aria-describedby={
                invalidField === "email" ? AUTH_MESSAGE_ID : undefined
              }
              className="w-full p-3 border border-pink-100 rounded-xl text-slate-700 placeholder:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-200 disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>

          <div className="mb-6">
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-bold text-pink-600"
            >
              パスワード
            </label>
            <input
              id="password"
              ref={passwordInputRef}
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="パスワード"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearError();
              }}
              disabled={isLoading}
              aria-invalid={invalidField === "password" ? "true" : undefined}
              aria-describedby={
                invalidField === "password" ? AUTH_MESSAGE_ID : undefined
              }
              className="w-full p-3 border border-pink-100 rounded-xl text-slate-700 placeholder:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-200 disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>

          <div className="flex flex-col gap-3">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-pink-700 text-white py-3 rounded-full font-bold hover:bg-pink-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? "送信中..." : "ログイン"}
            </button>
          </div>
        </form>
        <p className="mt-4 text-center text-sm">
          {isLoading ? (
            <span aria-disabled="true" className="text-pink-700 opacity-60">パスワードを忘れた方</span>
          ) : (
            <Link href="/forgot-password" className="inline-block rounded p-2 text-pink-700 underline underline-offset-2">パスワードを忘れた方</Link>
          )}
        </p>
        <p className="mt-6 text-center text-sm">
          <Link
            href="/privacy"
            className="rounded text-pink-700 underline underline-offset-2"
          >
            プライバシーとデータについて
          </Link>
        </p>
      </div>
    </main>
  );
}
