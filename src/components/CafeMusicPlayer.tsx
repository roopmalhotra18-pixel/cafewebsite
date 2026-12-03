import { useEffect, useState } from 'react';
import { Music, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { cafeAudioEngine, SOFT_BACKGROUND_SONG } from '../utils/cafeAudioEngine';

export function CafeMusicPlayer() {
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.42);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    return () => {
      cafeAudioEngine.pause();
    };
  }, []);

  const handleTogglePlay = async () => {
    if (playing) {
      cafeAudioEngine.pause();
      setPlaying(false);
    } else {
      await cafeAudioEngine.play();
      setPlaying(true);
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    setMuted(nextVol === 0);
    cafeAudioEngine.setVolume(nextVol);
  };

  const handleToggleMute = () => {
    if (muted) {
      const restored = volume > 0 ? volume : 0.42;
      setMuted(false);
      setVolume(restored);
      cafeAudioEngine.setVolume(restored);
    } else {
      setMuted(true);
      cafeAudioEngine.setVolume(0);
    }
  };

  return (
    <div
      className="flex flex-wrap items-center gap-2.5 text-xs text-[#4a5343] dark:text-[#c5cbbd]"
      aria-label="Soft background song player"
    >
      <button
        type="button"
        onClick={handleTogglePlay}
        className={`px-3.5 py-1.5 rounded-full border flex items-center gap-1.5 font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          playing
            ? 'bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] border-[#465a24] dark:border-[#9cb36b]'
            : 'bg-white dark:bg-[#191d16] border-[#465a24]/25 dark:border-[#9cb36b]/28 text-[#1f2419] dark:text-[#f7f8f3] hover:border-[#465a24] dark:hover:border-[#9cb36b]'
        }`}
      >
        {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
        <span>{playing ? 'Playing Soft Song' : 'Soft Background Song'}</span>
      </button>

      <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#6f7866] dark:text-[#939b8a]">
        <Music className="w-3 h-3 text-[#465a24] dark:text-[#9cb36b] shrink-0" />
        <span className="whitespace-nowrap">{SOFT_BACKGROUND_SONG.title}</span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={muted ? 'Unmute background song' : 'Mute background song'}
          className="p-1 text-[#4a5343] dark:text-[#c5cbbd] hover:text-[#465a24] dark:hover:text-[#9cb36b] cursor-pointer"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : volume}
          onChange={(e) => handleVolumeChange(Number(e.target.value))}
          aria-label="Song volume"
          className="w-16 accent-[#465a24] dark:accent-[#9cb36b] cursor-pointer"
        />
      </div>
    </div>
  );
}
