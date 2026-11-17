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
import { useEffect, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { styled } from '@apache-superset/core/theme';
import { NarrativeLang } from '../utils/statsMath';
import { SmartNarrativeTransformedProps } from './types';

const Outer = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  overflow-y: auto;
  padding: 12px 14px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-family: ${({ theme }) => theme.fontFamily};
  color: ${({ theme }) => theme.colorText};
  scrollbar-width: thin;
`;

const TopBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
`;

const CustomIntro = styled.div`
  font-size: 13px;
  line-height: 1.5;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const LangGroup = styled.div`
  display: inline-flex;
  gap: 4px;
  margin-left: auto;
`;

const LangBtn = styled.button<{ $active: boolean }>`
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.colorPrimary : theme.colorBorderSecondary};
  background: ${({ theme, $active }) =>
    $active ? theme.colorPrimaryBg : theme.colorBgElevated};
  color: ${({ theme, $active }) =>
    $active ? theme.colorPrimary : theme.colorTextSecondary};
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
`;

const HeadlineCard = styled.div<{ $accent: string }>`
  padding: 10px 14px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgElevated};
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
  border-left: 4px solid ${({ $accent }) => $accent};
  font-size: 14px;
  font-weight: 600;
  line-height: 1.45;
  color: ${({ theme }) => theme.colorText};
`;

const KpiStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 8px;
`;

const KpiBox = styled.div`
  padding: 8px 10px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme }) => theme.colorBgElevated};
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
`;

const KpiLabel = styled.div`
  font-size: 11px;
  color: ${({ theme }) => theme.colorTextSecondary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const KpiValue = styled.div`
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
`;

const BulletList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 7px;
`;

const BulletRow = styled.div<{ $active: boolean; $clickable: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border-radius: ${({ theme }) => theme.borderRadius}px;
  background: ${({ theme, $active }) =>
    $active ? theme.colorPrimaryBg : theme.colorBgElevated};
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.colorPrimary : theme.colorBorderSecondary};
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  font-size: 13px;
  line-height: 1.45;

  &:hover {
    border-color: ${({ theme, $clickable }) =>
      $clickable ? theme.colorPrimaryBorderHover : theme.colorBorderSecondary};
  }
`;

const TagPill = styled.span<{ $accent: string }>`
  flex-shrink: 0;
  margin-top: 2px;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  background: ${({ theme }) => theme.colorFillSecondary};
  color: ${({ theme }) => theme.colorText};
  border-left: 3px solid ${({ $accent }) => $accent};
`;

const LANG_CHOICES: Array<{ code: NarrativeLang; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'th', label: 'ไทย' },
  { code: 'ja', label: '日本語' },
];

export default function SmartNarrative(props: SmartNarrativeTransformedProps) {
  const {
    width,
    height,
    lang,
    rowsCount,
    narrativeByLang,
    accentColor,
    showKpis,
    showHeadline,
    customIntro,
    selectedKey,
    formatter,
    emitCrossFilters,
    setDataMask,
  } = props;

  const [activeLang, setActiveLang] = useState<NarrativeLang>(lang);
  useEffect(() => {
    setActiveLang(lang);
  }, [lang]);

  const current = narrativeByLang[activeLang] ?? narrativeByLang.en;

  const handleBulletClick = (filterCol?: string, filterVal?: string) => {
    if (!emitCrossFilters || !filterCol || filterVal === undefined) return;
    const key = `${filterCol}=${filterVal}`;
    if (selectedKey === key) {
      setDataMask({
        extraFormData: {},
        filterState: { value: undefined, selectedValues: [] },
      });
      return;
    }
    setDataMask({
      extraFormData: {
        filters: [{ col: filterCol, op: '==', val: filterVal }],
      },
      filterState: {
        value: [filterVal],
        selectedValues: [key],
      },
    });
  };

  return (
    <Outer $width={width} $height={height}>
      <TopBar>
        {customIntro ? (
          <CustomIntro>{customIntro}</CustomIntro>
        ) : (
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 600,
              opacity: 0.72,
            }}
          >
            {t('Auto-generated summary (%s rows)', rowsCount)}
          </span>
        )}
        <LangGroup>
          {LANG_CHOICES.map(item => (
            <LangBtn
              key={item.code}
              type="button"
              $active={activeLang === item.code}
              onClick={() => setActiveLang(item.code)}
            >
              {item.label}
            </LangBtn>
          ))}
        </LangGroup>
      </TopBar>

      {showHeadline && (
        <HeadlineCard
          $accent={accentColor}
          data-test="smart-narrative-headline"
        >
          {current.headline}
        </HeadlineCard>
      )}

      {showKpis && current.kpis.length > 0 && (
        <KpiStrip>
          {current.kpis.map(kpi => (
            <KpiBox key={kpi.label}>
              <KpiLabel title={kpi.label}>{kpi.label}</KpiLabel>
              <KpiValue>{formatter(kpi.value)}</KpiValue>
            </KpiBox>
          ))}
        </KpiStrip>
      )}

      {current.bullets.length > 0 && (
        <BulletList>
          {current.bullets.map((b, idx) => {
            const clickable = Boolean(
              emitCrossFilters && b.filterCol && b.filterVal !== undefined,
            );
            const active =
              clickable && selectedKey === `${b.filterCol}=${b.filterVal}`;
            return (
              <BulletRow
                key={`${b.tag}-${idx}`}
                $active={active}
                $clickable={clickable}
                onClick={() => handleBulletClick(b.filterCol, b.filterVal)}
              >
                <TagPill $accent={accentColor}>{b.tag}</TagPill>
                <span>{b.text}</span>
              </BulletRow>
            );
          })}
        </BulletList>
      )}
    </Outer>
  );
}
