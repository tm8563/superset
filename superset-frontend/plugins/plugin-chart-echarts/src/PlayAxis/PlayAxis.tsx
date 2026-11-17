/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import { useCallback, useEffect, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled } from '@apache-superset/core/theme';
import { PlayAxisStep, PlayAxisTransformedProps } from './types';

const Outer = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  padding: 12px 16px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  overflow: hidden;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
`;

const TopRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
`;

const CurrentBadge = styled.div<{ $accent: string; $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  border-radius: 999px;
  background: ${({ theme }) => theme.colorBgElevated};
  border: 1px solid
    ${({ theme, $active, $accent }) =>
      $active ? $accent : theme.colorBorderSecondary};
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
`;

const Dot = styled.span<{ $accent: string; $active: boolean }>`
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: ${({ $accent, $active, theme }) =>
    $active ? $accent : theme.colorTextQuaternary};
`;

const ControlsGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
`;

const Btn = styled.button<{ $primary?: boolean; $active?: boolean }>`
  height: 30px;
  min-width: 32px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid
    ${({ theme, $primary, $active }) =>
      $primary || $active ? theme.colorPrimary : theme.colorBorderSecondary};
  background: ${({ theme, $primary, $active }) =>
    $primary
      ? theme.colorPrimary
      : $active
        ? theme.colorPrimaryBg
        : theme.colorBgElevated};
  color: ${({ theme, $primary, $active }) =>
    $primary ? '#fff' : $active ? theme.colorPrimary : theme.colorText};
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;

  &:hover:not(:disabled) {
    opacity: 0.9;
  }
  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const ScrubberRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const Scrubber = styled.input<{ $accent: string }>`
  flex: 1;
  min-width: 80px;
  accent-color: ${({ $accent }) => $accent};
  cursor: pointer;
`;

const PillsWrap = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 82px;
  overflow-y: auto;
`;

const StepPill = styled.button<{ $active: boolean; $accent: string }>`
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid
    ${({ theme, $active, $accent }) =>
      $active ? $accent : theme.colorBorderSecondary};
  background: ${({ theme, $active }) =>
    $active ? theme.colorPrimaryBg : theme.colorBgElevated};
  color: ${({ theme, $active }) =>
    $active ? theme.colorText : theme.colorTextSecondary};
  font-size: 11.5px;
  font-weight: ${({ $active }) => ($active ? 700 : 500)};
  cursor: pointer;
`;

const EmptyBox = styled.div`
  text-align: center;
  font-size: 13px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const SPEEDS = [0.5, 1, 2, 4];

export default function PlayAxis(props: PlayAxisTransformedProps) {
  const {
    width,
    height,
    columnLabel,
    steps,
    activeStepIndex,
    stepDurationMs,
    loopPlayback,
    autoPlay,
    showStepPills,
    accentColor,
    setDataMask,
  } = props;

  const [cursor, setCursor] = useState<number | null>(activeStepIndex);
  const [playing, setPlaying] = useState<boolean>(
    () => Boolean(autoPlay) && steps.length > 1,
  );
  const [loop, setLoop] = useState<boolean>(loopPlayback);
  const [speed, setSpeed] = useState<number>(1);

  useEffect(() => {
    setLoop(loopPlayback);
  }, [loopPlayback]);

  useEffect(() => {
    if (activeStepIndex !== null) {
      setCursor(activeStepIndex);
    }
  }, [activeStepIndex]);

  const emitStep = useCallback(
    (step: PlayAxisStep | null) => {
      if (!step) {
        setCursor(null);
        setDataMask({
          extraFormData: {},
          filterState: { value: undefined, selectedValues: [] },
        });
        return;
      }
      setCursor(step.index);
      if (step.filterClause) {
        setDataMask({
          extraFormData: { filters: [step.filterClause] },
          filterState: {
            value: [step.label],
            selectedValues: [step.label],
          },
        });
      }
    },
    [setDataMask],
  );

  const effectiveMs = Math.max(250, Math.round(stepDurationMs / speed));

  useEffect(() => {
    if (!playing || steps.length <= 1) return undefined;
    const timer = window.setInterval(() => {
      setCursor(prev => {
        const nextIdx =
          prev === null
            ? 0
            : prev + 1 < steps.length
              ? prev + 1
              : loop
                ? 0
                : -1;
        if (nextIdx < 0) {
          setPlaying(false);
          return prev;
        }
        const nextStep = steps[nextIdx];
        if (nextStep?.filterClause) {
          setDataMask({
            extraFormData: { filters: [nextStep.filterClause] },
            filterState: {
              value: [nextStep.label],
              selectedValues: [nextStep.label],
            },
          });
        }
        return nextIdx;
      });
    }, effectiveMs);
    return () => window.clearInterval(timer);
  }, [effectiveMs, loop, playing, setDataMask, steps]);

  if (!steps.length) {
    return (
      <Outer $width={width} $height={height}>
        <EmptyBox>
          {t('Select an X-axis or Sequence column to activate Play Axis')}
        </EmptyBox>
      </Outer>
    );
  }

  const activeStep = cursor !== null ? steps[cursor] : null;
  const sliderVal = cursor !== null ? cursor : 0;

  return (
    <Outer $width={width} $height={height}>
      <TopRow>
        <CurrentBadge
          $accent={accentColor}
          $active={activeStep !== null}
          data-test="play-axis-current"
        >
          <Dot $accent={accentColor} $active={activeStep !== null} />
          <span>
            {activeStep
              ? activeStep.label
              : `${columnLabel || t('Period')}: ${t('All (%s steps)', steps.length)}`}
          </span>
        </CurrentBadge>

        <ControlsGroup>
          <Btn
            type="button"
            $primary
            disabled={steps.length <= 1}
            onClick={() => {
              if (!playing && cursor === null && steps[0]) {
                emitStep(steps[0]);
              }
              setPlaying(p => !p);
            }}
          >
            {playing ? t('Pause') : t('Play')}
          </Btn>
          <Btn
            type="button"
            disabled={steps.length <= 1}
            onClick={() => {
              setPlaying(false);
              const idx =
                cursor === null
                  ? 0
                  : cursor > 0
                    ? cursor - 1
                    : loop
                      ? steps.length - 1
                      : 0;
              emitStep(steps[idx] ?? null);
            }}
            aria-label={t('Previous step')}
          >
            ◀
          </Btn>
          <Btn
            type="button"
            disabled={steps.length <= 1}
            onClick={() => {
              setPlaying(false);
              const idx =
                cursor === null
                  ? 0
                  : cursor + 1 < steps.length
                    ? cursor + 1
                    : loop
                      ? 0
                      : steps.length - 1;
              emitStep(steps[idx] ?? null);
            }}
            aria-label={t('Next step')}
          >
            ▶
          </Btn>
          <Btn
            type="button"
            $active={cursor === null}
            onClick={() => {
              setPlaying(false);
              emitStep(null);
            }}
          >
            {t('All')}
          </Btn>
          <Btn
            type="button"
            $active={loop}
            onClick={() => setLoop(l => !l)}
            title={t('Loop')}
          >
            ↻
          </Btn>
          {SPEEDS.map(sp => (
            <Btn
              key={sp}
              type="button"
              $active={speed === sp}
              onClick={() => setSpeed(sp)}
            >
              {sp}×
            </Btn>
          ))}
        </ControlsGroup>
      </TopRow>

      <ScrubberRow>
        <span style={{ fontSize: 11, opacity: 0.7 }}>{steps[0]?.label}</span>
        <Scrubber
          type="range"
          min={0}
          max={Math.max(0, steps.length - 1)}
          value={sliderVal}
          $accent={accentColor}
          disabled={steps.length <= 1}
          aria-label={t('Playback step slider')}
          onChange={e => {
            setPlaying(false);
            const idx = Number(e.target.value);
            emitStep(steps[idx] ?? null);
          }}
        />
        <span style={{ fontSize: 11, opacity: 0.7 }}>
          {steps[steps.length - 1]?.label}
        </span>
      </ScrubberRow>

      {showStepPills && steps.length <= 16 && height >= 140 && (
        <PillsWrap>
          {steps.map(st => (
            <StepPill
              key={st.label}
              type="button"
              $active={cursor === st.index}
              $accent={accentColor}
              onClick={() => {
                setPlaying(false);
                if (cursor === st.index) {
                  emitStep(null);
                } else {
                  emitStep(st);
                }
              }}
            >
              {st.label}
            </StepPill>
          ))}
        </PillsWrap>
      )}
    </Outer>
  );
}
