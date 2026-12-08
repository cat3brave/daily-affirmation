import type { ComponentProps } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GeminiActionResult } from "../actions";

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};
type MotionDivProps = ComponentProps<"div"> & {
  animate?: unknown;
  exit?: unknown;
  initial?: unknown;
  transition?: unknown;
  variants?: unknown;
};

const translatorMocks = vi.hoisted(() => {
  const translateHarshVoice = vi.fn<(text: string) => Promise<GeminiActionResult>>();

  return {
    translateHarshVoice,
  };
});

vi.mock("../actions", () => ({
  translateHarshVoice: translatorMocks.translateHarshVoice,
}));

vi.mock("framer-motion", () => ({
  motion: {
    div: (props: MotionDivProps) => {
      const { animate, children, exit, initial, transition, variants, ...divProps } =
        props;
      void animate;
      void exit;
      void initial;
      void transition;
      void variants;

      return <div {...divProps}>{children}</div>;
    },
  },
}));

import GentleTranslatorCard from "./GentleTranslatorCard";

const FALLBACK_MESSAGE =
  "ひとつの出来事だけで、自分のすべてを決めなくてもいいですね。";

function createDeferred<T>(): Deferred<T> {
  let resolve: Deferred<T>["resolve"] | undefined;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });

  if (!resolve) {
    throw new Error("Deferred promise was not initialized.");
  }

  return { promise, resolve };
}

function getTextbox() {
  return screen.getByLabelText("優しい言葉に翻訳したい自分への厳しい声");
}

function getTranslateButton() {
  return screen.getByRole("button");
}

