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
import { useCallback } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled } from '@apache-superset/core/theme';
import { BinaryQueryObjectFilterClause } from '@superset-ui/core';
import { MultiRowCardItem, MultiRowCardTransformedProps } from './types';

const Outer = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  overflow: auto;
  padding: 6px;
  box-sizing: border-box;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
  scrollbar-width: thin;
  scrollbar-color: ${({ theme }) =>
    `${theme.colorBorder} ${theme.colorBgContainer}`};
`;

const Grid = styled.div<{ $cols: number; $compact: boolean }>`
  display: grid;
  grid-template-columns: repeat(
    ${({ $cols }) => $cols},
    minmax(min(210px, 100%), 1fr)
  );
  gap: ${({ $compact }) => ($compact ? 8 : 12)}px;
`;

const Card = styled.div<{
  $accent: string;
  $showAccent: boolean;
  $selected: boolean;
  $dimmed: boolean;
  $clickable: boolean;
  $compact: boolean;
}>`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: ${({ $compact }) => ($compact ? 6 : 10)}px;
  padding: ${({ $compact }) => ($compact ? '8px 10px' : '12px 14px')};
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgElevated};
  border: 1px solid
    ${({ theme, $selected }) =>
      $selected ? theme.colorPrimary : theme.colorBorderSecondary};
  border-left: ${({ $showAccent, $accent, theme }) =>
    $showAccent
      ? `4px solid ${$accent}`
      : `1px solid ${theme.colorBorderSecondary}`};
  opacity: ${({ $dimmed }) => ($dimmed ? 0.42 : 1)};
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    opacity 0.15s ease;

  &:hover {
    border-color: ${({ theme, $clickable }) =>
      $clickable ? theme.colorPrimaryBorderHover : theme.colorBorderSecondary};
  }

  @media (forced-colors: active) {
    border: 2px solid ButtonText;
  }
`;

const CardTitle = styled.div<{ $compact: boolean }>`
  font-size: ${({ $compact }) => ($compact ? 12 : 13)}px;
  font-weight: 600;
  color: ${({ theme }) => theme.colorText};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const MetricsBox = styled.div<{ $layout: 'row' | 'column'; $single: boolean }>`
  display: grid;
  grid-template-columns: ${({ $layout, $single }) =>
    $single
      ? '1fr'
      : $layout === 'row'
        ? 'repeat(auto-fit, minmax(105px, 1fr))'
        : '1fr'};
  gap: 8px 12px;
`;

const MetricCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const MetricValue = styled.div<{ $large: boolean }>`
  font-size: ${({ $large }) => ($large ? 24 : 18)}px;
  font-weight: 700;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colorText};
`;

const MetricLabel = styled.div`
  font-size: 11px;
  color: ${({ theme }) => theme.colorTextSecondary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const DeltaBadge = styled.span<{ $positive: boolean }>`
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $positive }) =>
    $positive ? theme.colorSuccessText : theme.colorErrorText};
  background: ${({ theme, $positive }) =>
    $positive ? theme.colorSuccessBg : theme.colorErrorBg};
`;

const EmptyBox = styled.div`
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

export default function MultiRowCard(props: MultiRowCardTransformedProps) {
  const {
    width,
    height,
    cards,
    groupbyColumns,
    cardLayout,
    cardsPerRow,
    showAccentBar,
    showDeltaVsMean,
    compactDensity,
    emitCrossFilters,
    setDataMask,
  } = props;

  const canCrossFilter = Boolean(emitCrossFilters && groupbyColumns.length > 0);

  const handleCardClick = useCallback(
    (card: MultiRowCardItem) => {
      if (!canCrossFilter) return;
      const alreadySelected = card.selected;
      if (alreadySelected) {
        setDataMask({
          extraFormData: {},
          filterState: { value: undefined, selectedValues: [] },
        });
        return;
      }
      const clauses: BinaryQueryObjectFilterClause[] = groupbyColumns.map(
        col => ({
          col,
          op: '==',
          val: card.filters[col],
        }),
      );
      setDataMask({
        extraFormData: { filters: clauses },
        filterState: {
          value: [card.title],
          selectedValues: [card.key],
        },
      });
    },
    [canCrossFilter, groupbyColumns, setDataMask],
  );

  if (!cards.length) {
    return (
      <Outer $width={width} $height={height}>
        <EmptyBox>
          {t('No KPI values returned for the selected query.')}
        </EmptyBox>
      </Outer>
    );
  }

  return (
    <Outer $width={width} $height={height} data-test="multi-row-card">
      <Grid $cols={cardsPerRow} $compact={compactDensity}>
        {cards.map(card => {
          const singleMetric = card.metrics.length === 1;
          return (
            <Card
              key={card.key}
              role={canCrossFilter ? 'button' : undefined}
              tabIndex={canCrossFilter ? 0 : undefined}
              aria-pressed={canCrossFilter ? card.selected : undefined}
              $accent={card.color}
              $showAccent={showAccentBar}
              $selected={card.selected}
              $dimmed={card.dimmed}
              $clickable={canCrossFilter}
              $compact={compactDensity}
              onClick={() => handleCardClick(card)}
              onKeyDown={e => {
                if (canCrossFilter && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handleCardClick(card);
                }
              }}
            >
              {groupbyColumns.length > 0 && (
                <CardTitle $compact={compactDensity} title={card.title}>
                  {card.title}
                </CardTitle>
              )}
              <MetricsBox $layout={cardLayout} $single={singleMetric}>
                {card.metrics.map(cell => (
                  <MetricCell key={cell.metric}>
                    <MetricValue $large={singleMetric}>
                      {cell.formattedValue}
                    </MetricValue>
                    <MetricLabel title={cell.metric}>
                      {groupbyColumns.length === 0 && card.title === cell.metric
                        ? t('KPI')
                        : cell.metric}
                    </MetricLabel>
                    {showDeltaVsMean && cell.deltaPct !== null && (
                      <DeltaBadge $positive={cell.deltaPct >= 0}>
                        {cell.deltaPct >= 0 ? '▲' : '▼'}{' '}
                        {Math.abs(cell.deltaPct).toFixed(1)}% {t('vs avg')}
                      </DeltaBadge>
                    )}
                  </MetricCell>
                ))}
              </MetricsBox>
            </Card>
          );
        })}
      </Grid>
    </Outer>
  );
}
