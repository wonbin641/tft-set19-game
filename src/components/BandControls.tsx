import React from "react";
import { breakpointOf, getTraitNameKo } from "@/game/traits";
import { ILLBEATS_DB, PRODUCER_BANDS } from "@/game/traitData";
import type { ActiveTraitSummary, PlayerState } from "@/game/types";
import { useGameStore } from "@/store/gameStore";
import type { BeatMix } from "@/store/types";

const BOX: React.CSSProperties = {
  padding: "7px 9px", borderTop: "1px solid rgba(148,163,184,0.18)", display: "flex", flexDirection: "column", gap: 5, fontSize: 11,
};
const TITLE: React.CSSProperties = { fontWeight: 800, color: "#fde68a" };
const SMALL: React.CSSProperties = { padding: "2px 7px", fontSize: 10.5 };

const MIX: [keyof BeatMix, string][] = [["mixAd", "공격력"], ["mixAp", "주문력"], ["mixHp", "체력"], ["mixGold", "골드"]];
const MAX_PER_DIAL = 10;

/** 플레이어가 직접 정하는 특성: True Damage 앨범 면, 일류 비트 믹서, 소나의 밴드 */
export const BandControls: React.FC<{ me: PlayerState; traits: ActiveTraitSummary[] }> = ({ me, traits }) => {
  const setAlbumSide = useGameStore((s) => s.setAlbumSide);
  const setBeatMix = useGameStore((s) => s.setBeatMix);
  const setProducerBand = useGameStore((s) => s.setProducerBand);

  const db = ILLBEATS_DB[breakpointOf(traits, "Illbeats")] ?? 0;
  const mix = { mixAd: 0, mixAp: 0, mixHp: 0, mixGold: 0 } as BeatMix;
  for (const [k] of MIX) mix[k] = me.traitState[k] ?? 0;
  const used = MIX.reduce((n, [k]) => n + mix[k], 0);
  const hasSona = me.units.some((u) => u.defId === "DA_Sona19" && u.boardPos);

  return (
    <>
      {breakpointOf(traits, "True Damage") > 0 && (
        <div style={BOX}>
          <span style={TITLE}>True Damage 앨범</span>
          <div style={{ display: "flex", gap: 5 }}>
            {[false, true].map((sideB) => (
              <button
                key={String(sideB)}
                className={`hex-btn ${Boolean(me.traitState.tdSideB) === sideB ? "hex-btn-active" : ""}`}
                style={SMALL}
                onClick={() => setAlbumSide(sideB)}
                title={sideB ? "B면: 져도 블링을 더 많이 모읍니다" : "A면: 전투가 강해집니다"}
              >
                {sideB ? "B면 (블링)" : "A면 (전투)"}
              </button>
            ))}
          </div>
        </div>
      )}
      {db > 0 && (
        <div style={BOX}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={TITLE}>일류 비트 믹서 {used > 0 ? `${used}/${db}dB` : "(자동)"}</span>
            {used > 0 && (
              <button className="hex-btn" style={SMALL} onClick={() => setBeatMix(null)}>자동으로</button>
            )}
          </div>
          {MIX.map(([key, label]) => (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 40, color: "#cbd5e1" }}>{label}</span>
              <button
                className="hex-btn" style={SMALL} aria-label={`${label} 낮추기`} disabled={mix[key] === 0}
                onClick={() => setBeatMix({ ...mix, [key]: mix[key] - 1 })}
              >
                −
              </button>
              <strong style={{ width: 18, textAlign: "center", color: "#fde047" }}>{mix[key]}</strong>
              <button
                className="hex-btn" style={SMALL} aria-label={`${label} 높이기`} disabled={used >= db || mix[key] >= MAX_PER_DIAL}
                onClick={() => setBeatMix({ ...mix, [key]: mix[key] + 1 })}
              >
                +
              </button>
            </div>
          ))}
        </div>
      )}
      {hasSona && (
        <label style={{ ...BOX, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <span style={TITLE}>소나가 참여할 밴드</span>
          <select
            className="hex-btn" style={SMALL} value={me.traitState.producerBand ?? 0}
            onChange={(e) => setProducerBand(Number(e.target.value))}
          >
            <option value={0}>자동</option>
            {PRODUCER_BANDS.map((b, i) => <option key={b} value={i + 1}>{getTraitNameKo(b)}</option>)}
          </select>
        </label>
      )}
    </>
  );
};