beforeEach(() => {
  translatorMocks.translateHarshVoice.mockReset();
  translatorMocks.translateHarshVoice.mockResolvedValue({
    status: "success",
    text: "事実と気持ちを分けて見られていますね。",
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("GentleTranslatorCard", () => {
  it("定型文運用では待機中と結果に定型文の案内を表示する", async () => {
    const pending = createDeferred<GeminiActionResult>();
    translatorMocks.translateHarshVoice.mockReturnValueOnce(pending.promise);
    const { rerender } = render(<GentleTranslatorCard translationEnabled={false} />);
    const textbox = screen.getByRole("textbox", { name: "自分に向けた厳しい言葉" });
    expect(textbox).toHaveAccessibleDescription("0 / 300文字");
    expect(textbox).toHaveAttribute("aria-describedby", "gentle-translator-character-count");
    expect(getTranslateButton()).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByText(/あらかじめ用意した言葉を表示します/)).not.toBeInTheDocument();
    expect(screen.queryByText(/現在は定型文で運用しています/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Google Gemini APIへ送信/)).not.toBeInTheDocument();

    fireEvent.change(textbox, { target: { value: "少し失敗した" } });
    fireEvent.click(screen.getByRole("button", { name: "用意した言葉を表示する" }));
    expect(screen.getByRole("status")).toHaveTextContent("用意した言葉を表示しています…");

    await act(async () => {
      pending.resolve({ status: "fallback", text: FALLBACK_MESSAGE });
      await pending.promise;
    });
    expect(screen.getByRole("status")).toHaveTextContent("用意した言葉");
    expect(screen.getByRole("status")).toHaveTextContent(FALLBACK_MESSAGE);
    expect(screen.queryByText(/AIの応答を取得/)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(textbox).toHaveValue("少し失敗した");
    expect(translatorMocks.translateHarshVoice).toHaveBeenCalledExactlyOnceWith("少し失敗した");

    rerender(<GentleTranslatorCard translationEnabled key="ai-enabled" />);
    expect(getTextbox()).toHaveAccessibleDescription(/Google Gemini APIへ送信されます/);
    expect(screen.getByRole("button", { name: /優しい言葉に翻訳する/ })).toBeVisible();
  });

  it("textareaに案内と文字数を関連付け、翻訳操作をbuttonとして扱う", () => {
    render(<GentleTranslatorCard translationEnabled />);

    const textbox = getTextbox();
    const guidance = screen.getByText(/入力した文章はGoogle Gemini API/);
    const characterCount = screen.getByText("0 / 300文字");

    expect(textbox).toHaveAttribute(
      "aria-describedby",
      `${guidance.id} ${characterCount.id}`,
    );
    expect(getTranslateButton()).toHaveAttribute("type", "button");
  });

  it("空文字・空白だけではボタンがdisabledで通信しない", () => {
    render(<GentleTranslatorCard translationEnabled />);

    expect(getTranslateButton()).toBeDisabled();

    fireEvent.change(getTextbox(), { target: { value: "   " } });
    fireEvent.click(getTranslateButton());

    expect(getTranslateButton()).toBeDisabled();
    expect(translatorMocks.translateHarshVoice).not.toHaveBeenCalled();
  });

  it("入力文字数とmaxLength=300を確認する", () => {
    render(<GentleTranslatorCard translationEnabled />);

    const textbox = getTextbox();

    expect(textbox).toHaveAttribute("maxLength", "300");
    expect(screen.getByText("0 / 300文字")).toBeInTheDocument();

    fireEvent.change(textbox, { target: { value: "厳しい声" } });

    expect(screen.getByText("4 / 300文字")).toBeInTheDocument();
  });

  it("成功時にtranslateHarshVoiceへ入力を渡し結果をstatus表示する", async () => {
    translatorMocks.translateHarshVoice.mockResolvedValue({
      status: "success",
      text: "少し距離を置いて見られていますね。",
    });
    render(<GentleTranslatorCard translationEnabled />);

    fireEvent.change(getTextbox(), { target: { value: "  私はだめだ  " } });
    fireEvent.click(getTranslateButton());

    expect(translatorMocks.translateHarshVoice).toHaveBeenCalledWith(
      "  私はだめだ  ",
    );
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("少し距離を置いて見られていますね。"));
  });

  it("翻訳中は処理を通知し、入力を無効にして以前の結果を消す", async () => {
    translatorMocks.translateHarshVoice.mockResolvedValueOnce({ status: "success", text: "前の翻訳です。" });
    render(<GentleTranslatorCard translationEnabled />);

    fireEvent.change(getTextbox(), { target: { value: "最初の声" } });
    fireEvent.click(getTranslateButton());

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("前の翻訳です。"));

    const translateDeferred = createDeferred<GeminiActionResult>();
    translatorMocks.translateHarshVoice.mockReturnValueOnce(
      translateDeferred.promise,
    );
    fireEvent.change(getTextbox(), { target: { value: "次の声" } });
    expect(screen.queryByText("前の翻訳です。")).not.toBeInTheDocument();
    fireEvent.click(getTranslateButton());

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "翻訳中..." })).toHaveAttribute("aria-disabled", "true");
    });
    expect(getTextbox()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("入力した文章を翻訳しています…");

    await act(async () => {
      translateDeferred.resolve({ status: "success", text: "次の翻訳です。" });
      await translateDeferred.promise;
    });

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("次の翻訳です。"));
    expect(getTextbox()).toBeEnabled();
    expect(screen.getByRole("button")).toBeEnabled();
  });

  it("認証切れでは入力を維持してalertとログインリンクを表示する", async () => {
    translatorMocks.translateHarshVoice.mockResolvedValueOnce({
      status: "auth_required",
      message: "ログイン状態を確認できませんでした。ログインし直してください。",
    });
    render(<GentleTranslatorCard translationEnabled />);

    fireEvent.change(getTextbox(), { target: { value: "消さない入力" } });
    fireEvent.click(getTranslateButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("ログインし直してください");
    expect(screen.getByRole("link", { name: "ログイン画面へ" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(getTextbox()).toHaveValue("消さない入力");
    expect(getTextbox()).toBeEnabled();
    expect(getTranslateButton()).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("利用制限では入力を保持して通知し再試行できる", async () => {
    translatorMocks.translateHarshVoice
      .mockResolvedValueOnce({
        status: "rate_limited",
        message:
          "利用が集中しています。少し時間をおいてから、もう一度お試しください。",
      })
      .mockResolvedValueOnce({ status: "success", text: "再試行できました。" });
    render(<GentleTranslatorCard translationEnabled />);

    fireEvent.change(getTextbox(), { target: { value: "保持する入力" } });
    fireEvent.click(getTranslateButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("もう一度お試しください");
    expect(getTextbox()).toHaveValue("保持する入力");
    expect(getTextbox()).toBeEnabled();
    expect(getTranslateButton()).toBeEnabled();

    fireEvent.click(getTranslateButton());

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("再試行できました。"));
    expect(translatorMocks.translateHarshVoice).toHaveBeenCalledTimes(2);
  });

  it("古いエラーを新しい成功時に残さない", async () => {
    translatorMocks.translateHarshVoice
      .mockResolvedValueOnce({ status: "invalid_input", message: "入力内容を確認してください。" })
      .mockResolvedValueOnce({ status: "success", text: "新しい翻訳です。" });
    render(<GentleTranslatorCard translationEnabled />);

    fireEvent.change(getTextbox(), { target: { value: "一回目" } });
    fireEvent.click(getTranslateButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    fireEvent.change(getTextbox(), { target: { value: "二回目" } });
    fireEvent.click(getTranslateButton());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("新しい翻訳です。"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("throw時に詳細をログへ出さず定型文を表示し再操作可能に戻る", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const error = new Error("translate failed");
    translatorMocks.translateHarshVoice.mockRejectedValueOnce(error);
    render(<GentleTranslatorCard translationEnabled />);

    let clickError: unknown;
    try {
      fireEvent.change(getTextbox(), { target: { value: "つらい声" } });
      fireEvent.click(getTranslateButton());
    } catch (caughtError) {
      clickError = caughtError;
    }

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(FALLBACK_MESSAGE));
    expect(screen.getByRole("status")).toHaveTextContent("AIの応答を取得できなかったため、用意した言葉を表示しています。");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(clickError).toBeUndefined();
    expect(consoleError).not.toHaveBeenCalled();
    expect(getTextbox()).toBeEnabled();
    expect(screen.getByRole("button")).toBeEnabled();
  });

  it("同一タイミングの連続操作でもtranslateHarshVoiceを1回だけ呼ぶ", async () => {
    const translateDeferred = createDeferred<GeminiActionResult>();
    translatorMocks.translateHarshVoice.mockReturnValue(translateDeferred.promise);
    render(<GentleTranslatorCard translationEnabled />);

    fireEvent.change(getTextbox(), { target: { value: "同時に押す声" } });
    fireEvent.click(getTranslateButton());
    fireEvent.click(getTranslateButton());

    expect(translatorMocks.translateHarshVoice).toHaveBeenCalledTimes(1);

    await act(async () => {
      translateDeferred.resolve({ status: "success", text: "一度だけ翻訳しました。" });
      await translateDeferred.promise;
    });

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("一度だけ翻訳しました。"));
  });
});

it("時間切れではalertと既存フォールバックを表示し入力を保持して再試行できる", async () => {
  translatorMocks.translateHarshVoice.mockResolvedValueOnce({
    status: "timed_out", message: "AIの応答が時間切れになりました。少し時間をおいて、もう一度お試しください。",
    text: "ひとつの出来事だけで、自分のすべてを決めなくてもいいですね。",
  });
  render(<GentleTranslatorCard translationEnabled />);
  fireEvent.change(getTextbox(), { target: { value: "保持する入力" } });
  fireEvent.click(getTranslateButton());
  expect(await screen.findByRole("alert")).toHaveTextContent("AIの応答が時間切れになりました。少し時間をおいて、もう一度お試しください。");
  expect(screen.getByRole("status")).toHaveTextContent("ひとつの出来事だけで、自分のすべてを決めなくてもいいですね。");
  expect(getTextbox()).toHaveValue("保持する入力");
  expect(getTextbox()).toBeEnabled();
  expect(getTranslateButton()).toBeEnabled();
  const retry = createDeferred<GeminiActionResult>();
  translatorMocks.translateHarshVoice.mockReturnValueOnce(retry.promise);
  fireEvent.click(getTranslateButton());
  fireEvent.click(getTranslateButton());
  expect(translatorMocks.translateHarshVoice).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("入力した文章を翻訳しています…");
  expect(getTextbox()).toBeDisabled();
  await act(async () => { retry.resolve({ status: "success", text: "再試行成功" }); });
  expect(screen.getByRole("status")).toHaveTextContent("再試行成功");
  expect(getTextbox()).toBeEnabled();
  expect(getTranslateButton()).toBeEnabled();
});

it.each(["usage_limited", "usage_unavailable"] as const)("%s後も入力を保持し再操作でalertを消す", async (status) => {
  const failure: GeminiActionResult = status === "usage_limited"
    ? { status, reason: "daily_limit", retryAt: "2026-10-18T15:00:00Z", message: "本日の利用上限。2026/10/19 00:00:00（日本時間）" }
    : { status, message: "利用状況を確認できませんでした。" };
  translatorMocks.translateHarshVoice.mockResolvedValueOnce(failure);
  render(<GentleTranslatorCard translationEnabled />);
  fireEvent.change(getTextbox(), { target: { value: "保持する入力" } });
  fireEvent.click(getTranslateButton());
  expect(await screen.findByRole("alert")).toHaveTextContent(failure.message);
  expect(getTextbox()).toHaveValue("保持する入力");
  expect(getTextbox()).toBeEnabled();
  expect(getTranslateButton()).toBeEnabled();
  fireEvent.click(getTranslateButton());
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("事実と気持ちを分けて見られていますね。"));
});


it.each(["success", "fallback", "timed_out"] as const)("%sの表示元を区別し再操作で消す", async (status) => {
  translatorMocks.translateHarshVoice.mockResolvedValueOnce(
    status === "timed_out" ? { status, text: "同じ文章", message: "時間切れ案内" } : { status, text: "同じ文章" },
  );
  render(<GentleTranslatorCard translationEnabled />);
  fireEvent.change(getTextbox(), { target: { value: "入力" } });
  fireEvent.click(getTranslateButton());
  const label = status === "success" ? "AIによる提案（見方の一例）" : "用意した言葉";
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(label));
  const output = screen.getByRole("status");
  expect(output).not.toHaveTextContent(status === "success" ? "用意した言葉" : "AIによる提案");
  if (status === "fallback") expect(output).toHaveTextContent("入力はそのままです。もう一度翻訳できます。");
  const next = createDeferred<GeminiActionResult>();
  translatorMocks.translateHarshVoice.mockReturnValueOnce(next.promise);
  fireEvent.click(getTranslateButton());
  expect(screen.getByRole("status")).toHaveTextContent("入力した文章を翻訳しています…");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await act(async () => next.resolve({ status: "auth_required", message: "認証の案内" }));
  expect(screen.getByRole("alert")).toHaveTextContent("認証の案内");
  expect(screen.getByRole("link", { name: "ログイン画面へ" })).toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
