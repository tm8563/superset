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

import { styled, css } from '@apache-superset/core/theme';
import { Card, Typography } from '@superset-ui/core/components';
import { ensureStaticPrefix } from 'src/utils/assetUrl';

// Shared by the sign-in page and the password recovery pages so every
// signed-out auth screen renders the same card.
export const StyledCard = styled(Card)`
  ${({ theme }) => css`
    max-width: 420px;
    width: 100%;
    border-radius: 14px;
    overflow: hidden;
    border: 1px solid ${theme.colorBorderSecondary};
    box-shadow: 0 14px 36px rgba(15, 23, 42, 0.14);
    background: ${theme.colorBgContainer};

    .ant-card-head {
      background: var(--hsc-header-bg, #1a2744);
      border-bottom: 1px solid var(--hsc-header-border, rgba(255, 255, 255, 0.14));
      padding: 14px 20px;
    }

    .ant-card-head-title {
      color: #ffffff;
    }

    .ant-card-body {
      padding: 22px 24px 24px;
    }

    .ant-form-item-label label {
      color: ${theme.colorText};
      font-weight: 600;
    }
  `}
`;

export const BrandLoginHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

export const BrandLogoChip = styled.span`
  display: inline-flex;
  align-items: center;
  background: #ffffff;
  border-radius: 7px;
  padding: 5px 11px;
`;

export const StyledLabel = styled(Typography.Text)`
  ${({ theme }) => css`
    font-size: ${theme.fontSizeSM}px;
  `}
`;

export const StyledBackground = styled.div`
  ${({ theme }) => {
    const bgImageUrl = ensureStaticPrefix(theme.loginPageBackgroundImageUrl);
    const overlayColor =
      theme.loginPageBackgroundOverlayColor || theme.colorBgMask;
    const blurAmount = theme.loginPageBackgroundBlur || '0px';
    return bgImageUrl
      ? css`
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          z-index: 0;
          pointer-events: none;

          &::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-image: url('${CSS.escape(bgImageUrl)}');
            background-size: cover;
            background-position: center;
            filter: blur(${blurAmount});
            z-index: -1;
          }

          &::after {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-color: ${overlayColor};
            z-index: 1;
          }
        `
      : '';
  }}
`;

export const StyledBrandLogo = styled.img`
  display: block;
  max-width: 160px;
  max-height: 64px;
  margin: 0;
  object-fit: contain;
`;
