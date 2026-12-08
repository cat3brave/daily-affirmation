import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./AffirmationSection", () => ({
  default: ({ resultStatus }: { resultStatus: string | null }) => <section aria-label="今日の言葉" data-source={resultStatus ?? "none"} />,
}));
vi.mock("./FavoriteAffirmationsList", () => ({
  default: () => <section aria-label="お気に入りの言葉" />,
}));
import HomeTab from "./HomeTab";

afterEach(cleanup);

function renderHomeTab(onRecordGoodThings = vi.fn()) {
  render(
    <HomeTab
      affirmationEnabled
      onRecordGoodThings={onRecordGoodThings}
      isLoading={false}
      text=""
      affirmationResultStatus={null}
      affirmationAuthError=""
      affirmationRateLimitError=""
      handleClick={vi.fn()}
      handleFavoriteAffirmation={vi.fn()}
      handleRemoveFavoriteAffirmation={vi.fn()}
      isFavoriteDisabled={false}
      favoriteAffirmations={[]}
      favoriteError=""
      favoriteLoadError=""
      isReloadingFavorites={false}
      reloadFavoriteAffirmations={vi.fn()}
    />,
  );
}

describe("HomeTab", () => {
  it("穏やかな補足付きの入口から記録へ進める", () => {
    const onRecordGoodThings = vi.fn();
    renderHomeTab(onRecordGoodThings);
    const entry = screen.getByRole("button", { name: "よかったことを記録する" });
    expect(entry).toHaveAccessibleDescription("1つでも大丈夫。今日の小さなことを残せます");
    fireEvent.click(entry);
    expect(onRecordGoodThings).toHaveBeenCalledOnce();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
  it("主要な子セクションだけを表示する", () => {
    renderHomeTab();

    expect(screen.getByRole("region", { name: "今日の言葉" })).toHaveAttribute("data-source", "none");
    expect(
      screen.getByRole("region", { name: "お気に入りの言葉" }),
    ).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: /失敗しちゃった/ })).not.toBeInTheDocument();
  });
});
