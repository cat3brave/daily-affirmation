import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PrivacyPage from "./page";

describe("PrivacyPage", () => {
  it("実装に沿った保存先、AI送信、操作と移動先を表示する", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("プライバシーとデータ");
    expect(screen.getByText(/ToDoの本文、完了状態/)).toBeInTheDocument();
    expect(screen.getByText(/認証されたユーザーIDに結び付けて保存しています/)).toHaveTextContent("画面でできる操作は、下の「現在利用できる操作」をご覧ください。");
    expect(screen.getByText(/localStorageへ、ユーザー別/)).toHaveTextContent("未保存の下書き");
    expect(screen.getByText(/ログアウトが成功した後/)).toHaveTextContent("現在のユーザーのキャッシュと下書きだけ");
    expect(screen.getByText(/ログアウトが成功した後/)).toHaveTextContent("このブラウザーにデータが残ることがあります");
    expect(screen.getByText(/ログアウト後、ブラウザー内のデータを消去できなかった場合/)).toHaveTextContent("ログイン画面");
    expect(screen.getByText(/アファメーション生成にGemini API/)).toHaveTextContent("機微な情報は翻訳欄へ入力しない");
    expect(screen.getByText(/AIを使う運用時に/)).toHaveTextContent("定型文で運用している間は、用意した言葉を表示します。");
    expect(screen.getByText("現在、画面からデータを書き出す操作は利用できません。")).toBeInTheDocument();
    expect(screen.queryByText(/JSONでエクスポートできます/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ログイン画面へ" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "ダッシュボードへ" })).toHaveAttribute("href", "/dashboard");
  });
});
