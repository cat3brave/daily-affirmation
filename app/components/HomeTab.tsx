import type { AffirmationResultStatus } from "../actions";
import AffirmationSection from "./AffirmationSection";
import FavoriteAffirmationsList from "./FavoriteAffirmationsList";
import FlowerGardenSection from "./FlowerGardenSection";

// 親（page.tsx）から受け取るデータの型を定義します
type HomeTabProps = {
  onRecordGoodThings: () => void;
  affirmationEnabled: boolean;
  isLoading: boolean;
  text: string;
  affirmationResultStatus: AffirmationResultStatus | null;
  affirmationAuthError: string;
  affirmationRateLimitError: string;
  affirmationTimeoutError?: string;
  affirmationUsageError?: string;
  handleClick: () => void;
  handleFavoriteAffirmation: () => void;
  handleRemoveFavoriteAffirmation: (affirmation: string) => void;
  isFavoriteDisabled: boolean;
  favoriteAffirmations: string[];
  favoriteError: string;
  favoriteLoadError: string;
  isReloadingFavorites: boolean;
  reloadFavoriteAffirmations: () => void;
  totalBlooms: number;
  growth: number;
  currentFlower: string;
  isBloomSaving: boolean;
  flowerError: string;
  flowerLoadError: string;
  isReloadingBlooms: boolean;
  reloadBlooms: () => void;
  handleWalk: () => void | Promise<void>;
  setShowTada: (value: boolean) => void;
};

export default function HomeTab({
  onRecordGoodThings,
  affirmationEnabled,
  isLoading,
  text,
  affirmationResultStatus,
  affirmationAuthError,
  affirmationRateLimitError,
  affirmationTimeoutError,
  affirmationUsageError,
  handleClick,
  handleFavoriteAffirmation,
  handleRemoveFavoriteAffirmation,
  isFavoriteDisabled,
  favoriteAffirmations,
  favoriteError,
  favoriteLoadError,
  isReloadingFavorites,
  reloadFavoriteAffirmations,
  totalBlooms,
  growth,
  currentFlower,
  isBloomSaving,
  flowerError,
  flowerLoadError,
  isReloadingBlooms,
  reloadBlooms,
  handleWalk,
  setShowTada,
}: HomeTabProps) {
  return (
    <div className="w-full flex flex-col items-center">
      <div className="w-full mb-6 text-center">
        <button type="button" onClick={onRecordGoodThings}
          aria-describedby="good-things-entry-description"
          className="w-full min-h-12 rounded-xl bg-pink-800 px-1 py-1.5 text-base font-bold text-white hover:bg-pink-900">
          よかったことを記録する
        </button>
        <p id="good-things-entry-description" className="mt-1 text-xs text-sky-700">
          1つでも大丈夫。今日の小さなことを残せます
        </p>
      </div>
      <AffirmationSection
        affirmationEnabled={affirmationEnabled}
        isLoading={isLoading}
        text={text}
        resultStatus={affirmationResultStatus}
        authError={affirmationAuthError}
        rateLimitError={affirmationRateLimitError}
        timeoutError={affirmationTimeoutError}
        usageError={affirmationUsageError}
        handleClick={handleClick}
        handleFavoriteAffirmation={handleFavoriteAffirmation}
        isFavoriteDisabled={isFavoriteDisabled}
      />

      <FavoriteAffirmationsList
        favoriteAffirmations={favoriteAffirmations}
        favoriteError={favoriteError}
        favoriteLoadError={favoriteLoadError}
        isReloading={isReloadingFavorites}
        onReload={reloadFavoriteAffirmations}
        handleRemoveFavoriteAffirmation={handleRemoveFavoriteAffirmation}
      />

      <FlowerGardenSection
        totalBlooms={totalBlooms}
        growth={growth}
        currentFlower={currentFlower}
        isBloomSaving={isBloomSaving}
        flowerError={flowerError}
        flowerLoadError={flowerLoadError}
        isReloadingBlooms={isReloadingBlooms}
        reloadBlooms={reloadBlooms}
        handleWalk={handleWalk}
      />

      {/* 5. 失敗の告白ボタン */}
      <div className="mt-8 mb-4">
        <button
          type="button"
          onClick={() => setShowTada(true)}
          className="inline-flex min-h-6 items-center text-sm text-sky-500/60 hover:text-sky-500 transition-colors decoration-sky-300/50 underline underline-offset-4"
        >
          今日、ちょっと失敗しちゃった...
        </button>
      </div>
    </div>
  );
}
